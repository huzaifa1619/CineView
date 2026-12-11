import { ChevronRight, Ticket, Play } from 'lucide-react';
import MovieImage from './MovieImage';
import HeroMovieTitle from './HeroMovieTitle';
import { formatDuration, getReleaseYear } from '../utils/formatters';

const RELEASE_BADGES = { now_showing: 'Now Showing', coming_soon: 'Coming Soon', inactive: 'Archived' };

export default function HeroSlide({ movie, onBook, onWatchTrailer, backdropRef, heading: Heading = 'h1', children, ...sectionProps }) {
  const primaryGenre = movie.genres?.[0]?.name || 'Cinema';
  const year = getReleaseYear(movie.releaseDate);
  const duration = formatDuration(movie.durationMinutes);

  return (
    <section
      {...sectionProps}
      className="relative flex min-h-[420px] w-full select-none items-center overflow-hidden rounded-[20px] border border-white/10 text-base shadow-2xl @min-[768px]/hero:min-h-[510px]"
    >
      {/* Brighter, immersive backdrop image */}
      <MovieImage
        src={movie.backdropPath}
        alt={movie.title}
        eager
        className="absolute inset-0 w-full h-full object-cover object-center"
        style={{ objectPosition: `${movie.backdropPositionX ?? 50}% ${movie.backdropPositionY ?? 50}%` }}
        imageRef={backdropRef}
        draggable={false}
      />

      {/* Localized gradients behind text for readability while keeping artwork vibrant */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(8,8,8,0.78) 0%, rgba(8,8,8,0.38) 42%, rgba(8,8,8,0.0) 74%)',
        }}
        aria-hidden="true"
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(to top, rgba(8,8,8,0.68) 0%, rgba(8,8,8,0.08) 34%, transparent 100%)',
        }}
        aria-hidden="true"
      />

      {/* Content */}
      <div className="relative z-10 w-full px-6 @min-[640px]/hero:px-16 @min-[768px]/hero:px-20 py-12">
        <div className="max-w-xl flex flex-col gap-3.5">
          <div>
            <span
              className="inline-block px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-widest"
              style={{
                background: 'rgba(229, 9, 20, 0.2)',
                border: '1px solid rgba(229, 9, 20, 0.5)',
                color: '#FF4D58',
              }}
            >
              {RELEASE_BADGES[movie.status] || 'Coming Soon'}
            </span>
          </div>

          <Heading className="text-4xl @min-[640px]/hero:text-5xl @min-[768px]/hero:text-6xl font-black tracking-tight text-white leading-[1.05] drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)]">
            <HeroMovieTitle key={movie.titleLogoPath} movie={movie}
              className="h-28 @min-[640px]/hero:h-36 @min-[768px]/hero:h-40" />
          </Heading>

          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            {[primaryGenre, year, duration, movie.ageRating].filter(Boolean).map((tag) => (
              <span
                key={tag}
                className="px-3 py-1 rounded-md border"
                style={{
                  background: 'rgba(12, 12, 16, 0.55)',
                  borderColor: 'rgba(255, 255, 255, 0.18)',
                  color: '#F3F4F6',
                  backdropFilter: 'blur(6px)',
                }}
              >
                {tag}
              </span>
            ))}
          </div>

          <p className="text-sm @min-[640px]/hero:text-base leading-relaxed line-clamp-3 text-neutral-200 drop-shadow-[0_1px_6px_rgba(0,0,0,0.7)]">
            {movie.description}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1.5">
            <button
              type="button"
              aria-disabled={onBook ? undefined : true}
              tabIndex={onBook ? undefined : -1}
              onClick={onBook ? () => onBook(movie) : undefined}
              className="cv-btn-primary inline-flex items-center gap-2 px-6 py-3 rounded-full font-bold text-sm"
            >
              {movie.status === 'now_showing' && <Ticket size={17} />}
              {movie.status === 'now_showing' ? 'Book Tickets' : 'View Details'}
              <ChevronRight size={15} />
            </button>

            <button
              type="button"
              aria-disabled={onWatchTrailer ? undefined : true}
              tabIndex={onWatchTrailer ? undefined : -1}
              onClick={onWatchTrailer ? () => onWatchTrailer(movie) : undefined}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full font-semibold text-sm border text-white transition-colors hover:bg-white/15"
              style={{
                background: 'rgba(16, 16, 20, 0.55)',
                borderColor: 'rgba(255, 255, 255, 0.25)',
                backdropFilter: 'blur(8px)',
              }}
            >
              <Play size={15} />
              Watch Trailer
            </button>
          </div>
        </div>
      </div>
      {children}
    </section>
  );
}
