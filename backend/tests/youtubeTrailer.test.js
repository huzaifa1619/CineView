const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getYouTubeEmbedUrl, parseYouTubeTrailer } = require('../../shared/youtubeTrailer.mjs');

const id = 'Wb8Tq_HD4E8';

test('Trailer links normalize watch, share and embed URLs to the YouTube player', () => {
  for (const [input, start, end] of [
    [`youtube.com/watch?v=${id}&feature=share&t=1m35s`, 95],
    [`https://youtu.be/${id}?si=tracking#t=12s`, 12],
    [`https://www.youtube.com/embed/${id}?start=14&end=40&autoplay=1`, 14, 40],
    [`https://m.youtube.com/watch?t=3m&v=${id}`, 180],
  ]) {
    const trailer = parseYouTubeTrailer(input);
    const embed = new URL(getYouTubeEmbedUrl(trailer, 'http://localhost:5173'));
    assert.equal(embed.origin, 'https://www.youtube.com');
    assert.equal(embed.pathname, `/embed/${id}`);
    assert.deepEqual(
      Object.fromEntries(embed.searchParams),
      { enablejsapi: '1', origin: 'http://localhost:5173', playsinline: '1', rel: '0',
        start: String(start), ...(end ? { end: String(end) } : {}) }
    );
    assert.equal(trailer.watchUrl, `https://www.youtube.com/watch?v=${id}&t=${start}`);
  }
});

test('Trailer validation rejects unsupported URLs and malformed video IDs', () => {
  for (const value of [
    null, {}, '', 'https://example.com/movie', `https://youtube.com.example.com/watch?v=${id}`,
    `https://login@youtube.com/watch?v=${id}`, `http://youtu.be:8080/${id}`, `ftp://youtu.be/${id}`,
    'https://youtube.com/watch?v=short', `https://youtu.be/${id}/extra`,
    `https://www.youtube.com/playlist?list=${id}`, `https://youtube.com/watch?v=${id}&v=M7lc1UVf-VE`,
  ]) assert.equal(parseYouTubeTrailer(value), null);
});
