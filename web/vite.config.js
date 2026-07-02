import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Agent X-Ray frontend build config.
// base './' so the Python backend can serve the built app from web/dist at '/'.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    port: 47628,
    strictPort: true,
    proxy: {
      // Dev-only: proxy the SSE stream to the Python backend.
      '/stream': {
        target: 'http://localhost:47627',
        changeOrigin: true,
      },
      '/api': {
        target: 'http://localhost:47627',
        changeOrigin: true,
      },
    },
  },
})
