import { copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const out = new URL('../../dist-api/', import.meta.url);
for (const name of ['madonna-status', 'sella-status', 'resort-status', 'app-config']) {
  await build({
    configFile: false,
    envDir: false,
    publicDir: false,
    build: {
      target: 'node22',
      outDir: fileURLToPath(new URL(`${name}/`, out)),
      lib: {
        entry: fileURLToPath(new URL(`${name}/index.ts`, import.meta.url)),
        formats: ['cjs'],
        fileName: () => 'index.cjs',
      },
    },
  });
  await copyFile(new URL(`${name}/function.json`, import.meta.url), new URL(`${name}/function.json`, out));
}
await copyFile(new URL('host.json', import.meta.url), new URL('host.json', out));
