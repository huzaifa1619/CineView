const fs = require('fs');
const path = require('path');

const OUT_DIR = path.resolve(__dirname, '../../../frontend/public/images/movies');
fs.mkdirSync(OUT_DIR, { recursive: true });

const ARTWORK = [
  { slug: 'dune-part-two', title: 'DUNE', subtitle: 'PART TWO', genre: 'SCI-FI', c1: '#b45309', c2: '#1c0f06', accent: '#f59e0b' },
  { slug: 'deadpool-and-wolverine', title: 'DEADPOOL', subtitle: '& WOLVERINE', genre: 'ACTION', c1: '#b91c1c', c2: '#140709', accent: '#facc15' },
  { slug: 'joker-folie-a-deux', title: 'JOKER', subtitle: 'FOLIE A DEUX', genre: 'CRIME', c1: '#065f46', c2: '#090d10', accent: '#ef4444' },
  { slug: 'inside-out-2', title: 'INSIDE OUT 2', subtitle: 'NEW EMOTIONS', genre: 'ANIMATION', c1: '#4338ca', c2: '#0b0a1f', accent: '#f97316' },
  { slug: 'godzilla-x-kong', title: 'GODZILLA', subtitle: 'x KONG', genre: 'ACTION', c1: '#7c2d12', c2: '#110907', accent: '#fb7185' },
  { slug: 'a-quiet-place-day-one', title: 'A QUIET PLACE', subtitle: 'DAY ONE', genre: 'HORROR', c1: '#374151', c2: '#08080a', accent: '#dc2626' },
  { slug: 'gladiator-ii', title: 'GLADIATOR II', subtitle: 'ROME AWAITS', genre: 'ACTION', c1: '#92400e', c2: '#120a05', accent: '#fbbf24' },
  { slug: 'the-wild-robot', title: 'THE WILD', subtitle: 'ROBOT', genre: 'ANIMATION', c1: '#0f766e', c2: '#071316', accent: '#38bdf8' },
  { slug: 'furiosa', title: 'FURIOSA', subtitle: 'MAD MAX SAGA', genre: 'ACTION', c1: '#9a3412', c2: '#140905', accent: '#f59e0b' },
  { slug: 'oppenheimer', title: 'OPPENHEIMER', subtitle: 'THE WORLD CHANGED', genre: 'DRAMA', c1: '#c2410c', c2: '#0c0806', accent: '#fb923c' },
  { slug: 'avatar-fire-and-ash', title: 'AVATAR', subtitle: 'FIRE AND ASH', genre: 'SCI-FI', c1: '#0369a1', c2: '#07111a', accent: '#f97316' },
  { slug: 'the-batman-part-ii', title: 'THE BATMAN', subtitle: 'PART II', genre: 'CRIME', c1: '#7f1d1d', c2: '#070709', accent: '#ef4444' },
  { slug: 'spider-man-brand-new-day', title: 'SPIDER-MAN', subtitle: 'BRAND NEW DAY', genre: 'ACTION', c1: '#991b1b', c2: '#0a0b16', accent: '#3b82f6' },
  { slug: 'avengers-doomsday', title: 'AVENGERS', subtitle: 'DOOMSDAY', genre: 'SCI-FI', c1: '#14532d', c2: '#070d0a', accent: '#22c55e' },
];

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function makePosterSvg(item) {
  const title = escapeXml(item.title);
  const subtitle = escapeXml(item.subtitle);
  const genre = escapeXml(item.genre);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0%" stop-color="${item.c1}"/>
      <stop offset="55%" stop-color="${item.c2}"/>
      <stop offset="100%" stop-color="#060608"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="38%" r="48%">
      <stop offset="0%" stop-color="${item.accent}" stop-opacity="0.42"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="400" height="600" fill="url(#bg)"/>
  <rect width="400" height="600" fill="url(#glow)"/>
  <circle cx="200" cy="220" r="110" fill="none" stroke="${item.accent}" stroke-opacity="0.28" stroke-width="2"/>
  <circle cx="200" cy="220" r="76" fill="none" stroke="#ffffff" stroke-opacity="0.14" stroke-width="1"/>
  <polygon points="200,130 265,260 135,260" fill="${item.accent}" fill-opacity="0.14"/>
  <rect x="0" y="370" width="400" height="230" fill="url(#bg)" fill-opacity="0.72"/>
  <text x="200" y="64" text-anchor="middle" fill="${item.accent}" font-family="Inter,system-ui,sans-serif" font-size="13" font-weight="700" letter-spacing="5">${genre}</text>
  <text x="200" y="468" text-anchor="middle" fill="#ffffff" font-family="Inter,system-ui,sans-serif" font-size="34" font-weight="900" letter-spacing="2">${title}</text>
  <text x="200" y="502" text-anchor="middle" fill="rgba(255,255,255,0.75)" font-family="Inter,system-ui,sans-serif" font-size="16" font-weight="600" letter-spacing="4">${subtitle}</text>
  <rect x="145" y="528" width="110" height="3" rx="1.5" fill="${item.accent}"/>
</svg>`;
}

function makeBackdropSvg(item) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#070709"/>
      <stop offset="50%" stop-color="${item.c2}"/>
      <stop offset="100%" stop-color="${item.c1}"/>
    </linearGradient>
    <radialGradient id="spot" cx="70%" cy="42%" r="48%">
      <stop offset="0%" stop-color="${item.accent}" stop-opacity="0.48"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1280" height="720" fill="url(#bg)"/>
  <rect width="1280" height="720" fill="url(#spot)"/>
  <circle cx="910" cy="310" r="210" fill="none" stroke="${item.accent}" stroke-opacity="0.25" stroke-width="3"/>
  <circle cx="910" cy="310" r="145" fill="none" stroke="#ffffff" stroke-opacity="0.12" stroke-width="1.5"/>
</svg>`;
}

for (const item of ARTWORK) {
  fs.writeFileSync(path.join(OUT_DIR, `${item.slug}-poster.svg`), makePosterSvg(item), 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, `${item.slug}-backdrop.svg`), makeBackdropSvg(item), 'utf8');
}

// Fallback poster SVG if any image fails to load
fs.writeFileSync(
  path.join(OUT_DIR, 'fallback-poster.svg'),
  makePosterSvg({ title: 'CINEVIEW', subtitle: 'NOW PLAYING', genre: 'CINEMA', c1: '#7f1d1d', c2: '#080808', accent: '#E50914' }),
  'utf8'
);

console.log(`Generated ${ARTWORK.length} local posters + backdrops and fallback-poster.svg.`);
