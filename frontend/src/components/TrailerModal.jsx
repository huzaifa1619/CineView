import { useEffect, useState } from 'react';
import { X, Film, ExternalLink } from 'lucide-react';
import { parseYouTubeTrailer } from '../../../shared/youtubeTrailer.mjs';
import TrailerArtwork from './TrailerArtwork';
import YouTubeTrailerFrame from './YouTubeTrailerFrame';

function WatchLink({ trailer, className }) {
  return (
    <a href={trailer.watchUrl} target="_blank" rel="noopener noreferrer"
      className={`inline-flex items-center gap-1.5 ${className}`}>
      Open on YouTube <ExternalLink size={13} aria-hidden="true" />
    </a>
  );
}

function TrailerContent({ movie }) {
  const trailer = parseYouTubeTrailer(movie.trailerUrl);
  const [failure, setFailure] = useState(null);
  const unavailable = !trailer || failure !== null;

  return (
    <div className="flex flex-col gap-4">
      <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black">
        {unavailable ? (
          <TrailerArtwork movie={movie}>
            <p role="status" data-youtube-error={failure ?? 'invalid'} className="text-sm font-semibold text-white sm:text-base">
              Trailer unavailable for embedded playback
            </p>
            {trailer ? (
              <div className="mt-3 flex flex-wrap justify-center gap-2 text-xs font-semibold">
                <button type="button" onClick={() => setFailure(null)} className="cv-btn-primary rounded-full px-3 py-2">
                  Retry
                </button>
                <WatchLink trailer={trailer} className="rounded-full border border-white/25 px-3 py-2 text-white hover:bg-white/15" />
              </div>
            ) : <p className="mt-2 text-xs text-neutral-300">The saved YouTube link is invalid.</p>}
          </TrailerArtwork>
        ) : <YouTubeTrailerFrame movie={movie} trailer={trailer} onUnavailable={setFailure} />}
      </div>
      {trailer && (
        <div className="flex min-h-4 flex-wrap items-center justify-between gap-2 text-xs text-neutral-400">
          <span>{unavailable ? 'You can still open this video on YouTube.' : 'Playback requires an active internet connection.'}</span>
          {!unavailable && <WatchLink trailer={trailer} className="font-medium text-white hover:text-[#FF2632] transition-colors" />}
        </div>
      )}
    </div>
  );
}

export default function TrailerModal({ movie, onClose }) {
  useEffect(() => {
    if (!movie) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [movie, onClose]);

  if (!movie) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0, 0, 0, 0.82)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${movie.title} trailer`}
    >
      <div
        className="cv-glass-card w-full max-w-3xl rounded-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-6 py-4 border-b"
          style={{ borderColor: 'rgba(255, 255, 255, 0.1)' }}
        >
          <div className="flex items-center gap-2.5">
            <Film size={18} style={{ color: '#E50914' }} />
            <h2 className="text-base sm:text-lg font-bold text-white">
              {movie.title} — Official Trailer
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close trailer modal"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-6">
          {movie.trailerUrl ? (
            <TrailerContent key={`${movie.id}:${movie.trailerUrl}`} movie={movie} />
          ) : (
            <div className="py-12 px-4 text-center flex flex-col items-center gap-3">
              <div
                className="w-12 h-12 rounded-full flex items-center justify-center"
                style={{ background: 'rgba(229, 9, 20, 0.14)', border: '1px solid rgba(229, 9, 20, 0.35)' }}
              >
                <Film size={22} style={{ color: '#E50914' }} />
              </div>
              <p className="text-base font-semibold text-white">Trailer Currently Unavailable</p>
              <p className="text-sm max-w-md" style={{ color: '#A3A3A3' }}>
                The official trailer for {movie.title} has not been released yet. Check back closer to the release date.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
