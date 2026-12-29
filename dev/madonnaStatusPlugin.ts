import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { MADONNA_PILOT_PATH } from '../src/dev/madonnaStatus.ts';
import { localRequest } from './localStatusMiddleware.ts';
import { createMadonnaStatusHandler } from '../server/madonnaStatusHandler.ts';
import { fetchMadonnaStatus } from '../server/madonnaUpstream.ts';

interface Options {
  fetcher?: typeof fetch;
  now?: () => number;
  logError?: (message: string) => void;
}

export function createMadonnaMiddleware({
  fetcher = fetch, now = Date.now, logError = console.error,
}: Options = {}) {
  const status = createMadonnaStatusHandler({ load: () => fetchMadonnaStatus(fetcher, now), now });
  return async (req: IncomingMessage, res: ServerResponse, next: () => void): Promise<void> => {
    if (req.url?.split('?')[0] !== MADONNA_PILOT_PATH) { next(); return; }
    const reply = (status: number, body: unknown) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      });
      res.end(JSON.stringify(body));
    };
    if (!localRequest(req)) { reply(403, { error: 'localOnly' }); return; }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      reply(405, { error: 'method' });
      return;
    }
    if (req.url !== MADONNA_PILOT_PATH || req.headers['transfer-encoding']
        || (req.headers['content-length'] && req.headers['content-length'] !== '0')) {
      reply(400, { error: 'request' });
      return;
    }
    const result = await status('GET', logError);
    if (res.destroyed) return;
    res.writeHead(result.status, result.headers);
    res.end(result.body);
  };
}

export function madonnaStatusPlugin(): Plugin {
  return {
    name: 'local-madonna-status-preview',
    apply: (_config, env) => env.command === 'serve' && !env.isPreview,
    configureServer(server) {
      server.middlewares.use(createMadonnaMiddleware({
        logError: message => server.config.logger.error(message),
      }));
    },
  };
}
