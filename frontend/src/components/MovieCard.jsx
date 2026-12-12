import { Link, useLocation } from 'react-router-dom';
import { Calendar, Play, Ticket } from 'lucide-react';
import MovieImage from './MovieImage';
import ScreeningFormatBadge from './ScreeningFormatBadge';
import { returnState } from '../utils/customerNavigation';
import { formatDuration, formatReleaseDate } from '../utils/formatters';

export default function MovieCard({ movie, onBook, onWatchTrailer, cinemaBookingPath }) {
  const location = useLocation();
  const isNowShowing = movie.status === 'now_showing';
  const primaryGenre = movie.genres?.[0]?.name || 'Cinema';
  const detailsPath = cinemaBookingPath ?? `/movies/${movie.id}`;

  return (
    <article
      className="group relative flex flex-col rounded-xl overflow-hidden border transition-all duration-200 hover:-translate-y-1"
      style={{
        background: 'rgba(18, 18, 20, 0.78)',
        borderColor: 'rgba(255, 255, 255, 0.09)',
        boxShadow: '0 10px 28px rgba(0, 0, 0, 0.45)',
      }}
    >
      {/* Poster */}
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#121212]">
        <Link to={detailsPath} state={returnState(location)} className="block w-full h-full">
          <MovieImage
            src={movie.posterPath}
            alt={movie.title}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        </Link>
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: 'linear-gradient(to top, rgba(14,14,16,0.88) 0%, rgba(14,14,16,0.08) 45%, transparent 100%)',
          }}
        />

        {!isNowShowing && (
          <span
            className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider"
            style={{
              background: 'rgba(8, 8, 8, 0.8)',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              color: '#E5E5E5',
            }}
          >
            Coming Soon
          </span>
        )}

        {onWatchTrailer && (
          <button
            type="button"
            onClick={() => onWatchTrailer(movie)}
            aria-label={`Watch trailer for ${movie.title}`}
            className="absolute top-2.5 right-2.5 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity p-2 rounded-full border border-white/25 bg-black/70 text-white hover:bg-[#E50914] hover:border-[#E50914]"
          >
            <Play size={13} />
          </button>
        )}
      </div>

      {/* Info */}
      <div className="flex flex-1 flex-col justify-between p-3.5 gap-3">
        <div>
          <h3
            className="text-sm font-bold text-white line-clamp-2 min-h-[2.5rem] leading-snug"
            title={movie.title}
          >
            <Link to={detailsPath} state={returnState(location)} className="hover:text-[#FF3B45] transition-colors">
              {movie.title}
            </Link>
          </h3>
          {isNowShowing ? (
            <p className="text-xs mt-1 truncate" style={{ color: '#A3A3A3' }}>
              {primaryGenre} &bull; {formatDuration(movie.durationMinutes)}
            </p>
          ) : (
            <p className="text-xs mt-1 flex items-center gap-1.5" style={{ color: '#A3A3A3' }}>
              <Calendar size={12} className="text-[#E50914]" />
              {formatReleaseDate(movie.releaseDate)}
            </p>
          )}
          {movie.screeningFormats?.length > 0 && <div aria-label="Screening formats at this cinema" className="mt-2 flex flex-wrap gap-1">
            {movie.screeningFormats.map((format) => <ScreeningFormatBadge key={format} format={format} />)}
          </div>}
        </div>

        {isNowShowing ? (
          <button
            type="button"
            onClick={() => onBook(movie)}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold text-white border transition-colors"
            style={{
              background: 'rgba(229, 9, 20, 0.14)',
              borderColor: 'rgba(229, 9, 20, 0.45)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = '#E50914';
              e.currentTarget.style.borderColor = '#E50914';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(229, 9, 20, 0.14)';
              e.currentTarget.style.borderColor = 'rgba(229, 9, 20, 0.45)';
            }}
          >
            <Ticket size={13} />
            Book Now
          </button>
        ) : (
          <div
            className="w-full py-1.5 px-2.5 rounded-lg text-[11px] font-medium text-center border"
            style={{
              background: 'rgba(255, 255, 255, 0.03)',
              borderColor: 'rgba(255, 255, 255, 0.08)',
              color: '#A3A3A3',
            }}
          >
            Releasing {formatReleaseDate(movie.releaseDate)}
          </div>
        )}
      </div>
    </article>
  );
}
