import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { live, tokenStore } from '../api.js';
import { SOCKET_URL } from '../config.js';
import { useAuth } from './AuthContext.jsx';

const SocketContext = createContext({ socket: null, connected: false });

// One socket for the whole app while somebody is logged in.
// In dev, vite proxies /socket.io to :5000. In production Express serves the app, so same origin.
const URL = SOCKET_URL;

export function SocketProvider({ children }) {
  const { user } = useAuth();
  const userId = user ? user.id : null;
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!userId) return undefined;

    const s = io(URL, {
      // a function, so a reconnect always sends the newest token
      auth: (cb) => cb({ token: tokenStore.get() }),
      reconnectionDelayMax: 5000,
    });

    s.on('connect', () => { live.socketId = s.id; setConnected(true); });
    s.on('disconnect', () => { live.socketId = null; setConnected(false); });
    s.on('connect_error', (err) => {
      // The server refused our token: same as an expired session
      if (err && err.message === 'unauthorized') {
        tokenStore.clear();
        window.dispatchEvent(new Event('auth:logout'));
      }
    });

    setSocket(s);
    return () => {
      s.removeAllListeners();
      s.disconnect();
      live.socketId = null;
      setSocket(null);
      setConnected(false);
    };
  }, [userId]);

  const value = useMemo(() => ({ socket, connected }), [socket, connected]);
  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  return useContext(SocketContext);
}

// useSocketEvents({ 'task:created': (payload) => {...}, 'task:deleted': (payload) => {...} })
// Subscribes while the component is mounted. The handlers may change on every render without resubscribing.
export function useSocketEvents(handlers) {
  const { socket } = useSocket();
  const ref = useRef(handlers);
  ref.current = handlers;
  const names = Object.keys(handlers).join('|');

  useEffect(() => {
    if (!socket) return undefined;
    const subs = names.split('|').filter(Boolean).map((name) => {
      const fn = (...args) => ref.current[name] && ref.current[name](...args);
      socket.on(name, fn);
      return [name, fn];
    });
    return () => subs.forEach(([name, fn]) => socket.off(name, fn));
  }, [socket, names]);
}
