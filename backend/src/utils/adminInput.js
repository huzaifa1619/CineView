const ApiError = require('./ApiError');

function requireCalendarDate(value, label) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) {
    throw new ApiError(400, `${label} must be a valid date in YYYY-MM-DD format.`);
  }
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new ApiError(400, `${label} must be a valid date in YYYY-MM-DD format.`);
  }
  return value;
}

function requirePositiveInteger(value, label) {
  const number = /^\d+$/.test(String(value)) ? Number(value) : NaN;
  if (!Number.isInteger(number) || number < 1 || number > 2147483647 || Array.isArray(value)) {
    throw new ApiError(400, `${label} must be a positive integer.`);
  }
  return number;
}

function optionalFilterId(value, label) {
  return value === undefined || value === '' || value === 'all' ? null : requirePositiveInteger(value, label);
}

function requireQueryString(value, label) {
  if (typeof value !== 'string') throw new ApiError(400, `${label} must be text.`);
  return value.trim();
}

function requireStatusFilter(value, allowed, label) {
  if (value !== '' && value !== 'all' && !allowed.includes(value)) throw new ApiError(400, `Invalid ${label}.`);
}

module.exports = { requireCalendarDate, requirePositiveInteger, optionalFilterId, requireQueryString, requireStatusFilter };
