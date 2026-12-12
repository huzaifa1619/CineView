import { useCallback, useEffect, useRef, useState } from 'react';
import { useToasts } from '../components/Toasts';
import { useAuth } from '../hooks/useAuth';
import { getGuestPreference, PreferredCinemaContext, setGuestPreference, useGuestPreference } from '../hooks/usePreferredCinema';
import { apiRequest } from '../services/api';

const endpoint = '/auth/me/preferred-cinema';

export default function PreferredCinemaProvider({ children }) {
  const { notify } = useToasts();
  const { session, isCurrentSession } = useAuth();
  const guestId = useGuestPreference();
  const [account, setAccount] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const edit = useRef(null);
  // A later login by the same account is a new session, too.
  const current = account?.session === session ? account : null;

  useEffect(() => {
    setAccount((previous) => previous?.session === session ? previous : null);
    if (!session.user) return;
    const controller = new AbortController();
    apiRequest(endpoint, { signal: controller.signal }).then((data) => {
      if (controller.signal.aborted || !isCurrentSession(session)) return;
      if (data.accountId !== session.user.id) throw new Error('Session changed');
      setAccount({ session, id: data.cinemaId, binding: data.sessionBinding });
    }).catch(() => {
      if (!controller.signal.aborted && isCurrentSession(session)) {
        setAccount({ session, error: 'Could not load your preferred cinema.' });
      }
    });
    return () => {
      controller.abort();
      if (edit.current?.session === session) edit.current.controller.abort();
    };
  }, [session, isCurrentSession, attempt]);

  function retry() {
    setAccount(null);
    setAttempt((value) => value + 1);
  }

  async function setPreferredId(id) {
    if (session.loading || !isCurrentSession(session)) return;
    if (!session.user) {
      setGuestPreference(id);
      notify(id === null ? 'Preferred cinema removed.' : 'Preferred cinema saved.');
      return true;
    }
    if (!current?.binding || edit.current?.session === session) return;
    const controller = new AbortController();
    edit.current = { session, controller };
    setAccount({ ...current, saving: true, error: null });
    try {
      const data = await apiRequest(endpoint, {
        method: id === null ? 'DELETE' : 'PUT',
        headers: { 'X-Preference-Session': current.binding },
        body: id === null ? undefined : JSON.stringify({ cinemaId: id }),
        signal: controller.signal,
      });
      if (controller.signal.aborted || !isCurrentSession(session)) return;
      if (data.accountId !== session.user.id || current.binding !== data.sessionBinding) throw new Error('Session changed');
      setAccount({ session, id: data.cinemaId, binding: data.sessionBinding });
      notify(id === null ? 'Preferred cinema removed.' : 'Preferred cinema saved.');
      return true;
    } catch (error) {
      if (controller.signal.aborted || !isCurrentSession(session)) return;
      setAccount(error.status === 401 || error.status === 409
        ? { session, error: 'Your session changed. Reload before updating your preferred cinema.' }
        : current);
      notify(`Could not update your preferred cinema. ${error.message}`, { tone: 'error', duration: 6000 });
    } finally {
      if (edit.current?.controller === controller) edit.current = null;
    }
  }

  const discardUnavailableGuestPreference = useCallback((isUnavailable) => {
    if (session.loading || session.user || !isCurrentSession(session)) return;
    const saved = getGuestPreference();
    if (saved !== null && isUnavailable(saved)) setGuestPreference(null);
  }, [session, isCurrentSession]);

  return <PreferredCinemaContext.Provider value={{
    preferredId: session.user ? current?.id ?? null : session.loading ? null : guestId,
    disabled: session.loading || Boolean(session.user && (!current?.binding || current.saving)),
    error: current?.error,
    retry: current?.error && !current.binding ? retry : null,
    setPreferredId,
    discardUnavailableGuestPreference,
  }}>{children}</PreferredCinemaContext.Provider>;
}
