import { createServer as createHttpServer } from 'node:http';
import path from 'node:path';
import express from 'express';
import { Server } from 'socket.io';
import {
  RANDOM_SYLLABLES,
  STANDARD_MIX_SYLLABLES,
  createGameSyllableSource,
  loadEnglishDictionary,
} from './apps/server/src/dictionary.js';
import { createLobbyHandlers } from './apps/server/src/handlers.js';
import { createTokenBucket, tryConsume, type TokenBucket } from './apps/server/src/rateLimit.js';

const port = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

const allowedOriginsEnv = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((entry) => entry.trim().toLowerCase())
  .filter(Boolean);

function isOriginAllowed(origin: string | undefined, hostHeader: string | undefined): boolean {
  if (!origin) return true;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  const normalized = parsed.origin.toLowerCase();
  if (allowedOriginsEnv.includes(normalized)) return true;

  if (hostHeader) {
    const candidates = hostHeader
      .split(',')
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean);
    if (candidates.includes(parsed.host.toLowerCase())) {
      return true;
    }
  }

  if (
    !isProduction &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
  ) {
    return true;
  }

  return false;
}

function createIpRateLimiter(capacity: number, refillPerSecond: number) {
  const buckets = new Map<string, TokenBucket>();
  const staleMs = Math.max(60_000, Math.ceil((capacity / refillPerSecond) * 2000));

  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets) {
      if (now - bucket.lastRefillMs > staleMs) {
        buckets.delete(key);
      }
    }
  }, 5 * 60_000);
  cleanupTimer.unref();

  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    let bucket = buckets.get(ip);
    if (!bucket) {
      if (buckets.size >= 10_000) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey !== undefined) buckets.delete(oldestKey);
      }
      bucket = createTokenBucket(capacity, refillPerSecond, now);
      buckets.set(ip, bucket);
    }
    if (!tryConsume(bucket, now)) {
      res.status(429).json({ error: 'rate_limited', message: 'Too many requests. Please try again shortly.' });
      return;
    }
    next();
  };
}

async function start(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const httpServer = createHttpServer(app);

  const io = new Server(httpServer, {
    transports: ['websocket', 'polling'],
    maxHttpBufferSize: 64 * 1024,
    cors: {
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        callback(null, isOriginAllowed(origin, undefined));
      },
      credentials: false,
    },
    allowRequest: (req, callback) => {
      const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
      const forwardedHost =
        typeof req.headers['x-forwarded-host'] === 'string'
          ? req.headers['x-forwarded-host']
          : undefined;
      const host = typeof req.headers.host === 'string' ? req.headers.host : undefined;
      callback(null, isOriginAllowed(origin, forwardedHost ?? host));
    },
  });

  // Baseline HTTP security headers (omit X-Frame-Options so iframe previews keep working)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    if (isProduction) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Prevent serving internal source dumps or raw HTML attachments from public/assets/aistudio
  app.use((req, res, next) => {
    const reqPath = req.path.toLowerCase();
    if (
      reqPath.startsWith('/assets/aistudio/') &&
      (reqPath.includes('fuseword_bundle_') || reqPath.endsWith('.txt') || reqPath.endsWith('.html'))
    ) {
      res.status(404).end();
      return;
    }
    next();
  });

  const dictionary = loadEnglishDictionary();
  const nextPracticeSyllable = createGameSyllableSource(RANDOM_SYLLABLES);
  console.log(`[fuseword] loaded dictionary with ${dictionary.size.toLocaleString('en-US')} words`);

  const handlers = createLobbyHandlers({
    dictionary,
    nextSyllable: createGameSyllableSource(STANDARD_MIX_SYLLABLES),
  });
  handlers.attach(io);

  app.use(express.json({ limit: '16kb' }));

  // Express CORS middleware for all /api/* routes
  app.use('/api', (req, res, next) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    const forwardedHost =
      typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host']
        : undefined;
    const host = typeof req.headers.host === 'string' ? req.headers.host : undefined;
    const allowed = isOriginAllowed(origin, forwardedHost ?? host);

    if (allowed && origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }

    if (req.method === 'OPTIONS') {
      if (!allowed && origin) {
        res.status(403).end();
        return;
      }
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Max-Age', '86400');
      res.status(204).end();
      return;
    }

    if (origin && !allowed) {
      res.status(403).json({ error: 'forbidden_origin', message: 'Cross-origin request blocked.' });
      return;
    }

    next();
  });

  const practiceLimiter = createIpRateLimiter(120, 20);
  const usernameCheckLimiter = createIpRateLimiter(20, 1.5);
  const usernameClaimLimiter = createIpRateLimiter(8, 0.25);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/practice/syllable', practiceLimiter, (_req, res) => {
    res.json({ syllable: nextPracticeSyllable().toUpperCase() });
  });

  app.post('/api/practice/verify', practiceLimiter, (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawWord = typeof body.word === 'string' ? body.word.trim().toLowerCase() : '';
    const rawSyl = typeof body.syllable === 'string' ? body.syllable.trim().toLowerCase() : '';
    const isValid =
      /^[a-z]{3,24}$/.test(rawWord) &&
      /^[a-z]{2,4}$/.test(rawSyl) &&
      rawWord.includes(rawSyl) &&
      dictionary.has(rawWord);

    if (!isValid) {
      res.json({ valid: false });
      return;
    }

    res.json({
      valid: true,
      word: rawWord,
      nextSyllable: nextPracticeSyllable().toUpperCase(),
    });
  });

  app.get('/api/username/check', usernameCheckLimiter, (req, res) => {
    const rawName = typeof req.query.name === 'string' ? req.query.name : '';
    const clientToken = typeof req.query.token === 'string' ? req.query.token : undefined;
    const result = handlers.service.checkUsername(rawName, clientToken);
    res.json(result);
  });

  app.post('/api/username/claim', usernameClaimLimiter, (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawName = typeof body.name === 'string' ? body.name : '';
    const clientToken = typeof body.token === 'string' ? body.token : '';
    const previousName = typeof body.previousName === 'string' ? body.previousName : undefined;
    const result = handlers.service.claimUsername(rawName, clientToken, previousName);
    if (!result.available) {
      res.status(result.reason === 'taken' ? 409 : 400).json(result);
      return;
    }
    res.json(result);
  });

  if (isProduction) {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const shutdown = () => {
    handlers.disposeAllMatches();
    httpServer.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`[fuseword] listening on http://0.0.0.0:${port}`);
  });
}

start().catch((error) => {
  console.error('[fuseword] failed to start server:', error);
  process.exit(1);
});
