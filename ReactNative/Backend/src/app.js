//utility based imports
import compression from 'compression';//gzips responses: product lists download several times faster
import morgan from 'morgan';//logger which logs the incoming requests in console
import helmet from 'helmet';//sets secure HTTP headers (clickjacking, MIME sniffing, HSTS and more)
//necessary imports
import cookieParser from 'cookie-parser';//reads cookies into req.cookies so the auth middleware can find the JWT
import express from 'express';
import adminRouter from './routes/admin.routes.js';
import employeeRouter from './routes/employee.routes.js';

const app = express();

app.disable('x-powered-by');//hides the "X-Powered-By: Express" header so attackers can't fingerprint the stack
// Behind a proxy or load balancer (Nginx, Render, Heroku), set TRUST_PROXY=1
// so the rate limiter sees the real client IP instead of the proxy's.
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));

app.use(helmet());
app.use(compression());
// Request log. Phone numbers in look-up URLs are masked so customers' numbers
// don't end up in log files.
morgan.token('safe-url', (req) => req.originalUrl.replace(/(by-phone\/)[^/?]+/, '$1***'));
app.use(
  morgan(
    process.env.NODE_ENV === 'production'
      ? ':remote-addr :method :safe-url :status :res[content-length] - :response-time ms'
      : ':method :safe-url :status :response-time ms - :res[content-length]'
  )
);
// 100 KB fits the largest allowed bill (200 lines, custom names included) while
// still rejecting oversized payloads.
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());


// Liveness check for the app / load balancer.
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

// Admin and employee APIs live under separate URLs.
app.use('/api/admin', adminRouter);
app.use('/api/employee', employeeRouter);

// Unknown routes get JSON, not Express's HTML page.
app.use((req, res) => {
  res.status(404).json({ code: 'NOT_FOUND', message: `Cannot ${req.method} ${req.path}` });
});

// Last-resort error handler: bad JSON gets a 400, everything else a generic 500.
// Stack traces stay in the server log and never reach the client.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ code: 'INVALID_JSON', message: 'Request body is not valid JSON.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large.' });
  }
  // Bad ids or values that slipped past validation are the client's mistake, not a crash.
  if (err.name === 'CastError' || err.name === 'ValidationError') {
    return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'Some of the data sent is not valid.' });
  }
  console.error(err);
  res.status(500).json({ code: 'SERVER_ERROR', message: 'Internal server error.' });
});


export default app;
