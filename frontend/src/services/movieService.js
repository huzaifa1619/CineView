import { apiRequest } from './api';

export async function fetchMovies({ q = '', genre = '', status = '', limit = 24, offset = 0 } = {}, { signal } = {}) {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  if (genre && genre !== 'all') params.set('genre', genre);
  if (status && status !== 'all') params.set('status', status);
  if (limit) params.set('limit', String(limit));
  if (offset) params.set('offset', String(offset));

  const qs = params.toString();
  return apiRequest(`/movies${qs ? `?${qs}` : ''}`, { method: 'GET', signal });
}

export async function fetchFeaturedMovies() {
  return apiRequest('/movies/featured', { method: 'GET' });
}

export async function fetchMovieById(id) {
  return apiRequest(`/movies/${encodeURIComponent(id)}`, { method: 'GET' });
}

export async function fetchGenres() {
  return apiRequest('/genres', { method: 'GET' });
}
