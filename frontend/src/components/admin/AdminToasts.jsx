import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CircleAlert, CircleCheck, TriangleAlert, X } from 'lucide-react';

const ToastContext = createContext(null);
const icons = { success: CircleCheck, error: CircleAlert, warning: TriangleAlert };
const successDuration = 4000;

export function useAdminToasts() {
  return useContext(ToastContext);
}

function Toast({ toast, onDismiss, onRemove }) {
  const { id, tone, message, expires, closing, action } = toast;
  const Icon = icons[tone];
  const [progressOffset] = useState(() => expires ? Math.min(0, expires - Date.now() - successDuration) : 0);

  useEffect(() => {
    if (closing) {
      const timer = window.setTimeout(() => onRemove(id), 180);
      return () => window.clearTimeout(timer);
    }
    if (expires) {
      const timer = window.setTimeout(() => onDismiss(id), Math.max(0, expires - Date.now()));
      return () => window.clearTimeout(timer);
    }
  }, [id, closing, expires, onDismiss, onRemove]);

  return <li className="admin-toast" data-tone={tone} data-closing={closing || undefined}>
    <Icon size={19} aria-hidden="true" />
    <div className="min-w-0 flex-1">
      <p role={tone === 'error' ? 'alert' : 'status'}>{message}</p>
      {action && <button type="button" className="admin-toast-retry" onClick={() => { onDismiss(id); action(); }}>Retry</button>}
    </div>
    <button type="button" className="admin-toast-close" aria-label="Dismiss notification" onClick={() => onDismiss(id)}>
      <X size={16} aria-hidden="true" />
    </button>
    {expires && <span aria-hidden="true" className="admin-toast-progress"
      style={{ animationDelay: `${progressOffset}ms` }} />}
  </li>;
}

export default function AdminToasts({ children }) {
  const counter = useRef(0);
  const [toasts, setToasts] = useState([]);
  const [dialogs, setDialogs] = useState([]);
  const notify = useCallback((message, { tone = 'success', action, key } = {}) => {
    const id = ++counter.current;
    const expires = tone === 'success' ? Date.now() + successDuration : null;
    setToasts((current) => [...current.filter((item) => key === undefined || item.key !== key), { id, message, tone, expires, action, key }]);
  }, []);
  const clear = useCallback((key) => {
    setToasts((current) => current.filter((item) => item.key !== key));
  }, []);
  const dismiss = useCallback((id) => setToasts((current) => current.map((item) => item.id === id ? { ...item, closing: true } : item)), []);
  const remove = useCallback((id) => setToasts((current) => current.filter((item) => item.id !== id)), []);
  const registerDialog = useCallback((element) => {
    setDialogs((current) => [...current, element]);
    return () => setDialogs((current) => current.filter((dialog) => dialog !== element));
  }, []);
  const context = useMemo(() => ({ notify, clear, registerDialog }), [notify, clear, registerDialog]);
  const activeDialog = dialogs.at(-1);
  const viewport = toasts.length > 0 && <aside className="admin-toast-viewport" aria-label="Admin notifications">
    <ul>{toasts.map((toast) => <Toast key={toast.id} toast={toast} onDismiss={dismiss} onRemove={remove} />)}</ul>
  </aside>;

  return <ToastContext.Provider value={context}>
    {children}
    {activeDialog ? createPortal(viewport, activeDialog) : viewport}
  </ToastContext.Provider>;
}
