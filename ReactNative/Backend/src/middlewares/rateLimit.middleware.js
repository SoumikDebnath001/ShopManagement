import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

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

// A whole shop usually shares one Wi-Fi (one IP), so login is limited per
// IP + username: 15 staff can sign in together, but guessing one account's
// password is still capped at 10 failures / 15 min. A looser per-IP cap stops
// one device from trying many usernames.
const loginKey = (req) => {
  const user = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase().slice(0, 64) : '';
  return `${ipKeyGenerator(req.ip)}|${user}`;
};
const perAccountLogin = limiter(15, 10, 'Too many login attempts. Try again in 15 minutes.', {
  skipSuccessfulRequests: true, // only failed logins count
  keyGenerator: loginKey,
});
const perIpLogin = limiter(15, 100, 'Too many login attempts from this network. Try again later.', {
  skipSuccessfulRequests: true,
});
export const loginLimiter = [perIpLogin, perAccountLogin];

// One-time admin setup: few tries, so the setup key can't be brute-forced.
export const setupLimiter = limiter(60, 5, 'Too many setup attempts. Try again later.');

export const createEmployeeLimiter = limiter(60, 100, 'Too many employees created. Try again later.');

// Every phone refreshes its session about every 15 minutes and on each app start;
// with a whole shop on one IP the cap must allow for all of them.
export const refreshLimiter = limiter(15, 600, 'Too many refresh requests. Try again later.');
