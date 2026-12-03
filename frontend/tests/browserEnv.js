import assert from 'node:assert/strict';

export const BASE = process.env.CINEVIEW_TEST_ORIGIN;
export const SCREENSHOTS_DIR = process.env.CINEVIEW_TEST_ARTIFACTS;
const runId = process.env.CINEVIEW_TEST_RUN_ID;
assert.ok(process.env.NODE_ENV === 'test' && /^http:\/\/localhost:\d+$/.test(BASE || '') &&
  SCREENSHOTS_DIR && /^[\da-f-]{36}$/.test(runId || ''), 'Use run-browser-e2e.js for isolated browser testing.');

export const testEmail = (name) => `${name}-${runId}@example.com`;

// Keep the modal control checks independent of live YouTube traffic.
export async function prepareTrailerModalTest(page) {
  await page.evaluateOnNewDocument(() => {
    window.YT = {
      PlayerState: { BUFFERING: 3 },
      Player: class {
        constructor(frame, { events }) {
          this.ready = setTimeout(events.onReady, 25);
        }
        playVideo() {}
        destroy() { clearTimeout(this.ready); }
      },
    };
  });
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin === 'https://www.youtube.com' && url.pathname.startsWith('/embed/')) {
      return request.respond({ status: 200, contentType: 'text/html', body: '<title>Trailer player test</title>' });
    }
    return request.continue();
  });
}
