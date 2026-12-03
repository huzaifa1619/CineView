const { crc32, inflateSync } = require('node:zlib');

const MAX_PIXELS = 16000000;
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function validDimensions(width, height) {
  return width > 0 && height > 0 && width * height <= MAX_PIXELS;
}

function isPng(buffer) {
  if (buffer.length < 45 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return false;
  if (buffer.readUInt32BE(8) !== 13 || buffer.toString('ascii', 12, 16) !== 'IHDR') return false;
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (!validDimensions(width, height)) return false;
  const bitDepth = buffer[24];
  const colorType = buffer[25];
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  const allowedDepths = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] }[colorType];
  if (!allowedDepths?.includes(bitDepth) || buffer[26] || buffer[27] || buffer[28] > 1) return false;

  const chunks = [];
  for (let pos = 8; pos + 12 <= buffer.length;) {
    const size = buffer.readUInt32BE(pos);
    const end = pos + 8 + size;
    if (end + 4 > buffer.length || crc32(buffer.subarray(pos + 4, end)) !== buffer.readUInt32BE(end)) return false;
    const type = buffer.toString('ascii', pos + 4, pos + 8);
    if (type === 'IDAT') chunks.push(buffer.subarray(pos + 8, end));
    if (type === 'IEND') {
      if (size !== 0 || end + 4 !== buffer.length || !chunks.length) return false;
      const rowSize = Math.ceil(width * channels * bitDepth / 8) + 1;
      const expectedSize = rowSize * height;
      try {
        const pixels = inflateSync(Buffer.concat(chunks), { maxOutputLength: expectedSize + height * 7 });
        // Adam7 has seven passes with separate scanlines. The inflate limit bounds it too.
        if (buffer[28] === 1) return pixels.length > 0;
        if (pixels.length !== expectedSize) return false;
        for (let row = 0; row < pixels.length; row += rowSize) if (pixels[row] > 4) return false;
        return true;
      } catch {
        return false;
      }
    }
    pos = end + 4;
  }
  return false;
}

function isJpeg(buffer) {
  if (buffer.length < 16 || buffer.readUInt16BE(0) !== 0xffd8 || buffer.readUInt16BE(buffer.length - 2) !== 0xffd9) return false;
  let dimensionsFound = false;
  for (let position = 2; position + 4 <= buffer.length;) {
    if (buffer[position++] !== 0xff) return false;
    while (buffer[position] === 0xff) position++;
    const marker = buffer[position++];
    if (position + 2 > buffer.length) return false;
    const length = buffer.readUInt16BE(position);
    if (length < 2 || position + length > buffer.length - 2) return false;
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      if (length < 8 || !validDimensions(buffer.readUInt16BE(position + 5), buffer.readUInt16BE(position + 3))) return false;
      dimensionsFound = true;
    }
    if (marker === 0xda) return dimensionsFound && length >= 6 && position + length < buffer.length - 2;
    position += length;
  }
  return false;
}

function isWebp(buffer) {
  if (buffer.length < 22 || buffer.toString('ascii', 0, 4) !== 'RIFF' ||
      buffer.readUInt32LE(4) + 8 !== buffer.length || buffer.toString('ascii', 8, 12) !== 'WEBP') return false;
  let imageFound = false;
  let position = 12;
  while (position + 8 <= buffer.length) {
    const type = buffer.toString('ascii', position, position + 4);
    const size = buffer.readUInt32LE(position + 4);
    const start = position + 8;
    position = start + size + (size % 2);
    if (position > buffer.length) return false;
    if (type === 'VP8L' && size > 5 && buffer[start] === 0x2f) {
      const bits = buffer.readUInt32LE(start + 1);
      imageFound = (bits >>> 29) === 0 && validDimensions((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
    }
    if (type === 'VP8 ' && size > 10 && (buffer[start] & 1) === 0 && buffer.toString('hex', start + 3, start + 6) === '9d012a') {
      imageFound = validDimensions(buffer.readUInt16LE(start + 6) & 0x3fff, buffer.readUInt16LE(start + 8) & 0x3fff);
    }
  }
  return imageFound && position === buffer.length;
}

function matchesImageFormat(bytes, extension) {
  if (extension === '.png') return isPng(bytes);
  if (extension === '.jpg') return isJpeg(bytes);
  if (extension === '.webp') return isWebp(bytes);
  return false;
}

module.exports = matchesImageFormat;
