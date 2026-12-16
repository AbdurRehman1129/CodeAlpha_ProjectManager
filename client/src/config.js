// How the browser reaches the backend.
//
// Production on Vercel (the normal setup):
//   - REST calls go to the same origin ("/api/..."), and client/vercel.json forwards them to Render.
//   - Live updates (Socket.io / WebSockets) cannot pass through a Vercel rewrite, so they connect to
//     Render directly. The Render address is read from client/vercel.json at build time.
// Development: vite proxies /api and /socket.io to localhost:5000.
//
// Optional override: set VITE_API_URL to send EVERYTHING (REST + sockets) straight to that address.

const override = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

// prefix for REST calls ('' = same origin)
export const API_URL = override;

// address of the Socket.io server (undefined = same origin)
export const SOCKET_URL = override || (import.meta.env.PROD && __RENDER_ORIGIN__) || undefined;
