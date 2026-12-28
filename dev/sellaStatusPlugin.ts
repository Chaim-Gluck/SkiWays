import type { Plugin } from 'vite';
import { SELLA_PILOT_PATH } from '../src/dev/sellaStatus.ts';
import { createSellaStatusHandler } from '../server/sellaStatusHandler.ts';
import { localRequest } from './localStatusMiddleware.ts';

export function sellaStatusPlugin(): Plugin {
  return {
    name: 'local-sella-status',
    apply: (_config, env) => env.command === 'serve' && !env.isPreview,
    configureServer(server) {
      const status = createSellaStatusHandler();
      server.middlewares.use(async (req, res, next) => {
        if (req.url?.split('?')[0] !== SELLA_PILOT_PATH) { next(); return; }
        const reply = (code: number, error: string) => {
          res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ error }));
        };
        if (!localRequest(req)) return reply(403, 'localOnly');
        if (req.method !== 'POST') {
          res.setHeader('Allow', 'POST');
          return reply(405, 'method');
        }
        if (req.url !== SELLA_PILOT_PATH || req.headers['transfer-encoding']
            || (req.headers['content-length'] && req.headers['content-length'] !== '0')) return reply(400, 'request');
        const result = await status('GET', message => server.config.logger.error(message));
        if (res.destroyed) return;
        res.writeHead(result.status, result.headers);
        res.end(result.body);
      });
    },
  };
}
