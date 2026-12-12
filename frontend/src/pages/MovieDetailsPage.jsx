import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Calendar,
  ChevronRight,
  Clapperboard,
  Film,
  Globe,
  Play,
  RotateCcw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import MovieImage from '../components/MovieImage';
import HeroMovieTitle from '../components/HeroMovieTitle';
import TrailerModal from '../components/TrailerModal';
import ShowtimeBookingPanel from '../components/ShowtimeBookingPanel';
import CustomerBackLink from '../components/CustomerBackLink';
import { returnState } from '../utils/customerNavigation';
import { useAuth } from '../hooks/useAuth';
import { fetchMovieById } from '../services/movieService';
import { formatDuration, formatReleaseDate, getReleaseYear } from '../utils/formatters';

export default function MovieDetailsPage() {
  const { id } = useParams();
  return <MovieDetails key={id} id={id} />;
}

function MovieDetails({ id }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const location = useLocation();
  const cinemaId = search.get('cinemaId');

  const [movie, setMovie] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [trailerOpen, setTrailerOpen] = useState(false);

  const loadMovie = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchMovieById(id);
      setMovie(res.movie);
    } catch (err) {
      setMovie(null);
      setError(err.message || 'Unable to load movie details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadMovie();
  }, [loadMovie]);

  function handleContinueToSeats(showtime) {
    const target = `/booking?showtimeId=${showtime.id}`;
    const state = returnState(location);
    if (user) {
      navigate(target, { state });
    } else {
      navigate(`/login?redirect=${encodeURIComponent(target)}`, { state });
    }
  }

  const isNowShowing = movie?.status === 'now_showing';
  const year = getReleaseYear(movie?.releaseDate);
  const duration = formatDuration(movie?.durationMinutes);

  return (
    <div className="min-h-screen flex flex-col bg-[#080808]">
      <Navbar />

      <main className="flex-1">
        {loading ? (
          <div className="max-w-7xl mx-auto px-6 md:px-10 pt-24 pb-14 space-y-8 animate-pulse">
            <div className="h-4 w-56 rounded bg-white/10" />
            <div className="flex flex-col md:flex-row gap-8">
              <div className="w-48 sm:w-56 aspect-[2/3] rounded-xl bg-white/10 flex-shrink-0" />
              <div className="flex-1 space-y-4">
                <div className="h-6 w-28 rounded-full bg-white/10" />
                <div className="h-10 w-2/3 rounded-xl bg-white/10" />
                <div className="h-20 w-full max-w-xl rounded-xl bg-white/10" />
              </div>
            </div>
          </div>
        ) : error || !movie ? (
          <div className="max-w-3xl mx-auto px-6 pt-32 pb-20 text-center space-y-4">
            <div className="w-16 h-16 rounded-full mx-auto flex items-center justify-center bg-white/5 border border-white/10">
              <Film size={28} className="text-[#E50914]" />
            </div>
            <h1 className="text-2xl font-bold text-white">Movie Unavailable</h1>
            <p className="text-sm" style={{ color: '#A3A3A3' }}>
              {error || 'The requested movie could not be found.'}
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={loadMovie}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold border border-white/20 text-white hover:bg-white/10"
              >
                <RotateCcw size={13} />
                Retry
              </button>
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
            {/* Cinematic Hero Backdrop */}
            <section className="relative overflow-hidden pt-20 pb-10 md:pb-12">
              <MovieImage
                src={movie.backdropPath || movie.posterPath}
                alt={movie.title}
                eager
                className="absolute inset-0 w-full h-full object-cover object-center opacity-60"
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(8,8,8,0.92) 0%, rgba(8,8,8,0.68) 50%, rgba(8,8,8,0.35) 100%)',
                }}
                aria-hidden="true"
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(to top, #080808 0%, rgba(8,8,8,0.35) 55%, rgba(8,8,8,0.65) 100%)',
                }}
                aria-hidden="true"
              />

              <div className="relative z-10 max-w-7xl mx-auto px-6 md:px-10">
                <CustomerBackLink fallback={/^\d+$/.test(cinemaId ?? '') ? `/cinemas/${cinemaId}` : '/movies'}
                  className="mb-3" accept={(path) => path === '/' || path === '/movies' || path.startsWith('/cinemas/')} />
                {/* Breadcrumb */}
                <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs mb-6">
                  <Link to="/" className="text-neutral-400 hover:text-white transition-colors">
                    Home
                  </Link>
                  <ChevronRight size={13} className="text-neutral-600" />
                  <Link to="/movies" className="text-neutral-400 hover:text-white transition-colors">
                    Movies
                  </Link>
                  <ChevronRight size={13} className="text-neutral-600" />
                  <span className="text-white font-medium truncate">{movie.title}</span>
                </nav>

                {/* Poster + Summary */}
                <div className="flex flex-col md:flex-row gap-7 md:gap-9 items-start md:items-end">
                  <div
                    className="w-44 sm:w-52 aspect-[2/3] rounded-2xl overflow-hidden border flex-shrink-0 shadow-2xl"
                    style={{
                      borderColor: 'rgba(255, 255, 255, 0.16)',
                      boxShadow: '0 20px 45px rgba(0, 0, 0, 0.75)',
                    }}
                  >
                    <MovieImage
                      src={movie.posterPath}
                      alt={movie.title}
                      eager
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="min-w-0 w-full flex-1 max-w-2xl space-y-4">
                    <div>
                      <span
                        className="inline-block px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-widest"
                        style={{
                          background: isNowShowing
                            ? 'rgba(229, 9, 20, 0.18)'
                            : 'rgba(255, 255, 255, 0.08)',
                          border: isNowShowing
                            ? '1px solid rgba(229, 9, 20, 0.55)'
                            : '1px solid rgba(255, 255, 255, 0.22)',
                          color: isNowShowing ? '#FF3B45' : '#E5E5E5',
                        }}
                      >
                        {isNowShowing ? 'Now Showing' : 'Coming Soon'}
                      </span>
                    </div>

                    <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-white tracking-tight leading-[1.08]">
                      <HeroMovieTitle key={movie.titleLogoPath} movie={movie} className="h-28 sm:h-36 md:h-40" />
                    </h1>

                    <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                      {(movie.genres || []).map((g) => (
                        <span
                          key={g.id}
                          className="px-3 py-1 rounded-md border"
                          style={{
                            background: 'rgba(255, 255, 255, 0.07)',
                            borderColor: 'rgba(255, 255, 255, 0.16)',
                            color: '#E5E5E5',
                          }}
                        >
                          {g.name}
                        </span>
                      ))}
                      {[year, duration, movie.ageRating].filter(Boolean).map((tag) => (
                        <span
                          key={tag}
                          className="px-3 py-1 rounded-md border"
                          style={{
                            background: 'rgba(255, 255, 255, 0.05)',
                            borderColor: 'rgba(255, 255, 255, 0.14)',
                            color: '#D4D4D4',
                          }}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>

                    <p className="text-sm sm:text-base leading-relaxed" style={{ color: '#CCCCCC' }}>
                      {movie.description}
                    </p>

                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setTrailerOpen(true)}
                        className="cv-btn-primary inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-bold"
                      >
                        <Play size={15} />
                        Watch Trailer
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Lower Content: Movie Details (Left) & Book Tickets (Right) */}
            <section className="max-w-7xl mx-auto px-6 md:px-10 py-8 pb-16">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
                {/* Left Column: Movie Details + Genres */}
                <aside className="lg:col-span-4 space-y-6">
                  <div
                    className="rounded-2xl p-6 border space-y-4"
                    style={{
                      background: 'rgba(18, 18, 20, 0.8)',
                      borderColor: 'rgba(255, 255, 255, 0.1)',
                      backdropFilter: 'blur(12px)',
                    }}
                  >
                    <h2 className="text-lg font-bold text-white">Movie Details</h2>
                    <dl className="space-y-3.5 text-xs">
                      <div className="flex items-start gap-3">
                        <dt className="flex items-center gap-2 w-28 flex-shrink-0 text-neutral-400">
                          <Clapperboard size={14} className="text-neutral-500" />
                          Director
                        </dt>
                        <dd className="text-white font-medium">{movie.director || 'TBA'}</dd>
                      </div>
                      <div className="flex items-start gap-3">
                        <dt className="flex items-center gap-2 w-28 flex-shrink-0 text-neutral-400">
                          <Users size={14} className="text-neutral-500" />
                          Cast
                        </dt>
                        <dd className="text-white font-medium leading-relaxed">
                          {movie.cast || 'TBA'}
                        </dd>
                      </div>
                      <div className="flex items-start gap-3">
                        <dt className="flex items-center gap-2 w-28 flex-shrink-0 text-neutral-400">
                          <Globe size={14} className="text-neutral-500" />
                          Language
                        </dt>
                        <dd className="text-white font-medium">{movie.language || 'English'}</dd>
                      </div>
                      <div className="flex items-start gap-3">
                        <dt className="flex items-center gap-2 w-28 flex-shrink-0 text-neutral-400">
                          <Calendar size={14} className="text-neutral-500" />
                          Release Date
                        </dt>
                        <dd className="text-white font-medium">
                          {formatReleaseDate(movie.releaseDate)}
                        </dd>
                      </div>
                      <div className="flex items-start gap-3">
                        <dt className="flex items-center gap-2 w-28 flex-shrink-0 text-neutral-400">
                          <ShieldCheck size={14} className="text-neutral-500" />
                          Age Rating
                        </dt>
                        <dd className="text-white font-medium">{movie.ageRating}</dd>
                      </div>
                    </dl>
                  </div>

                  <div
                    className="rounded-2xl p-6 border space-y-3"
                    style={{
                      background: 'rgba(18, 18, 20, 0.8)',
                      borderColor: 'rgba(255, 255, 255, 0.1)',
                      backdropFilter: 'blur(12px)',
                    }}
                  >
                    <h2 className="text-lg font-bold text-white">Genres</h2>
                    <div className="flex flex-wrap gap-2">
                      {(movie.genres || []).map((g) => (
                        <Link
                          key={g.id}
                          to={`/movies?genre=${encodeURIComponent(g.slug)}`}
                          className="px-3.5 py-1.5 rounded-full text-xs font-medium border text-neutral-200 hover:text-white hover:border-[#E50914] transition-colors"
                          style={{
                            background: 'rgba(255, 255, 255, 0.04)',
                            borderColor: 'rgba(255, 255, 255, 0.14)',
                          }}
                        >
                          {g.name}
                        </Link>
                      ))}
                    </div>
                  </div>
                </aside>

                {/* Right Column: Showtime Booking Panel */}
                <div className="lg:col-span-8">
                  <ShowtimeBookingPanel key={`${movie.id}:${cinemaId}`} movie={movie} cinemaId={cinemaId}
                    onContinue={handleContinueToSeats} />
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      <Footer />

      {trailerOpen && movie && (
        <TrailerModal movie={movie} onClose={() => setTrailerOpen(false)} />
      )}
    </div>
  );
}
