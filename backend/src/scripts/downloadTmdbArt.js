const fs = require('fs');
const path = require('path');

const OUT_DIR = path.resolve(__dirname, '../../../frontend/public/images/movies');
fs.mkdirSync(OUT_DIR, { recursive: true });

const MOVIES = [
  { slug: 'dune-part-two', tmdbId: 693134, featured: true },
  { slug: 'deadpool-and-wolverine', tmdbId: 533535, featured: true },
  { slug: 'joker-folie-a-deux', tmdbId: 889737, featured: true },
  { slug: 'inside-out-2', tmdbId: 1022789, featured: true },
  { slug: 'godzilla-x-kong', tmdbId: 823464, featured: false },
  { slug: 'a-quiet-place-day-one', tmdbId: 762441, featured: false },
  { slug: 'gladiator-ii', tmdbId: 558449, featured: false },
  { slug: 'the-wild-robot', tmdbId: 1184918, featured: false },
  { slug: 'furiosa', tmdbId: 786892, featured: false },
  { slug: 'oppenheimer', tmdbId: 872585, featured: false },
  { slug: 'avatar-fire-and-ash', tmdbId: 83533, featured: false },
  { slug: 'the-batman-part-ii', tmdbId: 806704, featured: false },
  { slug: 'spider-man-brand-new-day', tmdbId: 969681, featured: false },
  { slug: 'avengers-doomsday', tmdbId: 1003596, featured: false },
];

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

async function fetchText(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

async function downloadBinary(url, destPath) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(destPath, buf);
  return buf.length;
}

function extractImagePaths(html) {
  // TMDB pages contain media.themoviedb.org/t/p/<size>/<hash>.jpg
  const posterMatch =
    html.match(/https:\/\/media\.themoviedb\.org\/t\/p\/w\d+_and_h\d+_face\/([a-zA-Z0-9]+\.jpg)/) ||
    html.match(/https:\/\/image\.tmdb\.org\/t\/p\/w\d+\/([a-zA-Z0-9]+\.jpg)/) ||
    html.match(/\/t\/p\/w\d+_and_h\d+_face\/([a-zA-Z0-9]+\.jpg)/) ||
    html.match(/\/t\/p\/w\d+\/([a-zA-Z0-9]+\.jpg)/);

  const backdropMatch =
    html.match(/https:\/\/media\.themoviedb\.org\/t\/p\/w1920_and_h800_multi_faces\/([a-zA-Z0-9]+\.jpg)/) ||
    html.match(/\/t\/p\/w1920_and_h800_multi_faces\/([a-zA-Z0-9]+\.jpg)/) ||
    html.match(/\/t\/p\/w1280\/([a-zA-Z0-9]+\.jpg)/);

  return {
    posterFile: posterMatch ? posterMatch[1] : null,
    backdropFile: backdropMatch ? backdropMatch[1] : null,
  };
}

async function run() {
  for (const m of MOVIES) {
    try {
      const html = await fetchText(`https://www.themoviedb.org/movie/${m.tmdbId}`);
      const { posterFile, backdropFile } = extractImagePaths(html);

      if (posterFile) {
        const posterUrl = `https://image.tmdb.org/t/p/w500/${posterFile}`;
        const bytes = await downloadBinary(posterUrl, path.join(OUT_DIR, `${m.slug}-poster.jpg`));
        console.log(`[poster] ${m.slug}-poster.jpg (${Math.round(bytes / 1024)} KB)`);
      } else {
        console.warn(`[warn] No poster found for ${m.slug} (${m.tmdbId})`);
      }

      if (m.featured) {
        const bFile = backdropFile || posterFile;
        if (bFile) {
          const backdropUrl = `https://image.tmdb.org/t/p/w1280/${bFile}`;
          const bytes = await downloadBinary(backdropUrl, path.join(OUT_DIR, `${m.slug}-backdrop.jpg`));
          console.log(`[backdrop] ${m.slug}-backdrop.jpg (${Math.round(bytes / 1024)} KB)`);
        } else {
          console.warn(`[warn] No backdrop found for ${m.slug}`);
        }
      }
    } catch (err) {
      console.error(`[error] ${m.slug}: ${err.message}`);
    }
  }
}

run();
