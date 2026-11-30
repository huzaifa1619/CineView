import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Film, RotateCcw } from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import MovieCard from '../components/MovieCard';
import FindMoviesPanel from '../components/FindMoviesPanel';
import TrailerModal from '../components/TrailerModal';
import { useAuth } from '../hooks/useAuth';
import { fetchGenres, fetchMovies } from '../services/movieService';

export default function MoviesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [selectedGenre, setSelectedGenre] = useState(searchParams.get('genre') || 'all');
  const [selectedStatus, setSelectedStatus] = useState(searchParams.get('status') || 'all');

  const [genres, setGenres] = useState([]);
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [trailerMovie, setTrailerMovie] = useState(null);

  useEffect(() => {
    setQuery(searchParams.get('q') || '');
    setSelectedGenre(searchParams.get('genre') || 'all');
    setSelectedStatus(searchParams.get('status') || 'all');
  }, [searchParams]);

  useEffect(() => {
    fetchGenres()
      .then((res) => setGenres(res.genres || []))
      .catch(() => setGenres([]));
  }, []);

  const loadMovies = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchMovies({
        q: query,
        genre: selectedGenre,
        status: selectedStatus,
        limit: 48,
      });
      setMovies(data.movies || []);
    } catch (err) {
      setError(err.message || 'Unable to load movies right now.');
    } finally {
      setLoading(false);
    }
  }, [query, selectedGenre, selectedStatus]);

  useEffect(() => {
    const timer = setTimeout(loadMovies, 150);
    return () => clearTimeout(timer);
  }, [loadMovies]);

  function syncParams(nextQ, nextGenre, nextStatus) {
    const params = new URLSearchParams();
    if (nextQ.trim()) params.set('q', nextQ.trim());
    if (nextGenre && nextGenre !== 'all') params.set('genre', nextGenre);
    if (nextStatus && nextStatus !== 'all') params.set('status', nextStatus);
    setSearchParams(params, { replace: true });
  }

  function handleClear() {
    setQuery('');
    setSelectedGenre('all');
    setSelectedStatus('all');
    setSearchParams({}, { replace: true });
  }

  function handleBook(movie) {
    const target = `/booking?movieId=${movie.id}`;
    if (user) {
      navigate(target);
    } else {
      navigate(`/login?redirect=${encodeURIComponent(target)}`);
    }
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
                setQuery(val);
                syncParams(val, selectedGenre, selectedStatus);
              }}
              genres={genres}
              selectedGenre={selectedGenre}
              onGenreChange={(g) => {
                setSelectedGenre(g);
                syncParams(query, g, selectedStatus);
              }}
              selectedStatus={selectedStatus}
              onStatusChange={(s) => {
                setSelectedStatus(s);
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
                <button type="button" onClick={loadMovies} className="cv-btn-primary px-5 py-2 rounded-full text-xs font-semibold">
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
          </div>
        </div>
      </main>

      <Footer />
      <TrailerModal movie={trailerMovie} onClose={() => setTrailerMovie(null)} />
    </div>
  );
}
