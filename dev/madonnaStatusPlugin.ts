import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { MADONNA_PILOT_PATH } from '../src/dev/madonnaStatus.ts';
import { localRequest } from './localStatusMiddleware.ts';
import { fetchMadonnaStatus, OperatorBackoff } from '../server/madonnaUpstream.ts';

const REFRESH_INTERVAL_MS = 60_000;

interface Options {
  fetcher?: typeof fetch;
  now?: () => number;
  logError?: (message: string) => void;
}

export function createMadonnaMiddleware({
  fetcher = fetch, now = Date.now, logError = console.error,
}: Options = {}) {
  let retryAt = -Infinity;
  let inFlight = false;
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
    const started = now();
    const remaining = retryAt - started;
    if (inFlight || remaining > 0) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil(remaining / 1000))));
      reply(429, { error: 'rateLimited' });
      return;
    }
    retryAt = started + REFRESH_INTERVAL_MS;
    inFlight = true;
    try {
      const preview = await fetchMadonnaStatus(fetcher, now);
      if (!res.destroyed) reply(200, preview);
    } catch (error) {
      if (error instanceof OperatorBackoff && error.retryAt !== null) retryAt = Math.max(retryAt, error.retryAt);
      logError(`[Madonna status preview] ${error instanceof Error ? error.message : String(error)}`);
      if (!res.destroyed) reply(502, { error: 'upstream' });
    } finally {
      inFlight = false;
    }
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
