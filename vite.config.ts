import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { cerviniaStatusPlugin } from './dev/cerviniaStatusPlugin.ts'
import { madonnaStatusPlugin } from './dev/madonnaStatusPlugin.ts'
import { sellaStatusPlugin } from './dev/sellaStatusPlugin.ts'
import { listedStatusPlugin } from './dev/listedStatusPlugin.ts'
import { appConfigPlugin } from './dev/appConfigPlugin.ts'

/** The start file loads the app on demand; naming its parts in the page lets the browser fetch them all at once. */
const preloadApp: Plugin = {
  name: 'preload-app',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (_html, { bundle }) => Object.keys(bundle ?? {}).filter(file => /^assets\/(map|mountApp)-[^/]*\.(js|css)$/.test(file)).map(file => ({
      tag: 'link', injectTo: 'head' as const,
      attrs: { ...(file.endsWith('.css') ? { rel: 'preload', as: 'style' } : { rel: 'modulepreload' }), crossorigin: true, href: `/${file}` },
    })),
  },
}

// https://vite.dev/config/
export default defineConfig({
  // The libraries rarely change. Kept apart, an update downloads only our own code (about 300 KB instead of 800).
  build: { rolldownOptions: { output: { codeSplitting: { groups: [
    { name: 'map', test: /node_modules[\\/](maplibre-gl|@maplibre|@mapbox)/, priority: 2 },
    { name: 'vendor', test: /node_modules/, priority: 1 },
  ] } } } },
  // Rebuilding the API while the dev server watches its output crashes the server on Windows.
  server: { watch: { ignored: ['**/dist-api/**'] } },
  plugins: [react(), preloadApp, cerviniaStatusPlugin(), madonnaStatusPlugin(), sellaStatusPlugin(), listedStatusPlugin(), appConfigPlugin()],
})
