import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Film, RotateCcw } from 'lucide-react';
import Navbar from '../components/Navbar';
import HeroCarousel from '../components/HeroCarousel';
import MovieCard from '../components/MovieCard';
import FindMoviesPanel from '../components/FindMoviesPanel';
import TrailerModal from '../components/TrailerModal';
import Footer from '../components/Footer';
import { returnState } from '../utils/customerNavigation';
import { useAuth } from '../hooks/useAuth';
import {
  fetchFeaturedMovies,
  fetchGenres,
  fetchMovies,
} from '../services/movieService';

export default function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();

  const [featured, setFeatured] = useState([]);
  const [nowShowing, setNowShowing] = useState([]);
  const [comingSoon, setComingSoon] = useState([]);
  const [genres, setGenres] = useState([]);
  const [loadingHome, setLoadingHome] = useState(true);
  const [homeError, setHomeError] = useState('');

  // Find Movies live filter state
  const query = params.get('q') ?? '';
  const selectedGenre = params.get('genre') ?? 'all';
  const selectedStatus = params.get('status') ?? 'all';
  const [filteredMovies, setFilteredMovies] = useState([]);
  const [loadingFilter, setLoadingFilter] = useState(false);

  const [trailerMovie, setTrailerMovie] = useState(null);

  const loadHomepageData = useCallback(async () => {
    setLoadingHome(true);
    setHomeError('');
    try {
      const [featRes, nowRes, soonRes, genreRes] = await Promise.all([
        fetchFeaturedMovies(),
        fetchMovies({ status: 'now_showing', limit: 6 }),
        fetchMovies({ status: 'coming_soon', limit: 4 }),
        fetchGenres(),
      ]);
      setFeatured(featRes.movies || []);
      setNowShowing(nowRes.movies || []);
      setComingSoon(soonRes.movies || []);
      setGenres(genreRes.genres || []);
    } catch (err) {
      setHomeError(err.message || 'Unable to load movie catalogue.');
    } finally {
      setLoadingHome(false);
    }
  }, []);

  useEffect(() => {
    loadHomepageData();
  }, [loadHomepageData]);

  const hasActiveFilters =
    Boolean(query.trim()) || selectedGenre !== 'all' || selectedStatus !== 'all';

  useEffect(() => {
    if (!hasActiveFilters) {
      setFilteredMovies([]);
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoadingFilter(true);
      try {
        const res = await fetchMovies({
          q: query,
          genre: selectedGenre,
          status: selectedStatus,
          limit: 18,
        });
        if (!cancelled) {
          setFilteredMovies(res.movies || []);
        }
      } catch {
        if (!cancelled) setFilteredMovies([]);
      } finally {
        if (!cancelled) setLoadingFilter(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, selectedGenre, selectedStatus, hasActiveFilters]);

  function handleBook(movie) {
    navigate(`/movies/${movie.id}`, { state: returnState(location) });
  }

  function setFilter(key, value) {
    const next = new URLSearchParams(params);
    if (value && value !== 'all') next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  function handleClearFilters() {
    setParams({}, { replace: true });
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#080808]">
      <Navbar />

      <main className="flex-1">
        <HeroCarousel
          movies={featured}
          loading={loadingHome}
          onBook={handleBook}
          onWatchTrailer={setTrailerMovie}
        />

        <div className="w-full px-[3.5%] py-8 space-y-12">
          {homeError && (
            <div className="cv-glass-card rounded-2xl p-6 text-center space-y-3">
              <p className="text-sm text-[#FF2632]">{homeError}</p>
              <button
                type="button"
                onClick={loadHomepageData}
                className="cv-btn-primary px-5 py-2 rounded-full text-xs font-semibold"
              >
                Retry
              </button>
            </div>
          )}

          {/* Now Showing */}
          <section aria-labelledby="now-showing-heading">
            <div className="flex items-center justify-between mb-5">
              <h2
                id="now-showing-heading"
                className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2.5"
              >
                <span className="w-1 h-6 rounded-full bg-[#E50914]" aria-hidden="true" />
                Now Showing
              </h2>
              <Link
                to="/movies?status=now_showing"
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-neutral-300 hover:text-white transition-colors"
              >
                View All <ArrowRight size={14} />
              </Link>
            </div>

            {loadingHome ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="aspect-[2/3] rounded-xl bg-white/5 animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                {nowShowing.map((movie) => (
                  <MovieCard
                    key={movie.id}
                    movie={movie}
                    onBook={handleBook}
                    onWatchTrailer={setTrailerMovie}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Coming Soon + Find Movies */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 flex flex-col">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2.5">
                  <span className="w-1 h-6 rounded-full bg-[#E50914]" aria-hidden="true" />
                  Coming Soon
                </h2>
                <Link
                  to="/movies?status=coming_soon"
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-neutral-300 hover:text-white transition-colors"
                >
                  View All <ArrowRight size={14} />
                </Link>
              </div>

              {loadingHome ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="aspect-[2/3] rounded-xl bg-white/5 animate-pulse" />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {comingSoon.map((movie) => (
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

            <div className="lg:col-span-4">
              <FindMoviesPanel
                query={query}
                onQueryChange={(value) => setFilter('q', value)}
                genres={genres}
                selectedGenre={selectedGenre}
                onGenreChange={(value) => setFilter('genre', value)}
                selectedStatus={selectedStatus}
                onStatusChange={(value) => setFilter('status', value)}
                onClear={handleClearFilters}
                hasActiveFilters={hasActiveFilters}
              />
            </div>
          </section>

          {/* Live Filtered Results (when Find Movies filters are active) */}
          {hasActiveFilters && (
            <section aria-labelledby="filtered-results-heading" className="pt-2">
              <div className="flex items-center justify-between mb-5">
                <h2
                  id="filtered-results-heading"
                  className="text-xl font-bold text-white flex items-center gap-2.5"
                >
                  <span className="w-1 h-6 rounded-full bg-[#E50914]" aria-hidden="true" />
                  Matching Movies ({filteredMovies.length})
                </h2>
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FF2632] hover:underline"
                >
                  <RotateCcw size={12} /> Clear Filters
                </button>
              </div>

              {loadingFilter ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className="aspect-[2/3] rounded-xl bg-white/5 animate-pulse" />
                  ))}
                </div>
              ) : filteredMovies.length === 0 ? (
                <div className="cv-glass-card rounded-2xl p-8 text-center flex flex-col items-center gap-2.5">
                  <Film size={24} className="text-[#E50914]" />
                  <p className="text-sm font-semibold text-white">No movies found</p>
                  <p className="text-xs text-neutral-400">
                    Try another title, genre, or availability filter.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                  {filteredMovies.map((movie) => (
                    <MovieCard
                      key={movie.id}
                      movie={movie}
                      onBook={handleBook}
                      onWatchTrailer={setTrailerMovie}
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </main>

      <Footer />
      <TrailerModal movie={trailerMovie} onClose={() => setTrailerMovie(null)} />
    </div>
  );
}
