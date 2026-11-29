import { copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const out = new URL('../../dist-api/', import.meta.url);
await build({
  configFile: false,
  envDir: false,
  publicDir: false,
  build: {
    target: 'node22',
    outDir: fileURLToPath(new URL('madonna-status/', out)),
    lib: {
      entry: fileURLToPath(new URL('madonna-status/index.ts', import.meta.url)),
      formats: ['cjs'],
      fileName: () => 'index.cjs',
    },
  },
});
for (const path of ['host.json', 'madonna-status/function.json']) {
  await copyFile(new URL(path, import.meta.url), new URL(path, out));
}
