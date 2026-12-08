import jwt from 'jsonwebtoken';
import config from '../config/config.js';
import { validateLogin } from '../utils/validate.js';
import { verifyPassword, hashPassword, burnPasswordCheck } from '../utils/password.js';
import {
  createSession,
  rotateSession,
  revokeSessionByToken,
  revokeAllSessions,
  readRefreshCookie,
  setRefreshCookie,
  clearRefreshCookie,
  isMobileClient,
} from '../utils/token.js';

// Same message for "no such user" and "wrong password", so attackers can't
// find out which usernames exist.
const INVALID_CREDENTIALS = 'Invalid username or password.';
const SESSION_EXPIRED = { code: 'REFRESH_INVALID', message: 'Session expired. Please log in again.' };

// Builds login / refresh / logout / logout-all / me handlers for one role. Admin and
// employee share this logic but each uses its own collection, cookie and token role.
export const makeSessionControllers = (role, Model) => {
  // The access token goes in the JSON body (client keeps it in memory);
  // the refresh token goes only in the httpOnly cookie.
  // Mobile clients get the refresh token in the body instead of a cookie.
  const sendSession = (req, res, status, message, account, session) => {
    const mobile = isMobileClient(req);
    if (!mobile) setRefreshCookie(res, role, session.refresh);
    const { exp } = jwt.decode(session.accessToken);
    res.status(status).json({
      ...(mobile && { refreshToken: session.refresh.token, refreshExpiresAt: session.refresh.expiresAt }),
      message,
      accessToken: session.accessToken,
      tokenType: 'Bearer',
      expiresIn: exp - Math.floor(Date.now() / 1000),
      role,
      user: account.toJSON(),
    });
  };

  ////////////////////////////////////////////////////////////////////////////// Login
  const login = async (req, res, next) => {
    try {
      const { value, errors } = validateLogin(req.body);
      if (errors) return res.status(400).json({ code: 'VALIDATION_ERROR', message: errors[0] });

      const { username, password } = value;
      const account = await Model.findOne({ username }).select('+password +failedLoginAttempts +lockUntil');

      if (!account) {
        await burnPasswordCheck(password); // keep timing the same as a real check
        return res.status(401).json({ code: 'INVALID_CREDENTIALS', message: INVALID_CREDENTIALS });
      }

      if (account.lockUntil && account.lockUntil > new Date()) {
        await burnPasswordCheck(password);
        return res.status(429).json({ code: 'ACCOUNT_LOCKED', message: 'Too many failed attempts. Try again later.' });
      }

      const { ok, needsRehash } = await verifyPassword(account.password, password);

      if (!ok) {
        // Atomic increment, so parallel guesses can't slip past the limit.
        const updated = await Model
          .findByIdAndUpdate(account._id, { $inc: { failedLoginAttempts: 1 } }, { returnDocument: 'after' })
          .select('+failedLoginAttempts');
        if (updated && updated.failedLoginAttempts >= config.MAX_FAILED_LOGINS) {
          await Model.updateOne(
            { _id: account._id },
            { lockUntil: new Date(Date.now() + config.LOCK_TIME_MINUTES * 60 * 1000), failedLoginAttempts: 0 }
          );
          console.warn(`${role} account locked after repeated failed logins: id=${account._id} ip=${req.ip}`);
        }
        return res.status(401).json({ code: 'INVALID_CREDENTIALS', message: INVALID_CREDENTIALS });
      }

      // Correct password, but the admin revoked this employee's access.
      if (account.isActive === false) {
        return res.status(403).json({ code: 'ACCESS_REVOKED', message: 'Your access has been revoked. Contact the admin.' });
      }

      const updates = { failedLoginAttempts: 0, lockUntil: null };
      // Upgrade old SHA-256 or outdated Argon2 hashes now that we have the plain password.
      if (needsRehash) updates.password = await hashPassword(password);
      await Model.updateOne({ _id: account._id }, updates);

      const session = await createSession(role, account._id, req);
      sendSession(req, res, 200, `Welcome back, ${account.username}!`, account, session);
    } catch (error) {
      next(error);
    }
  };

  ////////////////////////////////////////////////////////////////////////////// Refresh
  // Reads the refresh cookie, rotates it, and returns a fresh access token.
  const refresh = async (req, res, next) => {
    try {
      const raw = readRefreshCookie(req, role);
      if (!raw) return res.status(401).json({ code: 'REFRESH_MISSING', message: 'Refresh token not provided.' });

      const result = await rotateSession(role, raw, req);
      if (!result.ok) {
        clearRefreshCookie(res, role);
        if (result.reason === 'reuse_detected') {
          console.warn(`refresh token reuse detected, session revoked: ${role}=${result.userId} session=${result.family} ip=${req.ip}`);
        }
        return res.status(401).json(SESSION_EXPIRED);
      }

      const account = await Model.findById(result.userId);
      if (!account || account.isActive === false) {
        await revokeAllSessions(role, result.userId, 'account_deleted');
        clearRefreshCookie(res, role);
        return res.status(401).json(SESSION_EXPIRED);
      }

      sendSession(req, res, 200, 'Token refreshed', account, result);
    } catch (error) {
      next(error);
    }
  };

  ////////////////////////////////////////////////////////////////////////////// Logout (this device)
  const logout = async (req, res, next) => {
    try {
      await revokeSessionByToken(role, readRefreshCookie(req, role));
      clearRefreshCookie(res, role);
      res.json({ message: 'Logged out successfully' });
    } catch (error) {
      next(error);
    }
  };

  ////////////////////////////////////////////////////////////////////////////// Logout (all devices)
  const logoutAll = async (req, res, next) => {
    try {
      await revokeAllSessions(role, req.auth.userId, 'logout_all');
      clearRefreshCookie(res, role);
      res.json({ message: 'Logged out from all devices' });
    } catch (error) {
      next(error);
    }
  };

  ////////////////////////////////////////////////////////////////////////////// Me
  // requireAuth has already verified the access token, the role and the session.
  const me = async (req, res, next) => {
    try {
      const account = await Model.findById(req.auth.userId);
      if (!account) return res.status(404).json({ code: 'NOT_FOUND', message: 'Account not found.' });
      res.json({ message: `Welcome, ${account.username}!`, role, user: account.toJSON() });
    } catch (error) {
      next(error);
    }
  };

  return { login, refresh, logout, logoutAll, me };
};
