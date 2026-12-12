import { useState, useEffect, useCallback } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Film, RotateCcw } from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import MovieCard from '../components/MovieCard';
import FindMoviesPanel from '../components/FindMoviesPanel';
import TrailerModal from '../components/TrailerModal';
import { useAuth } from '../hooks/useAuth';
import { returnState } from '../utils/customerNavigation';
import { fetchGenres, fetchMovies } from '../services/movieService';

const pageSize = 48;

export default function MoviesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const query = searchParams.get('q') ?? '';
  const selectedGenre = searchParams.get('genre') ?? 'all';
  const selectedStatus = searchParams.get('status') ?? 'all';
  const requested = Number(searchParams.get('page'));
  const page = Number.isInteger(requested) && requested >= 1 && requested <= 100000 ? requested : 1;

  const [genres, setGenres] = useState([]);
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [trailerMovie, setTrailerMovie] = useState(null);

  useEffect(() => {
    fetchGenres()
      .then((res) => setGenres(res.genres || []))
      .catch(() => setGenres([]));
  }, []);

  const loadMovies = useCallback((signal) => fetchMovies({
    q: query, genre: selectedGenre, status: selectedStatus, limit: pageSize, offset: (page - 1) * pageSize,
  }, { signal }), [query, selectedGenre, selectedStatus, page]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => loadMovies(controller.signal).then((data) => {
      if (!controller.signal.aborted) setResult({ loadMovies, attempt, data });
    }).catch((err) => {
      if (!controller.signal.aborted) setResult({ loadMovies, attempt, error: err.message || 'Unable to load movies right now.' });
    }), 150);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [loadMovies, attempt]);

  const current = result?.loadMovies === loadMovies && result.attempt === attempt ? result : null;
  const movies = current?.data?.movies ?? [];
  const total = current?.data?.total ?? 0;
  const loading = !current;
  const error = current?.error;
  const pages = Math.ceil(total / pageSize);

  function syncParams(nextQ, nextGenre, nextStatus) {
    const params = new URLSearchParams();
    if (nextQ) params.set('q', nextQ);
    if (nextGenre !== 'all') params.set('genre', nextGenre);
    if (nextStatus !== 'all') params.set('status', nextStatus);
    setSearchParams(params, { replace: true });
  }

  function handleClear() {
    setSearchParams({}, { replace: true });
  }

  function setPage(number) {
    const params = new URLSearchParams(searchParams);
    if (number > 1) params.set('page', number);
    else params.delete('page');
    window.scrollTo({ top: 0, behavior: 'instant' });
    setSearchParams(params);
  }

  function handleBook(movie) {
    navigate(`/movies/${movie.id}`, { state: returnState(location) });
  }

  const hasActiveFilters = Boolean(query.trim()) || selectedGenre !== 'all' || selectedStatus !== 'all';

  return (
    <div className="min-h-screen flex flex-col bg-[#080808]">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 md:px-10 pt-24 pb-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-8">
          <div>
            <h1 className="text-3xl font-black text-white tracking-tight">Movie Catalogue</h1>
            <p className="text-sm mt-1" style={{ color: '#A3A3A3' }}>
              Browse all current and upcoming releases in CineView.
            </p>
          </div>
          {!loading && !error && (
            <span className="text-xs font-medium text-neutral-400">
              Showing {movies.length} {movies.length === 1 ? 'movie' : 'movies'}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4">
            <FindMoviesPanel
              query={query}
              onQueryChange={(val) => {
                syncParams(val, selectedGenre, selectedStatus);
              }}
              genres={genres}
              selectedGenre={selectedGenre}
              onGenreChange={(g) => {
                syncParams(query, g, selectedStatus);
              }}
              selectedStatus={selectedStatus}
              onStatusChange={(s) => {
                syncParams(query, selectedGenre, s);
              }}
              onClear={handleClear}
              hasActiveFilters={hasActiveFilters}
            />
          </div>

          <div className="lg:col-span-8">
            {loading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div key={idx} className="aspect-[2/3] rounded-xl bg-white/5 animate-pulse" />
                ))}
              </div>
            ) : error ? (
              <div className="cv-glass-card rounded-2xl p-8 text-center space-y-3">
                <p className="text-sm text-[#FF2632]">{error}</p>
                <button type="button" onClick={() => setAttempt(attempt + 1)} className="cv-btn-primary px-5 py-2 rounded-full text-xs font-semibold">
                  Retry
                </button>
              </div>
            ) : movies.length === 0 ? (
              <div className="cv-glass-card rounded-2xl p-10 text-center flex flex-col items-center gap-3">
                <Film size={28} className="text-[#E50914]" />
                <h2 className="text-lg font-bold text-white">No movies match your filters</h2>
                <p className="text-sm max-w-sm" style={{ color: '#A3A3A3' }}>
                  Try clearing your search term or selecting a different genre or availability filter.
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleClear}
                    className="cv-btn-primary inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-xs font-semibold mt-1"
                  >
                    <RotateCcw size={13} /> Clear Filters
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {movies.map((movie) => (
                  <MovieCard
                    key={movie.id}
                    movie={movie}
                    onBook={handleBook}
                    onWatchTrailer={setTrailerMovie}
                  />
                ))}
              </div>
            )}
            {!loading && !error && (pages > 1 || page > 1) && (
              <nav className="mt-5 flex flex-wrap items-center justify-center gap-3" aria-label="Movie catalogue pages">
                <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(Math.min(page - 1, pages || 1))}
                  className="rounded-lg border border-white/15 p-2 text-neutral-200 hover:bg-white/10 disabled:opacity-40"><ChevronLeft size={17} /></button>
                <span className="text-xs text-neutral-300">Page {page} of {Math.max(1, pages)}</span>
                <button type="button" aria-label="Next page" disabled={page >= pages} onClick={() => setPage(page + 1)}
                  className="rounded-lg border border-white/15 p-2 text-neutral-200 hover:bg-white/10 disabled:opacity-40"><ChevronRight size={17} /></button>
              </nav>
            )}
          </div>
        </div>
      </main>

      <Footer />
      <TrailerModal movie={trailerMovie} onClose={() => setTrailerMovie(null)} />
    </div>
  );
}
