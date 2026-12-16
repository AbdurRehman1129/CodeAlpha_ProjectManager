import fs from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Your Render link lives in ONE place: client/vercel.json (the "/api/:path*" rewrite).
// Vercel uses it to forward API calls. We also read it here at build time, because
// WebSockets (live updates) cannot go through a Vercel rewrite and must connect to Render directly.
function renderOrigin() {
  try {
    const cfg = JSON.parse(fs.readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'));
    const rule = (cfg.rewrites || []).find((r) => r.source.startsWith('/api/'));
    if (!rule || /YOUR-BACKEND/i.test(rule.destination)) return '';
    return new URL(rule.destination).origin;
  } catch {
    return '';
  }
}

// In development the React app runs on :5173 and forwards API calls to the Express server on :5000.
export default defineConfig({
  plugins: [react()],
  define: { __RENDER_ORIGIN__: JSON.stringify(renderOrigin()) },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:5000',
      '/socket.io': { target: 'http://localhost:5000', ws: true },
    },
  },
});
