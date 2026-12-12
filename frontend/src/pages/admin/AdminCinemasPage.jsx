import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Armchair, Building2, MapPin, Monitor, Pencil, Phone, Plus, RotateCcw, Trash2 } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { AdminOperationHeading } from '../../components/admin/AdminEditor';
import { AdminButton, AdminConfirm, AdminKpiCard, AdminSectionHeading } from '../../components/admin/AdminUi';
import { useToasts } from '../../components/Toasts';
import { isRequestUnavailable } from '../../services/api';
import { AdminQueryState, AdminSearch, AdminSelect, AdminStatus, AdminTable, useAdminQuery } from '../../components/admin/AdminWorkspace';
import { deleteAdminCinema, fetchAdminCinemas } from '../../services/adminService';
import { getFacilityIcon } from '../../utils/cinemaFacilities';

const pageSize = 6;
function CinemaThumbnail({ cinema }) {
  const [failed, setFailed] = useState(false);
  return <span className="admin-table-thumbnail">
    {cinema.imagePath && !failed
      ? <img src={cinema.imagePath} alt="" loading="lazy" className="size-full object-cover" onError={() => setFailed(true)} />
      : <Building2 size={20} aria-hidden="true" />}
  </span>;
}

export default function AdminCinemasPage() {
  const [params] = useSearchParams();
  const { notify } = useToasts();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [city, setCity] = useState('');
  const [page, setPage] = useState(1);
  const [removal, setRemoval] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState('');
  const query = useAdminQuery(fetchAdminCinemas);
  const { cinemas = [], summary = {} } = query.data ?? {};
  const cities = [...new Set(cinemas.map((cinema) => cinema.city))].sort((a, b) => a.localeCompare(b));
  const filtered = cinemas.filter((cinema) => (!city || cinema.city === city) &&
    (!status || String(cinema.isActive) === status) && [cinema.name, cinema.address, cinema.city, cinema.phoneNumber]
      .some((value) => value?.toLowerCase().includes(search.trim().toLowerCase())));
  const current = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const offset = (current - 1) * pageSize;
  const rows = filtered.slice(offset, offset + pageSize).map((cinema, index) => ({ ...cinema, number: offset + index + 1 }));

  async function remove() {
    setRemoving(true);
    setRemoveError('');
    try {
      const result = await deleteAdminCinema(removal.id);
      notify(result.message, { tone: result.deactivated ? 'warning' : 'success' });
      setRemoval(null);
      query.retry();
    } catch (failure) {
      if (isRequestUnavailable(failure)) notify('Cinema removal could not be confirmed. Please try again.', { tone: 'error' });
      else setRemoveError(failure.message);
    }
    finally { setRemoving(false); }
  }

  if (params.get('create') === '1') return <Navigate to="/admin/cinemas/new" replace />;
  return <AdminLayout pageTitle="Cinemas" heading={<AdminOperationHeading icon={Building2} title="Cinemas Management" description="Manage cinema locations, halls, facilities and details." />}>
    <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
      {[
        ['Total Cinemas', summary.totalLocations, Building2], ['Active Cinemas', summary.activeLocations, Monitor],
        ['Total Halls', summary.totalHalls, Armchair], ['Total Seats', summary.totalSeats, Armchair],
      ].map(([label, value, icon]) => <AdminKpiCard key={label} variant="operations" label={label}
        value={value?.toLocaleString('en-PK') ?? '—'} icon={icon} />)}
    </div>
    <section className="admin-dashboard-panel">
      <AdminSectionHeading title={'Cinemas (' + (query.data ? filtered.length : '—') + ')'} action={<div className="flex flex-wrap gap-2">
        <AdminButton to="/admin/cinemas/halls" icon={Armchair}>Halls &amp; Seats</AdminButton>
        <AdminButton variant="primary" to="/admin/cinemas/new" icon={Plus}>Add Cinema</AdminButton>
      </div>}>
        {query.data && 'Average occupancy: ' + (summary.avgOccupancy ?? 0) + '%'}
      </AdminSectionHeading>
      <div className="admin-operations-filters mb-4">
        <AdminSearch label="Search cinemas" placeholder="Search by name, location or contact" value={search} onChange={(value) => { setSearch(value); setPage(1); }} />
        <AdminSelect label="Location" value={city} onChange={(value) => { setCity(value); setPage(1); }}
          options={ [['', 'All locations'], ...cities.map((value) => [value, value])] } />
        <AdminSelect label="Cinema status" value={status} onChange={(value) => { setStatus(value); setPage(1); }}
          options={[['', 'All statuses'], ['true', 'Active'], ['false', 'Inactive']]} />
        <AdminButton icon={RotateCcw} onClick={() => { setSearch(''); setCity(''); setStatus(''); setPage(1); }}>Reset</AdminButton>
      </div>
      <AdminQueryState query={query} label="Loading cinemas…" />
      {!query.loading && query.data && <AdminTable minWidth="48rem" empty="No cinemas match these filters." rows={rows}
        pagination={{ page: current, limit: pageSize, total: filtered.length, onPageChange: setPage }} columns={[
          ['#', (row) => row.number, '2.25rem'],
          ['Cinema Name', (row) => <div className="flex min-w-0 items-center gap-2"><CinemaThumbnail cinema={row} /><div className="min-w-0">
            <p className="admin-table-title font-semibold text-white" title={row.name}>{row.name}</p>
            <p className="text-xs text-zinc-400">{row.hallCount} halls · {row.totalSeats} seats</p>
          </div></div>],
          ['Location / Address', (row) => <div className="flex gap-1.5"><MapPin size={16} className="mt-0.5 shrink-0 text-red-300" aria-hidden="true" />
            <div className="min-w-0"><p className="admin-table-title" title={row.address}>{row.address}</p><p className="text-xs text-zinc-400">{row.city}</p></div></div>],
          ['Contact Number', (row) => row.phoneNumber ? <span className="inline-flex items-center gap-1.5">
            <Phone size={15} className="shrink-0 text-red-300" aria-hidden="true" />{row.phoneNumber}</span> : '—', '8.75rem'],
          ['Facilities', (row) => row.facilities.length ? <div className="flex flex-wrap gap-1">{row.facilities.map((label) => {
            const Icon = getFacilityIcon(label);
            return <span key={label} title={label} className="rounded-md bg-white/8 p-1"><Icon size={14} aria-hidden="true" /><span className="sr-only">{label}</span></span>;
          })}</div> : '—', '7.5rem'],
          ['Status', (row) => <AdminStatus status={row.isActive ? 'active' : 'inactive'} />, '5.5rem'],
          ['Actions', (row) => <div className="admin-table-actions">
            <AdminButton icon={Armchair} className="admin-action" title="Manage halls and seats" aria-label={'Manage halls for ' + row.name} to={'/admin/cinemas/halls?cinema=' + row.id} />
            <AdminButton icon={Pencil} className="admin-action" title="Edit Cinema" aria-label={'Edit ' + row.name} to={'/admin/cinemas/' + row.id + '/edit'} />
            <AdminButton icon={Trash2} className="admin-action admin-action-danger" title="Deactivate or delete cinema" aria-label={'Deactivate or delete ' + row.name}
              onClick={() => { setRemoveError(''); setRemoval(row); }} />
          </div>, '7.125rem'],
        ]} />}
    </section>
    {removal && <AdminConfirm title="Deactivate or delete cinema?" busy={removing} error={removeError}
      onCancel={() => setRemoval(null)} onConfirm={remove}>The server checks whether {removal.name} can be removed. Cinemas with screening history are deactivated when allowed.</AdminConfirm>}
  </AdminLayout>;
}
