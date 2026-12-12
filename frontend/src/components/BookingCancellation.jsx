import { useEffect, useRef, useState } from 'react';
import { useToasts } from './Toasts';
import MovieImage from './MovieImage';
import { useScrollLock } from '../hooks/useScrollLock';
import { cancelCustomerBooking } from '../services/ticketService';
import { formatPkr, formatShowtimeDate, formatShowtimeTime } from '../utils/formatters';

const secondary = 'rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-neutral-200 hover:bg-white/10 disabled:opacity-60';

function CancellationDialog({ booking, onClose, onCancelled }) {
  const dialog = useRef(null);
  const [pending, setPending] = useState(false);
  const { notify, registerDialog } = useToasts();
  useScrollLock();
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    const unregister = registerDialog(element);
    return () => { unregister(); element.close(); };
  }, [registerDialog]);

  async function confirm() {
    if (pending) return;
    setPending(true);
    try {
      const result = await cancelCustomerBooking(booking.bookingReference);
      notify('Booking cancelled. Your full simulated refund has been recorded.');
      onCancelled(result);
    } catch (failure) {
      notify(`Booking could not be cancelled. ${failure.message}`, { tone: 'error' });
      setPending(false);
    }
  }

  return <dialog ref={dialog} aria-label="Cancel booking" onCancel={(event) => { event.preventDefault(); if (!pending) onClose(); }}
    className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-auto rounded-2xl border border-white/15 bg-[#151316] p-5 text-white shadow-2xl backdrop:bg-black/75 sm:p-6">
    <h2 className="text-xl font-bold">Cancel booking?</h2>
    <div className="my-4 flex gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
      <MovieImage src={booking.movie.posterPath} alt="" className="h-20 w-14 shrink-0 rounded-lg object-cover" />
      <div className="min-w-0 space-y-1 text-sm">
        <h3 className="font-semibold text-white">{booking.movie.title}</h3>
        <p className="text-neutral-300">{booking.showtime.cinemaName} · {booking.showtime.hallName}</p>
        <p className="text-neutral-300">{formatShowtimeDate(booking.showtime.startTime)} · {formatShowtimeTime(booking.showtime.startTime)} PKT</p>
        <p className="text-neutral-300">Seats {booking.seats.map((seat) => `${seat.rowLabel}${seat.seatNumber}`).join(', ')}</p>
      </div>
    </div>
    <dl className="grid grid-cols-2 gap-3 text-sm">
      <div><dt className="text-neutral-300">Original amount</dt><dd className="font-bold">{formatPkr(booking.totalAmount)}</dd></div>
      <div><dt className="text-neutral-300">Simulated refund</dt><dd className="font-bold text-emerald-300">{formatPkr(booking.totalAmount)}</dd></div>
    </dl>
    <p className="my-4 text-sm text-neutral-300">Cancel at least two hours before screening for a full simulated refund. This cancels the entire booking and invalidates every ticket.</p>
    <div className="flex flex-wrap justify-end gap-2">
      <button type="button" className={secondary} onClick={onClose} disabled={pending} autoFocus>Keep Booking</button>
      <button type="button" className="cv-btn-primary rounded-xl px-4 py-2 text-xs font-bold" onClick={confirm} disabled={pending}>
        {pending ? 'Cancelling…' : 'Confirm Cancellation'}
      </button>
    </div>
  </dialog>;
}

export default function BookingCancellation({ booking, onCancelled }) {
  const [open, setOpen] = useState(false);
  const policy = booking.cancellation;
  if (!policy) return null;
  if (!policy.canCancel) {
    return <p className="text-xs text-neutral-400">{policy.refundAmount != null
      ? `Simulated refund: ${formatPkr(policy.refundAmount)}`
      : policy.reason}</p>;
  }

  return <>
    <button type="button" className={secondary} onClick={() => setOpen(true)}>Cancel Booking</button>
    {open && <CancellationDialog booking={booking} onClose={() => setOpen(false)} onCancelled={(result) => {
      setOpen(false);
      onCancelled(result);
    }} />}
  </>;
}
