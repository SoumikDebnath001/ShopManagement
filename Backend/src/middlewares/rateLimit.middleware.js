import rateLimit from 'express-rate-limit';

// Per-IP limits on the auth endpoints, against password guessing and signup spam.
// Account lockout (in the login controller) covers attackers spread over many IPs.
// NOTE: limits are kept in memory per process. With several server instances,
// give these a shared store (e.g. rate-limit-redis) so the limits add up.

const limiter = (windowMinutes, limit, message, extra = {}) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { code: 'RATE_LIMITED', message },
    ...extra,
  });

export const loginLimiter = limiter(15, 10, 'Too many login attempts. Try again in 15 minutes.', {
  skipSuccessfulRequests: true, // only failed logins count
});

// One-time admin setup: few tries, so the setup key can't be brute-forced.
export const setupLimiter = limiter(60, 5, 'Too many setup attempts. Try again later.');

export const createEmployeeLimiter = limiter(60, 100, 'Too many employees created. Try again later.');

export const refreshLimiter = limiter(15, 60, 'Too many refresh requests. Try again later.');
