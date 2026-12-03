import { useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronUp, X } from 'lucide-react';
import ReservationCountdown from '../ReservationCountdown';
import { formatPkr } from '../../utils/formatters';
import { availabilityFor, SEAT_AVAILABILITY } from './seatAvailability.js';

export default function AuditoriumBookingPanel({ preview, hovered, inspecting, reservation, selectedSeats, mutating, actionError, onToggleSeat, onContinue }) {
  const [expanded, setExpanded] = useState(false);
  const summaryId = useId();
  const lastExpiry = useRef(null);
  const seat = preview ?? hovered;
  const { status } = seat ?? {};
  const availability = availabilityFor(seat);
  const canCheckout = Boolean(reservation?.status === 'active' && Date.parse(reservation.expiresAt) > Date.now() && selectedSeats.length);
  const total = selectedSeats.reduce((sum, entry) => sum + (entry.price ?? 0), 0);
  const expiryNotice = !reservation && lastExpiry.current && lastExpiry.current <= Date.now()
    ? 'Your seat hold has expired. Please select your seats again.'
    : null;

  useLayoutEffect(() => {
    if (reservation?.expiresAt) lastExpiry.current = Date.parse(reservation.expiresAt);
    else if (lastExpiry.current > Date.now() + 1000) lastExpiry.current = null;
  }, [reservation]);

  return <section aria-label="Auditorium booking" className="pointer-events-auto w-full rounded-xl border border-white/15 bg-[#17131a]/95 p-3 shadow-2xl backdrop-blur-md sm:w-72">
    <div className="flex items-start justify-between gap-2">
      {seat ? <div className="min-w-0">
        <p aria-live="polite" className="font-semibold text-white" data-current-preview={preview ? `${seat.rowLabel}${seat.seatNumber}` : undefined}
          data-hovered-seat={hovered ? `${seat.rowLabel}${seat.seatNumber}` : undefined}>
          Seat {seat.rowLabel}{seat.seatNumber}{preview ? (inspecting ? ' details' : ' preview') : ''}
        </p>
        <p data-seat-details className="mt-0.5 text-neutral-200">
          Row {seat.rowLabel} · {seat.category?.name} · {seat.price == null ? 'Price unavailable' : formatPkr(seat.price)}
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-neutral-200" data-seat-availability={status || 'unavailable'}>
          <span className="size-2 rounded-full" style={{ backgroundColor: availability.dot }} aria-hidden="true" /> {availability.label}
        </p>
      </div> : <div>
        <p className="font-semibold text-white">Auditorium overview</p>
        <p className="mt-0.5 text-neutral-300">Click or tap a chair to preview it.</p>
      </div>}
      {preview && ['available', 'mine'].includes(status) && <button type="button" disabled={mutating}
        className={`min-h-10 shrink-0 rounded-lg px-2.5 font-semibold disabled:opacity-50 ${status === 'mine' ? 'border border-red-400/60 text-red-100 hover:bg-red-500/15' : 'bg-red-700 text-white hover:bg-red-600'}`}
        onClick={() => onToggleSeat(preview)}>{status === 'mine' ? 'Deselect Seat' : 'Select Seat'}</button>}
    </div>

    {(actionError || expiryNotice) && <p role="status" className="mt-2 text-red-200">{actionError || expiryNotice}</p>}
    {(!preview && !hovered) && <div aria-label="Seat availability legend" className="mt-2 flex flex-wrap gap-x-2.5 gap-y-1 text-neutral-200">
      {['available', 'mine', 'locked', 'booked'].map((key) => <span key={key} className="flex items-center gap-1">
        <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: SEAT_AVAILABILITY[key].dot }} />
        {key === 'locked' ? 'Held by others' : SEAT_AVAILABILITY[key].label}
      </span>)}
    </div>}

    <div className="mt-2 border-t border-white/12 pt-2">
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold text-white"><span data-selected-count={selectedSeats.length}>{selectedSeats.length} selected</span>
          <span className="ml-2 text-red-200" data-booking-total={total}>{formatPkr(total)}</span>
        </p>
        <button type="button" aria-controls={summaryId} aria-expanded={expanded}
          className="inline-flex min-h-8 items-center gap-1 rounded border border-white/15 px-2 text-neutral-200 sm:hidden"
          onClick={() => setExpanded((value) => !value)}>Booking summary <ChevronUp size={14} aria-hidden="true" className={expanded ? 'rotate-180' : ''} /></button>
      </div>
      <div id={summaryId} className={`${expanded ? 'block' : 'hidden'} mt-2 space-y-2 sm:block`}>
        {selectedSeats.length > 0 && <ul aria-label="Seats in your hold" className="flex flex-wrap gap-1">
          {selectedSeats.map((entry) => <li key={entry.id} className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-red-500/40 bg-red-950/70 pl-2 text-red-100">
            {entry.rowLabel}{entry.seatNumber}
            <button type="button" disabled={mutating} aria-label={`Release seat ${entry.rowLabel}${entry.seatNumber}`}
              className="grid size-7 place-items-center rounded-md hover:bg-white/10 disabled:opacity-50" onClick={() => onToggleSeat(entry)}><X size={12} /></button>
          </li>)}
        </ul>}
        {reservation?.expiresAt && <ReservationCountdown expiresAt={reservation.expiresAt} label="Seat hold" />}
      </div>
      <button type="button" disabled={!canCheckout || mutating} onClick={onContinue}
        className="mt-2 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-red-700 px-2 font-semibold text-white hover:bg-red-600 disabled:bg-white/10 disabled:text-neutral-400">
        Continue to Checkout <ArrowRight size={14} aria-hidden="true" />
      </button>
    </div>
  </section>;
}
