import { ArrowRight, Calendar, Clock, MapPin, Film, X } from 'lucide-react';
import MovieImage from './MovieImage.jsx';
import ReservationCountdown from './ReservationCountdown.jsx';
import { formatDuration, formatPkr, formatShowtimeDate, formatShowtimeTime } from '../utils/formatters';

export default function BookingSummaryPanel({
  showtime,
  selectedSeats,
  reservation,
  onRemoveSeat,
  onContinue,
  onExpired,
  submitting = false,
}) {
  if (!showtime) return null;

  const { movie, cinema, hall } = showtime;

  // Group selected seats by category for pricing breakdown
  const categoryBreakdown = {};
  for (const seat of selectedSeats) {
    const key = seat.category.name;
    if (!categoryBreakdown[key]) {
      categoryBreakdown[key] = { count: 0, priceEach: seat.price ?? 0, color: seat.category.color };
    }
    categoryBreakdown[key].count++;
  }

  const totalAmount = selectedSeats.reduce((sum, s) => sum + (s.price ?? 0), 0);
  const canContinue = selectedSeats.length > 0 && reservation?.status === 'active';

  return (
    <div
      className="rounded-2xl border overflow-hidden"
      style={{
        background: 'rgba(18, 18, 20, 0.9)',
        borderColor: 'rgba(255,255,255,0.1)',
        backdropFilter: 'blur(16px)',
      }}
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-white/10">
        <div className="flex items-center gap-2 mb-3">
          <span className="w-1 h-5 rounded-full bg-[#E50914]" />
          <h2 className="text-base font-bold text-white">Booking Summary</h2>
        </div>

        {/* Movie info */}
        <div className="flex items-center gap-3">
          <div className="w-12 h-16 rounded-lg overflow-hidden flex-shrink-0 bg-white/5">
            <MovieImage
              src={movie?.posterPath}
              alt={movie?.title || 'Movie poster'}
              eager
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white leading-tight truncate">{movie?.title}</p>
            <p className="text-xs mt-1" style={{ color: '#A3A3A3' }}>
              {movie?.durationMinutes ? formatDuration(movie.durationMinutes) : ''}
              {movie?.ageRating ? ` • ${movie.ageRating}` : ''}
            </p>
          </div>
        </div>
      </div>

      {/* Showtime details */}
      <div className="px-5 py-3 border-b border-white/10 space-y-1.5">
        <div className="flex items-center gap-2 text-xs" style={{ color: '#A3A3A3' }}>
          <MapPin size={12} style={{ color: '#E50914', flexShrink: 0 }} />
          <span className="truncate">{cinema?.name}</span>
        </div>
        <div className="flex items-center gap-2 text-xs" style={{ color: '#A3A3A3' }}>
          <Film size={12} style={{ color: '#E50914', flexShrink: 0 }} />
          <span>
            {hall?.hallType && hall?.name && !hall.name.toLowerCase().includes(hall.hallType.toLowerCase())
              ? `${hall.name} (${hall.hallType})`
              : hall?.name}
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs" style={{ color: '#A3A3A3' }}>
          <Calendar size={12} style={{ color: '#E50914', flexShrink: 0 }} />
          <span>{formatShowtimeDate(showtime.startTime)}</span>
        </div>
        <div className="flex items-center gap-2 text-xs" style={{ color: '#A3A3A3' }}>
          <Clock size={12} style={{ color: '#E50914', flexShrink: 0 }} />
          <span>{formatShowtimeTime(showtime.startTime)}</span>
        </div>
      </div>

      {/* Selected seats */}
      <div className="px-5 py-3 border-b border-white/10">
        <div className="flex items-center gap-2 mb-2">
          <span className="text-xs font-semibold text-white">
            Selected Seats ({selectedSeats.length})
          </span>
        </div>

        {selectedSeats.length === 0 ? (
          <p className="text-xs" style={{ color: '#6B7280' }}>No seats selected yet.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5 mb-3">
            {selectedSeats.map((seat) => (
              <span
                key={seat.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold text-white"
                style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.14)' }}
              >
                {seat.rowLabel}{seat.seatNumber}
                {onRemoveSeat && (
                  <button
                    type="button"
                    onClick={() => onRemoveSeat(seat)}
                    aria-label={`Remove seat ${seat.rowLabel}${seat.seatNumber}`}
                    className="text-neutral-400 hover:text-white transition-colors"
                  >
                    <X size={12} />
                  </button>
                )}
              </span>
            ))}
          </div>
        )}

        {/* Category breakdown */}
        {Object.entries(categoryBreakdown).map(([catName, { count, priceEach, color }]) => (
          <div key={catName} className="flex items-center justify-between text-xs py-0.5">
            <span style={{ color: '#A3A3A3' }}>{catName} × {count}</span>
            <span style={{ color: '#E5E5E5' }}>
              PKR {(priceEach * count).toLocaleString()}
            </span>
          </div>
        ))}
      </div>

      {/* Total */}
      <div className="px-5 py-3 border-b border-white/10 flex items-center justify-between">
        <span className="text-sm font-bold text-white">Total Amount</span>
        <span className="text-lg font-black" style={{ color: '#E50914' }}>
          {formatPkr(totalAmount)}
        </span>
      </div>

      {/* Countdown */}
      {reservation?.expiresAt && (
        <div className="px-5 py-3 border-b border-white/10">
          <ReservationCountdown expiresAt={reservation.expiresAt} onExpired={onExpired} />
        </div>
      )}

      {/* CTA */}
      <div className="px-5 py-4">
        <button
          type="button"
          disabled={!canContinue}
          onClick={onContinue}
          className="w-full cv-btn-primary flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none"
        >
          Continue to Payment
          <ArrowRight size={16} />
        </button>
        {!canContinue && selectedSeats.length === 0 && (
          <p className="text-center text-xs mt-2" style={{ color: '#6B7280' }}>
            Select seats to continue
          </p>
        )}
      </div>
    </div>
  );
}
