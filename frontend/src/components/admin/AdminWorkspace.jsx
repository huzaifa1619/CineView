import { useCallback, useEffect, useState } from 'react';
import { Film, Search } from 'lucide-react';
import { AdminLoading, AdminNotice, AdminPagination } from './AdminUi';

export const control = 'admin-input min-w-0 px-3 py-2.5 text-sm';
export const primary = 'inline-flex items-center justify-center gap-2 rounded-xl bg-[#d30916] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#ad0812] disabled:opacity-50';
export const secondary = 'inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm text-zinc-200 hover:bg-white/10 disabled:opacity-50';
export const filtersPanel = 'admin-surface mb-5 flex flex-wrap items-end gap-3 p-3 sm:p-4';

export function useAdminQuery(load) {
  const [result, setResult] = useState({ data: null, loading: Boolean(load), error: '' });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let current = true;
    if (!load) { setResult({ data: null, loading: false, error: '' }); return; }
    setResult((previous) => ({ ...previous, load, loading: true, error: '' }));
    load().then((data) => {
      if (current) setResult({ data, load, loading: false, error: '' });
    }).catch((error) => {
      if (current) setResult({ data: null, load, loading: false, error: error.message || 'Could not load this view.' });
    });
    return () => { current = false; };
  }, [load, revision]);
  return { ...result, loading: Boolean(load && (result.loading || result.load !== load)), retry: () => setRevision((value) => value + 1) };
}

export function useAdminFilters(initial, restored) {
  const [filters, setFilters] = useState(() => restored?.filters ?? initial);
  const [search, setSearch] = useState(() => restored?.search ?? '');
  useEffect(() => {
    const timeout = setTimeout(() => setFilters((previous) => {
      const q = search.trim();
      return (previous.q || '') === q ? previous : { ...previous, q, page: 1 };
    }), 250);
    return () => clearTimeout(timeout);
  }, [search]);
  const change = useCallback((values) => setFilters((previous) => ({ ...previous, page: 1, ...values })), []);
  const reset = useCallback((overrides = {}) => { setSearch(''); setFilters({ ...initial, ...overrides }); }, [initial]);
  return {
    filters, search, setSearch, change, reset,
  };
}

export function AdminField({ label, children }) {
  return <label className="grid min-w-0 gap-1.5 text-xs font-medium text-zinc-300"><span>{label}</span>{children}</label>;
}

export function AdminSelect({ label, value, onChange, options, ...props }) {
  const selectedLabel = options.find(([id]) => String(id) === String(value))?.[1];
  return <AdminField label={label}><select title={selectedLabel} {...props} className={control} value={value} onChange={(event) => onChange(event.target.value)}>
    {options.map(([id, text]) => <option value={id} key={id}>{text}</option>)}
  </select></AdminField>;
}

export function AdminSearch({ value, onChange, placeholder, label = 'Search' }) {
  return <div className="admin-search relative min-w-0 flex-1"><Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
    <input type="search" aria-label={label} className={`${control} h-10 w-full pl-9`} placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} />
  </div>;
}

export function AdminQueryState({ query, label }) {
  if (query.loading) return <AdminLoading label={label} />;
  if (query.error) return <AdminNotice error onRetry={query.retry}>{query.error}</AdminNotice>;
  return null;
}

export function AdminTableRegion({ label = 'Results table', children }) {
  return <div className="admin-table-region" tabIndex={0} role="region" aria-label={label}>{children}</div>;
}

export function AdminTable({ columns, rows, empty, pagination, minWidth = '48rem' }) {
  return <div className="admin-surface min-w-0 p-2.5">
    <AdminTableRegion>
      <table className="admin-data-table" style={{ minWidth }}>
        <colgroup>{columns.map(([label, , width]) => <col key={label} style={width ? { width } : undefined} />)}</colgroup>
        <thead><tr>{columns.map(([label]) => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody className="divide-y divide-white/10">
          {rows.map((row) => <tr key={row.id}>{columns.map(([label, render]) => <td key={label}>{render(row)}</td>)}</tr>)}
          {!rows.length && <tr><td colSpan={columns.length} className="h-24 text-center text-zinc-400">{empty}</td></tr>}
        </tbody>
      </table>
    </AdminTableRegion>
    {pagination && <AdminPagination {...pagination} />}
  </div>;
}

const statusStyle = {
  confirmed: 'emerald', succeeded: 'emerald', active: 'emerald', running: 'emerald',
  failed: 'red', cancelled: 'red', deleted: 'red', scheduled: 'sky', unpaid: 'amber',
  now_showing: 'emerald', coming_soon: 'amber', featured: 'red', admin: 'red',
};
const colors = {
  emerald: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
  red: 'border-red-500/25 bg-red-500/10 text-red-300',
  sky: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
  amber: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
  neutral: 'border-white/10 bg-white/5 text-zinc-300',
};

export function AdminStatus({ status, label }) {
  return <span className={`admin-status inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs capitalize ${colors[statusStyle[status] || 'neutral']}`}><span className="size-1.5 shrink-0 rounded-full bg-current" />{label || status || 'Unknown'}</span>;
}

export function AdminMovieCell({ title, poster, children }) {
  return <div className="flex min-w-0 items-center gap-2">
    <AdminPosterThumbnail poster={poster} />
    <div className="min-w-0"><p className="admin-table-title font-semibold text-white" title={title}>{title}</p>
      {children && <p className="text-xs text-zinc-400">{children}</p>}</div>
  </div>;
}

export function AdminPosterThumbnail({ poster }) {
  const [failedPoster, setFailedPoster] = useState(null);
  return <span className="admin-table-thumbnail admin-table-thumbnail--poster">
    {poster && poster !== failedPoster
      ? <img src={poster} alt="" loading="lazy" onError={() => setFailedPoster(poster)} />
      : <Film size={16} aria-hidden="true" />}
  </span>;
}

export function AdminAvatar({ name }) {
  const initials = name?.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('');
  return <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full border border-red-500/20 bg-red-500/15 text-xs font-semibold text-red-100">{initials || '?'}</span>;
}

export function AdminEmail({ value }) {
  return <span className="block max-w-44 truncate" title={value ?? undefined}>{value ?? '—'}</span>;
}

const pakistanDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' });

export function pktDate(date = new Date()) { return pakistanDate.format(new Date(date)); }

export function shiftDate(date, days) {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}
