import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { locationPath } from '../utils/customerNavigation';

const storageKey = 'cv:public-scroll';
const publicPath = /^\/(?:movies(?:\/\d+)?|cinemas\/\d+)?\/?$/;
const scrollTo = (top) => window.scrollTo({ top, left: 0, behavior: 'instant' });

function loadPositions() {
  try { return new Map(JSON.parse(sessionStorage.getItem(storageKey) || '[]')); }
  catch { return new Map(); }
}

function persist(positions) {
  try { sessionStorage.setItem(storageKey, JSON.stringify([...positions].slice(-40))); }
  catch { /* Scroll restoration remains available for this document. */ }
}

export default function ScrollToTop() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const { user, loading } = useAuth();
  const owner = user?.id ?? null;
  const savedOwner = useRef(null);
  const publicPositions = useRef(null);
  const privatePositions = useRef(new Map());
  const active = useRef(null);
  if (!publicPositions.current) publicPositions.current = loadPositions();

  useLayoutEffect(() => {
    const previousSetting = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    function record() {
      const entry = active.current;
      if (!entry || entry.restoring) return;
      entry.positions.delete(entry.key);
      entry.positions.set(entry.key, window.scrollY);
      if (entry.positions.size > 40) entry.positions.delete(entry.positions.keys().next().value);
    }
    const save = () => {
      record();
      persist(publicPositions.current);
    };
    window.addEventListener('scroll', record, { passive: true });
    window.addEventListener('pagehide', save);
    return () => {
      window.history.scrollRestoration = previousSetting;
      window.removeEventListener('scroll', record);
      window.removeEventListener('pagehide', save);
    };
  }, []);

  useLayoutEffect(() => {
    if (loading) return;
    if (savedOwner.current !== owner) {
      savedOwner.current = owner;
      privatePositions.current.clear();
    }
  }, [loading, owner]);

  useLayoutEffect(() => {
    const { pathname, hash } = location;
    const positions = publicPath.test(pathname) ? publicPositions.current : privatePositions.current;
    const entry = { pathname, positions, key: location.key + ':' + locationPath(location), restoring: false };
    const previous = active.current;
    active.current = entry;
    if (previous) persist(publicPositions.current);
    const target = navigationType === 'POP' ? positions.get(entry.key) : undefined;
    const newPage = !previous || previous.pathname !== pathname || previous.key === entry.key;
    const anchor = hash === '#book-tickets' ? 'book-tickets' : null;
    if (target == null && (!newPage || !anchor)) {
      if (newPage) scrollTo(0);
      return;
    }

    entry.restoring = true;
    const resize = new ResizeObserver(restore);
    const stop = () => {
      entry.restoring = false;
      resize.disconnect();
      clearTimeout(deadline);
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchstart', stop);
    };
    const deadline = window.setTimeout(stop, 5000);
    function restore() {
      if (target != null) {
        const max = document.scrollingElement.scrollHeight - window.innerHeight;
        if (max < target) return;
        scrollTo(target);
      } else {
        const section = anchor && document.getElementById(anchor);
        if (!section) return;
        section.scrollIntoView();
      }
      stop();
    }
    resize.observe(document.body);
    window.addEventListener('wheel', stop, { passive: true });
    window.addEventListener('touchstart', stop, { passive: true });
    restore();
    return stop;
  }, [location, navigationType]);

  return null;
}
