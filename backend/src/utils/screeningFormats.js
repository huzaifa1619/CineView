const formats = require('../../../shared/screeningFormats.json');
const ApiError = require('./ApiError');

function canonicalFormat(value) {
  if (typeof value !== 'string') return undefined;
  const normalized = value.trim().toUpperCase();
  return formats.find((format) => format === normalized);
}

function parseHallFormats(input, existing = ['2D']) {
  if (input === undefined) return existing;
  if (!Array.isArray(input) || input.length === 0) {
    throw new ApiError(400, 'Select at least one supported screening format.');
  }
  const selected = input.map((label) =>
    canonicalFormat(label) || (typeof label === 'string' && existing.includes(label) ? label : null));
  if (selected.some((label) => !label)) {
    throw new ApiError(400, 'Choose valid screening formats: ' + formats.join(', ') + '.');
  }
  return [...new Set(selected)];
}

module.exports = { canonicalFormat, parseHallFormats };
