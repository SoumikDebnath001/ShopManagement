import jwt from 'jsonwebtoken';
import { verifyAccessToken, isSessionActive } from '../utils/token.js';

const unauthorized = (res, code, message) => {
  res.set('WWW-Authenticate', `Bearer error="invalid_token"`);
  return res.status(401).json({ code, message });
};

// Protects a route for one role ('admin' or 'employee'). The access token is read
// ONLY from the Authorization header, never from a cookie: browsers don't attach
// headers automatically, so this route can't be hit by a cross-site (CSRF) request.
export const requireAuth = (role) => async (req, res, next) => {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return unauthorized(res, 'TOKEN_MISSING', 'Access token not provided.');
  }

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      // The client should call POST /api/<role>/auth/refresh and retry.
      return unauthorized(res, 'TOKEN_EXPIRED', 'Access token expired.');
    }
    return unauthorized(res, 'TOKEN_INVALID', 'Invalid access token.');
  }

  if (payload.typ !== 'access' || !payload.sub || !payload.sid) {
    return unauthorized(res, 'TOKEN_INVALID', 'Invalid access token.');
  }

  // A valid employee token must never open an admin route (and vice versa).
  if (payload.role !== role) {
    return res.status(403).json({ code: 'FORBIDDEN', message: 'You do not have access to this resource.' });
  }

  try {
    // Session check makes logout instant: a revoked session's access tokens stop
    // working right away instead of living out their 15 minutes.
    if (!(await isSessionActive(role, payload.sid))) {
      return unauthorized(res, 'SESSION_REVOKED', 'Session has ended. Please log in again.');
    }
  } catch (error) {
    return next(error);
  }

  req.auth = { userId: payload.sub, sessionId: payload.sid, role };
  next();
};
