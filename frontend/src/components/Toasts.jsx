import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Info, TriangleAlert, X } from 'lucide-react';
import '../styles/toasts.css';

const ToastContext = createContext(null);
const icons = { success: Check, error: X, warning: TriangleAlert, info: Info };
const durations = { success: 4000, info: 4000, warning: 6500, error: 8000 };

export function useToasts() {
  return useContext(ToastContext);
}

function Toast({ toast, placement, onDismiss, onRemove }) {
  const { id, tone, message, duration, closing, action } = toast;
  const Icon = icons[tone];
  const element = useRef(null);
  const remaining = useRef(duration);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;

  useEffect(() => {
    setHovered(false);
    setFocused(false);
  }, [placement]);

  useEffect(() => {
    if (duration == null || closing) return;

    // The capsule body lets clicks through to the page. Detect hover without taking those clicks.
    function trackHover(event) {
      if (event.pointerType === 'touch' || !element.current) return;
      const { left, right, top, bottom } = element.current.getBoundingClientRect();
      setHovered(event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom);
    }
    function leaveWindow(event) {
      if (event.relatedTarget === null) setHovered(false);
    }
    document.addEventListener('pointermove', trackHover, true);
    document.addEventListener('pointerout', leaveWindow, true);
    return () => {
      document.removeEventListener('pointermove', trackHover, true);
      document.removeEventListener('pointerout', leaveWindow, true);
    };
  }, [duration, closing]);

  useEffect(() => {
    if (closing) {
      const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180;
      const timer = window.setTimeout(() => onRemove(id), delay);
      return () => window.clearTimeout(timer);
    }
    if (duration == null || paused) return;
    const started = performance.now();
    const timer = window.setTimeout(() => onDismiss(id), Math.max(0, remaining.current));
    return () => {
      window.clearTimeout(timer);
      remaining.current -= performance.now() - started;
    };
  }, [id, closing, duration, paused, onDismiss, onRemove]);

  return <li ref={element} className="capsule-toast" data-tone={tone} data-closing={closing || undefined}
    onFocus={() => setFocused(true)}
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
    <span className="capsule-toast-icon" aria-hidden="true"><Icon size={14} strokeWidth={2.5} /></span>
    <p className="capsule-toast-message" role={tone === 'error' ? 'alert' : 'status'} aria-atomic="true">{message}</p>
    {action && <button type="button" className="capsule-toast-retry" onClick={() => { onDismiss(id); action(); }}>Retry</button>}
    <button type="button" className="capsule-toast-close" aria-label="Dismiss notification" onClick={() => onDismiss(id)}>
      <X size={16} aria-hidden="true" />
    </button>
  </li>;
}

export default function Toasts({ children }) {
  const counter = useRef(0);
  const [toasts, setToasts] = useState([]);
  const [dialogs, setDialogs] = useState([]);
  const [host] = useState(() => document.createElement('div'));
  const activeDialog = dialogs.at(-1);

  // Move the same portal between the document and the modal top layer so timers survive the move.
  useLayoutEffect(() => {
    (activeDialog || document.body).append(host);
    return () => host.remove();
  }, [activeDialog, host]);

  const notify = useCallback((message, { tone = 'success', action, key,
    duration = action ? null : durations[tone] } = {}) => {
    const id = ++counter.current;
    setToasts((current) => {
      const same = (item) => key !== undefined ? item.key === key :
        item.key === undefined && item.message === message && item.tone === tone;
      if (!action && current.some((item) => !item.closing && same(item) && item.message === message &&
        item.tone === tone)) return current;
      return [...current.filter((item) => !same(item)), { id, message, tone, duration, action, key }];
    });
  }, []);
  const clear = useCallback((key) => {
    setToasts((current) => current.filter((item) => item.key !== key));
  }, []);
  const reset = useCallback(() => setToasts([]), []);
  const dismiss = useCallback((id) => setToasts((current) => current.map((item) => item.id === id ? { ...item, closing: true } : item)), []);
  const remove = useCallback((id) => setToasts((current) => current.filter((item) => item.id !== id)), []);
  const registerDialog = useCallback((element) => {
    setDialogs((current) => [...current, element]);
    return () => setDialogs((current) => current.filter((dialog) => dialog !== element));
  }, []);
  const context = useMemo(() => ({ notify, clear, reset, registerDialog }), [notify, clear, reset, registerDialog]);
  const viewport = toasts.length > 0 && <aside className="capsule-toast-viewport" aria-label="Notifications">
    <ul>{toasts.map((toast) => <Toast key={toast.id} toast={toast} placement={activeDialog} onDismiss={dismiss} onRemove={remove} />)}</ul>
  </aside>;

  return <ToastContext.Provider value={context}>
    {children}
    {createPortal(viewport, host)}
  </ToastContext.Provider>;
}
