import type { Plugin } from 'vite';
import { createListedStatusHandler } from '../server/listedStatusHandler.ts';
import { LISTED_PILOT_PATH } from '../src/dev/listedStatus.ts';
import { localRequest } from './localStatusMiddleware.ts';

export function listedStatusPlugin(): Plugin {
  return {
    name: 'local-listed-status',
    apply: (_config, env) => env.command === 'serve' && !env.isPreview,
    configureServer(server) {
      const status = createListedStatusHandler();
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith(LISTED_PILOT_PATH)) { next(); return; }
        const reply = (code: number, error: string) => {
          res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ error }));
        };
        if (!localRequest(req)) return reply(403, 'localOnly');
        if (req.method !== 'POST') {
          res.setHeader('Allow', 'POST');
          return reply(405, 'method');
        }
        if (req.headers['transfer-encoding'] || (req.headers['content-length'] && req.headers['content-length'] !== '0')) {
          return reply(400, 'request');
        }
        const result = await status(req.url.slice(LISTED_PILOT_PATH.length), 'GET', message => server.config.logger.error(message));
        if (res.destroyed) return;
        res.writeHead(result.status, result.headers);
        res.end(result.body);
      });
    },
  };
}
