import dotenv from 'dotenv';
dotenv.config();

const NODE_ENV = process.env.NODE_ENV || 'development';

const config = {
  PORT: process.env.PORT,
  NODE_ENV,
  IS_PRODUCTION: NODE_ENV === 'production',
  DATABASE_URL: process.env.MONGODB_URI,

  // Signs ACCESS tokens only. Refresh tokens are random opaque strings stored
  // (hashed) in the database, so they need no signing secret.
  JWT_SECRET: process.env.JWT_SECRET,
  JWT_ISSUER: process.env.JWT_ISSUER || 'services-setup-api',
  JWT_AUDIENCE: process.env.JWT_AUDIENCE || 'services-setup-client',

  // Short access token lifetime: a leaked access token is useful for minutes, not days.
  ACCESS_TOKEN_TTL: process.env.ACCESS_TOKEN_TTL || '15m',
  // Refresh token lifetime. Every refresh rotates the token and restarts this window
  // (sliding expiry), but never past the absolute session lifetime below.
  REFRESH_TOKEN_TTL_DAYS: Number(process.env.REFRESH_TOKEN_TTL_DAYS) || 7,
  // Hard cap: after this many days the user must log in again, no matter what.
  SESSION_MAX_AGE_DAYS: Number(process.env.SESSION_MAX_AGE_DAYS) || 30,
  // Devices that may be logged in at once. On one more login, the oldest session is logged out.
  MAX_ADMIN_SESSIONS: Number(process.env.MAX_ADMIN_SESSIONS) || 3,
  MAX_EMPLOYEE_SESSIONS: Number(process.env.MAX_EMPLOYEE_SESSIONS) || 10,

  // Secret for the one-time admin setup endpoint (POST /api/admin/setup).
  // Without it, anyone who reached the server first could make themselves admin.
  ADMIN_SETUP_KEY: process.env.ADMIN_SETUP_KEY,

  // Shop's time zone as minutes from UTC (India = +5:30 = 330). Used so "today",
  // "this month" and "this year" on the dashboard follow the shop's clock.
  SHOP_UTC_OFFSET_MINUTES: Number(process.env.SHOP_UTC_OFFSET_MINUTES ?? 330),
  // Stock at or below this is "needs restock" (the app uses the same number).
  LOW_STOCK: Number(process.env.LOW_STOCK) || 5,

  // Account lockout after repeated wrong passwords (stops slow, distributed guessing
  // that per-IP rate limits miss).
  MAX_FAILED_LOGINS: 5,
  LOCK_TIME_MINUTES: 15,
};

// Fail fast at startup on a missing or weak secret instead of running insecurely.
if (!config.JWT_SECRET || config.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be set and at least 32 characters long.');
}

if (!config.ADMIN_SETUP_KEY || config.ADMIN_SETUP_KEY.length < 16) {
  throw new Error('ADMIN_SETUP_KEY must be set and at least 16 characters long.');
}

export default config;
