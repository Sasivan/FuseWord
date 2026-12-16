import { createServer, type Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { createLobbyHandlers, type LobbyHandlers } from './handlers.js';
import { createSyllableSource, TEST_DICTIONARY } from './dictionary.js';
import type { MatchServiceOptions } from './matches.js';

export type ServerAppOptions = {
  match?: Partial<MatchServiceOptions> & {
    idleSweepIntervalMs?: number;
    idleRoomTtlMs?: number;
    countdownMs?: number;
  };
  corsOrigin?: string[] | boolean;
};

export function createServerApp(options: ServerAppOptions = {}): {
  httpServer: HttpServer;
  io: Server;
  handlers: LobbyHandlers;
} {
  const httpServer = createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok' }));
      return;
    }

    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'not found' }));
  });

  const io = new Server(httpServer, {
    transports: ['websocket', 'polling'],
    cors: { origin: options.corsOrigin ?? true },
  });

  const handlers = createLobbyHandlers({
    dictionary: options.match?.dictionary ?? TEST_DICTIONARY,
    nextSyllable: options.match?.nextSyllable ?? createSyllableSource(),
    fuseMs: options.match?.fuseMs,
    random: options.match?.random,
    scheduleTimer: options.match?.scheduleTimer,
    cancelTimer: options.match?.cancelTimer,
    disconnectAllowanceMs: options.match?.disconnectAllowanceMs,
    botDelayMs: options.match?.botDelayMs,
    idleSweepIntervalMs: options.match?.idleSweepIntervalMs,
    idleRoomTtlMs: options.match?.idleRoomTtlMs,
    countdownMs: options.match?.countdownMs,
  });
  handlers.attach(io);

  const close = httpServer.close.bind(httpServer);
  httpServer.close = ((callback?: (err?: Error) => void) => {
    handlers.disposeAllMatches();
    return close(callback) as typeof httpServer;
  }) as typeof httpServer.close;

  return { httpServer, io, handlers };
}
