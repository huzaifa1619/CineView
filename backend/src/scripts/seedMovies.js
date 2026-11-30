const { pool } = require('../config/db');
const env = require('../config/env');

const GENRES = [
  { name: 'Action', slug: 'action' },
  { name: 'Sci-Fi', slug: 'sci-fi' },
  { name: 'Drama', slug: 'drama' },
  { name: 'Comedy', slug: 'comedy' },
  { name: 'Horror', slug: 'horror' },
  { name: 'Animation', slug: 'animation' },
  { name: 'Crime', slug: 'crime' },
  { name: 'Adventure', slug: 'adventure' },
];

const MOVIES = [
  {
    title: 'Dune: Part Two',
    slug: 'dune-part-two',
    description:
      'Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family.',
    durationMinutes: 166,
    releaseDate: '2024-03-01',
    ageRating: 'PG-13',
    director: 'Denis Villeneuve',
    castMembers: 'Timothée Chalamet, Zendaya, Rebecca Ferguson, Javier Bardem',
    language: 'English',
    posterPath: '/images/movies/dune-part-two-poster.jpg',
    backdropPath: '/images/movies/dune-part-two-backdrop.jpg',
    trailerUrl: 'https://www.youtube.com/embed/Way9Dexny3w',
    status: 'now_showing',
    isFeatured: true,
    featuredOrder: 1,
    genres: ['sci-fi', 'adventure'],
  },
  {
    title: 'Deadpool & Wolverine',
    slug: 'deadpool-and-wolverine',
    description:
      'Wade Wilson teams up with a reluctant Wolverine from another universe to save his world from an existential threat.',
    durationMinutes: 128,
    releaseDate: '2024-07-26',
    ageRating: 'R',
    director: 'Shawn Levy',
    castMembers: 'Ryan Reynolds, Hugh Jackman, Emma Corrin, Matthew Macfadyen',
    language: 'English',
    posterPath: '/images/movies/deadpool-and-wolverine-poster.jpg',
    backdropPath: '/images/movies/deadpool-and-wolverine-backdrop.jpg',
    trailerUrl: 'https://www.youtube.com/embed/73_1biulkYk',
    status: 'now_showing',
    isFeatured: true,
    featuredOrder: 2,
    genres: ['action', 'comedy'],
  },
  {
    title: 'Joker: Folie a Deux',
    slug: 'joker-folie-a-deux',
    description:
      'Struggling with his dual identity, Arthur Fleck stumbles upon true love and finds the music that has always been inside him.',
    durationMinutes: 138,
    releaseDate: '2024-10-04',
    ageRating: 'R',
    director: 'Todd Phillips',
    castMembers: 'Joaquin Phoenix, Lady Gaga, Brendan Gleeson, Catherine Keener',
    language: 'English',
    posterPath: '/images/movies/joker-folie-a-deux-poster.jpg',
    backdropPath: '/images/movies/joker-folie-a-deux-backdrop.jpg',
    trailerUrl: 'https://www.youtube.com/embed/_OKAwz2MsJs',
    status: 'now_showing',
    isFeatured: true,
    featuredOrder: 3,
    genres: ['crime', 'drama'],
  },
  {
    title: 'Inside Out 2',
    slug: 'inside-out-2',
    description:
      'Joy, Sadness, Anger, Fear and Disgust must adapt when Riley enters her teenage years and Anxiety arrives at Headquarters.',
    durationMinutes: 96,
    releaseDate: '2024-06-14',
    ageRating: 'PG',
    director: 'Kelsey Mann',
    castMembers: 'Amy Poehler, Maya Hawke, Kensington Tallman, Phyllis Smith',
    language: 'English',
    posterPath: '/images/movies/inside-out-2-poster.jpg',
    backdropPath: '/images/movies/inside-out-2-backdrop.jpg',
    trailerUrl: 'https://www.youtube.com/embed/LEjhY15eCx0',
    status: 'now_showing',
    isFeatured: true,
    featuredOrder: 4,
    genres: ['animation', 'comedy'],
  },
  {
    title: 'Godzilla x Kong: The New Empire',
    slug: 'godzilla-x-kong-the-new-empire',
    description:
      'Two ancient titans clash in an epic battle as humans unravel their intertwined origins inside Hollow Earth.',
    durationMinutes: 115,
    releaseDate: '2024-03-29',
    ageRating: 'PG-13',
    director: 'Adam Wingard',
    castMembers: 'Rebecca Hall, Brian Tyree Henry, Dan Stevens, Kaylee Hottle',
    language: 'English',
    posterPath: '/images/movies/godzilla-x-kong-poster.jpg',
    backdropPath: '/images/movies/godzilla-x-kong-poster.jpg',
    trailerUrl: 'https://www.youtube.com/embed/lV1OOlGwExM',
    status: 'now_showing',
    isFeatured: false,
    featuredOrder: null,
    genres: ['action', 'sci-fi'],
  },
  {
    title: 'A Quiet Place: Day One',
    slug: 'a-quiet-place-day-one',
    description:
      'When New York City falls under silent invasion, a woman named Sam must survive the terrifying first day of sound-hunting creatures.',
    durationMinutes: 99,
    releaseDate: '2024-06-28',
    ageRating: 'PG-13',
    director: 'Michael Sarnoski',
    castMembers: "Lupita Nyong'o, Joseph Quinn, Alex Wolff, Djimon Hounsou",
    language: 'English',
    posterPath: '/images/movies/a-quiet-place-day-one-poster.jpg',
    backdropPath: '/images/movies/a-quiet-place-day-one-poster.jpg',
    trailerUrl: 'https://www.youtube.com/embed/YPY7J-flzE8',
    status: 'now_showing',
    isFeatured: false,
    featuredOrder: null,
    genres: ['horror', 'sci-fi'],
  },
  {
    title: 'Gladiator II',
    slug: 'gladiator-ii',
    description:
      'Years after witnessing the death of Maximus, Lucius is forced to enter the Colosseum and fight for the future of Rome.',
    durationMinutes: 148,
    releaseDate: '2024-11-22',
    ageRating: 'R',
    director: 'Ridley Scott',
    castMembers: 'Paul Mescal, Pedro Pascal, Joseph Quinn, Denzel Washington',
    language: 'English',
    posterPath: '/images/movies/gladiator-ii-poster.jpg',
    backdropPath: '/images/movies/gladiator-ii-poster.jpg',
    trailerUrl: 'https://www.youtube.com/embed/4rgYUipGJNo',
    status: 'now_showing',
    isFeatured: false,
    featuredOrder: null,
    genres: ['action', 'drama'],
  },
  {
    title: 'The Wild Robot',
    slug: 'the-wild-robot',
    description:
      'Shipwrecked on an uninhabited island, an intelligent robot named Roz learns to adapt and becomes the adoptive parent of an orphaned gosling.',
    durationMinutes: 102,
    releaseDate: '2024-09-27',
    ageRating: 'PG',
    director: 'Chris Sanders',
    castMembers: "Lupita Nyong'o, Pedro Pascal, Kit Connor, Bill Nighy",
    language: 'English',
    posterPath: '/images/movies/the-wild-robot-poster.jpg',
    backdropPath: '/images/movies/the-wild-robot-poster.jpg',
    trailerUrl: 'https://www.youtube.com/embed/67vbA5ZJdKQ',
    status: 'now_showing',
    isFeatured: false,
    featuredOrder: null,
    genres: ['animation', 'adventure'],
  },
  {
    title: 'Furiosa: A Mad Max Saga',
    slug: 'furiosa-a-mad-max-saga',
    description:
      'Snatched from the Green Place of Many Mothers, young Furiosa fights across the Wasteland to find her way home.',
    durationMinutes: 148,
    releaseDate: '2024-05-24',
    ageRating: 'R',
    director: 'George Miller',
    castMembers: 'Anya Taylor-Joy, Chris Hemsworth, Tom Burke, Alyla Browne',
    language: 'English',
    posterPath: '/images/movies/furiosa-poster.jpg',
    backdropPath: '/images/movies/furiosa-poster.jpg',
    trailerUrl: 'https://www.youtube.com/embed/XJMuhwVlca4',
    status: 'now_showing',
    isFeatured: false,
    featuredOrder: null,
    genres: ['action', 'adventure'],
  },
  {
    title: 'Oppenheimer',
    slug: 'oppenheimer',
    description:
      'The story of J. Robert Oppenheimer and his pivotal role in the development of the atomic bomb during World War II.',
    durationMinutes: 180,
    releaseDate: '2023-07-21',
    ageRating: 'R',
    director: 'Christopher Nolan',
    castMembers: 'Cillian Murphy, Emily Blunt, Matt Damon, Robert Downey Jr.',
    language: 'English',
    posterPath: '/images/movies/oppenheimer-poster.jpg',
    backdropPath: '/images/movies/oppenheimer-poster.jpg',
    trailerUrl: 'https://www.youtube.com/embed/uYPbbksJxIg',
    status: 'now_showing',
    isFeatured: false,
    featuredOrder: null,
    genres: ['drama', 'crime'],
  },
  {
    title: 'Avengers: Doomsday',
    slug: 'avengers-doomsday',
    description:
      'Earth’s mightiest heroes must assemble across fractured timelines to confront Doctor Doom.',
    durationMinutes: 165,
    releaseDate: '2026-12-18',
    ageRating: 'PG-13',
    director: 'Anthony Russo, Joe Russo',
    castMembers: 'Robert Downey Jr., Pedro Pascal, Vanessa Kirby, Anthony Mackie',
    language: 'English',
    posterPath: '/images/movies/avengers-doomsday-poster.jpg',
    backdropPath: '/images/movies/avengers-doomsday-poster.jpg',
    trailerUrl: null,
    status: 'coming_soon',
    isFeatured: false,
    featuredOrder: null,
    genres: ['action', 'sci-fi'],
  },
  {
    title: 'Avatar: Fire and Ash',
    slug: 'avatar-fire-and-ash',
    description:
      'Jake Sully and Neytiri encounter a fierce new Na’vi tribe dwelling in the volcanic regions of Pandora.',
    durationMinutes: 190,
    releaseDate: '2027-02-19',
    ageRating: 'PG-13',
    director: 'James Cameron',
    castMembers: 'Sam Worthington, Zoe Saldaña, Sigourney Weaver, Oona Chaplin',
    language: 'English',
    posterPath: '/images/movies/avatar-fire-and-ash-poster.jpg',
    backdropPath: '/images/movies/avatar-fire-and-ash-poster.jpg',
    trailerUrl: null,
    status: 'coming_soon',
    isFeatured: false,
    featuredOrder: null,
    genres: ['sci-fi', 'adventure'],
  },
  {
    title: 'Spider-Man: Brand New Day',
    slug: 'spider-man-brand-new-day',
    description:
      'Starting fresh with no one remembering his secret identity, Peter Parker faces an unprecedented threat in New York.',
    durationMinutes: 142,
    releaseDate: '2027-07-30',
    ageRating: 'PG-13',
    director: 'Destin Daniel Cretton',
    castMembers: 'Tom Holland, Zendaya, Sadie Sink, Jacob Batalon',
    language: 'English',
    posterPath: '/images/movies/spider-man-brand-new-day-poster.jpg',
    backdropPath: '/images/movies/spider-man-brand-new-day-poster.jpg',
    trailerUrl: null,
    status: 'coming_soon',
    isFeatured: false,
    featuredOrder: null,
    genres: ['action', 'adventure'],
  },
  {
    title: 'The Batman: Part II',
    slug: 'the-batman-part-ii',
    description:
      'Bruce Wayne confronts deeper corruption across a flooded Gotham City as a new criminal mastermind emerges.',
    durationMinutes: 155,
    releaseDate: '2027-10-01',
    ageRating: 'PG-13',
    director: 'Matt Reeves',
    castMembers: 'Robert Pattinson, Jeffrey Wright, Andy Serkis, Colin Farrell',
    language: 'English',
    posterPath: '/images/movies/the-batman-part-ii-poster.jpg',
    backdropPath: '/images/movies/the-batman-part-ii-poster.jpg',
    trailerUrl: null,
    status: 'coming_soon',
    isFeatured: false,
    featuredOrder: null,
    genres: ['action', 'crime'],
  },
];

async function seedMovies(externalPool = pool) {
  const client = await externalPool.connect();
  try {
    await client.query('BEGIN');

    const genreMap = new Map();
    for (const g of GENRES) {
      const res = await client.query(
        `INSERT INTO genres (name, slug)
         VALUES ($1, $2)
         ON CONFLICT (LOWER(slug)) DO UPDATE SET name = EXCLUDED.name
         RETURNING id, slug`,
        [g.name, g.slug]
      );
      genreMap.set(res.rows[0].slug, res.rows[0].id);
    }

    for (const m of MOVIES) {
      const movieRes = await client.query(
        `INSERT INTO movies (
           title, slug, description, duration_minutes, release_date, age_rating,
           director, cast_members, language,
           poster_path, backdrop_path, trailer_url, status, is_featured, featured_order
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
         ON CONFLICT (LOWER(slug)) DO UPDATE SET
           title = EXCLUDED.title,
           description = EXCLUDED.description,
           duration_minutes = EXCLUDED.duration_minutes,
           release_date = EXCLUDED.release_date,
           age_rating = EXCLUDED.age_rating,
           director = EXCLUDED.director,
           cast_members = EXCLUDED.cast_members,
           language = EXCLUDED.language,
           poster_path = EXCLUDED.poster_path,
           backdrop_path = EXCLUDED.backdrop_path,
           trailer_url = EXCLUDED.trailer_url,
           status = EXCLUDED.status,
           is_featured = EXCLUDED.is_featured,
           featured_order = EXCLUDED.featured_order,
           updated_at = NOW()
         RETURNING id`,
        [
          m.title,
          m.slug,
          m.description,
          m.durationMinutes,
          m.releaseDate,
          m.ageRating,
          m.director,
          m.castMembers,
          m.language,
          m.posterPath,
          m.backdropPath,
          m.trailerUrl,
          m.status,
          m.isFeatured,
          m.featuredOrder,
        ]
      );

      const movieId = movieRes.rows[0].id;
      for (const genreSlug of m.genres) {
        const genreId = genreMap.get(genreSlug);
        if (genreId) {
          await client.query(
            `INSERT INTO movie_genres (movie_id, genre_id)
             VALUES ($1, $2)
             ON CONFLICT (movie_id, genre_id) DO NOTHING`,
            [movieId, genreId]
          );
        }
      }
    }

    await client.query('COMMIT');
    console.log(`Seeded ${GENRES.length} genres and ${MOVIES.length} movies on "${env.DB_NAME}".`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

if (require.main === module) {
  seedMovies()
    .then(() => pool.end())
    .catch((err) => {
      console.error('Seed failed:', err.message);
      process.exit(1);
    });
}

module.exports = { seedMovies, GENRES, MOVIES };
