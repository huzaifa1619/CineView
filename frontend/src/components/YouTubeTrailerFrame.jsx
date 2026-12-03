import { useEffect, useRef, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { getYouTubeEmbedUrl } from '../../../shared/youtubeTrailer.mjs';
import { loadYouTubePlayer } from '../utils/youtubePlayer';
import TrailerArtwork from './TrailerArtwork';

export default function YouTubeTrailerFrame({ movie, trailer, onUnavailable }) {
  const host = useRef(null);
  const player = useRef(null);
  const [ready, setReady] = useState(false);
  const embedUrl = getYouTubeEmbedUrl(trailer, window.location.origin);
  const title = `${movie.title} trailer`;

  useEffect(() => {
    const parent = host.current;
    const frame = document.createElement('iframe');
    frame.src = embedUrl;
    frame.title = title;
    frame.className = 'h-full w-full border-0';
    frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    parent.append(frame);

    let active = true;
    let bufferTimeout;
    const fail = (reason) => { if (active) onUnavailable(reason); };
    const startupTimeout = window.setTimeout(() => fail('startup'), 12000);
    const frameFailed = () => fail('frame');
    frame.addEventListener('error', frameFailed);

    loadYouTubePlayer().then((YT) => {
      if (!active) return;
      player.current = new YT.Player(frame, {
        events: {
          onReady: () => {
            if (!active) return;
            window.clearTimeout(startupTimeout);
            setReady(true);
          },
          onError: (event) => fail(event.data),
          onStateChange: (event) => {
            if (!active) return;
            window.clearTimeout(bufferTimeout);
            if (event.data === YT.PlayerState.BUFFERING) {
              bufferTimeout = window.setTimeout(() => fail('buffering'), 18000);
            }
          },
        },
      });
    }).catch(() => fail('api'));

    return () => {
      active = false;
      window.clearTimeout(startupTimeout);
      window.clearTimeout(bufferTimeout);
      frame.removeEventListener('error', frameFailed);
      player.current?.destroy();
      player.current = null;
      frame.remove();
    };
  }, [embedUrl, onUnavailable, title]);

  useEffect(() => {
    if (!ready) return undefined;
    // Start playback only after the player has been made visible.
    const start = window.requestAnimationFrame(() => player.current?.playVideo());
    return () => window.cancelAnimationFrame(start);
  }, [ready]);

  return (
    <>
      <div ref={host} className={`absolute inset-0 ${ready ? '' : 'invisible'}`} />
      {!ready && (
        <TrailerArtwork movie={movie}>
          <p role="status" className="flex items-center gap-2 text-sm font-semibold text-white">
            <LoaderCircle size={21} className="animate-spin text-red-500 motion-reduce:animate-none" aria-hidden="true" />
            Loading trailer…
          </p>
        </TrailerArtwork>
      )}
    </>
  );
}
