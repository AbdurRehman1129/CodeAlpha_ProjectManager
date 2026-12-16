import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, tokenStore, userCache } from '../api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(tokenStore.get()));

  // On page load: if there is a saved token, ask the server who it belongs to.
  useEffect(() => {
    if (!tokenStore.get()) return;
    let cancelled = false;
    api('/auth/me')
      .then((r) => { if (!cancelled) { setUser(r.user); userCache.set(r.user); } })
      .catch((err) => {
        if (cancelled) return;
        // Server unreachable (not a 401): keep the session and fall back to the cached user
        if (err.status !== 401) setUser(userCache.get());
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  // api() fires this when the token is rejected (expired or invalid)
  useEffect(() => {
    const onLogout = () => setUser(null);
    window.addEventListener('auth:logout', onLogout);
    return () => window.removeEventListener('auth:logout', onLogout);
  }, []);

  const finish = useCallback((data) => {
    tokenStore.set(data.token);
    userCache.set(data.user);
    setUser(data.user);
  }, []);

  const login = useCallback(async (email, password) => {
    finish(await api('/auth/login', { method: 'POST', body: { email, password } }));
  }, [finish]);

  const register = useCallback(async (name, email, password) => {
    finish(await api('/auth/register', { method: 'POST', body: { name, email, password } }));
  }, [finish]);

  // Used by the profile page after the name / email was saved
  const updateUser = useCallback((u) => {
    userCache.set(u);
    setUser(u);
  }, []);

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, loading, login, register, logout, updateUser }), [user, loading, login, register, logout, updateUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
