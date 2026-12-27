import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import { pool } from './db.js';
import { gearRouter } from './routes/gear.js';
import { presetsRouter } from './routes/presets.js';
import { transferRouter } from './routes/transfer.js';
import { homeRouter } from './routes/home.js';

const app = express();
const port = Number(process.env.PORT || 4000);
const apiKey = (process.env.APP_API_KEY || '').trim();
const authRequired = apiKey.length > 0;

function verifyApiKey(provided: string | undefined): boolean {
  if (!authRequired) return true;
  if (!provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(apiKey, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

app.use(
  cors({
    origin: process.env.CORS_ORIGIN || true,
  })
);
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

// Optional API key gate for all data endpoints
app.use('/api', (req, res, next) => {
  if (!authRequired) {
    next();
    return;
  }
  const provided =
    req.header('x-api-key') ||
    (req.header('authorization')?.startsWith('Bearer ')
      ? req.header('authorization')!.slice(7)
      : undefined);

  if (!verifyApiKey(provided)) {
    res.status(401).json({ error: 'Unauthorized: invalid or missing API key' });
    return;
  }
  next();
});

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
    res.status(500).json({ error: message });
  }
);

app.listen(port, () => {
  console.log(
    `[camp-sim-api] listening on http://localhost:${port} (auth=${authRequired ? 'required' : 'off'})`
  );
});
