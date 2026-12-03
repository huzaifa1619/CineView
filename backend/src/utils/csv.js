const FORMULA_PREFIX = /^(?:[\t\r\n]|[\s\uFEFF]*[=+@\-＝＋＠－])/u;

/**
 * Sanitizes a CSV cell against spreadsheet formula injection and wraps it in RFC 4180 quotes.
 */
function escapeCsvCell(value) {
  if (value === null || value === undefined) {
    return '';
  }

  let str = String(value);
  if (typeof value === 'string' && FORMULA_PREFIX.test(str)) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

function toCsvRow(cells) {
  return cells.map(escapeCsvCell).join(',');
}

function buildCsv(headers, rows) {
  const lines = [toCsvRow(headers)];
  for (const row of rows) {
    lines.push(toCsvRow(row));
  }
  return `${lines.join('\r\n')}\r\n`;
}

module.exports = {
  escapeCsvCell,
  toCsvRow,
  buildCsv,
};
