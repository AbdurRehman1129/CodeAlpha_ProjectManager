// One place for talking to the Express API.
// In dev, /api is proxied to :5000 by vite.config.js. In production Express serves both.
import { API_URL } from './config.js';

const BASE = API_URL + '/api';

export const tokenStore = {
  get() { try { return localStorage.getItem('tf_token'); } catch { return null; } },
  set(t) { try { localStorage.setItem('tf_token', t); } catch { /* storage blocked */ } },
  clear() { try { localStorage.removeItem('tf_token'); localStorage.removeItem('tf_user'); } catch { /* ignore */ } },
};

export const userCache = {
  get() { try { return JSON.parse(localStorage.getItem('tf_user') || 'null'); } catch { return null; } },
  set(u) { try { localStorage.setItem('tf_user', JSON.stringify(u)); } catch { /* ignore */ } },
};

// The live socket's id. Sent with every request so the server does not echo our own changes back to us.
export const live = { socketId: null };

// api('/projects')                              GET
// api('/projects', { method: 'POST', body })    JSON body
// Throws an Error with .message (from the server) and .status.
export async function api(path, { method = 'GET', body } = {}) {
  const headers = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (live.socketId) headers['X-Socket-Id'] = live.socketId;

  let res;
  try {
    res = await fetch(BASE + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    const e = new Error('Cannot reach the server. Check your connection.');
    e.status = 0;
    throw e;
  }

  let data = null;
  try { data = await res.json(); } catch { /* empty or non-JSON body */ }

  if (!res.ok) {
    // An expired token anywhere except the login/register forms logs the user out
    if (res.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/register')) {
      tokenStore.clear();
      window.dispatchEvent(new Event('auth:logout'));
    }
    const e = new Error((data && data.message) || `Request failed (${res.status})`);
    e.status = res.status;
    throw e;
  }
  return data;
}
