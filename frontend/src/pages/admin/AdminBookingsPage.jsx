import { useCallback } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { Banknote, CircleCheck, CircleX, Clock, Eye, Ticket } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import AdminFilterToolbar from '../../components/admin/AdminFilterToolbar';
import { AdminButton, AdminKpiCard, formatDatePkt, formatPkr, formatTimePkt } from '../../components/admin/AdminUi';
import { AdminOperationHeading } from '../../components/admin/AdminEditor';
import { AdminAvatar, AdminEmail, AdminField, AdminMovieCell, AdminQueryState, AdminSelect, AdminStatus, AdminTable, control, useAdminFilters, useAdminQuery } from '../../components/admin/AdminWorkspace';
import { fetchAdminBookings, fetchAdminCinemas, fetchAdminMovieOptions } from '../../services/adminService';

const initial = { page: 1, limit: 8, startDate: '', endDate: '', cinemaId: '', movieId: '', bookingStatus: 'all', paymentStatus: 'all', sort: 'newest' };
const paymentLabel = { succeeded: 'Paid', failed: 'Failed', unpaid: 'Unpaid' };

async function loadOptions() {
  const [movies, { cinemas }] = await Promise.all([fetchAdminMovieOptions(), fetchAdminCinemas()]);
  return { movies, cinemas };
}

export default function AdminBookingsPage() {
  const { state } = useLocation();
  const { filters, search, setSearch, change, reset } = useAdminFilters(initial, state?.bookingList);
  const [params] = useSearchParams();
  const reference = params.get('booking');
  const load = useCallback(() => fetchAdminBookings(filters), [filters]);
  const query = useAdminQuery(reference ? null : load);
  const options = useAdminQuery(reference ? null : loadOptions);
  const { movies = [], cinemas = [] } = options.data || {};
  const stats = query.data?.stats || {};

  if (reference) return <Navigate replace to={`/admin/bookings/${encodeURIComponent(reference)}`} state={{ bookingList: { filters, search } }} />;

  return <AdminLayout pageTitle="Bookings" heading={<AdminOperationHeading icon={Ticket} title="Bookings" description="Review customer bookings, simulated payments and tickets." />}>
    <div className="admin-business-metrics admin-booking-metrics mb-5">
      <AdminKpiCard variant="operations" label="Total bookings" value={stats.total_bookings ?? '—'} icon={Ticket} />
      <AdminKpiCard variant="operations" label="Confirmed bookings" value={stats.completed_count ?? '—'} icon={CircleCheck} />
      <AdminKpiCard variant="operations" label="Active seat holds" value={stats.active_reservations ?? '—'} icon={Clock} subtext="Temporary reservations" />
      <AdminKpiCard variant="operations" label="Cancelled bookings" value={stats.cancelled_count ?? '—'} icon={CircleX} />
      <AdminKpiCard variant="operations" label="Net simulated revenue" value={stats.simulated_revenue == null ? '—' : formatPkr(stats.simulated_revenue)} icon={Banknote} subtext={stats.gross_payments == null ? undefined : `Gross ${formatPkr(stats.gross_payments)} · Refunds ${formatPkr(stats.simulated_refunds)}`} />
    </div>
    <section className="admin-dashboard-panel">
    <h2 className="admin-section-heading mb-3">Booking records</h2>
    <AdminQueryState query={options} label="Loading booking filters…" />
    <AdminFilterToolbar search={search} setSearch={setSearch} placeholder="Search bookings, customers or movies" applied={filters}
      defaults={{ startDate: initial.startDate, endDate: initial.endDate, cinemaId: initial.cinemaId, movieId: initial.movieId, bookingStatus: initial.bookingStatus, paymentStatus: initial.paymentStatus }}
      sortOptions={[['newest','Newest bookings'],['oldest','Oldest bookings'],['amount','Highest amount']]} onSort={(sort) => change({ sort })}
      onApply={change} onClear={() => reset()}>
      {(draft, edit) => <>
          <AdminField label="Booked from (PKT)"><input type="date" className={control} value={draft.startDate} onChange={(event) => edit({ startDate: event.target.value })} /></AdminField>
          <AdminField label="Booked through (PKT)"><input type="date" className={control} value={draft.endDate} onChange={(event) => edit({ endDate: event.target.value })} /></AdminField>
          <AdminSelect label="Cinema" value={draft.cinemaId} onChange={(cinemaId) => edit({ cinemaId })} options={[[ '', 'All cinemas'], ...cinemas.map((item) => [item.id, item.name])]} />
          <AdminSelect label="Movie" value={draft.movieId} onChange={(movieId) => edit({ movieId })} options={[[ '', 'All movies'], ...movies.map((item) => [item.id, item.title])]} />
          <AdminSelect label="Booking status" value={draft.bookingStatus} onChange={(bookingStatus) => edit({ bookingStatus })} options={[[ 'all', 'All booking statuses'], ['confirmed', 'Confirmed'], ['cancelled', 'Cancelled']]} />
          <AdminSelect label="Payment status" value={draft.paymentStatus} onChange={(paymentStatus) => edit({ paymentStatus })} options={[[ 'all', 'All payment statuses'], ['succeeded', 'Paid'], ['failed', 'Failed'], ['unpaid', 'Unpaid']]} />
      </>}
    </AdminFilterToolbar>
    <AdminQueryState query={query} label="Loading bookings…" />
    {!query.loading && query.data && <>
      <AdminTable minWidth="56rem" rows={query.data.bookings} empty="No persisted bookings match these filters." pagination={{ page: filters.page, limit: filters.limit, total: query.data.total, onPageChange: (page) => change({ page }) }} columns={[
        ['Reference', (row) => <strong className="text-red-200">{row.bookingReference}</strong>, '6.5rem'],
        ['Customer', (row) => <div className="admin-table-person flex items-center gap-1.5"><AdminAvatar name={row.customerName} /><div className="min-w-0">
          <p className="admin-table-title" title={row.customerName}>{row.customerName}</p><div className="text-xs text-zinc-400"><AdminEmail value={row.customerEmail} /></div></div></div>],
        ['Movie', (row) => <AdminMovieCell title={row.movieTitle} poster={row.posterPath}>{row.ageRating}</AdminMovieCell>],
        ['Cinema / Hall', (row) => <><p className="admin-table-title" title={row.cinemaName}>{row.cinemaName}</p>
          <span className="admin-table-title text-xs text-zinc-400" title={row.hallName}>{row.hallName}</span></>],
        ['Screening (PKT)', (row) => <>{formatDatePkt(row.showtimeStart)}<span className="block text-xs text-zinc-400">{formatTimePkt(row.showtimeStart)}</span></>, '5.75rem'],
        ['Seats', (row) => row.seats.join(', ') || '—', '3.5rem'], ['Amount', (row) => formatPkr(row.totalAmount), '4.75rem'],
        ['Payment', (row) => <AdminStatus status={row.paymentStatus} label={paymentLabel[row.paymentStatus]} />, '5.875rem'], ['Status', (row) => <AdminStatus status={row.bookingStatus} />, '6.25rem'],
        ['Booked (PKT)', (row) => <>{formatDatePkt(row.createdAt)}<span className="block text-xs text-zinc-400">{formatTimePkt(row.createdAt)}</span></>, '5.75rem'],
        ['Actions', (row) => <AdminButton icon={Eye} className="admin-action" title="View booking details" aria-label={`View booking ${row.bookingReference}`}
          to={`/admin/bookings/${encodeURIComponent(row.bookingReference)}`} state={{ bookingList: { filters, search } }} />, '4.5rem'],
      ]} />
    </>}
    </section>
  </AdminLayout>;
}
