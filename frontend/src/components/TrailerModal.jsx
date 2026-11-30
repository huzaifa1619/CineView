import { useEffect } from 'react';
import { X, Film, ExternalLink } from 'lucide-react';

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

  const watchUrl = movie.trailerUrl
    ? movie.trailerUrl.replace('/embed/', '/watch?v=')
    : null;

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
            <div className="flex flex-col gap-4">
              <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black">
                <iframe
                  src={`${movie.trailerUrl}?autoplay=1&rel=0`}
                  title={`${movie.title} trailer`}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
              <div className="flex items-center justify-between text-xs text-neutral-400">
                <span>Playback requires an active internet connection for YouTube embeds.</span>
                <a
                  href={watchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium text-white hover:text-[#FF2632] transition-colors"
                >
                  Open on YouTube <ExternalLink size={13} />
                </a>
              </div>
            </div>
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
