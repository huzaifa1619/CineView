const PDFDocument = require('pdfkit');
const { reportNumber: number, reportPkr: pkr } = require('../../../shared/reportFormatting.mjs');
const { resolvePosterPath } = require('../utils/localArtwork');

const color = {
  ink: '#20181d', secondary: '#5a4d55', red: '#a51434', brand: '#e50914',
  light: '#fbf3f5', rose: '#f2dce2', line: '#e6d9de', white: '#ffffff',
  greenInk: '#195538', green: '#e3f3e7', amberInk: '#70430f', amber: '#f9ecd5',
};
const margin = 34;
const contentBottom = 782;
const contentTop = 82;
const bodyFont = 'Helvetica';
const boldFont = 'Helvetica-Bold';
const localDay = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Karachi',
});
const localTime = new Intl.DateTimeFormat('en-GB', {
  hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Karachi',
});
const shortDay = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', timeZone: 'Asia/Karachi' });
const compact = new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 2 });
const day = (date) => new Date(date + 'T00:00:00+05:00');
const percent = (value) => number(value) + '%';
const utilization = (value, capacity) => capacity === 0 ? 'Unavailable' : percent(value);
const pdfText = (value) => String(value ?? '—').replace(/[\x00-\x1f\x7f]+/g, ' ');

const icons = {
  analytics: 'M3 20h18 M6 16v-4 M12 16V8 M18 16V4',
  calendar: 'M4 5h16a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z M3 10h18 M8 3v4 M16 3v4 M8 15h2 M14 15h2',
  clock: 'M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0z M12 6v6l4 2',
  user: 'M16 8a4 4 0 1 0-8 0 4 4 0 0 0 8 0z M4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2',
  file: 'M5 3h9l5 5v13H5z M14 3v6h5 M8 13h8 M8 17h6',
  filters: 'M3 5h18l-7 8v5l-4 2v-7z',
  coin: 'M21 6a9 3 0 1 0-18 0 9 3 0 0 0 18 0z M3 6v12a9 3 0 0 0 18 0V6 M3 12a9 3 0 0 0 18 0',
  refund: 'M8 7H3v-5 M3 7l3-2a9 9 0 1 1-2 12 M12 8v5h4',
  ticket: 'M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4z M15 9v1 M15 14v1',
  chair: 'M5 12V9a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3 M5 12H3v8h18v-8h-2v4H5z M5 20v2 M19 20v2',
  trend: 'M3 4v16h18 M6 15l5-5 4 2 6-7 M17 5h4v4',
  card: 'M3 5h18v14H3z M3 10h18 M6 15h5',
  screen: 'M3 4h18v13H3z M12 17v4 M8 21h8',
  film: 'M3 5h18v14H3z M7 5v14 M17 5v14 M3 12h4 M17 12h4',
  pin: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0z M15 10a3 3 0 1 0-6 0 3 3 0 0 0 6 0z',
};

function icon(doc, name, x, y, size, stroke = color.red) {
  doc.save().translate(x, y).scale(size / 24).path(icons[name])
    .lineWidth(1.65).lineJoin('round').lineCap('round').stroke(stroke).restore();
}

function label(doc, value, x, y, { size = 10, bold = false, fill = color.ink, ...options } = {}) {
  return doc.font(bold ? boldFont : bodyFont).fontSize(size).fillColor(fill)
    .text(pdfText(value), x, y, options);
}

function twoTone(doc, first, second, x, y, size, firstColor = color.ink, secondColor = color.red) {
  doc.font(boldFont).fontSize(size).fillColor(firstColor).text(first, x, y, { continued: true, lineBreak: false });
  doc.fillColor(secondColor).text(second, { lineBreak: false });
}

function rule(doc, x, y, end, stroke = color.line) {
  doc.lineWidth(0.55).moveTo(x, y).lineTo(end, y).strokeColor(stroke).stroke();
}

function panel(doc, x, y, width, height, fill = color.white) {
  doc.save().lineWidth(0.65).roundedRect(x, y, width, height, 8).fillAndStroke(fill, color.line).restore();
}

function pageHeader(doc, width) {
  doc.rect(0, 0, doc.page.width, doc.page.height).fill(color.white);
  // Render the original BrandLogo reel geometry in PDFKit's vector coordinate space.
  doc.save().translate(margin, 28).scale(0.62);
  doc.circle(24, 24, 22).lineWidth(3).stroke(color.brand);
  doc.circle(24, 24, 10).fill(color.brand).circle(24, 24, 4).fill('#080808');
  for (let degrees = 0; degrees < 360; degrees += 60) {
    const a = degrees * Math.PI / 180;
    doc.moveTo(24 + Math.cos(a) * 10, 24 + Math.sin(a) * 10)
      .lineTo(24 + Math.cos(a) * 21, 24 + Math.sin(a) * 21).lineCap('round').lineWidth(2.5).stroke(color.brand);
  }
  doc.restore();
  twoTone(doc, 'Cine', 'View', margin + 37, 34, 18, color.ink, color.brand);
  const chip = margin + width - 121;
  doc.roundedRect(chip, 30, 121, 23, 7).fill(color.rose);
  icon(doc, 'analytics', chip + 9, 34, 14);
  label(doc, 'Management report', chip + 28, 37, { bold: true, size: 9 });
  rule(doc, margin, 64, margin + width, color.red);
}

function sectionHeading(doc, title, symbol, y, subtitle) {
  icon(doc, symbol, margin, y - 1, 16);
  label(doc, title, margin + 22, y, { bold: true, size: 13 });
  if (subtitle) label(doc, subtitle, margin + 22, y + 15, { fill: color.secondary, size: 8 });
  return y + (subtitle ? 28 : 21);
}

function reportHeading(doc, range, filters, administrator, generatedAt, width) {
  twoTone(doc, 'CineView ', 'Analytics Report', margin, 82, 27);
  label(doc, 'Operations & Revenue Summary', margin, 114, { size: 12, fill: color.secondary });
  const cells = [
    ['calendar', 'Report period (PKT)', localDay.format(day(range.startDate)) + ' – ' + localDay.format(day(range.endDate))],
    ['clock', 'Generated (PKT)', localDay.format(generatedAt) + ', ' + localTime.format(generatedAt)],
    ['user', 'Exported by', administrator],
    ['file', 'Export format', 'PDF'],
  ];
  const columnWidths = [156, 135, 139, width - 430];
  let x = margin;
  const top = 139;
  let bottom = top + 30;
  cells.forEach(([symbol, name, value], index) => {
    const textWidth = columnWidths[index] - 29;
    if (index > 0) doc.moveTo(x - 6, top).lineTo(x - 6, top + 25).lineWidth(0.55).stroke(color.line);
    icon(doc, symbol, x, top + 1, 15);
    label(doc, name, x + 21, top, { bold: true, size: 8, fill: color.red });
    label(doc, value, x + 21, top + 12, { size: 8.5, width: textWidth });
    bottom = Math.max(bottom, top + 16 + doc.heightOfString(pdfText(value), { width: textWidth }));
    x += columnWidths[index];
  });
  icon(doc, 'filters', margin, bottom + 2, 12);
  label(doc, 'Filters', margin + 18, bottom + 4, { bold: true, size: 8, fill: color.red });
  const applied = filters.cinema + ' / ' + filters.movie;
  const filterWidth = width - 53;
  label(doc, applied, margin + 53, bottom + 4, { size: 8.5, width: filterWidth, lineGap: 1 });
  bottom += 13 + doc.heightOfString(pdfText(applied), { width: filterWidth, lineGap: 1 });
  rule(doc, margin, bottom, margin + width);
  return bottom + 13;
}

function cards(doc, items, y, width, columns, height = 52) {
  const gap = 8;
  const cardWidth = (width - (columns - 1) * gap) / columns;
  items.forEach(([symbol, name, value, caption], index) => {
    const x = margin + (index % columns) * (cardWidth + gap);
    const top = y + Math.floor(index / columns) * (height + gap);
    panel(doc, x, top, cardWidth, height, color.light);
    doc.circle(x + 19, top + 20, 12).fill(color.red);
    icon(doc, symbol, x + 12, top + 13, 14, color.white);
    const textWidth = cardWidth - 43;
    label(doc, name, x + 36, top + 8, { size: 8, bold: true, width: textWidth });
    doc.font(boldFont).fontSize(14);
    const size = Math.min(14, 14 * textWidth / Math.max(doc.widthOfString(pdfText(value)), 1));
    label(doc, value, x + 36, top + 20, { bold: true, size, width: textWidth, lineBreak: false });
    if (caption) label(doc, caption, x + 36, top + 37, { size: 7.25, fill: color.secondary, width: textWidth });
  });
  return y + Math.ceil(items.length / columns) * (height + gap) + 2;
}

function chartData(rows, metric, maxPoints) {
  const daysPerPoint = Math.max(1, Math.ceil(rows.length / maxPoints));
  const points = [];
  for (let index = 0; index < rows.length; index += daysPerPoint) {
    const slice = rows.slice(index, index + daysPerPoint);
    points.push({ date: shortDay.format(day(slice[0].date)), value: slice.reduce((sum, row) => sum + row[metric], 0) });
  }
  return { points, daysPerPoint };
}

function chart(doc, { rows, metric, title, total, y, width, bars = false }) {
  const chartHeight = 116;
  const { points, daysPerPoint } = chartData(rows, metric, bars ? 13 : 22);
  panel(doc, margin, y, width, chartHeight);
  icon(doc, bars ? 'coin' : 'trend', margin + 10, y + 9, 14);
  label(doc, title, margin + 30, y + 10, { bold: true, size: 11.5 });
  label(doc, daysPerPoint === 1 ? 'Daily totals in PKT' : 'Totals in groups of up to ' + daysPerPoint + ' days (PKT)',
    margin + 30, y + 24, { size: 8, fill: color.secondary });
  const chip = margin + width - 143;
  doc.roundedRect(chip, y + 8, 133, 19, 8).fill(color.rose);
  label(doc, total, chip + 6, y + 14, { bold: true, size: 8.25, fill: color.red, width: 121, align: 'center' });
  if (!points.some(({ value }) => value !== 0)) {
    label(doc, 'No nonzero activity in this period.', margin + 15, y + 65,
      { size: 9, fill: color.secondary, width: width - 30, align: 'center' });
    return y + chartHeight + 9;
  }

  const left = margin + 47;
  const plotWidth = width - 64;
  const top = y + 45;
  const height = 46;
  const minimum = Math.min(0, ...points.map(({ value }) => value));
  const maximum = Math.max(0, ...points.map(({ value }) => value));
  const vertical = (value) => top + height * (maximum - value) / (maximum - minimum);
  const step = plotWidth / points.length;
  const xAt = (index) => left + step * (index + 0.5);
  const baseline = vertical(0);
  const ticks = [...new Set([minimum, 0, maximum])].sort((a, b) => b - a);
  ticks.forEach((tick) => {
    const line = vertical(tick);
    rule(doc, left, line, left + plotWidth, tick ? color.line : '#aa929b');
    if (tick && Math.abs(line - baseline) < 9) return;
    label(doc, compact.format(tick), margin + 8, line - 3, { size: 7, fill: color.secondary, width: 31, align: 'right' });
  });

  if (bars) {
    const barWidth = Math.min(33, step * 0.6);
    const positive = doc.linearGradient(0, top, 0, baseline + 1).stop(0, '#c32147').stop(1, '#86122b');
    points.forEach(({ value }, index) => {
      if (!value) return;
      const end = vertical(value);
      const x = xAt(index);
      doc.rect(x - barWidth / 2, Math.min(end, baseline), barWidth, Math.abs(end - baseline)).fill(value > 0 ? positive : '#815268');
      doc.font(boldFont).fontSize(7);
      const full = number(value);
      const display = doc.widthOfString(full) <= step - 3 ? full : compact.format(value);
      label(doc, display, x - step / 2, value > 0 ? end - 9 : end + 2, { bold: true, size: 7, fill: color.ink, width: step, align: 'center' });
    });
  } else {
    const trace = () => {
      doc.moveTo(xAt(0), vertical(points[0].value));
      for (let i = 1; i < points.length; i += 1) doc.lineTo(xAt(i), vertical(points[i].value));
    };
    if (points.length > 1) {
      const shade = doc.linearGradient(0, top, 0, baseline).stop(0, '#e6a5b6').stop(1, '#fff5f7');
      trace();
      doc.lineTo(xAt(points.length - 1), baseline).lineTo(xAt(0), baseline).closePath().fill(shade);
    }
    trace();
    doc.lineWidth(1.5).stroke(color.red);
    points.forEach(({ value }, index) => {
      doc.circle(xAt(index), vertical(value), 2.1).lineWidth(0.6).fillAndStroke(color.red, color.white);
    });
  }
  const interval = Math.max(1, Math.ceil((points.length - 1) / 7));
  points.forEach(({ date }, index) => {
    const last = points.length - 1;
    if (index === last || (index % interval === 0 && last - index >= interval)) {
      label(doc, date, xAt(index) - 18, y + 104, { fill: color.secondary, size: 7, width: 36, align: 'center' });
    }
  });
  return y + chartHeight + 9;
}

const donutColors = ['#a51434', '#d64e70', '#de8ca2', '#704660', '#a7687b', '#977a83'];
const formatLegendLimit = 6;

function breakdown(doc, { title, subtitle, totalLabel, entries, symbol }, x, y, width, height) {
  panel(doc, x, y, width, height);
  icon(doc, symbol, x + 10, y + 10, 14);
  label(doc, title, x + 30, y + 11, { bold: true, size: 11 });
  label(doc, subtitle, x + 30, y + 25, { fill: color.secondary, size: 7.5 });
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  const radius = 26;
  const cx = x + 45;
  const cy = y + (height + 35) / 2;
  let angle = -Math.PI / 2;
  doc.circle(cx, cy, radius).lineWidth(10).stroke('#f0e5e9');
  entries.forEach(([, count], index) => {
    if (!count) return;
    const stroke = donutColors[index % donutColors.length];
    if (count === total) {
      doc.circle(cx, cy, radius).lineWidth(10).stroke(stroke);
      return;
    }
    const end = angle + 2 * Math.PI * count / total;
    const startX = cx + radius * Math.cos(angle);
    const startY = cy + radius * Math.sin(angle);
    const endX = cx + radius * Math.cos(end);
    const endY = cy + radius * Math.sin(end);
    doc.path('M' + startX + ' ' + startY + ' A' + radius + ' ' + radius + ' 0 ' +
      Number(end - angle > Math.PI) + ' 1 ' + endX + ' ' + endY).lineWidth(10).stroke(stroke);
    angle = end;
  });
  label(doc, number(total), cx - 22, cy - 9, { bold: true, size: 11, width: 44, align: 'center' });
  label(doc, totalLabel, cx - 23, cy + 5, { fill: color.secondary, size: 7, width: 46, align: 'center' });
  const legendX = x + 90;
  if (!entries.length) {
    label(doc, 'No matching bookings.', legendX, cy - 3, { fill: color.secondary, size: 8 });
  }
  entries.forEach(([name, count], index) => {
    const rowY = cy + (index - (entries.length - 1) / 2) * 13;
    doc.circle(legendX, rowY, 2.8).fill(donutColors[index % donutColors.length]);
    label(doc, name, legendX + 8, rowY - 4, { size: 7.5, width: width - 160, height: 9, ellipsis: true });
    const percentage = total ? percent(Math.round(count * 1000 / total) / 10) : '—';
    label(doc, number(count) + ' · ' + percentage, x + width - 66, rowY - 4,
      { size: 7.5, bold: true, width: 56, align: 'right' });
  });
}

function occupancyBadge(rate, capacity) {
  const tone = capacity === 0 ? 'neutral' : rate >= 75 ? 'good' : rate >= 50 ? 'medium' : 'neutral';
  return { text: utilization(rate, capacity), tone };
}

function badge(doc, text, tone, x, y, width, align) {
  const colors = {
    good: [color.green, color.greenInk], medium: [color.amber, color.amberInk],
    danger: [color.rose, color.red], neutral: ['#f3edf0', color.secondary],
  };
  const [fill, ink] = colors[tone];
  doc.font(boldFont).fontSize(8);
  const size = Math.min(8, 8 * (width - 8) / doc.widthOfString(text));
  doc.fontSize(size);
  const textWidth = doc.widthOfString(text);
  const chipWidth = Math.min(width, textWidth + 13);
  const start = align === 'right' ? x + width - chipWidth : x;
  doc.roundedRect(start, y, chipWidth, 15, 6).fill(fill);
  label(doc, text, start + (chipWidth - textWidth) / 2, y + (15 - size) / 2, { bold: true, fill: ink, size, lineBreak: false });
}

function poster(doc, posterPath, x, y) {
  const file = resolvePosterPath(posterPath);
  let image;
  try {
    if (file) {
      const candidate = doc.openImage(file);
      // Check PNG pixels before PDFKit registers its image stream so corruption can fall back cleanly.
      candidate.image?.decodePixelsSync();
      if (candidate.width > 0 && candidate.height > 0) image = candidate;
    }
  } catch {
    // Match ticket exports for unsupported WebP or unreadable local artwork.
  }
  doc.roundedRect(x, y, 24, 36, 3).fill(color.rose);
  if (image) {
    doc.save().roundedRect(x, y, 24, 36, 3).clip();
    doc.image(image, x, y, { cover: [24, 36], align: 'center', valign: 'center' });
    doc.restore();
  } else {
    icon(doc, 'film', x + 5, y + 11, 14);
  }
}

function table(doc, addPage, { title, symbol, subtitle, columns, rows, y, width }) {
  const rowTextOptions = { lineGap: 1 };
  const cellInfo = (value, index) => {
    const item = typeof value === 'object' && value !== null ? value : { text: value };
    return { ...item, width: columns[index][1] - 14 - ('posterPath' in item ? 31 : 0) };
  };
  doc.font(boldFont).fontSize(8.25);
  const headerHeight = Math.max(20, ...columns.map(([name, size]) => doc.heightOfString(name, { width: size - 14 }) + 10));
  const rowHeight = (row) => Math.max(23, ...row.map((value, index) => {
    const item = cellInfo(value, index);
    doc.font(bodyFont).fontSize(9);
    return Math.max('posterPath' in item ? 44 : 0, 11 + Math.min(160, doc.heightOfString(pdfText(item.text), {
      ...rowTextOptions, width: item.width,
    })));
  }));
  const headings = (top, continuation = false) => {
    const header = sectionHeading(doc, title + (continuation ? ' (continued)' : ''), symbol, top, continuation ? null : subtitle);
    doc.roundedRect(margin, header, width, headerHeight, 5).fill(color.rose);
    let x = margin;
    for (const [name, size, align] of columns) {
      label(doc, name, x + 7, header + 6, { bold: true, size: 8.25, width: size - 14, align });
      x += size;
    }
    return header + headerHeight;
  };
  if (y + (subtitle ? 28 : 21) + headerHeight + (rows.length ? rowHeight(rows[0]) : 25) > contentBottom) {
    addPage();
    y = contentTop;
  }
  y = headings(y);
  if (!rows.length) {
    label(doc, 'No matching activity in this period.', margin + 7, y + 8, { size: 9, fill: color.secondary });
    return y + 39;
  }
  rows.forEach((row, index) => {
    const height = rowHeight(row);
    if (y + height > contentBottom) {
      addPage();
      y = headings(contentTop, true);
    }
    if (index % 2 === 0) doc.rect(margin, y, width, height).fill('#fffafb');
    let x = margin;
    row.forEach((value, column) => {
      const [, size, align] = columns[column];
      const item = cellInfo(value, column);
      let textX = x + 7;
      if ('posterPath' in item) {
        poster(doc, item.posterPath, textX, y + (height - 36) / 2);
        textX += 31;
      }
      if (item.tone) {
        badge(doc, item.text, item.tone, textX, y + (height - 15) / 2, item.width, align);
      } else {
        doc.font(item.bold ? boldFont : bodyFont).fontSize(9);
        const textHeight = doc.heightOfString(pdfText(item.text), { ...rowTextOptions, width: item.width });
        label(doc, item.text, textX, y + Math.max(5, (height - textHeight) / 2), {
          ...rowTextOptions, bold: item.bold, size: 9, width: item.width, height: height - 9, ellipsis: true, align,
        });
      }
      x += size;
    });
    rule(doc, margin, y + height, margin + width);
    y += height;
  });
  return y + 12;
}

function generateAdminReportPdf(report, administrator, generatedAt = new Date()) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4', margin: 0, bufferPages: true,
      info: { Title: 'CineView Analytics Report', Author: 'CineView', Subject: 'Confidential operations and revenue report' },
    });
    const width = doc.page.width - margin * 2;
    const buffers = [];
    doc.on('data', (chunk) => buffers.push(chunk));
    doc.once('end', () => resolve(Buffer.concat(buffers)));
    doc.once('error', reject);
    let y;
    const addPage = () => { doc.addPage(); pageHeader(doc, width); y = contentTop; };
    const ensureSpace = (height) => { if (y + height > contentBottom) addPage(); };
    const printTable = (options) => { y = table(doc, addPage, { y, width, ...options }); };
    const { range, filters, kpis, trend, statusDistribution, paymentDistribution, screeningFormats = [], recentBookings = [] } = report;
    const growth = (value) => value == null ? null : (value > 0 ? '+' : '') + percent(value) + ' vs prior period';
    pageHeader(doc, width);
    y = reportHeading(doc, range, filters, administrator, generatedAt, width);
    y = sectionHeading(doc, 'Executive Summary', 'analytics', y);
    y = cards(doc, [
      ['coin', 'Gross payments', pkr(kpis.grossPayments)],
      ['refund', 'Simulated refunds', pkr(kpis.simulatedRefunds)],
      ['trend', 'Net simulated revenue', pkr(kpis.totalRevenue), growth(kpis.revenueGrowth)],
      ['ticket', 'Confirmed bookings', number(kpis.totalBookings), growth(kpis.bookingsGrowth)],
      ['film', 'Tickets sold', number(kpis.ticketsSold), number(kpis.activeBookingUsers) + ' unique customers'],
      ['chair', 'Average occupancy', utilization(kpis.avgOccupancy, kpis.totalSeats), number(kpis.bookedSeats) + ' of ' + number(kpis.totalSeats) + ' seats'],
    ], y, width, 3);
    ensureSpace(116);
    y = chart(doc, { rows: trend, metric: 'bookings', title: 'Booking Trend', total: number(kpis.totalBookings) + ' confirmed', y, width });
    ensureSpace(116);
    y = chart(doc, { rows: trend, metric: 'revenue', title: 'Net Revenue Trend (PKR)', total: pkr(kpis.totalRevenue), y, width, bars: true });

    const formats = screeningFormats.map(({ format, count }) => [format, count]);
    const half = (width - 9) / 2;
    const hiddenFormats = formats.length > formatLegendLimit;
    doc.font(bodyFont).fontSize(7.5);
    const clippedFormats = formats.some(([format]) => doc.widthOfString(pdfText(format)) > half - 160);
    const formatEntries = hiddenFormats ? [
      ...formats.slice(0, formatLegendLimit - 1),
      ['Other formats', formats.slice(formatLegendLimit - 1).reduce((sum, [, count]) => sum + count, 0)],
    ] : formats;
    const donutHeight = Math.max(106, 48 + formatEntries.length * 13);
    ensureSpace(donutHeight);
    breakdown(doc, {
      title: 'Payment Status Breakdown', subtitle: 'Payment attempts by payment date (PKT)', totalLabel: 'Attempts', symbol: 'card',
      entries: [['Succeeded', paymentDistribution.succeeded], ['Failed', paymentDistribution.failed]],
    }, margin, y, half, donutHeight);
    breakdown(doc, {
      title: 'Screening Format Breakdown', subtitle: 'Confirmed bookings by showtime format', totalLabel: 'Bookings', symbol: 'screen',
      entries: formatEntries,
    }, margin + half + 9, y, half, donutHeight);
    y += donutHeight + 10;

    const average = kpis.averageBookingValue == null ? 'Unavailable' : pkr(kpis.averageBookingValue);
    const method = 'Payments use payment dates, refunds use cancellation dates, and bookings and tickets sold use booking creation dates. Occupancy uses screening dates and current sellable hall capacity.';
    ensureSpace(46);
    label(doc, 'Average confirmed booking value: ' + average, margin, y, { size: 8.5, bold: true });
    label(doc, method, margin, y + 14, { size: 8, fill: color.secondary, width, lineGap: 2 });

    if (doc.bufferedPageRange().count === 1) addPage();
    else y += 20 + doc.heightOfString(method, { width, lineGap: 2 });
    printTable({
      title: 'Top Performing Movies', symbol: 'film', subtitle: 'Ranked by confirmed bookings in the selected period',
      columns: [['Movie', width - 250], ['Bookings', 54, 'right'], ['Tickets', 47, 'right'], ['Net revenue', 87, 'right'], ['Occupancy', 62, 'right']],
      rows: report.topMovies.map((item) => [
        { text: item.title, posterPath: item.posterPath, bold: true }, number(item.bookings), number(item.tickets),
        pkr(item.revenue), occupancyBadge(item.occupancy),
      ]),
    });
    printTable({
      title: 'Cinema Performance', symbol: 'pin',
      columns: [['Cinema', width - 289], ['City', 84], ['Bookings', 55, 'right'], ['Net revenue', 88, 'right'], ['Occupancy', 62, 'right']],
      rows: report.topCinemas.map((item) => [item.name, item.city, number(item.totalBookings), pkr(item.revenue), occupancyBadge(item.avgOccupancy)]),
    });
    ensureSpace(130);
    y = sectionHeading(doc, 'Showtime & Occupancy Summary', 'calendar', y);
    const summaryTop = y;
    y = cards(doc, [
      ['calendar', 'Active showtimes', number(kpis.showtimes)], ['chair', 'Available capacity', number(kpis.totalSeats)],
      ['ticket', 'Seats booked', number(kpis.bookedSeats)], ['analytics', 'Seat utilization', utilization(kpis.avgOccupancy, kpis.totalSeats)],
    ], y, half, 2, 45);
    breakdown(doc, {
      title: 'Booking Status Breakdown', subtitle: 'Booking and cancellation dates (PKT)', totalLabel: 'Bookings', symbol: 'ticket',
      entries: [['Confirmed', statusDistribution.confirmed], ['Cancelled', statusDistribution.cancelled]],
    }, margin + half + 9, summaryTop, half, 98);
    printTable({
      title: 'Recent Bookings', symbol: 'ticket', subtitle: 'Latest five bookings created in the selected period (PKT)',
      columns: [['Reference', 80], ['Movie', (width - 280) * 0.51], ['Cinema', (width - 280) * 0.49], ['Seats', 57], ['Amount', 73, 'right'], ['Status', 70, 'right']],
      rows: recentBookings.map(({ reference, movie, cinema, seats, amount, status }) => [
        { text: reference, bold: true }, movie, cinema, seats.length ? seats.join(', ') : '—', pkr(amount),
        status === 'confirmed' ? { text: 'Confirmed', tone: 'good' } : { text: 'Cancelled', tone: 'danger' },
      ]),
    });
    printTable({
      title: 'Hall Occupancy Ranking', symbol: 'chair',
      columns: [['Hall', width - 345], ['Cinema', 146], ['Seats booked', 78, 'right'], ['Capacity', 59, 'right'], ['Occupancy', 62, 'right']],
      rows: report.hallOccupancy.map((item) => [
        item.hallName, item.cinemaName, number(item.bookedSeats), number(item.totalSeats), occupancyBadge(item.occupancy, item.totalSeats),
      ]),
    });
    if (hiddenFormats || clippedFormats) {
      printTable({
        title: 'Full Screening Format Breakdown', symbol: 'screen',
        columns: [['Format', width - 174], ['Confirmed bookings', 103, 'right'], ['Share', 71, 'right']],
        rows: formats.map(([format, count]) => [format, number(count), percent(Math.round(count * 1000 / kpis.totalBookings) / 10)]),
      });
    }

    const pages = doc.bufferedPageRange().count;
    for (let page = 0; page < pages; page += 1) {
      doc.switchToPage(page);
      rule(doc, margin, 798, margin + width, color.red);
      label(doc, 'Confidential · CineView Internal Report', margin, 808, { size: 8, fill: color.secondary });
      label(doc, 'Page ' + (page + 1) + ' of ' + pages, margin + width - 82, 808, { size: 8, align: 'right', width: 82, fill: color.secondary });
    }
    doc.end();
  });
}

module.exports = { generateAdminReportPdf };
