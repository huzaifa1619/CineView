export function hasCoordinates(point) {
  return Number.isFinite(point?.latitude) && Math.abs(point.latitude) <= 90 &&
    Number.isFinite(point?.longitude) && Math.abs(point.longitude) <= 180;
}

export function cinemaDistanceKm(origin, cinema) {
  if (!hasCoordinates(origin) || !hasCoordinates(cinema)) return null;
  const radians = (degrees) => degrees * Math.PI / 180;
  const a = Math.sin(radians(cinema.latitude - origin.latitude) / 2) ** 2 +
    Math.cos(radians(origin.latitude)) * Math.cos(radians(cinema.latitude)) *
    Math.sin(radians(cinema.longitude - origin.longitude) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
}
