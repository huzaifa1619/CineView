import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Calendar, Clock, Film, Info, LogOut, MapPin, Ticket } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import BrandLogo from '../components/BrandLogo';
import MovieImage from '../components/MovieImage';
import { fetchMovieById } from '../services/movieService';
import { fetchShowtimeById } from '../services/showtimeService';
import {
  formatDuration,
  formatPkr,
  formatShowtimeDate,
  formatShowtimeTime,
} from '../utils/formatters';

/**
 * MODULE 1–3 — Protected Seat Selection Placeholder
 * Retrieves authoritative showtime, cinema, hall, and PKR ticket price from PostgreSQL.
 * Interactive seat selection and payment will be implemented in Modules 4 and 5.
 */
export default function BookingDemoPage() {
  const { user, logout } = useAuth();
  const [searchParams] = useSearchParams();
  const showtimeId = searchParams.get('showtimeId');
  const movieId = searchParams.get('movieId');

  const [showtime, setShowtime] = useState(null);
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(Boolean(showtimeId || movieId));

  useEffect(() => {
    let cancelled = false;

    if (showtimeId) {
      setLoading(true);
      setError('');
      fetchShowtimeById(showtimeId)
        .then((res) => {
          if (!cancelled) {
            setShowtime(res.showtime);
            setSelectedMovie(res.showtime?.movie || null);
          }
        })
        .catch((err) => {
          if (!cancelled) setError(err.message || 'Unable to load selected showtime.');
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }

    if (movieId) {
      setLoading(true);
      setError('');
      fetchMovieById(movieId)
        .then((res) => {
          if (!cancelled) setSelectedMovie(res.movie);
        })
        .catch((err) => {
          if (!cancelled) setError(err.message || 'Unable to load selected movie.');
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }

    setShowtime(null);
    setSelectedMovie(null);
    setLoading(false);
    return undefined;
  }, [showtimeId, movieId]);

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: 'linear-gradient(135deg, #080808 0%, #121212 100%)' }}
    >
      <nav
        className="flex items-center justify-between px-6 sm:px-8 h-16 border-b"
        style={{
          borderColor: 'rgba(255,255,255,0.08)',
          background: 'rgba(8,8,8,0.8)',
          backdropFilter: 'blur(12px)',
        }}
      >
        <Link to="/">
          <BrandLogo size="sm" />
        </Link>
        <div className="flex items-center gap-4">
          <span className="text-sm" style={{ color: '#A3A3A3' }}>
            {user?.fullName}
          </span>
          <button
            type="button"
            onClick={logout}
            className="flex items-center gap-2 text-sm text-neutral-400 hover:text-[#E50914] transition-colors"
          >
            <LogOut size={15} /> Logout
          </button>
        </div>
      </nav>

      <main className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
        <div
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold mb-6 uppercase tracking-widest"
          style={{
            background: 'rgba(229,9,20,0.15)',
            border: '1px solid rgba(229,9,20,0.5)',
            color: '#E50914',
          }}
        >
          <Info size={12} /> Step 2 of 3 &mdash; Seat Selection (Module 4)
        </div>

        <div className="cv-glass-card rounded-2xl px-6 sm:px-8 py-8 max-w-xl w-full flex flex-col items-center gap-5">
          {loading ? (
            <div className="w-full h-36 rounded-xl bg-white/5 animate-pulse" />
          ) : error ? (
            <div className="w-full p-4 rounded-xl bg-red-950/30 border border-red-500/30 text-sm text-[#FF4D58]">
              {error}
            </div>
          ) : showtime ? (
            <div className="w-full space-y-4 text-left">
              <div className="flex items-center gap-4 p-4 rounded-xl bg-white/5 border border-white/10">
                <MovieImage
                  src={showtime.movie.posterPath}
                  alt={showtime.movie.title}
                  className="w-16 h-24 rounded-lg object-cover flex-shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E50914]">
                    Selected Showtime
                  </p>
                  <h2 className="text-lg font-bold text-white truncate">{showtime.movie.title}</h2>
                  <p className="text-xs text-neutral-400 mt-1 flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} /> {formatDuration(showtime.movie.durationMinutes)}
                    </span>
                    <span>{showtime.movie.ageRating}</span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                  <p className="text-neutral-400 flex items-center gap-1.5">
                    <MapPin size={12} className="text-[#E50914]" /> Cinema &amp; Hall
                  </p>
                  <p className="text-white font-semibold mt-1">{showtime.cinema.name}</p>
                  <p className="text-neutral-400 mt-0.5">
                    {showtime.hall.name} ({showtime.cinema.city})
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                  <p className="text-neutral-400 flex items-center gap-1.5">
                    <Calendar size={12} className="text-[#E50914]" /> Date &amp; Time
                  </p>
                  <p className="text-white font-semibold mt-1">
                    {formatShowtimeDate(showtime.startTime)}
                  </p>
                  <p className="text-neutral-300 mt-0.5">
                    {formatShowtimeTime(showtime.startTime)} &bull;{' '}
                    <span className="text-[#FF4D58] font-bold">
                      {formatPkr(showtime.basePrice)}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          ) : selectedMovie ? (
            <div className="w-full flex items-center gap-4 text-left p-4 rounded-xl bg-white/5 border border-white/10">
              <MovieImage
                src={selectedMovie.posterPath}
                alt={selectedMovie.title}
                className="w-16 h-24 rounded-lg object-cover flex-shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E50914]">
                  Selected Movie
                </p>
                <h2 className="text-lg font-bold text-white truncate">{selectedMovie.title}</h2>
                <p className="text-xs text-neutral-400 mt-1 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1">
                    <Film size={12} /> {selectedMovie.genres?.map((g) => g.name).join(', ')}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock size={12} /> {formatDuration(selectedMovie.durationMinutes)}
                  </span>
                </p>
              </div>
            </div>
          ) : (
            <div
              className="w-16 h-16 rounded-full flex items-center justify-center"
              style={{ background: 'rgba(229,9,20,0.15)', border: '1px solid rgba(229,9,20,0.3)' }}
            >
              <Ticket size={30} style={{ color: '#E50914' }} />
            </div>
          )}

          <div>
            <h1 className="text-2xl font-bold text-white mb-2">
              {showtime ? 'Seat Selection Ready' : 'Ready to Book'}
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: '#A3A3A3' }}>
              Authenticated as <span className="font-semibold text-white">{user?.fullName}</span> (
              <span style={{ color: '#E50914' }}>{user?.role}</span>).
            </p>
            <p className="text-sm mt-2" style={{ color: '#A3A3A3' }}>
              Interactive seat map and simulated payment will be implemented in Modules 4 &amp; 5.
            </p>
          </div>

          <div className="w-full h-px" style={{ background: 'rgba(255,255,255,0.1)' }} />

          <div className="flex flex-col sm:flex-row gap-3 w-full">
            {showtime?.movie?.id ? (
              <Link
                to={`/movies/${showtime.movie.id}`}
                className="flex-1 text-center py-2.5 rounded-xl text-sm font-semibold border border-white/20 text-white bg-white/5 hover:bg-white/10 transition-colors"
              >
                Change Showtime
              </Link>
            ) : (
              <Link
                to="/"
                className="flex-1 text-center py-2.5 rounded-xl text-sm font-semibold border border-white/20 text-white bg-white/5 hover:bg-white/10 transition-colors"
              >
                Back to Home
              </Link>
            )}
            <Link
              to="/movies"
              className="flex-1 text-center py-2.5 rounded-xl text-sm font-semibold cv-btn-primary"
            >
              Browse Movies
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
