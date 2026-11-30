import { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Ticket, Play } from 'lucide-react';
import MovieImage from './MovieImage';
import { formatDuration, getReleaseYear } from '../utils/formatters';

export default function HeroCarousel({ movies = [], loading = false, onBook, onWatchTrailer }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const count = movies.length;

  useEffect(() => {
    if (activeIndex >= count && count > 0) {
      setActiveIndex(0);
    }
  }, [count, activeIndex]);

  const goNext = useCallback(() => {
    if (count <= 1) return;
    setActiveIndex((prev) => (prev + 1) % count);
  }, [count]);

  const goPrev = useCallback(() => {
    if (count <= 1) return;
    setActiveIndex((prev) => (prev - 1 + count) % count);
  }, [count]);

  useEffect(() => {
    if (count <= 1 || isPaused) return undefined;
    const timer = setInterval(goNext, 7000);
    return () => clearInterval(timer);
  }, [count, isPaused, goNext]);

  if (loading) {
    return (
      <section className="relative w-full min-h-[500px] md:min-h-[580px] bg-[#121212] animate-pulse flex items-end p-8 md:p-16">
        <div className="max-w-xl space-y-4 w-full">
          <div className="h-6 w-28 rounded-full bg-white/10" />
          <div className="h-12 w-3/4 rounded-xl bg-white/10" />
          <div className="h-4 w-full rounded bg-white/10" />
        </div>
      </section>
    );
  }

  if (count === 0) return null;

  const movie = movies[activeIndex];
  const primaryGenre = movie.genres?.[0]?.name || 'Cinema';
  const year = getReleaseYear(movie.releaseDate);
  const duration = formatDuration(movie.durationMinutes);

  return (
    <section
      className="relative w-full min-h-[500px] md:min-h-[580px] flex items-center overflow-hidden select-none"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      aria-label="Featured Movies Carousel"
    >
      {/* Backdrop image */}
      <MovieImage
        src={movie.backdropPath}
        alt={movie.title}
        eager
        className="absolute inset-0 w-full h-full object-cover object-center transition-all duration-700"
      />

      {/* Dark gradients for readability */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(8,8,8,0.82) 0%, rgba(8,8,8,0.48) 42%, rgba(8,8,8,0.08) 100%)',
        }}
        aria-hidden="true"
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(to top, #080808 0%, rgba(8,8,8,0.18) 32%, rgba(8,8,8,0.28) 100%)',
        }}
        aria-hidden="true"
      />

      {/* Content */}
      <div className="relative z-10 max-w-7xl mx-auto w-full px-6 md:px-14 pt-20 pb-14">
        <div className="max-w-xl flex flex-col gap-4">
          <div>
            <span
              className="inline-block px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-widest"
              style={{
                background: 'rgba(229, 9, 20, 0.16)',
                border: '1px solid rgba(229, 9, 20, 0.5)',
                color: '#FF2632',
              }}
            >
              {movie.status === 'now_showing' ? 'Now Showing' : 'Coming Soon'}
            </span>
          </div>

          <h1 className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tight text-white leading-[1.05]">
            {movie.title}
          </h1>

          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            {[primaryGenre, year, duration, movie.ageRating].filter(Boolean).map((tag) => (
              <span
                key={tag}
                className="px-3 py-1 rounded-md border"
                style={{
                  background: 'rgba(255, 255, 255, 0.06)',
                  borderColor: 'rgba(255, 255, 255, 0.16)',
                  color: '#E5E5E5',
                }}
              >
                {tag}
              </span>
            ))}
          </div>

          <p className="text-sm sm:text-base leading-relaxed line-clamp-3" style={{ color: '#C4C4C4' }}>
            {movie.description}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onBook(movie)}
              className="cv-btn-primary inline-flex items-center gap-2 px-6 py-3 rounded-full font-bold text-sm"
            >
              <Ticket size={17} />
              Book Tickets
              <ChevronRight size={15} />
            </button>

            <button
              type="button"
              onClick={() => onWatchTrailer(movie)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full font-semibold text-sm border text-white transition-colors hover:bg-white/15"
              style={{
                background: 'rgba(255, 255, 255, 0.08)',
                borderColor: 'rgba(255, 255, 255, 0.24)',
                backdropFilter: 'blur(8px)',
              }}
            >
              <Play size={15} />
              Watch Trailer
            </button>
          </div>
        </div>
      </div>

      {/* Prev / Next Controls */}
      {count > 1 && (
        <>
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous featured movie"
            className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full items-center justify-center border text-white/80 hover:text-white hover:bg-white/15 transition-colors"
            style={{ background: 'rgba(12, 12, 14, 0.55)', borderColor: 'rgba(255, 255, 255, 0.16)' }}
          >
            <ChevronLeft size={20} />
          </button>

          <button
            type="button"
            onClick={goNext}
            aria-label="Next featured movie"
            className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full items-center justify-center border text-white/80 hover:text-white hover:bg-white/15 transition-colors"
            style={{ background: 'rgba(12, 12, 14, 0.55)', borderColor: 'rgba(255, 255, 255, 0.16)' }}
          >
            <ChevronRight size={20} />
          </button>

          {/* Carousel Position Indicators */}
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
            {movies.map((m, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Show slide ${idx + 1}: ${m.title}`}
                  className="h-2 rounded-full transition-all duration-300"
                  style={{
                    width: isActive ? '24px' : '8px',
                    background: isActive ? '#E50914' : 'rgba(255, 255, 255, 0.35)',
                  }}
                />
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
