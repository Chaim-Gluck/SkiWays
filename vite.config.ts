import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { cerviniaStatusPlugin } from './dev/cerviniaStatusPlugin.ts'
import { madonnaStatusPlugin } from './dev/madonnaStatusPlugin.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), cerviniaStatusPlugin(), madonnaStatusPlugin()],
})
