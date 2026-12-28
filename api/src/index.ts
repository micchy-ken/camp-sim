import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import { pool } from './db.js';
import { gearRouter } from './routes/gear.js';
import { presetsRouter } from './routes/presets.js';
import { transferRouter } from './routes/transfer.js';
import { homeRouter } from './routes/home.js';
import { vehiclesRouter } from './routes/vehicles.js';

const app = express();
const port = Number(process.env.PORT || 4000);
const apiKey = (process.env.APP_API_KEY || '').trim();
const authRequired = apiKey.length > 0;

// Trust reverse proxies (Synology DSM + Nginx) for accurate client IP rate limiting
app.set('trust proxy', 1);

// Parse comma-separated CORS_ORIGIN allowlist (or '*' for open dev)
const rawCors = (process.env.CORS_ORIGIN || '').trim();
const allowedOrigins = rawCors
  ? rawCors
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  : [];

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    // Allow non-browser requests (curl, health checks) and same-origin requests
    if (!origin) {
      callback(null, true);
      return;
    }
    if (allowedOrigins.length === 0 || allowedOrigins.includes('*')) {
      callback(null, true);
      return;
    }
    if (allowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error(`CORS blocked origin: ${origin}`));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'X-API-Key', 'Authorization'],
  maxAge: 86400,
};

// Sliding-window brute-force limiter for failed API key attempts
const AUTH_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const AUTH_MAX_FAILURES = 10;
const failedAuthMap = new Map<string, { count: number; resetAt: number }>();

function getClientIp(req: express.Request): string {
  const fwd = req.header('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.ip || 'unknown';
}

function checkRateLimit(ip: string): number | null {
  const now = Date.now();
  const entry = failedAuthMap.get(ip);
  if (!entry) return null;
  if (now > entry.resetAt) {
    failedAuthMap.delete(ip);
    return null;
  }
  if (entry.count >= AUTH_MAX_FAILURES) {
    return Math.ceil((entry.resetAt - now) / 1000);
  }
  return null;
}

function recordAuthFailure(ip: string): void {
  const now = Date.now();
  const entry = failedAuthMap.get(ip);
  if (!entry || now > entry.resetAt) {
    failedAuthMap.set(ip, { count: 1, resetAt: now + AUTH_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearAuthFailures(ip: string): void {
  failedAuthMap.delete(ip);
}

function verifyApiKey(provided: string | undefined): boolean {
  if (!authRequired) return true;
  if (!provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(apiKey, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json({ limit: '10mb' }));

// Health endpoint (public, never leaks secrets)
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', db: 'connected', authRequired });
  } catch (err) {
    res.status(503).json({
      status: 'error',
      db: 'disconnected',
      authRequired,
      message: err instanceof Error ? err.message : 'Unknown DB error',
    });
  }
});

// Optional API key gate with brute-force protection
app.use('/api', (req, res, next) => {
  if (!authRequired || req.method === 'OPTIONS') {
    next();
    return;
  }
  const ip = getClientIp(req);
  const retryAfterSec = checkRateLimit(ip);
  if (retryAfterSec !== null) {
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      error: `Too many failed attempts. Try again in ${retryAfterSec}s.`,
    });
    return;
  }

  const provided =
    req.header('x-api-key') ||
    (req.header('authorization')?.startsWith('Bearer ')
      ? req.header('authorization')!.slice(7)
      : undefined);

  if (!verifyApiKey(provided)) {
    recordAuthFailure(ip);
    res.status(401).json({ error: 'Unauthorized: invalid or missing API key' });
    return;
  }

  clearAuthFailures(ip);
  next();
});

app.use('/api/vehicles', vehiclesRouter);
app.use('/api/gear', gearRouter);
app.use('/api/presets', presetsRouter);
app.use('/api/home', homeRouter);
app.use('/api', transferRouter);

// Error handler
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error('[API Error]', err);
    const message = err instanceof Error ? err.message : 'Internal server error';
    const status = message.startsWith('CORS blocked') ? 403 : 500;
    res.status(status).json({ error: message });
  }
);

app.listen(port, () => {
  console.log(
    `[camp-sim-api] listening on http://localhost:${port} (auth=${authRequired ? 'required' : 'off'}, cors=${allowedOrigins.join(',') || '*'})`
  );
});
