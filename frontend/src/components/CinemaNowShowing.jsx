import { useEffect, useId, useState } from 'react';
import { Clapperboard } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { returnState } from '../utils/customerNavigation';
import MovieCard from './MovieCard';
import { fetchCinemaMovies } from '../services/showtimeService';

export default function CinemaNowShowing({ cinemaId }) {
  const id = useId();
  const navigate = useNavigate();
  const location = useLocation();
  const [movies, setMovies] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchCinemaMovies(cinemaId, { signal: controller.signal })
      .then((response) => { if (!controller.signal.aborted) setMovies(response.movies); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [cinemaId, attempt]);

  return <section aria-labelledby={id} className="mt-8 border-t border-white/10 pt-6">
    <h2 id={id} className="mb-5 flex items-center gap-3 text-xl font-bold text-white sm:text-2xl">
      <Clapperboard size={23} className="shrink-0 text-red-400" aria-hidden="true" /> Now Showing at this Cinema
    </h2>
    {error ? <div className="rounded-xl border border-white/10 bg-[#151115] p-4">
      <p role="alert" className="text-sm text-red-200">The cinema’s movies could not be loaded.</p>
      <button type="button" className="cv-btn-primary mt-3 rounded-lg px-4 py-2 text-sm"
        onClick={() => { setError(false); setAttempt((value) => value + 1); }}>Try again</button>
    </div> : movies === null ? <p role="status" className="text-sm text-neutral-300">Loading movies at this cinema…</p>
      : movies.length === 0 ? <p className="rounded-xl border border-white/10 bg-[#151115] p-4 text-sm text-neutral-300">No upcoming screenings at this cinema.</p>
        : <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {movies.map((movie) => {
            const params = new URLSearchParams({ cinemaId: String(cinemaId), date: movie.firstShowtimeDate });
            const target = `/movies/${movie.id}?${params}#book-tickets`;
            return <MovieCard key={movie.id} movie={movie} cinemaBookingPath={target}
              onBook={() => navigate(target, { state: returnState(location) })} />;
          })}
        </div>}
  </section>;
}
