import { useState, useEffect, useMemo, useCallback } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Calendar, ChevronDown, Clock, MapPin } from 'lucide-react';
import ScreeningFormatBadge from './ScreeningFormatBadge';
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

function useScreeningOptions(load, enabled, fallback) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    load(controller.signal).then((value) => {
      if (!controller.signal.aborted) setResult({ load, value });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ load, error: error.message || fallback });
    });
    return () => controller.abort();
  }, [load, enabled, fallback]);
  const current = enabled && result?.load === load ? result : null;
  return { value: current?.value, error: current?.error, loading: enabled && !current };
}

export default function ShowtimeBookingPanel({ movie, onContinue, cinemaId }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const date = params.get('date');
  const days = useMemo(() => getPakistan7DayRange(date), [date]);
  const selectedDate = days.some((day) => day.dateStr === date) ? date : days[0]?.dateStr || '';
  const scoped = cinemaId !== null && cinemaId !== undefined;
  const isComingSoon = movie.status !== 'now_showing';

  const loadLocations = useCallback(async (signal) => scoped
    ? { cinema: (await fetchCinemaById(cinemaId, { signal })).cinema }
    : fetchLocations({ signal }), [cinemaId, scoped]);
  const locationOptions = useScreeningOptions(loadLocations, !isComingSoon,
    scoped ? 'This cinema is unavailable. Return to Nearby Cinemas to choose another.' : 'Unable to load cinema locations.');
  const scopedCinema = locationOptions.value?.cinema;
  const locations = scopedCinema ? [scopedCinema.city] : locationOptions.value?.locations ?? [];
  const requestedCity = params.get('city');
  const selectedLocation = locations.includes(requestedCity) ? requestedCity : locations[0] ?? '';
  const loadingLocations = locationOptions.loading;

  const loadCinemas = useCallback((signal) => fetchCinemas(selectedLocation, { signal }), [selectedLocation]);
  const cinemaOptions = useScreeningOptions(loadCinemas, Boolean(!scoped && !isComingSoon && selectedLocation), 'Unable to load cinemas.');
  const cinemas = scopedCinema ? [scopedCinema] : cinemaOptions.value?.cinemas ?? [];
  const requestedVenue = params.get('venue');
  const selectedCinemaId = cinemas.find(({ id }) => String(id) === requestedVenue)?.id ?? cinemas[0]?.id;
  const loadingCinemas = scoped ? loadingLocations : cinemaOptions.loading;

  const loadShowtimes = useCallback((signal) =>
    fetchShowtimes({ movieId: movie.id, cinemaId: selectedCinemaId, date: selectedDate }, { signal }),
  [movie.id, selectedCinemaId, selectedDate]);
  const showtimeOptions = useScreeningOptions(loadShowtimes, Boolean(!isComingSoon && selectedCinemaId && selectedDate),
    'Unable to load showtimes.');
  const showtimes = showtimeOptions.value?.showtimes ?? [];
  const selectedShowtimeId = params.get('showtime');
  const loadingShowtimes = showtimeOptions.loading;
  const errorMsg = locationOptions.error || cinemaOptions.error || showtimeOptions.error;

  function updateSelection(changes) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value == null) next.delete(key);
      else next.set(key, value);
    }
    navigate({ pathname: location.pathname, search: next.toString(), hash: location.hash },
      { replace: true, state: location.state });
  }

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

  const selectedShowtime = showtimes.find((s) => String(s.id) === selectedShowtimeId) || null;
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
            onChange={(e) => updateSelection({ city: e.target.value, venue: null, showtime: null })}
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
                  onClick={() => !active && updateSelection({ city: selectedLocation, venue: cinema.id, showtime: null })}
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
                  updateSelection({ date: day.dateStr, showtime: null });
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
              const active = String(st.id) === selectedShowtimeId;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => updateSelection({ city: selectedLocation, venue: selectedCinemaId, date: selectedDate, showtime: st.id })}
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
                  <span className="mt-1 block"><ScreeningFormatBadge format={st.screeningFormat} /></span>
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
              &bull; {selectedShowtime.hallName} <ScreeningFormatBadge format={selectedShowtime.screeningFormat} />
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
