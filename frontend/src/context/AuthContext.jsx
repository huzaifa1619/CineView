import { createContext, useState, useEffect, useCallback, useRef } from 'react';
import { fetchCurrentUser, logoutUser } from '../services/authService';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState({ user: null, loading: true });
  const currentSession = useRef(session);
  const authChannel = useRef(null);
  const isCurrentSession = useCallback((candidate) => currentSession.current === candidate, []);
  const changeSession = useCallback((user, loading = false) => {
    const next = { user, loading };
    currentSession.current = next;
    setSession(next);
  }, []);

  // Verify session on first load
  useEffect(() => {
    let cancelled = false;
    function verifySession() {
      changeSession(null, true);
      const pending = currentSession.current;
      const finish = (user) => {
        if (!cancelled && isCurrentSession(pending)) changeSession(user);
      };
      fetchCurrentUser().then((data) => finish(data.user)).catch(() => finish(null));
    }
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('cineview:auth') : null;
    authChannel.current = channel;
    if (channel) channel.onmessage = ({ data }) => {
      if (data === 'logout') changeSession(null);
      if (data === 'refresh') verifySession();
    };
    verifySession();
    return () => {
      cancelled = true;
      channel?.close();
      authChannel.current = null;
    };
  }, [changeSession, isCurrentSession]);

  const login = useCallback((user) => {
    changeSession(user);
    authChannel.current?.postMessage('refresh');
  }, [changeSession]);

  const logout = useCallback(async () => {
    changeSession(null);
    authChannel.current?.postMessage('logout');
    try {
      await logoutUser();
      authChannel.current?.postMessage('refresh');
    } catch {
      // The local session has already been cleared.
    }
  }, [changeSession]);

  return (
    <AuthContext.Provider value={{ ...session, session, isCurrentSession, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
