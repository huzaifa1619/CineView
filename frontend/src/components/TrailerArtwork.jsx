import MovieImage from './MovieImage';

export default function TrailerArtwork({ movie, children }) {
  return (
    <div className="absolute inset-0 grid place-items-center">
      <MovieImage
        src={movie.backdropPath || movie.posterPath}
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
        style={{ objectPosition: `${movie.backdropPositionX ?? 50}% ${movie.backdropPositionY ?? 50}%` }}
        eager
      />
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/75 to-black/50" />
      <div className="relative px-3 text-center">{children}</div>
    </div>
  );
}
