const ApiError = require('../utils/ApiError');

function coordinate(value, label, limit) {
  if (value === null || (typeof value === 'string' && value.trim() === '')) return null;
  const validType = typeof value === 'number' ||
    (typeof value === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim()));
  const number = validType ? Number(value) : NaN;
  if (!Number.isFinite(number) || Math.abs(number) > limit) {
    throw new ApiError(400, `${label} must be a number between -${limit} and ${limit}.`);
  }
  return number;
}

function publicPhone(value) {
  if (value === null) return null;
  if (typeof value !== 'string') throw new ApiError(400, 'Public phone number must be text.');
  const phone = value.trim();
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (phone.length > 32 || digits.length < 7 || digits.length > 15 ||
      !/^\+?(?:\d+|\(\d+\))(?:[ .-]?(?:\d+|\(\d+\)))*$/.test(phone)) {
    throw new ApiError(400, 'Enter a valid public cinema phone number.');
  }
  return phone;
}

function facilityList(value) {
  if (value === null || (typeof value === 'string' && value.trim() === '')) return [];
  let entries = value;
  if (typeof entries === 'string') {
    try {
      entries = JSON.parse(entries);
    } catch {
      throw new ApiError(400, 'Facilities must be an array of labels.');
    }
  }
  if (!Array.isArray(entries) || entries.length > 30 || entries.some((entry) =>
    typeof entry !== 'string' || !entry.trim() || entry.trim().length > 80 || /[\u0000-\u001f\u007f]/.test(entry))) {
    throw new ApiError(400, 'Facilities must contain up to 30 non-empty labels of at most 80 characters.');
  }
  return [...new Set(entries.map((entry) => entry.trim()))];
}

function parseCinemaLocation(body, existing = {}) {
  const latitude = body.latitude === undefined ? existing.latitude ?? null : coordinate(body.latitude, 'Latitude', 90);
  const longitude = body.longitude === undefined ? existing.longitude ?? null : coordinate(body.longitude, 'Longitude', 180);
  if ((latitude === null) !== (longitude === null)) {
    throw new ApiError(400, 'Latitude and longitude must both be supplied or both be cleared.');
  }
  const phone = body.phoneNumber === undefined ? existing.phone_number ?? null : publicPhone(body.phoneNumber);
  const facilities = body.facilities === undefined ? existing.facilities ?? [] : facilityList(body.facilities);
  return [latitude, longitude, phone, facilities];
}

module.exports = { parseCinemaLocation };
