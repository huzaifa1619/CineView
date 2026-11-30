const fs = require('fs');
const path = require('path');

const OUT_DIR = path.resolve(__dirname, '../../../frontend/public/images/movies');
fs.mkdirSync(OUT_DIR, { recursive: true });

const WIKI_HEADERS = {
  'User-Agent': 'CineViewUniversityProject/1.0 (https://github.com/huzaifa1619/CineView)',
  Accept: 'application/json',
};

const MOVIES = [
  {
    slug: 'dune-part-two',
    wiki: 'Dune:_Part_Two',
    tmdbPoster: 'https://image.tmdb.org/t/p/w500/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg',
    featured: true,
  },
  {
    slug: 'deadpool-and-wolverine',
    wiki: 'Deadpool_%26_Wolverine',
    tmdbPoster: 'https://image.tmdb.org/t/p/w500/8cdWjvZQUExUUTzyp4t6EDMubfO.jpg',
    featured: true,
  },
  {
    slug: 'joker-folie-a-deux',
    wiki: 'Joker:_Folie_%C3%A0_Deux',
    featured: true,
  },
  {
    slug: 'inside-out-2',
    wiki: 'Inside_Out_2',
    featured: true,
  },
  { slug: 'godzilla-x-kong', wiki: 'Godzilla_x_Kong:_The_New_Empire' },
  { slug: 'a-quiet-place-day-one', wiki: 'A_Quiet_Place:_Day_One' },
  { slug: 'gladiator-ii', wiki: 'Gladiator_II' },
  { slug: 'the-wild-robot', wiki: 'The_Wild_Robot' },
  { slug: 'furiosa', wiki: 'Furiosa:_A_Mad_Max_Saga' },
  { slug: 'oppenheimer', wiki: 'Oppenheimer_(film)' },
  { slug: 'avatar-fire-and-ash', wiki: 'Avatar:_Fire_and_Ash' },
  { slug: 'the-batman-part-ii', wiki: 'The_Batman_Part_II' },
  { slug: 'spider-man-brand-new-day', wiki: 'Spider-Man:_Brand_New_Day_(film)' },
  { slug: 'avengers-doomsday', wiki: 'Avengers:_Doomsday' },
];

async function downloadImage(url, dest) {
  const res = await fetch(url, { headers: WIKI_HEADERS });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const ct = res.headers.get('content-type') || '';
  if (!ct.startsWith('image/')) throw new Error(`Non-image content-type ${ct}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  return buf.length;
}

async function run() {
  for (const m of MOVIES) {
    let posterSaved = false;
    try {
      const summaryRes = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${m.wiki}`,
        { headers: WIKI_HEADERS }
      );
      if (summaryRes.ok) {
        const data = await summaryRes.json();
        const imgUrl = data.originalimage?.source || data.thumbnail?.source;
        if (imgUrl) {
          const bytes = await downloadImage(imgUrl, path.join(OUT_DIR, `${m.slug}-poster.jpg`));
          console.log(`[poster:wiki] ${m.slug}-poster.jpg (${Math.round(bytes / 1024)} KB)`);
          posterSaved = true;
        }
      }
    } catch (err) {
      console.warn(`[warn:wiki] ${m.slug}: ${err.message}`);
    }

    if (!posterSaved && m.tmdbPoster) {
      try {
        const bytes = await downloadImage(m.tmdbPoster, path.join(OUT_DIR, `${m.slug}-poster.jpg`));
        console.log(`[poster:tmdb] ${m.slug}-poster.jpg (${Math.round(bytes / 1024)} KB)`);
        posterSaved = true;
      } catch (err) {
        console.warn(`[warn:tmdb] ${m.slug}: ${err.message}`);
      }
    }

    if (!posterSaved) {
      console.error(`[MISS] No poster downloaded for ${m.slug}`);
    }
  }
}

run();
