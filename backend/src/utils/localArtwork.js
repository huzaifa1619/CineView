const fs = require('node:fs');
const path = require('node:path');

const UPLOADS_ROOT = path.resolve(process.env.CINEVIEW_UPLOADS_DIR || path.join(__dirname, '../../uploads'));
const PUBLIC_IMAGES_DIR = path.resolve(__dirname, '../../../frontend/public');

function isWithinDirectory(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function resolvePosterPath(posterPath) {
  if (typeof posterPath !== 'string' || !posterPath || /^[a-z][a-z0-9+.-]*:/i.test(posterPath)) return null;
  const upload = posterPath.startsWith('/uploads/');
  const base = upload ? UPLOADS_ROOT : PUBLIC_IMAGES_DIR;
  const relative = upload ? posterPath.slice('/uploads/'.length) : posterPath.replace(/^\/+/, '');
  if (relative.split(/[\\/]/).includes('..')) return null;
  const candidate = path.resolve(base, relative);
  if (!isWithinDirectory(base, candidate)) return null;
  try {
    const real = fs.realpathSync(candidate);
    return isWithinDirectory(fs.realpathSync(base), real) && fs.statSync(real).isFile() ? real : null;
  } catch {
    return null;
  }
}

module.exports = { UPLOADS_ROOT, resolvePosterPath };
