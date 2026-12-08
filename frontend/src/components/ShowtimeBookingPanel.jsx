import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, ChevronDown, Clock, MapPin } from 'lucide-react';
import { fetchLocations, fetchCinemas, fetchCinemaById, fetchShowtimes } from '../services/showtimeService';
import {
  formatReleaseDate,
  formatShowtimeTime,
  getPakistan7DayRange,
} from '../utils/formatters';

function StepHeading({ number, title }) {
  return (
    <div className="flex items-center gap-2.5 mb-3">
      <span
        className="w-6 h-6 rounded-full inline-flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
        style={{ background: '#E50914' }}
      >
        {number}
      </span>
      <h3 className="text-sm font-semibold text-white">{title}</h3>
    </div>
  );
}

export default function ShowtimeBookingPanel({ movie, onContinue, cinemaId, initialDate }) {
  const days = useMemo(() => getPakistan7DayRange(initialDate), [initialDate]);
  const scoped = cinemaId !== null && cinemaId !== undefined;

  const [locations, setLocations] = useState([]);
  const [selectedLocation, setSelectedLocation] = useState('');
  const [loadingLocations, setLoadingLocations] = useState(true);

  const [cinemas, setCinemas] = useState([]);
  const [selectedCinemaId, setSelectedCinemaId] = useState(null);
  const [loadingCinemas, setLoadingCinemas] = useState(false);

  const [selectedDate, setSelectedDate] = useState(days.some((day) => day.dateStr === initialDate) ? initialDate : days[0]?.dateStr || '');

  const [showtimes, setShowtimes] = useState([]);
  const [selectedShowtimeId, setSelectedShowtimeId] = useState(null);
  const [loadingShowtimes, setLoadingShowtimes] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isComingSoon = movie?.status !== 'now_showing';

  // Load available locations on mount (only for now_showing movies)
  useEffect(() => {
    if (isComingSoon) return;
    let cancelled = false;
    setLoadingLocations(true);
    setErrorMsg('');

    if (scoped) {
      const controller = new AbortController();
      fetchCinemaById(cinemaId, { signal: controller.signal }).then(({ cinema }) => {
        if (controller.signal.aborted) return;
        setLocations([cinema.city]);
        setSelectedLocation(cinema.city);
        setCinemas([cinema]);
        setSelectedCinemaId(cinema.id);
      }).catch(() => {
        if (!controller.signal.aborted) setErrorMsg('This cinema is unavailable. Return to Nearby Cinemas to choose another.');
      }).finally(() => {
        if (!controller.signal.aborted) setLoadingLocations(false);
      });
      return () => controller.abort();
    }

    fetchLocations()
      .then((res) => {
        if (cancelled) return;
        const locs = res.locations || [];
        setLocations(locs);
        if (locs.length > 0) {
          setSelectedLocation(locs[0]);
        }
      })
      .catch((err) => {
        if (!cancelled) setErrorMsg(err.message || 'Unable to load cinema locations.');
      })
      .finally(() => {
        if (!cancelled) setLoadingLocations(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isComingSoon, scoped, cinemaId]);

  // Load cinemas when location changes; reset dependent cinema & showtime
  useEffect(() => {
    if (scoped || isComingSoon || !selectedLocation) return;
    let cancelled = false;
    setLoadingCinemas(true);
    setCinemas([]);
    setSelectedCinemaId(null);
    setSelectedShowtimeId(null);
    setShowtimes([]);
    setErrorMsg('');

    fetchCinemas(selectedLocation)
      .then((res) => {
        if (cancelled) return;
        const list = res.cinemas || [];
        setCinemas(list);
        if (list.length > 0) {
          setSelectedCinemaId(list[0].id);
        }
      })
      .catch((err) => {
        if (!cancelled) setErrorMsg(err.message || 'Unable to load cinemas.');
      })
      .finally(() => {
        if (!cancelled) setLoadingCinemas(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isComingSoon, scoped, selectedLocation]);

  // Load showtimes when movie, cinema, or date changes; reset selected showtime
  useEffect(() => {
    if (isComingSoon || !movie?.id || !selectedCinemaId || !selectedDate) {
      setShowtimes([]);
      setSelectedShowtimeId(null);
      return;
    }

    let cancelled = false;
    setLoadingShowtimes(true);
    setSelectedShowtimeId(null);
    setErrorMsg('');

    fetchShowtimes({
      movieId: movie.id,
      cinemaId: selectedCinemaId,
      date: selectedDate,
    })
      .then((res) => {
        if (cancelled) return;
        setShowtimes(res.showtimes || []);
      })
      .catch((err) => {
        if (!cancelled) {
          setShowtimes([]);
          setErrorMsg(err.message || 'Unable to load showtimes.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingShowtimes(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isComingSoon, movie?.id, selectedCinemaId, selectedDate]);

  if (isComingSoon) {
    return (
      <section
        className="rounded-2xl p-6 sm:p-7 border"
        style={{
          background: 'rgba(18, 18, 20, 0.82)',
          borderColor: 'rgba(255, 255, 255, 0.1)',
          backdropFilter: 'blur(16px)',
        }}
        aria-label="Booking Status"
      >
        <div className="flex items-center gap-3 mb-4">
          <span className="w-1 h-6 rounded-full bg-[#E50914]" />
          <h2 className="text-xl font-bold text-white">Ticket Booking</h2>
        </div>

        <div
          className="rounded-xl p-6 border text-center space-y-3"
          style={{
            background: 'rgba(255, 255, 255, 0.03)',
            borderColor: 'rgba(255, 255, 255, 0.08)',
          }}
        >
          <div
            className="w-12 h-12 rounded-full mx-auto flex items-center justify-center"
            style={{ background: 'rgba(229, 9, 20, 0.14)', border: '1px solid rgba(229, 9, 20, 0.35)' }}
          >
            <Calendar size={22} className="text-[#E50914]" />
          </div>
          <h3 className="text-lg font-bold text-white">Coming Soon to Cinemas</h3>
          <p className="text-sm max-w-md mx-auto" style={{ color: '#A3A3A3' }}>
            Showtimes and ticket booking for <span className="text-white font-medium">{movie.title}</span> are
            not yet available. Scheduled release:{' '}
            <span className="text-white font-semibold">{formatReleaseDate(movie.releaseDate)}</span>.
          </p>
          <div className="pt-2">
            <Link
              to="/movies?status=now_showing"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold cv-btn-primary"
            >
              Browse Now Showing Movies
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const selectedShowtime = showtimes.find((s) => s.id === selectedShowtimeId) || null;
  const canContinue = Boolean(
    selectedLocation && selectedCinemaId && selectedDate && selectedShowtime
  );

  return (
    <section
      className="rounded-2xl p-6 sm:p-7 border space-y-6"
      style={{
        background: 'rgba(18, 18, 20, 0.84)',
        borderColor: 'rgba(255, 255, 255, 0.1)',
        backdropFilter: 'blur(16px)',
        boxShadow: '0 20px 50px rgba(0, 0, 0, 0.55)',
      }}
      aria-label="Book Tickets"
      id="book-tickets"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <span className="w-1 h-6 rounded-full bg-[#E50914]" />
          <h2 className="text-xl font-bold text-white">Book Tickets</h2>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-medium" style={{ color: '#A3A3A3' }}>
            Step 1 of 3
          </span>
          <div className="w-20 h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full w-1/3 rounded-full bg-[#E50914]" />
          </div>
        </div>
      </div>

      {errorMsg && (
        <div
          className="px-4 py-3 rounded-xl text-xs border"
          style={{
            background: 'rgba(229, 9, 20, 0.12)',
            borderColor: 'rgba(229, 9, 20, 0.45)',
            color: '#FF7078',
          }}
        >
          {errorMsg}
        </div>
      )}

      {/* Step 1: Select Location */}
      <div>
        <StepHeading number={1} title="Select Location" />
        <div className="relative">
          <select
            aria-label="Select Location"
            value={selectedLocation}
            disabled={scoped || loadingLocations || locations.length === 0}
            onChange={(e) => setSelectedLocation(e.target.value)}
            className="w-full appearance-none rounded-xl px-4 py-3 pr-10 text-sm font-medium text-white border outline-none transition-colors focus:border-[#E50914] disabled:opacity-60"
            style={{
              background: 'rgba(255, 255, 255, 0.05)',
              borderColor: 'rgba(255, 255, 255, 0.14)',
            }}
          >
            {loadingLocations ? (
              <option value="" className="bg-[#121212] text-white">
                Loading locations...
              </option>
            ) : locations.length === 0 ? (
              <option value="" className="bg-[#121212] text-white">
                No active locations available
              </option>
            ) : (
              locations.map((city) => (
                <option key={city} value={city} className="bg-[#121212] text-white">
                  {city}
                </option>
              ))
            )}
          </select>
          <ChevronDown
            size={16}
            className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400"
          />
        </div>
      </div>

      {/* Step 2: Select Cinema */}
      <div>
        <StepHeading number={2} title="Select Cinema" />
        {loadingCinemas ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[1, 2].map((n) => (
              <div key={n} className="h-20 rounded-xl bg-white/5 animate-pulse" />
            ))}
          </div>
        ) : cinemas.length === 0 ? (
          <p className="text-xs text-neutral-400 py-2">
            No cinemas found for this location.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {cinemas.map((cinema) => {
              const active = cinema.id === selectedCinemaId;
              return (
                <button
                  key={cinema.id}
                  type="button"
                  onClick={() => setSelectedCinemaId(cinema.id)}
                  disabled={scoped}
                  aria-pressed={active}
                  className="text-left rounded-xl p-3.5 border transition-all flex items-start gap-3"
                  style={{
                    background: active ? 'rgba(229, 9, 20, 0.14)' : 'rgba(255, 255, 255, 0.03)',
                    borderColor: active ? '#E50914' : 'rgba(255, 255, 255, 0.12)',
                    boxShadow: active ? '0 0 20px rgba(229, 9, 20, 0.2)' : 'none',
                  }}
                >
                  <span
                    className="mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center flex-shrink-0"
                    style={{
                      borderColor: active ? '#E50914' : 'rgba(255, 255, 255, 0.3)',
                    }}
                  >
                    {active && <span className="w-2 h-2 rounded-full bg-[#E50914]" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white leading-snug">{cinema.name}</p>
                    <p
                      className="text-[11px] mt-1 flex items-start gap-1 leading-snug"
                      style={{ color: '#A3A3A3' }}
                    >
                      <MapPin size={11} className="mt-0.5 flex-shrink-0 text-neutral-500" />
                      <span>{cinema.address}</span>
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Step 3: Select Date */}
      <div>
        <StepHeading number={3} title="Select Date" />
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
          {days.map((day) => {
            const active = day.dateStr === selectedDate;
            return (
              <button
                key={day.dateStr}
                type="button"
                onClick={() => {
                  if (day.dateStr === selectedDate) return;
                  setSelectedShowtimeId(null);
                  setSelectedDate(day.dateStr);
                }}
                aria-pressed={active}
                data-date={day.dateStr}
                className="rounded-xl py-2.5 px-2 text-center border transition-all"
                style={{
                  background: active ? '#E50914' : 'rgba(255, 255, 255, 0.04)',
                  borderColor: active ? '#E50914' : 'rgba(255, 255, 255, 0.12)',
                  boxShadow: active ? '0 6px 18px rgba(229, 9, 20, 0.35)' : 'none',
                }}
              >
                <span
                  className="block text-[11px] font-medium"
                  style={{ color: active ? 'rgba(255,255,255,0.9)' : '#A3A3A3' }}
                >
                  {day.isToday ? 'Today' : day.dayLabel}
                </span>
                <span className="block text-xs font-bold text-white mt-0.5">
                  {day.dateLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 4: Select Showtime */}
      <div>
        <StepHeading number={4} title="Select Showtime" />
        {loadingShowtimes ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-20 rounded-xl bg-white/5 animate-pulse" />
            ))}
          </div>
        ) : showtimes.length === 0 ? (
          <div
            className="rounded-xl p-5 border text-center"
            style={{
              background: 'rgba(255, 255, 255, 0.03)',
              borderColor: 'rgba(255, 255, 255, 0.09)',
            }}
          >
            <Clock size={20} className="mx-auto mb-2 text-neutral-500" />
            <p className="text-sm font-semibold text-white">No showtimes available</p>
            <p className="text-xs mt-1" style={{ color: '#A3A3A3' }}>
              {scoped ? 'Try another date for this cinema.' : 'Try selecting another date or cinema for this movie.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {showtimes.map((st) => {
              const active = st.id === selectedShowtimeId;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedShowtimeId(st.id)}
                  aria-pressed={active}
                  data-showtime-id={st.id}
                  className="rounded-xl py-3 px-3 text-center border transition-all"
                  style={{
                    background: active ? 'rgba(229, 9, 20, 0.16)' : 'rgba(255, 255, 255, 0.04)',
                    borderColor: active ? '#E50914' : 'rgba(255, 255, 255, 0.14)',
                    boxShadow: active ? '0 0 18px rgba(229, 9, 20, 0.25)' : 'none',
                  }}
                >
                  <span className="block text-sm font-bold text-white">
                    {formatShowtimeTime(st.startTime)}
                  </span>
                  <span className="block text-[11px] mt-0.5 truncate" style={{ color: '#A3A3A3' }}>
                    {st.hallName}
                  </span>
                  <span
                    className="block text-[11px] font-medium mt-0.5 truncate"
                    style={{ color: '#A3A3A3' }}
                  >
                    {st.screeningFormat ?? st.hallType}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Continue to Seats */}
      <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-t border-white/10">
        <div className="text-xs" style={{ color: '#A3A3A3' }}>
          {selectedShowtime ? (
            <span>
              Selected:{' '}
              <strong className="text-white">{formatShowtimeTime(selectedShowtime.startTime)}</strong>{' '}
              &bull; {selectedShowtime.hallName} &bull; {selectedShowtime.screeningFormat ?? selectedShowtime.hallType}
            </span>
          ) : (
            <span>Select a location, cinema, date, and showtime to continue.</span>
          )}
        </div>

        <button
          type="button"
          disabled={!canContinue}
          onClick={() => selectedShowtime && onContinue(selectedShowtime)}
          className="cv-btn-primary inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none"
        >
          Continue to Seats
          <ArrowRight size={16} />
        </button>
      </div>
    </section>
  );
}
