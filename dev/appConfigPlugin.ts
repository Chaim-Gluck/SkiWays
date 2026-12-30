import type { Plugin } from 'vite';
import { appConfig } from '../server/appConfigHandler.ts';
import { APP_CONFIG_PATH } from '../src/state/appConfig.ts';

export function appConfigPlugin(): Plugin {
  return {
    name: 'local-app-config',
    apply: (_config, env) => env.command === 'serve' && !env.isPreview,
    configureServer(server) {
      server.middlewares.use(APP_CONFIG_PATH, (req, res) => {
        const { status, headers, body } = appConfig(req.method ?? '');
        res.writeHead(status, headers);
        res.end(body);
      });
    },
  };
}
