import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Eye, Power, Shield, UserCheck, UserMinus, Users } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import AdminFilterToolbar from '../../components/admin/AdminFilterToolbar';
import { AdminButton, AdminConfirm, AdminDialog, AdminKpiCard, formatDatePkt, formatPkr } from '../../components/admin/AdminUi';
import { AdminOperationHeading } from '../../components/admin/AdminEditor';
import { useToasts } from '../../components/Toasts';
import { isRequestUnavailable } from '../../services/api';
import { AdminAvatar, AdminEmail, AdminQueryState, AdminSelect, AdminStatus, AdminTable, useAdminFilters, useAdminQuery } from '../../components/admin/AdminWorkspace';
import { downloadAdminUsersCsv, fetchAdminUserDetail, fetchAdminUsers, updateAdminUserStatus } from '../../services/adminService';
import { useAuth } from '../../hooks/useAuth';

const initial = { page: 1, limit: 8, role: 'all', status: 'all', joinedRange: 'all', sort: 'newest' };
const roleName = (role) => role === 'admin' ? 'Administrator' : 'Customer';

function UserDetails({ id, onClose }) {
  const query = useAdminQuery(useCallback(() => fetchAdminUserDetail(id), [id]));
  const user = query.data?.user;
  return <AdminDialog title="User details" onClose={onClose}>
    <AdminQueryState query={query} label="Loading user details…" />
    {!query.loading && user && <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 p-3"><AdminAvatar name={user.fullName} />
        <div className="min-w-0 flex-1"><h3 className="font-semibold">{user.fullName}</h3><p className="break-all text-sm text-zinc-400">{user.email}</p></div>
        <AdminStatus status={user.isDeleted ? 'deleted' : user.isActive ? 'active' : 'inactive'} />
      </div>
      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        <div><dt className="text-zinc-400">Role</dt><dd>{roleName(user.role)}</dd></div>
        <div><dt className="text-zinc-400">Registered</dt><dd>{formatDatePkt(user.createdAt)} PKT</dd></div>
        <div><dt className="text-zinc-400">Confirmed bookings</dt><dd>{user.totalBookings}</dd></div>
      </dl>
      <section>
        <h3 className="font-semibold">Recent booking history</h3>
        <p className="mb-2 text-xs text-zinc-400">Up to 25 recent persisted bookings.</p>
        {!query.data.bookings.length && <p className="text-sm text-zinc-400">This account has no booking history.</p>}
        {query.data.bookings.length > 0 && <div role="region" tabIndex={0} aria-label="Recent booking history" className="max-h-[min(19rem,36dvh)] overflow-y-auto rounded-lg pr-2">
      <ul className="space-y-1.5">{query.data.bookings.map((booking) => <li className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 px-3 py-2 text-sm" key={booking.id}>
        <div><Link className="font-semibold text-red-200 underline-offset-4 hover:underline" to={`/admin/bookings?booking=${encodeURIComponent(booking.bookingReference)}`}>{booking.bookingReference}</Link><p className="text-zinc-300">{booking.movieTitle}</p><p className="text-xs text-zinc-400">{booking.cinemaName} · {formatDatePkt(booking.showtimeStart)}</p></div>
        <div className="flex flex-wrap items-center gap-3"><AdminStatus status={booking.bookingStatus} /><strong>{formatPkr(booking.totalAmount)}</strong></div>
        {booking.refundAmount != null && <p className="w-full text-xs text-zinc-400">Simulated refund {formatPkr(booking.refundAmount)} · {formatDatePkt(booking.cancelledAt)} PKT</p>}
      </li>)}</ul>
        </div>}
      </section>
    </div>}
  </AdminDialog>;
}

export default function AdminUsersPage() {
  const { user } = useAuth();
  const { notify, clear } = useToasts();
  const { filters, search, setSearch, change, reset } = useAdminFilters(initial);
  const [detail, setDetail] = useState(null);
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [actionError, setActionError] = useState('');
  const query = useAdminQuery(useCallback(() => fetchAdminUsers(filters), [filters]));
  const stats = query.data?.stats;
  const canExport = Boolean(query.data && !query.loading && !exporting && search.trim() === (filters.q || ''));

  async function changeStatus() {
    if (busy) return;
    setBusy(true);
    setActionError('');
    try {
      const response = await updateAdminUserStatus(target.id, !target.isActive);
      notify(response.message);
      setTarget(null);
      query.retry();
    } catch (failure) {
      if (isRequestUnavailable(failure)) notify('The account status change could not be confirmed. Please try again.', { tone: 'error' });
      else setActionError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function exportCsv() {
    if (!canExport) return;
    setExporting(true);
    clear('users-export');
    try {
      await downloadAdminUsersCsv(filters);
      notify('Users CSV downloaded.');
    } catch (failure) {
      notify(failure.message, { tone: 'error', key: 'users-export', action: exportCsv });
    } finally {
      setExporting(false);
    }
  }

  return <AdminLayout pageTitle="Users" heading={<AdminOperationHeading icon={Users} title="Users" description="Manage customer and administrator accounts." />}>
    <div className="admin-business-metrics mb-5">
      <AdminKpiCard variant="operations" label="Registered accounts" icon={Users} value={stats?.total_accounts ?? '—'} subtext={stats ? `${stats.total_customers} customers` : undefined} />
      <AdminKpiCard variant="operations" label="Active accounts" icon={UserCheck} value={stats?.active_accounts ?? '—'} />
      <AdminKpiCard variant="operations" label="Inactive accounts" icon={UserMinus} value={stats ? stats.total_accounts - stats.active_accounts : '—'} />
      <AdminKpiCard variant="operations" label="Administrators" icon={Shield} value={stats ? stats.total_accounts - stats.total_customers : '—'} />
    </div>
    <section className="admin-dashboard-panel min-w-0">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="admin-section-heading">Accounts</h2>
      <AdminButton icon={Download} onClick={exportCsv} disabled={!canExport}>{exporting ? 'Exporting…' : 'Export users CSV'}</AdminButton>
    </div>
    <AdminFilterToolbar search={search} setSearch={setSearch} placeholder="Search by name or email" applied={filters}
      defaults={{ role: initial.role, status: initial.status, joinedRange: initial.joinedRange }}
      sortOptions={[['newest','Newest accounts'],['oldest','Oldest accounts'],['name','Name A–Z']]} onSort={(sort) => change({ sort })}
      quickFilters={<div role="group" aria-label="Quick account filters" className="admin-business-quick-filters">
        {[
          ['All accounts', 'all', 'all'], ['Active', 'all', 'active'],
          ['Inactive', 'all', 'inactive'], ['Deleted', 'all', 'deleted'], ['Administrators', 'admin', 'all'],
        ].map(([label, role, status]) => <AdminButton key={label} aria-pressed={filters.role === role && filters.status === status}
          onClick={() => change({ role, status })}>{label}</AdminButton>)}
      </div>}
      onApply={change} onClear={() => reset()}>
      {(draft, edit) => <>
          <AdminSelect label="Role" value={draft.role} onChange={(role) => edit({ role })} options={[[ 'all', 'All roles'], ['user', 'Customer'], ['admin', 'Administrator']]} />
          <AdminSelect label="Status" value={draft.status} onChange={(status) => edit({ status })} options={[[ 'all', 'All statuses'], ['active', 'Active'], ['inactive', 'Inactive'], ['deleted', 'Deleted']]} />
          <AdminSelect label="Joined" value={draft.joinedRange} onChange={(joinedRange) => edit({ joinedRange })} options={[[ 'all', 'Any registration date'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['90d', 'Last 90 days']]} />
      </>}
    </AdminFilterToolbar>
    <AdminQueryState query={query} label="Loading users…" />
    {!query.loading && query.data && <AdminTable minWidth="44rem" rows={query.data.users} empty="No accounts match these filters." pagination={{ page: filters.page, limit: filters.limit, total: query.data.total, onPageChange: (page) => change({ page }) }} columns={[
      ['User', (row) => <div className="admin-table-person flex items-center gap-2"><AdminAvatar name={row.fullName} /><span className="admin-table-title font-semibold text-white" title={row.fullName}>{row.fullName}</span></div>],
      ['Email', (row) => <AdminEmail value={row.email} />], ['Role', (row) => <AdminStatus status={row.role} label={roleName(row.role)} />, '7.25rem'],
      ['Registered (PKT)', (row) => formatDatePkt(row.createdAt), '6rem'], ['Confirmed bookings', (row) => row.totalBookings, '6rem'],
      ['Status', (row) => <AdminStatus status={row.isDeleted ? 'deleted' : row.isActive ? 'active' : 'inactive'} />, '5.5rem'], ['Actions', (row) => <div className="flex items-center gap-1">
        <AdminButton icon={Eye} className="admin-action" title="View account details" aria-label={`View ${row.fullName}`} onClick={() => setDetail(row.id)} />
        {row.isDeleted ? null : Number(row.id) === Number(user?.id) ? <span className="text-xs text-zinc-400">Your account</span> : <AdminButton icon={Power} className="admin-action"
          aria-label={`${row.isActive ? 'Deactivate' : 'Activate'} ${row.fullName}`} onClick={() => { setActionError(''); setTarget(row); }}>{row.isActive ? 'Deactivate' : 'Activate'}</AdminButton>}
      </div>, '10.75rem'],
    ]} />}
    </section>
    {detail && <UserDetails id={detail} onClose={() => setDetail(null)} />}
    {target && <AdminConfirm title={`${target.isActive ? 'Deactivate' : 'Activate'} account?`} onCancel={() => setTarget(null)} onConfirm={changeStatus} busy={busy} error={actionError}>
      {target.isActive ? `${target.fullName} will be signed out of protected services and will be unable to sign in.` : `${target.fullName} will be able to sign in again.`}
    </AdminConfirm>}
  </AdminLayout>;
}
