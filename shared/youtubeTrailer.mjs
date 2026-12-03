const YOUTUBE = 'https://www.youtube.com';
const VIDEO_ID = /^[\w-]{11}$/;
const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com']);
const PRIVACY_HOSTS = new Set(['youtube-nocookie.com', 'www.youtube-nocookie.com']);

function parseTime(value) {
  if (!value) return undefined;
  if (/^\d+$/.test(value)) {
    const seconds = Number(value);
    return seconds <= 2147483647 ? seconds : undefined;
  }
  const duration = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(value);
  if (!duration) return undefined;
  const seconds = Number(duration[1] || 0) * 3600 + Number(duration[2] || 0) * 60 + Number(duration[3] || 0);
  return seconds <= 2147483647 ? seconds : undefined;
}

export function parseYouTubeTrailer(value) {
  if (typeof value !== 'string') return null;
  const input = value.trim();
  if (!input || input.length > 500 || /[\s\\]/.test(input)) return null;
  let url;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:/i.test(input) ? input : `https://${input}`);
  } catch {
    return null;
  }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port) return null;

  let id;
  const path = url.pathname.replace(/\/$/, '');
  if (url.hostname === 'youtu.be') {
    id = /^\/([^/]+)$/.exec(path)?.[1];
  } else if (YOUTUBE_HOSTS.has(url.hostname) && path === '/watch') {
    const ids = url.searchParams.getAll('v');
    if (ids.length === 1) [id] = ids;
  } else if (YOUTUBE_HOSTS.has(url.hostname) || PRIVACY_HOSTS.has(url.hostname)) {
    id = /^\/embed\/([^/]+)$/.exec(path)?.[1];
  }
  if (!id || !VIDEO_ID.test(id)) return null;

  const hash = new URLSearchParams(url.hash.slice(1));
  const start = parseTime(url.searchParams.get('start')) ?? parseTime(url.searchParams.get('t')) ?? parseTime(hash.get('t'));
  const end = parseTime(url.searchParams.get('end'));
  const watch = new URL('/watch', YOUTUBE);
  watch.searchParams.set('v', id);
  if (start) watch.searchParams.set('t', String(start));
  return { id, start, end: end > (start ?? 0) ? end : undefined, watchUrl: watch.href };
}

export function getYouTubeEmbedUrl(trailer, origin) {
  const embed = new URL(`/embed/${trailer.id}`, YOUTUBE);
  embed.search = new URLSearchParams({ enablejsapi: '1', origin, playsinline: '1', rel: '0' });
  if (trailer.start) embed.searchParams.set('start', String(trailer.start));
  if (trailer.end) embed.searchParams.set('end', String(trailer.end));
  return embed.href;
}
