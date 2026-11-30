const ALLOWED_STATUSES = new Set(['now_showing', 'coming_soon']);

function validateMovieListQuery(query) {
  const errors = {};
  const q = typeof query?.q === 'string' ? query.q.trim().slice(0, 120) : '';
  const genre = typeof query?.genre === 'string' ? query.genre.trim().toLowerCase() : '';
  const status = typeof query?.status === 'string' ? query.status.trim().toLowerCase() : '';

  if (status && status !== 'all' && !ALLOWED_STATUSES.has(status)) {
    errors.status = 'Status must be one of: now_showing, coming_soon, or all.';
  }

  let limit = 24;
  if (query?.limit !== undefined) {
    const parsed = Number(query.limit);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 50) {
      errors.limit = 'Limit must be an integer between 1 and 50.';
    } else {
      limit = parsed;
    }
  }

  let offset = 0;
  if (query?.offset !== undefined) {
    const parsed = Number(query.offset);
    if (!Number.isInteger(parsed) || parsed < 0) {
      errors.offset = 'Offset must be a non-negative integer.';
    } else {
      offset = parsed;
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    filters: {
      q,
      genre: genre === 'all' ? '' : genre,
      status: status === 'all' ? '' : status,
      limit,
      offset,
    },
  };
}

function validateMovieId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return { isValid: false, id: null };
  }
  return { isValid: true, id };
}

module.exports = {
  validateMovieListQuery,
  validateMovieId,
};
