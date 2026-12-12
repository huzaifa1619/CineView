import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Film,
  Lock,
  MapPin,
  RotateCcw,
} from 'lucide-react';
import { useToasts } from '../components/Toasts';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import MovieImage from '../components/MovieImage';
import SeatMap from '../components/SeatMap';
import SeatLegend from '../components/SeatLegend';
import BookingSummaryPanel from '../components/BookingSummaryPanel';
import CustomerBackLink from '../components/CustomerBackLink';
import ScreeningFormatBadge from '../components/ScreeningFormatBadge';
import { returnState } from '../utils/customerNavigation';
import AuditoriumPreview from '../components/auditorium/AuditoriumPreview';
import { fetchShowtimeById } from '../services/showtimeService';
import {
  addSeatsToReservation,
  cancelReservation,
  createReservation,
  fetchHallSeats,
  removeSeatFromReservation,
} from '../services/seatService';
import { formatShowtimeDate, formatShowtimeTime } from '../utils/formatters';

const MAX_SEATS = 6;
const POLL_INTERVAL_MS = 5000;
const pktDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' });

function getActiveHold(response) {
  const hold = response.activeReservation;
  if (!hold || !(Date.parse(hold.expiresAt) > Date.now())) return null;
  return hold.seatIds.length >= 1 && hold.seatIds.length <= MAX_SEATS &&
    hold.seatIds.every((id) => response.seats.some((seat) => seat.id === id && seat.status === 'mine')) ? hold : null;
}

function BookingSteps({ currentStep = 2 }) {
  const steps = [
    { num: 1, label: 'Select Showtime' },
    { num: 2, label: 'Select Seats' },
    { num: 3, label: 'Checkout' },
  ];

  return (
    <div className="flex items-center gap-2 text-xs" aria-label="Booking progress">
      {steps.map((step, idx) => {
        const done = step.num < currentStep;
        const active = step.num === currentStep;
        return (
          <div key={step.num} className="flex items-center gap-2">
            <div className="flex items-center gap-1.5">
              <span
                className="w-5 h-5 rounded-full inline-flex items-center justify-center text-[11px] font-bold"
                style={{
                  background: done || active ? '#E50914' : 'rgba(255,255,255,0.08)',
                  color: done || active ? '#FFFFFF' : '#737373',
                }}
              >
                {done ? <Check size={11} /> : step.num}
              </span>
              <span
                className={active ? 'font-semibold text-white' : done ? 'text-neutral-300' : 'text-neutral-500'}
              >
                {step.label}
              </span>
            </div>
            {idx < steps.length - 1 && <ChevronRight size={13} className="text-neutral-600" />}
          </div>
        );
      })}
    </div>
  );
}

export default function SeatSelectionPage() {
  const [searchParams] = useSearchParams();
  const showtimeId = searchParams.get('showtimeId');
  return <SeatSelection key={showtimeId} showtimeId={showtimeId} />;
}

function SeatSelection({ showtimeId }) {
  const { notify, clear } = useToasts();
  const navigate = useNavigate();
  const location = useLocation();

  const [showtime, setShowtime] = useState(null);
  const [seats, setSeats] = useState([]);
  const [categories, setCategories] = useState([]);
  const [hallLayout, setHallLayout] = useState(null);
  const [reservation, setReservation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [holdWarning, setHoldWarning] = useState('');
  const [mutating, setMutating] = useState(false);

  const isMountedRef = useRef(true);
  const mutationPending = useRef(false);
  const availabilityVersion = useRef(0);
  const latestHold = useRef(null);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadInitialData = useCallback(async () => {
    if (!showtimeId) {
      setError('No showtime selected. Please choose a showtime from a movie page.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const [stRes, seatRes] = await Promise.all([
        fetchShowtimeById(showtimeId),
        fetchHallSeats(showtimeId),
      ]);
      if (!isMountedRef.current) return;
      setShowtime(stRes.showtime);
      setSeats(seatRes.seats || []);
      setCategories(seatRes.categories || []);
      setHallLayout(seatRes.layout);
      setReservation(getActiveHold(seatRes));
    } catch (err) {
      if (!isMountedRef.current) return;
      setError(err.message || 'Unable to load seat layout for this showtime.');
    } finally {
      if (isMountedRef.current) setLoading(false);
    }
  }, [showtimeId]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const refreshAvailability = useCallback(async (duringMutation = false) => {
    if (!showtimeId || loading || error || (mutationPending.current && !duringMutation)) return null;
    const version = ++availabilityVersion.current;
    try {
      const seatRes = await fetchHallSeats(showtimeId);
      if (!isMountedRef.current || version !== availabilityVersion.current) return null;
      setSeats(seatRes.seats || []);
      setCategories(seatRes.categories || []);
      setHallLayout(seatRes.layout);
      setReservation(getActiveHold(seatRes));
      return seatRes;
    } catch {
      // Silent background poll failure; user can still interact or retry
      return null;
    }
  }, [showtimeId, loading, error]);

  // 5-second availability polling + visibility refresh
  useEffect(() => {
    if (!showtimeId || loading || error) return;

    const timer = setInterval(refreshAvailability, POLL_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshAvailability();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [showtimeId, loading, error, refreshAvailability]);

  const selectedSeats = useMemo(
    () => reservation ? seats.filter((s) => s.status === 'mine') : [],
    [reservation, seats]
  );

  const selectedSeatIds = useMemo(
    () => new Set(selectedSeats.map((s) => s.id)),
    [selectedSeats]
  );

  function beginMutation() {
    mutationPending.current = true;
    availabilityVersion.current++;
    setMutating(true);
    clear('seat-selection');
    setHoldWarning('');
  }

  function finishMutation() {
    mutationPending.current = false;
    if (isMountedRef.current) setMutating(false);
  }

  const warnExpired = useCallback((hold) => {
    const message = 'Your 5-minute seat hold has expired. Please select your seats again.';
    setHoldWarning(message);
    notify('Seat hold expired. Select your seats again.', { tone: 'warning', key: 'reservation-expiry-' + hold?.id });
  }, [notify]);

  useEffect(() => {
    const previous = latestHold.current;
    latestHold.current = reservation;
    if (!reservation && previous && Date.parse(previous.expiresAt) <= Date.now()) warnExpired(previous);
  }, [reservation, warnExpired]);

  function seatNotice(message, tone = 'warning') {
    notify(message, { tone, duration: 6500, key: 'seat-selection' });
  }

  const handleSeatClick = async ({ id }) => {
    if (mutationPending.current) return;
    const seat = seats.find((entry) => entry.id === id);
    if (!seat || !['available', 'mine'].includes(seat.status)) {
      seatNotice('This seat is no longer available. Choose another seat.');
      return;
    }
    const isMine = seat.status === 'mine';
    if (!isMine && selectedSeats.length >= MAX_SEATS) {
      seatNotice(`You can select a maximum of ${MAX_SEATS} seats per reservation.`);
      return;
    }

    if ((isMine && !reservation?.id) || (reservation && Date.parse(reservation.expiresAt) <= Date.now())) {
      warnExpired(reservation);
      await refreshAvailability();
      return;
    }

    beginMutation();
    try {
      if (isMine && reservation?.id) {
        await removeSeatFromReservation(reservation.id, seat.id);
      } else if (!reservation?.id) {
        const res = await createReservation(Number(showtimeId), [seat.id]);
        if (isMountedRef.current) setReservation({
          id: res.reservationId,
          status: 'active',
          expiresAt: res.expiresAt,
        });
      } else {
        await addSeatsToReservation(reservation.id, [seat.id]);
      }

      if (!await refreshAvailability(true) && isMountedRef.current) {
        seatNotice('Could not refresh seat availability. The seat map will retry shortly.');
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      seatNotice(err.message || 'Unable to update seat selection.', err.status === 409 ? 'warning' : 'error');
      await refreshAvailability(true);
    } finally {
      finishMutation();
    }
  };

  const handleExpired = useCallback(() => {
    warnExpired(reservation);
    setReservation(null);
    refreshAvailability();
  }, [refreshAvailability, reservation, warnExpired]);

  const handleCancelAll = async () => {
    if (!reservation?.id || mutationPending.current) return;
    beginMutation();
    try {
      await cancelReservation(reservation.id);
      if (!isMountedRef.current) return;
      setReservation(null);
      notify('Reserved seats released.');
      await refreshAvailability(true);
    } catch (err) {
      seatNotice(err.message || 'Could not release reserved seats.', 'error');
    } finally {
      finishMutation();
    }
  };

  const handleContinue = async () => {
    if (!reservation?.id || selectedSeats.length === 0 || mutationPending.current) return;
    beginMutation();
    try {
      const current = await refreshAvailability(true);
      if (!isMountedRef.current) return;
      const hold = current?.activeReservation;
      if (!current) {
        seatNotice('Could not verify your seat hold. Please try again.');
      } else if (hold?.id !== reservation.id || Date.parse(hold.expiresAt) <= Date.now()) {
        warnExpired(reservation);
      } else if (hold.seatIds.length !== selectedSeats.length ||
        !hold.seatIds.every((id) => selectedSeatIds.has(id) && current.seats.some((seat) => seat.id === id && seat.status === 'mine'))) {
        seatNotice('Your selected seats changed. Review your seats before continuing.');
      } else {
        navigate(`/checkout?reservationId=${hold.id}`, { state: returnState(location) });
      }
    } finally {
      finishMutation();
    }
  };

  const movieFallback = showtime?.movie?.id ? `/movies/${showtime.movie.id}?${new URLSearchParams({
    cinemaId: showtime.cinema.id, date: pktDate.format(new Date(showtime.startTime)), showtime: showtime.id,
  })}#book-tickets` : '/movies';

  return (
    <div className="min-h-screen flex flex-col bg-[#080808]">
      <Navbar />

      <main className="flex-1 pt-20 pb-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-10">
          {/* Top Breadcrumb + Progress */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-5">
            <CustomerBackLink fallback={movieFallback} accept={(path) => /^\/movies\/\d+$/.test(path)}>Back to Showtimes</CustomerBackLink>
            <nav
              aria-label="Breadcrumb"
              className="flex flex-wrap items-center gap-2 text-xs"
              style={{ color: '#A3A3A3' }}
            >
              <Link to="/" className="hover:text-white transition-colors">
                Home
              </Link>
              <ChevronRight size={13} />
              <Link to="/movies" className="hover:text-white transition-colors">
                Movies
              </Link>
              {showtime?.movie && (
                <>
                  <ChevronRight size={13} />
                  <Link
                    to={`/movies/${showtime.movie.id}`}
                    className="hover:text-white transition-colors truncate max-w-[200px]"
                  >
                    {showtime.movie.title}
                  </Link>
                </>
              )}
              <ChevronRight size={13} />
              <span className="text-white font-medium">Select Seats</span>
            </nav>

            <BookingSteps currentStep={2} />
          </div>

          {loading ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-24 rounded-2xl bg-white/5 border border-white/10" />
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 h-[480px] rounded-2xl bg-white/5 border border-white/10" />
                <div className="lg:col-span-4 h-[480px] rounded-2xl bg-white/5 border border-white/10" />
              </div>
            </div>
          ) : error || !showtime ? (
            <div
              className="max-w-2xl mx-auto rounded-2xl p-8 border text-center space-y-4 my-10"
              style={{
                background: 'rgba(18, 18, 20, 0.85)',
                borderColor: 'rgba(255,255,255,0.1)',
              }}
            >
              <div className="w-14 h-14 rounded-full mx-auto flex items-center justify-center bg-white/5 border border-white/10">
                <Film size={24} className="text-[#E50914]" />
              </div>
              <h1 className="text-xl font-bold text-white">Showtime Unavailable</h1>
              <p className="text-sm" style={{ color: '#A3A3A3' }}>
                {error || 'Could not load seats for this showtime.'}
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                {showtimeId && (
                  <button
                    type="button"
                    onClick={loadInitialData}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold border border-white/20 text-white hover:bg-white/10"
                  >
                    <RotateCcw size={13} />
                    Retry
                  </button>
                )}
                <Link
                  to="/movies"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold cv-btn-primary"
                >
                  Browse Movies
                </Link>
              </div>
            </div>
          ) : (
            <>
              {/* Showtime Header Bar */}
              <section
                className="rounded-2xl p-4 sm:p-5 border mb-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(24,24,27,0.92) 0%, rgba(16,16,18,0.92) 100%)',
                  borderColor: 'rgba(255,255,255,0.1)',
                }}
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-12 h-16 rounded-lg overflow-hidden flex-shrink-0 bg-white/5 border border-white/10">
                    <MovieImage
                      src={showtime.movie?.posterPath}
                      alt={showtime.movie?.title || 'Movie poster'}
                      eager
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-lg sm:text-xl font-extrabold text-white truncate">
                      {showtime.movie?.title}
                    </h1>
                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs bg-white/5 border border-white/10 text-neutral-300">
                        <Calendar size={12} className="text-[#E50914]" />
                        {formatShowtimeDate(showtime.startTime)}
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs bg-white/5 border border-white/10 text-neutral-300">
                        <Clock size={12} className="text-[#E50914]" />
                        {formatShowtimeTime(showtime.startTime)}
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs bg-white/5 border border-white/10 text-neutral-300">
                        <MapPin size={12} className="text-[#E50914]" />
                        {showtime.cinema?.name}
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs bg-white/5 border border-white/10 text-neutral-300">
                        <Film size={12} className="text-[#E50914]" />
                        {showtime.hall?.hallType &&
                        showtime.hall?.name &&
                        !showtime.hall.name.toLowerCase().includes(showtime.hall.hallType.toLowerCase())
                          ? `${showtime.hall.name} (${showtime.hall.hallType})`
                          : showtime.hall?.name}
                      </span>
                      <ScreeningFormatBadge format={showtime.hall?.screeningFormat} />
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 flex-shrink-0">
                  <div
                    className="flex items-center gap-2 px-3 py-2 rounded-xl border text-xs"
                    style={{
                      background: 'rgba(255,255,255,0.03)',
                      borderColor: 'rgba(255,255,255,0.1)',
                      color: '#A3A3A3',
                    }}
                  >
                    <Lock size={13} className="text-[#E50914]" />
                    <span>
                      {reservation?.expiresAt
                        ? 'Seats held for 5 minutes'
                        : 'Select seats to start 05:00 hold'}
                    </span>
                  </div>
                </div>
              </section>

              {holdWarning && (
                <div
                  role="alert"
                  className="mb-5 rounded-xl px-4 py-3 border flex items-center gap-2.5 text-xs font-medium"
                  style={{
                    background: 'rgba(229, 9, 20, 0.12)',
                    borderColor: 'rgba(229, 9, 20, 0.45)',
                    color: '#FCA5A5',
                  }}
                >
                  <AlertCircle size={16} className="flex-shrink-0 text-[#E50914]" />
                  <span>{holdWarning}</span>
                </div>
              )}

              {/* Main Seat Map + Booking Summary Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left: Dominant Premium Auditorium */}
                <section
                  className="lg:col-span-8 xl:col-span-9 rounded-2xl p-5 sm:p-7 border"
                  style={{
                    background:
                      'radial-gradient(ellipse at 50% 0%, rgba(34, 37, 46, 0.72) 0%, rgba(14, 14, 17, 0.96) 75%)',
                    borderColor: 'rgba(255,255,255,0.1)',
                    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05), 0 20px 50px rgba(0,0,0,0.45)',
                    backdropFilter: 'blur(16px)',
                  }}
                  aria-label="Cinema Seat Map"
                >
                  {/* Auditorium Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5 pb-4 border-b border-white/10">
                    <div>
                      <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                        Select Your Seats
                      </h2>
                      <p className="text-xs text-neutral-400 mt-0.5">
                        Choose your preferred seats &bull; Maximum {MAX_SEATS} seats per reservation
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      {hallLayout && <AuditoriumPreview key={showtime.id} showtime={showtime} seats={seats} metadata={hallLayout}
                        reservation={reservation} selectedSeatIds={selectedSeatIds} selectedSeats={selectedSeats}
                        mutating={mutating} actionError={holdWarning} onToggleSeat={handleSeatClick} onContinue={handleContinue} />}
                    </div>
                  </div>

                  {/* Centered Semi-3D Seat Map */}
                  <SeatMap
                    seats={seats}
                    selectedSeatIds={selectedSeatIds}
                    onSeatClick={handleSeatClick}
                    maxSeats={MAX_SEATS}
                  />

                  {/* Seat Legend Beneath Seating Map */}
                  <div className="mt-5">
                    <SeatLegend categories={categories} />
                  </div>

                  <div className="mt-4 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-400">
                    <span>Availability refreshes automatically every 5 seconds.</span>
                    {selectedSeats.length > 0 && (
                      <button
                        type="button"
                        onClick={handleCancelAll}
                        disabled={mutating}
                        className="text-xs font-semibold text-[#FF4D58] hover:underline disabled:opacity-50"
                      >
                        Clear Selection
                      </button>
                    )}
                  </div>
                </section>

                {/* Right: Sticky Booking Summary */}
                <aside className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-24">
                  <BookingSummaryPanel
                    showtime={showtime}
                    selectedSeats={selectedSeats}
                    reservation={reservation}
                    onRemoveSeat={handleSeatClick}
                    onContinue={handleContinue}
                    onExpired={handleExpired}
                    submitting={mutating}
                  />
                </aside>
              </div>
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
