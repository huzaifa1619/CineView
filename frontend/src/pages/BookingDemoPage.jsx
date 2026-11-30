import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Ticket, Info, LogOut, Clock, Film } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import BrandLogo from '../components/BrandLogo';
import MovieImage from '../components/MovieImage';
import { fetchMovieById } from '../services/movieService';
import { formatDuration } from '../utils/formatters';

/**
 * MODULE 1 & 2 — Booking Demo Page
 * Protected route demonstrating authentication redirection and preserving the selected movieId.
 * Showtimes and interactive seat selection will be implemented in Modules 3 and 4.
 */
export default function BookingDemoPage() {
  const { user, logout } = useAuth();
  const [searchParams] = useSearchParams();
  const movieId = searchParams.get('movieId');

  const [selectedMovie, setSelectedMovie] = useState(null);
  const [movieError, setMovieError] = useState('');
  const [loadingMovie, setLoadingMovie] = useState(Boolean(movieId));

  useEffect(() => {
    if (!movieId) {
      setSelectedMovie(null);
      setLoadingMovie(false);
      return;
    }

    setLoadingMovie(true);
    setMovieError('');
    fetchMovieById(movieId)
      .then((res) => setSelectedMovie(res.movie))
      .catch((err) => setMovieError(err.message || 'Unable to load selected movie.'))
      .finally(() => setLoadingMovie(false));
  }, [movieId]);

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: 'linear-gradient(135deg, #080808 0%, #121212 100%)' }}
    >
      <nav
        className="flex items-center justify-between px-8 h-16 border-b"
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

      <main className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <div
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold mb-6 uppercase tracking-widest"
          style={{
            background: 'rgba(229,9,20,0.15)',
            border: '1px solid rgba(229,9,20,0.5)',
            color: '#E50914',
          }}
        >
          <Info size={12} /> Protected Booking Demonstration
        </div>

        <div className="cv-glass-card rounded-2xl px-8 py-9 max-w-xl w-full flex flex-col items-center gap-5">
          {loadingMovie ? (
            <div className="w-full h-28 rounded-xl bg-white/5 animate-pulse" />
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
                  <span>{selectedMovie.ageRating}</span>
                </p>
              </div>
            </div>
          ) : movieError ? (
            <p className="text-xs text-[#FF2632]">{movieError}</p>
          ) : (
            <div
              className="w-16 h-16 rounded-full flex items-center justify-center"
              style={{ background: 'rgba(229,9,20,0.15)', border: '1px solid rgba(229,9,20,0.3)' }}
            >
              <Ticket size={30} style={{ color: '#E50914' }} />
            </div>
          )}

          <div>
            <h1 className="text-2xl font-bold text-white mb-2">Ready to Book</h1>
            <p className="text-sm leading-relaxed" style={{ color: '#A3A3A3' }}>
              Authenticated as <span className="font-semibold text-white">{user?.fullName}</span> (
              <span style={{ color: '#E50914' }}>{user?.role}</span>).
            </p>
            <p className="text-sm mt-2" style={{ color: '#A3A3A3' }}>
              Showtime selection and interactive seat booking will be implemented in Modules 3–5.
            </p>
          </div>

          <div className="w-full h-px" style={{ background: 'rgba(255,255,255,0.1)' }} />

          <div className="flex flex-col sm:flex-row gap-3 w-full">
            <Link
              to="/"
              className="flex-1 text-center py-2.5 rounded-xl text-sm font-semibold border border-white/20 text-white bg-white/5 hover:bg-white/10 transition-colors"
            >
              Back to Home
            </Link>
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
