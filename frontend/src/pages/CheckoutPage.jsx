import { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  CreditCard,
  Film,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import MovieImage from '../components/MovieImage';
import ReservationCountdown from '../components/ReservationCountdown';
import { getReservation } from '../services/seatService';
import { formatPkr, formatShowtimeDate, formatShowtimeTime } from '../utils/formatters';

function CheckoutSteps() {
  const steps = [
    { num: 1, label: 'Select Showtime', done: true },
    { num: 2, label: 'Select Seats', done: true },
    { num: 3, label: 'Checkout', active: true },
  ];

  return (
    <div className="flex items-center gap-2 text-xs" aria-label="Booking progress">
      {steps.map((step, idx) => (
        <div key={step.num} className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span
              className="w-5 h-5 rounded-full inline-flex items-center justify-center text-[11px] font-bold"
              style={{ background: '#E50914', color: '#FFFFFF' }}
            >
              {step.done ? <Check size={11} /> : step.num}
            </span>
            <span className={step.active ? 'font-semibold text-white' : 'text-neutral-300'}>
              {step.label}
            </span>
          </div>
          {idx < steps.length - 1 && <ChevronRight size={13} className="text-neutral-600" />}
        </div>
      ))}
    </div>
  );
}

export default function CheckoutPage() {
  const [searchParams] = useSearchParams();
  const reservationId = searchParams.get('reservationId');

  const [reservation, setReservation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);

  const loadReservation = useCallback(async () => {
    if (!reservationId) {
      setError('No reservation ID provided.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await getReservation(reservationId);
      setReservation(res.reservation);
      if (res.reservation?.status !== 'active') {
        setExpired(true);
      }
    } catch (err) {
      setError(err.message || 'Unable to load reservation.');
    } finally {
      setLoading(false);
    }
  }, [reservationId]);

  useEffect(() => {
    loadReservation();
  }, [loadReservation]);

  return (
    <div className="min-h-screen flex flex-col bg-[#080808]">
      <Navbar />

      <main className="flex-1 pt-20 pb-14">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-6">
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-neutral-400">
              <Link to="/" className="hover:text-white">Home</Link>
              <ChevronRight size={13} />
              <Link to="/movies" className="hover:text-white">Movies</Link>
              <ChevronRight size={13} />
              <span className="text-white font-medium">Checkout</span>
            </nav>
            <CheckoutSteps />
          </div>

          {loading ? (
            <div className="h-72 rounded-2xl bg-white/5 border border-white/10 animate-pulse" />
          ) : error || !reservation ? (
            <div
              className="rounded-2xl p-8 border text-center space-y-4"
              style={{
                background: 'rgba(18, 18, 20, 0.88)',
                borderColor: 'rgba(255,255,255,0.1)',
              }}
            >
              <h1 className="text-xl font-bold text-white">Reservation Not Found</h1>
              <p className="text-sm text-neutral-400">{error || 'This reservation could not be loaded.'}</p>
              <Link
                to="/movies"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-xs font-bold cv-btn-primary"
              >
                Browse Movies
              </Link>
            </div>
          ) : (
            <div
              className="rounded-2xl border overflow-hidden"
              style={{
                background: 'rgba(18, 18, 20, 0.9)',
                borderColor: 'rgba(255,255,255,0.1)',
                backdropFilter: 'blur(16px)',
              }}
            >
              {/* Header */}
              <div className="px-6 py-5 border-b border-white/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-1 h-5 rounded-full bg-[#E50914]" />
                    <h1 className="text-xl font-extrabold text-white">Checkout Summary</h1>
                  </div>
                  <p className="text-xs text-neutral-400 mt-1">
                    Reservation #{reservation.id} &bull; Authoritative backend pricing
                  </p>
                </div>

                {reservation.status === 'active' && !expired ? (
                  <ReservationCountdown
                    expiresAt={reservation.expiresAt}
                    onExpired={() => setExpired(true)}
                  />
                ) : (
                  <span className="px-3 py-1.5 rounded-lg text-xs font-bold bg-red-950/60 border border-red-500/40 text-red-300">
                    Reservation {reservation.status === 'expired' || expired ? 'Expired' : reservation.status}
                  </span>
                )}
              </div>

              {/* Movie & Showtime */}
              <div className="p-6 border-b border-white/10 flex flex-col sm:flex-row gap-5">
                <div className="w-20 h-28 rounded-xl overflow-hidden flex-shrink-0 bg-white/5 border border-white/10">
                  <MovieImage
                    src={reservation.movie?.posterPath}
                    alt={reservation.movie?.title || 'Movie poster'}
                    eager
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="space-y-2">
                  <h2 className="text-lg font-bold text-white">{reservation.movie?.title}</h2>
                  <div className="flex flex-wrap gap-3 text-xs text-neutral-300">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin size={13} className="text-[#E50914]" />
                      {reservation.showtime?.cinemaName}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Film size={13} className="text-[#E50914]" />
                      {reservation.showtime?.hallType &&
                      reservation.showtime?.hallName &&
                      !reservation.showtime.hallName
                        .toLowerCase()
                        .includes(reservation.showtime.hallType.toLowerCase())
                        ? `${reservation.showtime.hallName} (${reservation.showtime.hallType})`
                        : reservation.showtime?.hallName}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar size={13} className="text-[#E50914]" />
                      {formatShowtimeDate(reservation.showtime?.startTime)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock size={13} className="text-[#E50914]" />
                      {formatShowtimeTime(reservation.showtime?.startTime)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Reserved Seats Breakdown */}
              <div className="p-6 border-b border-white/10 space-y-3">
                <h3 className="text-sm font-semibold text-white">
                  Reserved Seats ({reservation.seats?.length || 0})
                </h3>
                <div className="divide-y divide-white/5 rounded-xl border border-white/10 bg-white/[0.02]">
                  {reservation.seats?.map((s) => (
                    <div key={s.id} className="px-4 py-3 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-3">
                        <span className="px-2.5 py-1 rounded-md font-bold text-white bg-[#E50914]/20 border border-[#E50914]/40">
                          {s.rowLabel}{s.seatNumber}
                        </span>
                        <span className="text-neutral-300">{s.category?.name}</span>
                      </div>
                      <span className="font-semibold text-white">{formatPkr(s.pricePaid)}</span>
                    </div>
                  ))}
                </div>

                <div className="pt-3 flex items-center justify-between">
                  <span className="text-base font-bold text-white">Total Amount</span>
                  <span className="text-2xl font-black text-[#E50914]">
                    {formatPkr(reservation.totalAmount)}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <Link
                  to={`/booking?showtimeId=${reservation.showtimeId}`}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold border border-white/15 text-neutral-200 hover:bg-white/5 transition-colors"
                >
                  <ArrowLeft size={14} />
                  Back to Seat Selection
                </Link>

                <div className="flex flex-col items-end gap-1.5">
                  <button
                    type="button"
                    disabled
                    className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl text-sm font-bold bg-[#E50914]/50 text-white/70 cursor-not-allowed border border-[#E50914]/30"
                  >
                    <CreditCard size={16} />
                    Complete Booking (Module 5)
                  </button>
                  <span className="inline-flex items-center gap-1 text-[11px] text-neutral-400">
                    <ShieldCheck size={12} className="text-[#E50914]" />
                    Payment processing will be enabled in Module 5.
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
