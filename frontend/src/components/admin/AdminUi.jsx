import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ImagePlus, Loader2, Save, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MiniSparkline } from './AdminCharts';
import { useScrollLock } from '../../hooks/useScrollLock';
import { useObjectUrl } from '../../hooks/useObjectUrl';
import { useAdminToasts } from './AdminToasts';

export function formatPkr(amount) {
  return `Rs. ${Number(amount || 0).toLocaleString('en-PK')}`;
}

export function formatDatePkt(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-PK', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Asia/Karachi',
  });
}

export function formatTimePkt(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-PK', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Karachi',
  });
}

const TONE_STYLES = {
  crimson: {
    bg: 'linear-gradient(135deg, rgba(229,9,20,0.16) 0%, rgba(18,18,22,0.92) 70%)',
    border: 'rgba(229,9,20,0.28)',
    iconBg: 'rgba(229,9,20,0.2)',
    iconColor: '#FF3B47',
    sparkColor: '#E50914',
  },
  green: {
    bg: 'linear-gradient(135deg, rgba(34,197,94,0.14) 0%, rgba(18,18,22,0.92) 70%)',
    border: 'rgba(34,197,94,0.25)',
    iconBg: 'rgba(34,197,94,0.18)',
    iconColor: '#4ADE80',
    sparkColor: '#22C55E',
  },
  amber: {
    bg: 'linear-gradient(135deg, rgba(245,158,11,0.14) 0%, rgba(18,18,22,0.92) 70%)',
    border: 'rgba(245,158,11,0.25)',
    iconBg: 'rgba(245,158,11,0.18)',
    iconColor: '#FBBF24',
    sparkColor: '#F59E0B',
  },
  purple: {
    bg: 'linear-gradient(135deg, rgba(168,85,247,0.14) 0%, rgba(18,18,22,0.92) 70%)',
    border: 'rgba(168,85,247,0.25)',
    iconBg: 'rgba(168,85,247,0.18)',
    iconColor: '#C084FC',
    sparkColor: '#A855F7',
  },
};

export function AdminKpiCard({
  label,
  value,
  subtext,
  icon: Icon,
  tone = 'crimson',
  sparkPoints,
  growth,
  variant,
}) {
  const s = TONE_STYLES[tone] || TONE_STYLES.crimson;
  const dashboard = variant === 'dashboard' || variant === 'operations';
  return (
    <div
      className={`flex min-w-0 justify-between gap-2 ${dashboard ? 'admin-dashboard-stat' : 'items-center rounded-2xl p-3.5'} ${variant === 'operations' ? 'admin-operations-stat' : ''}`}
      style={dashboard ? undefined : {
        background: s.bg,
        border: `1px solid ${s.border}`,
      }}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        {Icon && (
          <div
            className={`flex shrink-0 items-center justify-center rounded-full ${dashboard ? 'admin-dashboard-stat-icon size-10 xl:size-12' : 'size-10'}`}
            style={dashboard ? undefined : { background: s.iconBg, color: s.iconColor }}
          >
            <Icon className={dashboard ? 'size-6' : 'size-5'} aria-hidden="true" />
          </div>
        )}
        <div className="min-w-0">
          <p className={`${dashboard ? 'text-sm' : 'text-xs'} font-medium text-zinc-300`}>{label}</p>
          <p className={`${dashboard ? 'text-2xl xl:text-3xl' : 'text-xl sm:text-2xl'} mt-0.5 break-words font-bold tracking-tight text-white`}>
            {value}
          </p>
          {(subtext || growth !== undefined) && (
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
              {growth !== undefined && growth !== null && (
                <span className={growth >= 0 ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>
                  {growth >= 0 ? `↑ +${growth}%` : `↓ ${growth}%`}
                </span>
              )}
              {subtext && <span className="text-zinc-400">{subtext}</span>}
            </div>
          )}
        </div>
      </div>
      {sparkPoints?.some((point) => point > 0) && <MiniSparkline color={s.sparkColor} points={sparkPoints} />}
    </div>
  );
}

export function AdminButton({ to, variant = 'secondary', icon: Icon, children, className = '', ...props }) {
  const content = <>{Icon && <Icon size={16} aria-hidden="true" />}{children}</>;
  const classes = `admin-button admin-button--${variant} ${className}`;
  return to ? <Link to={to} className={classes} {...props}>{content}</Link>
    : <button type="button" className={classes} {...props}>{content}</button>;
}

export function AdminSectionHeading({ title, action, children }) {
  return <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
    <div><h2 className="admin-section-heading">{title}</h2>{children && <p className="mt-1 text-xs text-zinc-400">{children}</p>}</div>
    {action}
  </div>;
}

export function AdminEmpty({ children }) {
  return <p className="admin-empty">{children}</p>;
}

export function AdminFormActions({ busy, onCancel, onConfirm, label = 'Save Changes', icon = Save }) {
  return <div className="flex flex-wrap justify-end gap-2">
    <AdminButton disabled={busy} onClick={onCancel}>Cancel</AdminButton>
    <AdminButton type={onConfirm ? 'button' : 'submit'} variant="primary" icon={icon} disabled={busy} onClick={onConfirm}>
      {busy ? 'Working…' : label}
    </AdminButton>
  </div>;
}

export function AdminNotice({ children, error = false, onRetry }) {
  return (
    <div role={error ? 'alert' : 'status'} className={`mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${error ? 'border-red-500/30 bg-red-500/10 text-red-200' : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'}`}>
      {children}
      {onRetry && <button type="button" onClick={onRetry} className="underline underline-offset-4">Retry</button>}
    </div>
  );
}

export function AdminDialog({ title, onClose, children, busy = false, compact = false }) {
  const dialog = useRef(null);
  const { registerDialog } = useAdminToasts();
  useScrollLock();
  useLayoutEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element.showModal();
    const unregister = registerDialog(element);
    return () => {
      unregister();
      element.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [registerDialog]);

  return (
    <dialog ref={dialog} aria-label={title} className={`admin-dialog ${compact ? 'max-w-md' : ''}`} onCancel={(event) => {
      event.preventDefault();
      if (!busy) onClose();
    }}>
      <div className="admin-dialog-header flex shrink-0 items-center justify-between gap-4">
        <h2 className="min-w-0 break-words text-xl font-bold">{title}</h2>
        <button type="button" disabled={busy} onClick={onClose} aria-label="Close dialog" className="rounded-lg p-2 text-zinc-300 hover:bg-white/10"><X size={19} /></button>
      </div>
      <div className="admin-dialog-content">{children}</div>
    </dialog>
  );
}

export function AdminConfirm({ title, children, busy, onCancel, onConfirm, error }) {
  return (
    <AdminDialog title={title} onClose={onCancel} busy={busy} compact>
      <p className="mb-4 text-sm text-zinc-300">{children}</p>
      {error && <AdminNotice error>{error}</AdminNotice>}
      <AdminFormActions busy={busy} onCancel={onCancel} onConfirm={onConfirm} label="Confirm" icon={null} />
    </AdminDialog>
  );
}

export function AdminImageField({ label, name, file, current, onChange, wide = false, required = false, titleLogo = false }) {
  const input = useRef(null);
  const preview = useObjectUrl(file);
  const [error, setError] = useState('');
  const source = preview || current;
  function choose(next) {
    if (!next) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(next.type) || next.size > 5 * 1024 ** 2) {
      setError('Choose a JPG, PNG or WebP image up to 5 MB.');
      input.current.value = '';
      return;
    }
    setError('');
    onChange(next);
  }
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-black/20 p-3 text-sm">
      <p className="font-semibold">{label}{required ? ' *' : ''}</p>
      {source && <div className={`mx-auto my-2 overflow-hidden rounded-lg border border-white/10 bg-[#221b22] ${wide ? 'aspect-video max-h-40' : 'aspect-[2/3] max-w-40'}`}>
        <img src={source} alt={`${label} preview`} className="h-full w-full object-contain" />
      </div>}
      <div className="mt-2 rounded-lg border border-dashed border-white/25 bg-white/4 focus-within:outline-2 focus-within:outline-red-400"
        onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
          event.preventDefault();
          if (!input.current.matches(':disabled')) choose(event.dataTransfer.files[0]);
        }}>
        <input ref={input} id={name} name={name} type="file" accept="image/jpeg,image/png,image/webp" aria-label={label}
          aria-describedby={`${name}-hint`} className="sr-only" onChange={(event) => choose(event.target.files[0])} />
        <label htmlFor={name} className="grid cursor-pointer justify-items-center gap-1 px-3 py-2.5 text-center">
          <ImagePlus size={19} className="text-red-300" aria-hidden="true" />
          <strong>{source ? 'Change ' + label.replace(' (optional)', '') : 'Drop an image or browse'}</strong>
          <span className="text-[11px] text-zinc-400">{titleLogo ? 'Transparent PNG or WebP recommended' : wide ? '16:9 landscape' : '2:3 portrait'} · JPG, PNG or WebP · up to 5 MB</span>
        </label>
      </div>
      <p id={`${name}-hint`} className={`mt-2 break-words text-xs ${error ? 'text-red-300' : 'text-zinc-400'}`} role={error ? 'alert' : undefined}>{error || (file ? file.name : current ? 'Current image' : 'No image selected')}</p>
      {file && <button type="button" onClick={() => { onChange(null); input.current.value = ''; }} className="mt-2 text-xs text-zinc-300 underline">Clear selection</button>}
    </div>
  );
}

export function AdminLoading({ label = 'Loading…' }) {
  return <div role="status" className="flex min-h-28 items-center justify-center gap-2 text-sm text-zinc-300"><Loader2 size={18} className="animate-spin text-red-400" />{label}</div>;
}

export function AdminPagination({ page, limit, total, onPageChange, pageSizes, onPageSizeChange }) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(total, page * limit);
  const visiblePages = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((number) => number >= 1 && number <= totalPages)
    .sort((left, right) => left - right);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-white/[0.06] text-xs text-zinc-400">
      <span>
        Showing <strong className="text-white">{start}</strong> to <strong className="text-white">{end}</strong> of{' '}
        <strong className="text-white">{total}</strong> entries
      </span>
      {pageSizes && <label className="inline-flex items-center gap-2">Rows per page <select className="rounded-lg border border-white/15 bg-[#161316] px-2 py-1.5 text-white" value={limit} onChange={(event) => onPageSizeChange(Number(event.target.value))}>
        {pageSizes.map((size) => <option key={size} value={size}>{size}</option>)}
      </select></label>}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="w-8 h-8 rounded-lg flex items-center justify-center border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] disabled:opacity-40 disabled:pointer-events-none text-zinc-300"
          aria-label="Previous page"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        {visiblePages.map((p, idx, arr) => (
            <span key={p} className="flex items-center gap-1.5">
              {idx > 0 && arr[idx - 1] !== p - 1 && <span className="px-1 text-zinc-600">...</span>}
              <button
                type="button"
                onClick={() => onPageChange(p)}
                aria-current={p === page ? 'page' : undefined}
                className={`w-8 h-8 rounded-lg text-xs font-semibold transition-colors ${
                  p === page
                    ? 'bg-[#E50914] text-white shadow-[0_0_12px_rgba(229,9,20,0.4)]'
                    : 'border border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08]'
                }`}
              >
                {p}
              </button>
            </span>
          ))}
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="w-8 h-8 rounded-lg flex items-center justify-center border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] disabled:opacity-40 disabled:pointer-events-none text-zinc-300"
          aria-label="Next page"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
