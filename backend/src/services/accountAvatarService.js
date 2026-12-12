const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');
const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const { UPLOADS_ROOT } = require('../utils/localArtwork');
const { toSafeUser } = require('./authService');
const { withAccount } = require('./customerAccountService');

const keyPattern = /^[a-f0-9]{32}\.webp$/;
const maxPixels = 16000000;
const avatarRoot = path.resolve(process.env.CINEVIEW_AVATAR_DIR || path.join(UPLOADS_ROOT, '..', 'avatar-storage'));

function isInside(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === '' || (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative));
}

async function storageRoot() {
  if (isInside(UPLOADS_ROOT, avatarRoot)) throw new Error('Avatar storage must be outside public uploads.');
  await fs.mkdir(avatarRoot, { recursive: true, mode: 0o700 });
  const realRoot = await fs.realpath(avatarRoot);
  if (isInside(await fs.realpath(UPLOADS_ROOT), realRoot)) throw new Error('Avatar storage must be private.');
  return realRoot;
}

function cropValues(body) {
  const allowed = { x: [0, 1], y: [0, 1], zoom: [1, 3] };
  if (Object.keys(body).some((key) => !Object.hasOwn(allowed, key))) throw new ApiError(400, 'Unsupported crop parameters.');
  return Object.fromEntries(Object.entries(allowed).map(([key, [min, max]]) => {
    const input = body[key];
    const value = input === undefined ? (key === 'zoom' ? 1 : 0.5) : Number(input);
    if ((input !== undefined && (typeof input !== 'string' || !input.trim())) || !Number.isFinite(value) || value < min || value > max) {
      throw new ApiError(400, 'Invalid profile picture crop.');
    }
    return [key, value];
  }));
}

function recognized(buffer) {
  return buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255])) ||
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP');
}

async function normalize(file, { x, y, zoom }) {
  if (!file?.buffer?.length || !recognized(file.buffer)) throw new ApiError(400, 'Upload a JPEG, PNG or WebP image.');
  if (file.buffer.length > 5 * 1024 * 1024) throw new ApiError(413, 'The profile picture must be 5 MB or smaller.');
  try {
    const source = sharp(file.buffer, { limitInputPixels: maxPixels, failOn: 'warning' });
    const { width, height, pages, format } = await source.metadata();
    if (!width || !height || width > 5000 || height > 5000 || width * height > maxPixels ||
        (pages ?? 1) !== 1 || !['jpeg', 'png', 'webp'].includes(format)) throw new Error('Unsupported image.');
    const { data, info } = await source.autoOrient().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
    const size = Math.max(1, Math.floor(Math.min(info.width, info.height) / zoom));
    return await sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } })
      .extract({ width: size, height: size, left: Math.round((info.width - size) * x), top: Math.round((info.height - size) * y) })
      .resize(512, 512).webp({ quality: 85 }).toBuffer();
  } catch {
    throw new ApiError(400, 'The image could not be decoded. Use a still image up to 5,000 pixels per side and 16 megapixels.');
  }
}

async function discardAvatar(key) {
  if (!key || !keyPattern.test(key)) return;
  try { await fs.unlink(path.join(await storageRoot(), key)); } catch (error) {
    if (error.code !== 'ENOENT') console.error('Avatar file cleanup deferred.');
  }
}

async function saveAvatar(identity, file, body) {
  const bytes = await normalize(file, cropValues(body));
  const key = randomUUID().replaceAll('-', '') + '.webp';
  try {
    const root = await storageRoot();
    await fs.writeFile(path.join(root, key), bytes, { flag: 'wx', mode: 0o600 });
  } catch {
    await discardAvatar(key);
    throw new ApiError(503, 'Profile picture storage is unavailable. Your existing picture is unchanged.');
  }
  // Leave an unreferenced candidate for reconciliation if the transaction outcome is uncertain.
  const result = await saveReference(identity, key);
  await discardAvatar(result.oldKey);
  return result.user;
}

function saveReference(identity, key) {
  return withAccount(identity, async (client, user) => {
    const { rows: [updated] } = await client.query('UPDATE users SET avatar_key = $2, updated_at = NOW() WHERE id = $1 RETURNING *', [user.id, key]);
    return { user: toSafeUser(updated), oldKey: user.avatar_key };
  });
}

async function removeAvatar(identity) {
  const result = await saveReference(identity, null);
  await discardAvatar(result.oldKey);
  return result.user;
}

async function getAvatar(user, key) {
  if (!keyPattern.test(key) || user.avatarUrl !== '/api/account/avatar/' + key) throw new ApiError(404, 'Profile picture not found.');
  try {
    const filename = path.join(await storageRoot(), key);
    if (!(await fs.lstat(filename)).isFile()) throw new Error('Missing avatar.');
    return await fs.readFile(filename);
  } catch {
    throw new ApiError(404, 'Profile picture not found.');
  }
}

async function reconcileAvatars() {
  const root = await storageRoot();
  const { rows } = await db.query('SELECT avatar_key FROM users WHERE avatar_key IS NOT NULL');
  const referenced = new Set(rows.map((row) => row.avatar_key));
  const threshold = Date.now() - 24 * 60 * 60 * 1000;
  for (const file of await fs.readdir(root, { withFileTypes: true })) {
    if (!file.isFile() || !keyPattern.test(file.name) || referenced.has(file.name)) continue;
    const stat = await fs.stat(path.join(root, file.name)).catch(() => null);
    if (stat && stat.mtimeMs < threshold) await discardAvatar(file.name);
  }
}

module.exports = { saveAvatar, removeAvatar, getAvatar, discardAvatar, reconcileAvatars };
