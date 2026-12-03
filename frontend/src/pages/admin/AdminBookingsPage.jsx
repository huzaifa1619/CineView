import { useCallback, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Banknote, CircleCheck, CircleX, Download, Eye, QrCode, Ticket } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import AdminFilterToolbar from '../../components/admin/AdminFilterToolbar';
import { AdminDialog, AdminKpiCard, AdminNotice, formatDatePkt, formatPkr, formatTimePkt } from '../../components/admin/AdminUi';
import { AdminAvatar, AdminEmail, AdminField, AdminHeading, AdminMovieCell, AdminQueryState, AdminSelect, AdminStatus, AdminTable, control, primary, secondary, useAdminFilters, useAdminQuery } from '../../components/admin/AdminWorkspace';
import { fetchAdminBookingDetail, fetchAdminBookings, fetchAdminCinemas, fetchAdminMovieOptions } from '../../services/adminService';
import { downloadTicketPdf, fetchDigitalTicket } from '../../services/ticketService';

const initial = { page: 1, limit: 8, startDate: '', endDate: '', cinemaId: '', movieId: '', bookingStatus: 'all', paymentStatus: 'all', sort: 'newest' };
const dateTime = (value) => `${formatDatePkt(value)} · ${formatTimePkt(value)} PKT`;
const paymentLabel = { succeeded: 'Paid', failed: 'Failed', unpaid: 'Unpaid' };

async function loadOptions() {
  const [movies, { cinemas }] = await Promise.all([fetchAdminMovieOptions(), fetchAdminCinemas()]);
  return { movies, cinemas };
}

function BookingDetails({ reference, onClose }) {
  const query = useAdminQuery(useCallback(() => fetchAdminBookingDetail(reference), [reference]));
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const booking = query.data?.booking;

  async function ticketAction(action) {
    if (busy) return;
    setBusy(action);
    setError('');
    setMessage('');
    try {
      if (action === 'pdf') {
        await downloadTicketPdf(booking.bookingReference);
        setMessage('Ticket PDF downloaded.');
      } else {
        const { ticket } = await fetchDigitalTicket(booking.bookingReference);
        const verificationPath = new URL(ticket.verificationUrl, window.location.origin).pathname;
        if (!/^\/verify-ticket\/[A-Za-z0-9_-]+$/.test(verificationPath)) throw new Error('Ticket verification is unavailable.');
        navigate(verificationPath);
      }
    } catch (failure) {
      setError(failure.message || 'This ticket could not be opened.');
    } finally {
      setBusy('');
    }
  }

  return <AdminDialog title="Booking details" busy={Boolean(busy)} onClose={onClose}>
    <AdminQueryState query={query} label="Loading booking details…" />
    {!query.loading && booking && <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/20 bg-red-500/5 p-3"><strong className="text-red-200">{booking.bookingReference}</strong><AdminStatus status={booking.bookingStatus} /><strong>{formatPkr(booking.totalAmount)}</strong></div>
      {booking.refundAmount != null && <p className="rounded-xl border border-white/10 p-3 text-sm text-zinc-300">Simulated refund <strong className="text-white">{formatPkr(booking.refundAmount)}</strong> · {dateTime(booking.cancelledAt)}. All seats were released.</p>}
      <div className="grid gap-3 text-sm sm:grid-cols-2">
        <div className="admin-surface p-3"><p className="mb-2 text-xs text-zinc-400">Customer</p><div className="flex items-center gap-2"><AdminAvatar name={booking.customerName} /><div><p>{booking.customerName}</p><p className="break-all text-xs text-zinc-400">{booking.customerEmail}</p></div></div></div>
        <div className="admin-surface p-3"><p className="mb-2 text-xs text-zinc-400">Movie</p><AdminMovieCell title={booking.movieTitle} poster={booking.posterPath}>{booking.ageRating} · {booking.screeningFormat}</AdminMovieCell></div>
        <div className="admin-surface p-3"><p className="text-xs text-zinc-400">Cinema and hall</p><p>{booking.cinemaName} · {booking.hallName}</p><p className="text-zinc-400">{booking.cinemaAddress}</p></div>
        <div className="admin-surface p-3"><p className="text-xs text-zinc-400">Screening</p><p>{dateTime(booking.showtimeStart)} – {formatTimePkt(booking.showtimeEnd)}</p><p className="mt-1 text-xs text-zinc-400">Booked {dateTime(booking.createdAt)}</p></div>
      </div>
      <section><h3 className="mb-2 text-sm font-semibold">Seats and booking prices</h3>
        <div className="flex flex-wrap gap-2">{booking.seats.map((seat) => <span className="rounded-lg border border-white/10 px-3 py-2 text-xs" key={seat.label}>{seat.label} · {seat.categoryName} · {formatPkr(seat.seatPrice)}</span>)}
          {!booking.seats.length && <p className="text-sm text-zinc-400">No seat details recorded.</p>}</div>
      </section>
      <section><h3 className="mb-2 text-sm font-semibold">Simulated payments</h3>
        {!booking.payments.length && <p className="text-sm text-zinc-400">No payment recorded.</p>}
        <ul className="space-y-2">{booking.payments.map((payment) => <li key={payment.transactionRef} className="flex flex-wrap items-center gap-3 rounded-lg border border-white/10 p-2 text-sm">
          <AdminStatus status={payment.paymentStatus} label={paymentLabel[payment.paymentStatus]} /><span className="capitalize">{payment.paymentMethod}</span><strong>{formatPkr(payment.amount)}</strong><span className="text-xs text-zinc-400">{dateTime(payment.createdAt)}</span>
        </li>)}</ul>
      </section>
      {message && <AdminNotice>{message}</AdminNotice>}
      {error && <AdminNotice error>{error}</AdminNotice>}
      {booking.bookingStatus === 'confirmed' ? <div className="flex flex-wrap gap-2 border-t border-white/10 pt-3">
        <Link to={`/tickets/${encodeURIComponent(booking.bookingReference)}`} className={secondary}><Ticket size={16} /> View digital ticket</Link>
        <button type="button" disabled={Boolean(busy)} className={primary} onClick={() => ticketAction('pdf')}><Download size={16} />{busy === 'pdf' ? 'Downloading…' : 'Download ticket PDF'}</button>
        <button type="button" disabled={Boolean(busy)} className={secondary} onClick={() => ticketAction('verify')}><QrCode size={16} /> Verify ticket</button>
      </div> : <p className="text-sm text-zinc-400">Tickets are available for confirmed bookings.</p>}
    </div>}
  </AdminDialog>;
}

export default function AdminBookingsPage() {
  const { filters, search, setSearch, change, reset } = useAdminFilters(initial);
  const [params, setParams] = useSearchParams();
  const reference = params.get('booking');
  const query = useAdminQuery(useCallback(() => fetchAdminBookings(filters), [filters]));
  const options = useAdminQuery(loadOptions);
  const { movies = [], cinemas = [] } = options.data || {};
  const stats = query.data?.stats || {};

  return <AdminLayout pageTitle="Bookings">
    <AdminHeading title="Bookings">Review persisted customer bookings, simulated payments and tickets.</AdminHeading>
    <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
      <AdminKpiCard label="Total bookings" value={stats.total_bookings ?? '—'} icon={Ticket} />
      <AdminKpiCard label="Confirmed bookings" value={stats.completed_count ?? '—'} icon={CircleCheck} tone="green" />
      <AdminKpiCard label="Cancelled bookings" value={stats.cancelled_count ?? '—'} icon={CircleX} tone="purple" />
      <AdminKpiCard label="Net simulated revenue" value={stats.simulated_revenue == null ? '—' : formatPkr(stats.simulated_revenue)} icon={Banknote} tone="amber" subtext={stats.gross_payments == null ? 'Matching bookings' : `Gross ${formatPkr(stats.gross_payments)} · Refunds ${formatPkr(stats.simulated_refunds)}`} />
    </div>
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
      <p className="mb-3 rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-sm text-amber-100"><strong>{stats.active_reservations} active seat holds</strong> · Temporary holds are counted separately. Booking and payment status filters apply to persisted bookings.</p>
      <AdminTable rows={query.data.bookings} empty="No persisted bookings match these filters." pagination={{ page: filters.page, limit: filters.limit, total: query.data.total, onPageChange: (page) => change({ page }) }} columns={[
        ['Reference', (row) => <strong className="whitespace-nowrap text-red-200">{row.bookingReference}</strong>],
        ['Customer', (row) => <div className="flex min-w-36 items-center gap-2"><AdminAvatar name={row.customerName} /><div className="min-w-0">{row.customerName}<div className="text-xs text-zinc-400"><AdminEmail value={row.customerEmail} /></div></div></div>],
        ['Movie', (row) => <AdminMovieCell title={row.movieTitle} poster={row.posterPath}>{row.ageRating}</AdminMovieCell>],
        ['Cinema / Hall', (row) => <>{row.cinemaName}<span className="block text-xs text-zinc-400">{row.hallName}</span></>],
        ['Screening (PKT)', (row) => <span className="whitespace-nowrap">{formatDatePkt(row.showtimeStart)}<span className="block text-xs text-zinc-400">{formatTimePkt(row.showtimeStart)}</span></span>],
        ['Seats', (row) => row.seats.join(', ') || '—'], ['Amount', (row) => <span className="whitespace-nowrap">{formatPkr(row.totalAmount)}</span>],
        ['Payment', (row) => <AdminStatus status={row.paymentStatus} label={paymentLabel[row.paymentStatus]} />], ['Status', (row) => <AdminStatus status={row.bookingStatus} />],
        ['Booked (PKT)', (row) => <span className="whitespace-nowrap">{formatDatePkt(row.createdAt)}</span>],
        ['Actions', (row) => <button type="button" className={secondary} aria-label={`View booking ${row.bookingReference}`} onClick={() => setParams({ booking: row.bookingReference })}><Eye size={16} /></button>],
      ]} />
    </>}
    {reference && <BookingDetails key={reference} reference={reference} onClose={() => setParams({}, { replace: true })} />}
  </AdminLayout>;
}
