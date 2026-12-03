import { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import HeroSlide from './HeroSlide';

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
      <div className="w-full px-[3.5%] pt-20 sm:pt-24">
        <section className="relative w-full min-h-[420px] md:min-h-[510px] rounded-[20px] bg-[#121212] border border-white/10 animate-pulse flex items-end p-8 md:p-14">
          <div className="max-w-xl space-y-4 w-full">
            <div className="h-6 w-28 rounded-full bg-white/10" />
            <div className="h-12 w-3/4 rounded-xl bg-white/10" />
            <div className="h-4 w-full rounded bg-white/10" />
          </div>
        </section>
      </div>
    );
  }

  if (count === 0) return null;

  const movie = movies[Math.min(activeIndex, count - 1)];
  return (
    <div className="@container/hero w-full">
      <div className="px-[3.5%] pt-20 sm:pt-24">
        <HeroSlide
          movie={movie}
          onBook={onBook}
          onWatchTrailer={onWatchTrailer}
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onFocus={() => setIsPaused(true)}
          onBlur={() => setIsPaused(false)}
          aria-label="Featured Movies Carousel"
        >
          {/* Prev / Next Controls */}
          {count > 1 && (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous featured movie"
                className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full items-center justify-center border text-white/85 hover:text-white hover:bg-white/15 transition-colors"
                style={{
                  background: 'rgba(12, 12, 14, 0.55)',
                  borderColor: 'rgba(255, 255, 255, 0.18)',
                  backdropFilter: 'blur(8px)',
                }}
              >
                <ChevronLeft size={20} />
              </button>

              <button
                type="button"
                onClick={goNext}
                aria-label="Next featured movie"
                className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full items-center justify-center border text-white/85 hover:text-white hover:bg-white/15 transition-colors"
                style={{
                  background: 'rgba(12, 12, 14, 0.55)',
                  borderColor: 'rgba(255, 255, 255, 0.18)',
                  backdropFilter: 'blur(8px)',
                }}
              >
                <ChevronRight size={20} />
              </button>

              {/* Carousel Position Indicators */}
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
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
                        background: isActive ? '#E50914' : 'rgba(255, 255, 255, 0.4)',
                      }}
                    />
                  );
                })}
              </div>
            </>
          )}
        </HeroSlide>
      </div>
    </div>
  );
}
