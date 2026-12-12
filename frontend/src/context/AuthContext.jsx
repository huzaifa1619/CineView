import { createContext, useState, useEffect, useCallback, useRef } from 'react';
import { fetchCurrentUser, logoutUser } from '../services/authService';
import { useToasts } from '../components/Toasts';
import { clearCheckoutAttempts } from '../utils/checkoutAttempt';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { notify, reset } = useToasts();
  const [session, setSession] = useState({ user: null, loading: true });
  const [profile, setProfile] = useState(null);
  const currentSession = useRef(session);
  const authChannel = useRef(null);
  const isCurrentSession = useCallback((candidate) => currentSession.current === candidate, []);
  const changeSession = useCallback((user, loading = false) => {
    const next = { user, loading };
    currentSession.current = next;
    setSession(next);
    setProfile(null);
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
      if (data === 'logout') {
        clearCheckoutAttempts();
        reset();
        changeSession(null);
      }
      if (data === 'refresh') {
        clearCheckoutAttempts();
        reset();
        verifySession();
      }
    };
    verifySession();
    return () => {
      cancelled = true;
      channel?.close();
      authChannel.current = null;
    };
  }, [changeSession, isCurrentSession, reset]);

  const login = useCallback((user) => {
    clearCheckoutAttempts();
    reset();
    changeSession(user);
    authChannel.current?.postMessage('refresh');
  }, [changeSession, reset]);

  const logout = useCallback(async () => {
    clearCheckoutAttempts();
    reset();
    changeSession(null);
    authChannel.current?.postMessage('logout');
    try {
      await logoutUser();
      authChannel.current?.postMessage('refresh');
      notify('Signed out.', { tone: 'info' });
    } catch {
      notify('Sign-out could not be confirmed. Try again when the connection is available.', { tone: 'warning' });
    }
  }, [changeSession, notify, reset]);

  const updateProfile = useCallback((user, expectedSession) => {
    if (!isCurrentSession(expectedSession) || user.id !== expectedSession.user?.id) return false;
    setProfile({ session: expectedSession, user });
    authChannel.current?.postMessage('refresh');
    return true;
  }, [isCurrentSession]);

  const endSession = useCallback((expectedSession) => {
    if (!isCurrentSession(expectedSession)) return;
    clearCheckoutAttempts();
    reset();
    changeSession(null);
    authChannel.current?.postMessage('logout');
  }, [changeSession, isCurrentSession, reset]);

  return (
    <AuthContext.Provider value={{ ...session, user: profile?.session === session ? profile.user : session.user, session, isCurrentSession, login, logout, updateProfile, endSession }}>
      {children}
    </AuthContext.Provider>
  );
}
