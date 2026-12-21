import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development (and `vite preview`) the API + WebSocket are proxied to the backend.
// In Docker, nginx does the same job - see nginx.conf.
const backend = process.env.BACKEND_URL || 'http://localhost:4000';
const proxy = {
  '/api': { target: backend, changeOrigin: true },
  '/ws': { target: backend.replace(/^http/, 'ws'), ws: true, changeOrigin: true },
};

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy },
  preview: { port: 4173, proxy },
});
