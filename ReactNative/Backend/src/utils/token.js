import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import config from '../config/config.js';
import refreshTokenModel from '../Models/refreshToken.model.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export const ROLES = Object.freeze({ ADMIN: 'admin', EMPLOYEE: 'employee' });

// How many devices may be logged in at once. The oldest session is logged out
// when a new login goes over the limit.
const maxSessionsFor = (role) =>
  role === ROLES.ADMIN ? config.MAX_ADMIN_SESSIONS : config.MAX_EMPLOYEE_SESSIONS;

//////////////////////////////////////////////////////////////////////////////// Access token (JWT)
// Short-lived, sent by the client in "Authorization: Bearer <token>". The client keeps
// it in memory only (not localStorage), so injected scripts can't read it from storage.
// The `role` claim decides which API (admin or employee) the token may call.
export const signAccessToken = (role, userId, sessionId) =>
  jwt.sign({ sid: sessionId, role, typ: 'access' }, config.JWT_SECRET, {
    algorithm: 'HS256',
    subject: String(userId),
    issuer: config.JWT_ISSUER,
    audience: config.JWT_AUDIENCE,
    expiresIn: config.ACCESS_TOKEN_TTL,
    jwtid: crypto.randomUUID(),
  });

// Pinning the algorithm blocks "alg: none" and algorithm-confusion attacks.
export const verifyAccessToken = (token) =>
  jwt.verify(token, config.JWT_SECRET, {
    algorithms: ['HS256'],
    issuer: config.JWT_ISSUER,
    audience: config.JWT_AUDIENCE,
  });

//////////////////////////////////////////////////////////////////////////////// Refresh token (opaque)
// 256 bits of randomness: impossible to guess. Only its SHA-256 hash is stored.
const generateRefreshToken = () => crypto.randomBytes(32).toString('base64url');
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const clientInfo = (req) => ({
  userAgent: String(req.get('user-agent') || '').slice(0, 512),
  ip: String(req.ip || '').slice(0, 64),
});

const issueRefreshToken = async (role, userId, family, sessionExpiresAt, req) => {
  const token = generateRefreshToken();
  const expiresAt = new Date(Math.min(Date.now() + config.REFRESH_TOKEN_TTL_DAYS * DAY_MS, sessionExpiresAt.getTime()));
  await refreshTokenModel.create({
    role,
    user: userId,
    family,
    tokenHash: hashToken(token),
    expiresAt,
    sessionExpiresAt,
    ...clientInfo(req),
  });
  return { token, expiresAt };
};

// mongoose.trusted(): the global sanitizeFilter setting would otherwise neutralise
// these operators. Safe here because the values are built by the server, not the user.
const activeFilter = () => ({ usedAt: null, revokedAt: null, expiresAt: mongoose.trusted({ $gt: new Date() }) });

export const revokeFamily = (family, reason) =>
  refreshTokenModel.updateMany({ family, revokedAt: null }, { revokedAt: new Date(), revokedReason: reason });

export const revokeAllSessions = (role, userId, reason) =>
  refreshTokenModel.updateMany({ role, user: userId, revokedAt: null }, { revokedAt: new Date(), revokedReason: reason });

// Is this session still alive? Checked on every authenticated request, so logout
// takes effect at once, not when the access token expires.
export const isSessionActive = (role, family) => refreshTokenModel.exists({ role, family, ...activeFilter() });

// New login: a new session family. Oldest sessions beyond the per-role cap are revoked
// (admin: 3 devices by default).
export const createSession = async (role, userId, req) => {
  const family = crypto.randomUUID();
  const sessionExpiresAt = new Date(Date.now() + config.SESSION_MAX_AGE_DAYS * DAY_MS);
  const refresh = await issueRefreshToken(role, userId, family, sessionExpiresAt, req);

  const active = await refreshTokenModel
    .find({ role, user: userId, ...activeFilter() })
    .sort({ createdAt: -1 })
    .select('family')
    .lean();
  const excess = active.slice(maxSessionsFor(role));
  if (excess.length) {
    await refreshTokenModel.updateMany(
      { family: mongoose.trusted({ $in: excess.map((t) => t.family) }), revokedAt: null },
      { revokedAt: new Date(), revokedReason: 'session_limit' }
    );
  }

  return { sessionId: family, refresh, accessToken: signAccessToken(role, userId, family) };
};

// Refresh: exchange a valid refresh token for a new pair (rotation).
// Returns { ok: false, reason } on any problem; the caller answers 401 either way.
export const rotateSession = async (role, rawToken, req) => {
  if (typeof rawToken !== 'string' || rawToken.length > 100) return { ok: false, reason: 'invalid' };

  const doc = await refreshTokenModel.findOne({ tokenHash: hashToken(rawToken) });
  if (!doc || doc.role !== role) return { ok: false, reason: 'invalid' };
  if (doc.revokedAt) return { ok: false, reason: 'revoked' };

  // A token that was already rotated is being used again: it was stolen and replayed.
  // Kill the whole session so neither the thief nor the victim can keep using it.
  if (doc.usedAt) {
    await revokeFamily(doc.family, 'reuse_detected');
    return { ok: false, reason: 'reuse_detected', userId: doc.user, family: doc.family };
  }
  if (doc.expiresAt <= new Date()) return { ok: false, reason: 'expired' };

  // Atomic claim: if two requests race with the same token, only one wins;
  // the loser is treated as reuse.
  const claimed = await refreshTokenModel.findOneAndUpdate(
    { _id: doc._id, usedAt: null, revokedAt: null },
    { usedAt: new Date() }
  );
  if (!claimed) {
    await revokeFamily(doc.family, 'reuse_detected');
    return { ok: false, reason: 'reuse_detected', userId: doc.user, family: doc.family };
  }

  const refresh = await issueRefreshToken(role, doc.user, doc.family, doc.sessionExpiresAt, req);
  return {
    ok: true,
    userId: doc.user,
    sessionId: doc.family,
    refresh,
    accessToken: signAccessToken(role, doc.user, doc.family),
  };
};

// Logout of one device: revoke the family the presented token belongs to.
export const revokeSessionByToken = async (role, rawToken) => {
  if (typeof rawToken !== 'string' || rawToken.length > 100) return;
  const doc = await refreshTokenModel.findOne({ tokenHash: hashToken(rawToken), role }).select('family').lean();
  if (doc) await revokeFamily(doc.family, 'logout');
};

//////////////////////////////////////////////////////////////////////////////// Refresh cookie
// httpOnly: JavaScript can't read it (XSS can't steal it).
// secure + __Secure- prefix in production: only ever sent over HTTPS.
// sameSite strict: never sent on cross-site requests (blocks CSRF).
// path: only sent to that role's auth routes, so admin and employee sessions in the
// same browser never mix.
const COOKIE_PREFIX = config.IS_PRODUCTION ? '__Secure-' : '';

const cookieFor = (role) => ({
  name: `${COOKIE_PREFIX}${role}RefreshToken`,
  options: {
    httpOnly: true,
    secure: config.IS_PRODUCTION,
    sameSite: 'strict',
    path: `/api/${role}/auth`,
  },
});

// Mobile apps have no browser cookie jar: they send `X-Client: mobile`, keep the
// refresh token in the device's secure storage and send it back in the JSON body.
export const isMobileClient = (req) => req.get('x-client') === 'mobile';

export const readRefreshCookie = (req, role) =>
  isMobileClient(req) && typeof req.body?.refreshToken === 'string'
    ? req.body.refreshToken
    : req.cookies?.[cookieFor(role).name];

export const setRefreshCookie = (res, role, { token, expiresAt }) => {
  const { name, options } = cookieFor(role);
  res.cookie(name, token, { ...options, expires: expiresAt });
};

export const clearRefreshCookie = (res, role) => {
  const { name, options } = cookieFor(role);
  res.clearCookie(name, options);
};
