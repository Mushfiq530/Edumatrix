import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Dev: `npm run dev` serves the app on :5173 and proxies /api to the Edumatrix backend (default :5000).
// Prod: `npm run build` writes web/dist, which backend/server.js serves on the same origin as /api.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: process.env.BACKEND_URL || 'http://localhost:5000', changeOrigin: true },
    },
  },
  build: { outDir: 'dist', emptyOutDir: true },
});
