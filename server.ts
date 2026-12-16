import { createServer as createHttpServer } from 'node:http';
import path from 'node:path';
import express from 'express';
import { Server } from 'socket.io';
import { createGameSyllableSource, loadEnglishDictionary } from './apps/server/src/dictionary.js';
import { createLobbyHandlers } from './apps/server/src/handlers.js';

const port = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function start(): Promise<void> {
  const app = express();
  const httpServer = createHttpServer(app);

  const io = new Server(httpServer, {
    transports: ['websocket', 'polling'],
    cors: { origin: true },
  });

  const dictionary = loadEnglishDictionary();
  const nextPracticeSyllable = createGameSyllableSource();
  console.log(`[fuseword] loaded dictionary with ${dictionary.size.toLocaleString('en-US')} words`);

  const handlers = createLobbyHandlers({
    dictionary,
    nextSyllable: createGameSyllableSource(),
  });
  handlers.attach(io);

  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/practice/syllable', (_req, res) => {
    res.json({ syllable: nextPracticeSyllable().toUpperCase() });
  });

  app.post('/api/practice/verify', (req, res) => {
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

  app.get('/api/username/check', (req, res) => {
    const rawName = typeof req.query.name === 'string' ? req.query.name : '';
    const clientToken = typeof req.query.token === 'string' ? req.query.token : undefined;
    const result = handlers.service.checkUsername(rawName, clientToken);
    res.json(result);
  });

  app.post('/api/username/claim', (req, res) => {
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
