import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState } from 'react';
import { Link, useBeforeUnload, useBlocker, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import AdminLayout from './AdminLayout';
import { AdminButton, AdminConfirm } from './AdminUi';
import { useAdminToasts } from './AdminToasts';

const DraftContext = createContext(null);

export function useAdminLeaveGuard(dirty, saving = false) {
  const leaving = useRef(false);
  const register = useContext(DraftContext);
  const navigate = useNavigate();
  const { notify } = useAdminToasts();
  const block = useCallback(() => !leaving.current && (dirty || saving), [dirty, saving]);
  const blocker = useBlocker(block);
  useBeforeUnload(useCallback((event) => {
    if (!block()) return;
    event.preventDefault();
    event.returnValue = '';
  }, [block]));
  useLayoutEffect(() => {
    register?.({ dirty, saving });
    return () => register?.(null);
  }, [dirty, saving, register]);

  function finish(to, notice, options) {
    leaving.current = true;
    if (blocker.state === 'blocked') blocker.reset();
    navigate(to, { replace: true });
    if (notice) notify(notice, options);
  }

  const dialog = blocker.state === 'blocked' && <AdminConfirm title={saving ? 'Save in progress' : 'Discard unsaved changes?'}
    busy={saving} onCancel={() => blocker.reset()} onConfirm={() => blocker.proceed()}>
    {saving ? 'Wait for this save to complete.' : 'Your changes will be lost if you leave this page.'}
  </AdminConfirm>;
  return { finish, dialog };
}

export function AdminOperationHeading({ title, description, icon: Icon }) {
  return <div className="flex min-w-0 items-center gap-3">
    {Icon && <span className="admin-operation-icon hidden shrink-0 sm:grid"><Icon size={24} aria-hidden="true" /></span>}
    <div className="min-w-0">
      <h1 className="break-words text-xl font-bold tracking-tight sm:text-3xl">{title}</h1>
      <p className="mt-1 text-xs text-zinc-300 sm:text-sm">{description}</p>
    </div>
  </div>;
}

export function AdminBreadcrumb({ title, parent }) {
  return <nav aria-label="Breadcrumb" className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-zinc-300">
    <Link to="/admin/dashboard" className="hover:text-white">Dashboard</Link><ChevronRight size={14} aria-hidden="true" />
    <Link to={parent.to} state={parent.state} className="hover:text-white">{parent.label}</Link><ChevronRight size={14} aria-hidden="true" />
    <span aria-current="page" className="font-medium text-red-200">{title}</span>
  </nav>;
}

export function AdminEditor({ title, description, icon, parent, children }) {
  const [draft, setDraft] = useState(null);
  return <AdminLayout heading={<AdminOperationHeading title={title} description={description} icon={icon} />} pageTitle={title} draft={draft}>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
      <AdminBreadcrumb title={title} parent={parent} />
      <AdminButton to={parent.to} icon={ArrowLeft}>Back</AdminButton>
    </div>
    <DraftContext.Provider value={setDraft}>{children}</DraftContext.Provider>
  </AdminLayout>;
}

export function AdminEditPanel({ title, icon: Icon, children, className = '' }) {
  return <section className={`admin-edit-panel min-w-0 ${className}`}>
    <h2 className="admin-edit-panel-heading"><Icon size={20} aria-hidden="true" />{title}</h2>
    <div className="admin-edit-panel-body">{children}</div>
  </section>;
}
