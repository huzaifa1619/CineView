import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import { preview } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
const requireBackend = createRequire(new URL('../../backend/package.json', import.meta.url));
const port = Number(process.env.CINEVIEW_BROWSER_PORT || 5200);
const host = process.env.CINEVIEW_BROWSER_HOST || '127.0.0.1';
assert.ok(['localhost', '127.0.0.1'].includes(host));
const origin = `http://${host}:${port}`;
const live = process.argv.includes('--live');
const screenshots = live && process.argv.includes('--screenshots');
process.env.NODE_ENV = 'test';
process.env.CLIENT_URL = origin;
process.env.PUBLIC_APP_URL = origin;
const { pool } = requireBackend('./src/config/db');
const movieIds = [];
let backend, frontend, browser, temporary;

const dialog = '[role="dialog"][aria-modal=true]';
const hero = 'section[aria-label="Featured Movies Carousel"]';
const testId = randomUUID().slice(0, 8);

async function fixture(title, trailerUrl) {
  const { createAdminMovie } = requireBackend('./src/services/adminMovieService');
  const movie = await createAdminMovie({
    title: `${title} (review ${testId})`,
    description: 'A temporary CineView fixture for checking trailer playback.',
    durationMinutes: 120,
    releaseDate: '2026-12-04',
    status: 'coming_soon',
    isFeatured: true,
    featuredOrder: 1,
    posterPath: '/images/movies/dune-part-two-poster.jpg',
    backdropPath: '/images/movies/dune-part-two-backdrop.jpg',
    trailerUrl,
  });
  movieIds.push(movie.id);
  return movie;
}

async function openTrailer(page, movie, homepage = false) {
  await page.goto(homepage ? origin : `${origin}/movies/${movie.id}`, { waitUntil: 'domcontentloaded' });
  if (homepage) {
    await page.waitForSelector(hero);
    await page.hover(hero);
    const slide = await page.waitForFunction((selector, title) =>
      [...document.querySelectorAll(`${selector} button[aria-label]`)].find((item) => item.ariaLabel.endsWith(`: ${title}`)),
    {}, hero, movie.title);
    await slide.asElement().click();
    await page.waitForFunction((selector, title) => document.querySelector(`${selector} h1`)?.textContent.trim() === title,
      {}, hero, movie.title);
  }
  const watch = await page.waitForFunction((scope) =>
    [...document.querySelectorAll(`${scope} button`)].find((element) => element.textContent.trim() === 'Watch Trailer'),
  {}, homepage ? hero : 'main');
  await watch.asElement().click();
  await page.waitForSelector(dialog);
}

async function expectEmbed(page, id, start) {
  const frame = await page.waitForSelector(`${dialog} iframe`);
  const settings = await frame.evaluate((iframe) => ({
    src: iframe.src, allow: iframe.allow, fullscreen: iframe.allowFullscreen, referrer: iframe.referrerPolicy,
  }));
  const url = new URL(settings.src);
  assert.equal(url.origin, 'https://www.youtube.com');
  assert.equal(url.pathname, `/embed/${id}`);
  assert.equal(url.searchParams.get('origin'), origin);
  assert.equal(url.searchParams.get('enablejsapi'), '1');
  assert.equal(url.searchParams.get('start'), start ?? null);
  assert.equal(url.searchParams.has('si'), false);
  assert.equal(settings.referrer, 'strict-origin-when-cross-origin');
  assert.ok(settings.fullscreen && settings.allow.includes('autoplay') && settings.allow.includes('encrypted-media'));
  return frame;
}

async function verifyFallback(page, error, id) {
  await page.waitForSelector(`${dialog} [data-youtube-error="${error}"]`);
  assert.ok(await page.$eval(dialog, (modal) => modal.textContent.includes('Trailer unavailable for embedded playback')));
  const link = await page.$(`${dialog} a`);
  assert.equal(new URL(await link.evaluate((item) => item.href)).searchParams.get('v'), id);
  await page.waitForFunction((selector) => [...document.querySelectorAll(`${selector} img`)].some((img) => img.naturalWidth > 0), {}, dialog);
}

async function photo(page, name) {
  if (!screenshots) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(root, 'docs', 'screenshots', `trailer-${name}.png`), fullPage: false });
}

async function verifyPlayback(movie, id, homepage, start, screenshot) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  let sentOrigin = false;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === `/embed/${id}`) {
      sentOrigin ||= request.headers().referer === `${origin}/`;
    }
  });
  try {
    await openTrailer(page, movie, homepage);
    await expectEmbed(page, id, start);
    const visible = await page.waitForSelector(`${dialog} iframe`, { visible: true, timeout: 20000 });
    const frame = await visible.contentFrame();
    assert.ok(frame);
    const largePlay = await frame.$('.ytp-large-play-button');
    if (largePlay && await largePlay.isVisible()) await largePlay.click();
    const time = async () => frame.evaluate(() => {
      const video = document.querySelector('video');
      if (!video || video.paused || video.readyState < 2 || document.querySelector('.ad-showing')) return null;
      return video.currentTime;
    });
    await frame.waitForFunction((start) => {
      const video = document.querySelector('video');
      return video?.readyState >= 2 && !video.paused && !document.querySelector('.ad-showing') && video.currentTime > start + 0.5;
    }, { timeout: 30000 }, Number(start || 0));
    const first = await time();
    await frame.waitForFunction((first) => {
      const video = document.querySelector('video');
      return !document.querySelector('.ad-showing') && video && !video.paused && video.currentTime > first + 1;
    }, { timeout: 12000 }, first);
    assert.ok(sentOrigin);
    await photo(page, screenshot);
    console.log(`PASS LIVE YouTube video time advanced for ${id} via ${homepage ? 'homepage hero' : 'movie details'}; frame sent the app origin as referrer.`);
  } finally { await page.close(); }
}

async function verifyMocked(movie) {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(() => {
    window.testTrailerAttempts = 0;
    window.YT = {
      PlayerState: { BUFFERING: 3 },
      Player: class {
        constructor(frame, { events }) {
          this.events = events;
          this.attempt = ++window.testTrailerAttempts;
          this.timer = setTimeout(() => events.onReady(), 900);
        }
        playVideo() {
          if (this.attempt === 1) this.events.onError({ data: 150 });
        }
        destroy() { clearTimeout(this.timer); }
      },
    };
  });
  await page.setRequestInterception(true);
  let legacy = false;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin === 'https://www.youtube.com') {
      return request.respond({ status: 200, contentType: 'text/html', body: '<title>Mock YouTube frame</title>' });
    }
    if (legacy && url.pathname === `/api/movies/${movie.id}`) {
      return request.respond({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ movie: { ...movie, trailerUrl: 'https://example.com/invalid' } }),
      });
    }
    return request.continue();
  });
  try {
    await openTrailer(page, movie);
    await expectEmbed(page, 'Wb8Tq_HD4E8', '12');
    await page.waitForFunction((selector) => document.querySelector(selector)?.textContent.includes('Loading trailer'), {}, dialog);
    await verifyFallback(page, '150', 'Wb8Tq_HD4E8');
    const retry = await page.waitForFunction((selector) =>
      [...document.querySelectorAll(`${selector} button`)].find((button) => button.textContent.trim() === 'Retry'), {}, dialog);
    await retry.asElement().click();
    await page.waitForSelector(`${dialog} iframe`, { visible: true });
    assert.equal(await page.evaluate(() => window.testTrailerAttempts), 2);
    await page.keyboard.press('Escape');
    await page.waitForSelector(dialog, { hidden: true });
    console.log('PASS MOCKED cinematic loading, restricted-player fallback, Watch link, Retry mounts a fresh player, Escape dismisses.');
    legacy = true;
    await openTrailer(page, movie);
    await page.waitForSelector(`${dialog} [data-youtube-error="invalid"]`);
    assert.equal(await page.$(`${dialog} iframe, ${dialog} a`), null);
    console.log('PASS MOCKED legacy invalid URL displays fallback without an iframe or unsafe link.');
  } finally { await page.close(); }
}

try {
  const { rows: [db] } = await pool.query('SELECT current_database() AS name, host(inet_server_addr()) AS host');
  assert.equal(db.name, 'cineview_test');
  assert.ok(['127.0.0.1', '::1'].includes(db.host));
  console.log('Verified local cineview_test before creating trailer fixtures.');
  temporary = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'cineview-trailer-test-'));
  process.env.CINEVIEW_UPLOADS_DIR = path.join(temporary, 'uploads');
  const share = await fixture('Doomsday trailer', 'https://youtu.be/Wb8Tq_HD4E8?si=example&t=12s');
  const app = requireBackend('./src/app');
  backend = await new Promise((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server));
    server.once('error', reject);
  });
  const target = `http://127.0.0.1:${backend.address().port}`;
  frontend = await preview({ root: path.join(root, 'frontend'), logLevel: 'silent', preview: {
    host, port, strictPort: true, proxy: { '/api': target, '/uploads': target },
  } });
  browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  await verifyMocked(share);
  if (live) {
    const watch = await fixture('Dune: Part Two trailer', 'https://www.youtube.com/watch?v=Way9Dexny3w&feature=share');
    const restrictedId = process.env.CINEVIEW_RESTRICTED_VIDEO_ID || 'dQw4w9WgXcQ';
    const restricted = await fixture('Owner-restricted YouTube test', `https://www.youtube.com/embed/${restrictedId}`);
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await openTrailer(page, restricted);
    const iframe = await expectEmbed(page, restrictedId);
    const frame = await iframe.contentFrame();
    const play = await frame?.waitForSelector('.ytp-large-play-button', { visible: true, timeout: 5000 }).catch(() => null);
    if (play) await play.click().catch(() => {});
    let fallback;
    try {
      fallback = await page.waitForSelector(`${dialog} [data-youtube-error]`, { timeout: 20000 });
    } catch (error) {
      if (frame && !frame.detached) {
        console.error('Live restricted player status', await frame.evaluate(() => ({
          message: document.querySelector('.ytp-error')?.innerText.slice(0, 200),
          time: document.querySelector('video')?.currentTime,
          paused: document.querySelector('video')?.paused,
        })).catch(() => null));
      }
      throw error;
    }
    const errorCode = await fallback.evaluate((element) => element.dataset.youtubeError);
    assert.match(errorCode, /^(101|150)$/);
    await verifyFallback(page, errorCode, restrictedId);
    await photo(page, '03-owner-restricted-fallback');
    console.log(`PASS LIVE YouTube error ${errorCode} displayed the branded fallback and direct Watch link.`);
    await page.close();
    await verifyPlayback(share, 'Wb8Tq_HD4E8', true, '12', '01-homepage-live-playback');
    await verifyPlayback(watch, 'Way9Dexny3w', false, null, '02-details-live-playback');
  }
} catch (error) {
  console.error('FAIL', error.name, error.message.split('\n').slice(0, 5).join('\n'));
  console.error(error.stack?.split('\n').find((line) => line.includes('trailers.browser.test.js:'))?.trim());
  process.exitCode = 1;
} finally {
  try {
    if (browser) await browser.close();
    if (frontend) await new Promise((resolve) => frontend.httpServer.close(resolve));
    if (backend) { backend.closeAllConnections(); await new Promise((resolve) => backend.close(resolve)); }
    if (movieIds.length) await pool.query('DELETE FROM movies WHERE id = ANY($1::int[])', [movieIds]);
  } finally {
    await pool.end();
    if (temporary && path.dirname(temporary) === fs.realpathSync(os.tmpdir())) {
      fs.rmSync(temporary, { recursive: true, force: true });
    }
  }
}
