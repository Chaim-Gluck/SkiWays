import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { cerviniaStatusPlugin } from './dev/cerviniaStatusPlugin.ts'
import { madonnaStatusPlugin } from './dev/madonnaStatusPlugin.ts'
import { sellaStatusPlugin } from './dev/sellaStatusPlugin.ts'
import { listedStatusPlugin } from './dev/listedStatusPlugin.ts'
import { appConfigPlugin } from './dev/appConfigPlugin.ts'

// https://vite.dev/config/
export default defineConfig({
  // Rebuilding the API while the dev server watches its output crashes the server on Windows.
  server: { watch: { ignored: ['**/dist-api/**'] } },
  plugins: [react(), cerviniaStatusPlugin(), madonnaStatusPlugin(), sellaStatusPlugin(), listedStatusPlugin(), appConfigPlugin()],
})
