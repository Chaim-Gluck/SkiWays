import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import {
  CERVINIA_PILOT_PATH, CERVINIA_SOURCE_URL, CERVINIA_TIMETABLE_URL, PILOT_REFRESH_INTERVAL_MS,
  applyCerviniaTimetable, parseCerviniaReport,
} from '../src/dev/cerviniaStatus.ts';
import { localRequest } from './localStatusMiddleware.ts';
import { boundedText } from '../server/boundedText.ts';

const MAX_BYTES = 512 * 1024;

async function boundedJson(response: Response): Promise<unknown> {
  return JSON.parse(await boundedText(response, 'application/json', MAX_BYTES));
}

interface Options {
  fetcher?: typeof fetch;
  now?: () => number;
  logError?: (message: string) => void;
}

export function createCerviniaMiddleware({
  fetcher = fetch, now = Date.now, logError = console.error,
}: Options = {}) {
  let lastAttempt: number | null = null;
  return async (req: IncomingMessage, res: ServerResponse, next: () => void): Promise<void> => {
    if (req.url?.split('?')[0] !== CERVINIA_PILOT_PATH) { next(); return; }
    const reply = (status: number, body: unknown) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(JSON.stringify(body));
    };
    if (!localRequest(req)) { reply(403, { error: 'localOnly' }); return; }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      reply(405, { error: 'method' });
      return;
    }
    if (req.url !== CERVINIA_PILOT_PATH || req.headers['transfer-encoding']
        || (req.headers['content-length'] && req.headers['content-length'] !== '0')) {
      reply(400, { error: 'request' });
      return;
    }
    const started = now();
    if (lastAttempt !== null && started - lastAttempt < PILOT_REFRESH_INTERVAL_MS) {
      res.setHeader('Retry-After', String(Math.ceil((PILOT_REFRESH_INTERVAL_MS - (started - lastAttempt)) / 1000)));
      reply(429, { error: 'rateLimited' });
      return;
    }
    lastAttempt = started;
    try {
      const upstream = await fetcher(CERVINIA_SOURCE_URL, {
        headers: { Accept: 'application/json' }, redirect: 'error',
        signal: AbortSignal.timeout(12_000),
      });
      if (!upstream.ok) throw new Error(`Upstream returned HTTP ${upstream.status}`);
      const raw = await boundedJson(upstream);
      let preview = parseCerviniaReport(raw, new Date(now()).toISOString());
      try {
        const timetable = await fetcher(CERVINIA_TIMETABLE_URL, {
          headers: { Accept: 'application/json' }, redirect: 'error',
          signal: AbortSignal.timeout(12_000),
        });
        if (!timetable.ok) throw new Error(`Timetable returned HTTP ${timetable.status}`);
        const hours = await boundedJson(timetable);
        preview = applyCerviniaTimetable(preview, hours, new Date(now()).toISOString());
      } catch (error) {
        logError(`[Cervinia timetable] ${error instanceof Error ? error.message : String(error)}`);
        // Statuses remain useful, but unavailable hours are explicit in the response and UI.
      }
      if (!res.destroyed) reply(200, preview);
    } catch (error) {
      logError(`[Cervinia status pilot] ${error instanceof Error ? error.message : String(error)}`);
      if (!res.destroyed) reply(502, { error: 'upstream' });
    }
  };
}

export function cerviniaStatusPlugin(): Plugin {
  return {
    name: 'local-cervinia-status-pilot',
    apply: (_config, env) => env.command === 'serve' && !env.isPreview,
    configureServer(server) {
      server.middlewares.use(createCerviniaMiddleware({
        logError: message => server.config.logger.error(message),
      }));
    },
  };
}
