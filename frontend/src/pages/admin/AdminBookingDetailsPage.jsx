import { useCallback, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CreditCard, Download, MapPin, QrCode, Ticket, UserRound } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { AdminBreadcrumb, AdminEditPanel, AdminOperationHeading } from '../../components/admin/AdminEditor';
import { AdminButton, formatDatePkt, formatPkr, formatTimePkt } from '../../components/admin/AdminUi';
import { useAdminToasts } from '../../components/admin/AdminToasts';
import { AdminAvatar, AdminMovieCell, AdminQueryState, AdminStatus, useAdminQuery } from '../../components/admin/AdminWorkspace';
import { fetchAdminBookingDetail } from '../../services/adminService';
import { downloadTicketPdf, fetchDigitalTicket } from '../../services/ticketService';

const dateTime = (date) => `${formatDatePkt(date)} · ${formatTimePkt(date)} PKT`;
const paymentLabel = { succeeded: 'Paid', failed: 'Failed', unpaid: 'Unpaid' };

export default function AdminBookingDetailsPage() {
  const { reference } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const { notify, clear } = useAdminToasts();
  const [busy, setBusy] = useState('');
  const query = useAdminQuery(useCallback(() => fetchAdminBookingDetail(reference), [reference]));
  const booking = query.data?.booking;
  const parent = { to: '/admin/bookings', label: 'Bookings', state: state?.bookingList ? { bookingList: state.bookingList } : null };

  async function ticketAction(format) {
    if (busy) return;
    setBusy(format);
    const errorKey = `ticket-${reference}-${format}`;
    clear(errorKey);
    try {
      if (format === 'pdf') {
        await downloadTicketPdf(booking.bookingReference);
        notify('Ticket PDF downloaded.');
      } else {
        const { ticket } = await fetchDigitalTicket(booking.bookingReference);
        const verificationPath = new URL(ticket.verificationUrl, window.location.origin).pathname;
        if (!/^\/verify-ticket\/[A-Za-z0-9_-]+$/.test(verificationPath)) throw new Error('Ticket verification is unavailable.');
        navigate(verificationPath);
      }
    } catch (error) {
      notify(error.message || 'This ticket could not be opened.', { tone: 'error', key: errorKey });
    } finally {
      setBusy('');
    }
  }

  return <AdminLayout pageTitle="Booking details" heading={<AdminOperationHeading icon={Ticket} title="Booking details"
    description="Review the booking, screening and ticket record." />}>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
      <AdminBreadcrumb title="Booking details" parent={parent} />
      <div className="flex flex-wrap items-center gap-3">
        {booking && <span className="break-all text-sm font-semibold text-rose-200">{booking.bookingReference}</span>}
        <AdminButton to={parent.to} state={parent.state} icon={ArrowLeft}>Back to bookings</AdminButton>
      </div>
    </div>
    <AdminQueryState query={query} label="Loading booking details…" />
    {!query.loading && booking && <div className="space-y-4">
      <section className="admin-dashboard-panel flex flex-wrap items-center justify-between gap-3">
        <div><div className="mb-2 flex items-center gap-2 text-sm text-zinc-400">Booking status <AdminStatus status={booking.bookingStatus} /></div>
          <strong className="text-xl">{formatPkr(booking.totalAmount)}</strong>
          {booking.refundAmount != null && <p className="mt-1 text-sm text-zinc-300">Simulated refund <strong>{formatPkr(booking.refundAmount)}</strong> · {dateTime(booking.cancelledAt)}. All seats were released.</p>}
        </div>
        {booking.bookingStatus === 'confirmed' ? <div className="flex flex-wrap gap-2">
          <AdminButton to={`/tickets/${encodeURIComponent(booking.bookingReference)}`} icon={Ticket}>View digital ticket</AdminButton>
          <AdminButton variant="primary" icon={Download} disabled={Boolean(busy)} onClick={() => ticketAction('pdf')}>{busy === 'pdf' ? 'Downloading…' : 'Download ticket PDF'}</AdminButton>
          <AdminButton icon={QrCode} disabled={Boolean(busy)} onClick={() => ticketAction('verify')}>Verify ticket</AdminButton>
        </div> : <p className="text-sm text-zinc-400">Tickets are available for confirmed bookings.</p>}
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <AdminEditPanel title="Customer" icon={UserRound}>
          <div className="flex items-center gap-3"><AdminAvatar name={booking.customerName} />
            <div className="min-w-0"><strong className="break-words">{booking.customerName}</strong>
              <p className="break-all text-sm text-zinc-300">{booking.customerEmail}</p></div>
          </div>
          <p className="mt-3 text-xs text-zinc-400">Booked {dateTime(booking.createdAt)}</p>
        </AdminEditPanel>
        <AdminEditPanel title="Screening and venue" icon={MapPin}>
          <AdminMovieCell title={booking.movieTitle} poster={booking.posterPath}>{booking.ageRating} · {booking.screeningFormat}</AdminMovieCell>
          <p className="mt-3 break-words text-sm">{booking.cinemaName} · {booking.hallName}</p>
          <p className="break-words text-sm text-zinc-400">{[booking.cinemaAddress, booking.cinemaCity].filter(Boolean).join(' · ')}</p>
          <p className="mt-2 text-sm text-zinc-300">{dateTime(booking.showtimeStart)} – {formatTimePkt(booking.showtimeEnd)}</p>
        </AdminEditPanel>
        <AdminEditPanel title="Seats and booking prices" icon={Ticket}>
          <ul className="flex flex-wrap gap-2">{booking.seats.map((seat) => <li key={seat.label} className="rounded-lg border border-white/10 px-3 py-2 text-xs">
            {seat.label} · {seat.categoryName} · {formatPkr(seat.seatPrice)}</li>)}</ul>
          {!booking.seats.length && <p className="text-sm text-zinc-400">No seat details recorded.</p>}
        </AdminEditPanel>
        <AdminEditPanel title="Simulated payments" icon={CreditCard}>
          {!booking.payments.length && <p className="text-sm text-zinc-400">No payment recorded.</p>}
          <ul className="space-y-2">{booking.payments.map((payment) => <li key={payment.transactionRef} className="flex flex-wrap items-center gap-3 rounded-lg border border-white/10 p-2 text-sm">
            <AdminStatus status={payment.paymentStatus} label={paymentLabel[payment.paymentStatus]} />
            <span className="capitalize">{payment.paymentMethod}</span><strong>{formatPkr(payment.amount)}</strong>
            <span className="text-xs text-zinc-400">{dateTime(payment.createdAt)}</span>
          </li>)}</ul>
        </AdminEditPanel>
      </div>
    </div>}
  </AdminLayout>;
}
