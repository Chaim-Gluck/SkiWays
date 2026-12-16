import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  build: {
    target: 'es2015',
    outDir: 'android/app/src/main/assets/generated-navigation',
    emptyOutDir: true,
    minify: false,
    lib: {
      entry: 'src/native/lockedEngine.ts',
      name: 'SkiWaysLockedNavigation',
      formats: ['iife'],
      fileName: () => 'engine.js',
    },
  },
});
