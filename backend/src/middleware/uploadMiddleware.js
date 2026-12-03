const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const ApiError = require('../utils/ApiError');
const { UPLOADS_ROOT } = require('../utils/localArtwork');
const matchesImageFormat = require('../utils/imageContent');

const ALLOWED_MIME_TYPES = new Map([
  ['image/jpeg', '.jpg'],
  ['image/jpg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function requestFiles(req) {
  return req.file ? [req.file] : Object.values(req.files || {}).flat();
}

async function discardUploads(req) {
  await Promise.all(requestFiles(req).map(async (file) => {
    try {
      await fs.promises.unlink(file.path);
    } catch (err) {
      if (err.code !== 'ENOENT') console.error('Could not discard a failed artwork upload:', err.code);
    }
  }));
}

function createImageUploader(subdir = 'movies', maxSizeBytes = 5 * 1024 * 1024) {
  const safeSubdir = subdir.replace(/[^a-z0-9_-]/gi, '') || 'misc';
  const targetDir = path.join(UPLOADS_ROOT, safeSubdir);
  ensureDir(targetDir);

  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      ensureDir(targetDir);
      cb(null, targetDir);
    },
    filename: (req, file, cb) => {
      const ext = ALLOWED_MIME_TYPES.get(file.mimetype);
      const randomName = `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${ext}`;
      cb(null, randomName);
    },
  });

  const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase().replace(/^\.jpeg$/, '.jpg');
    if (!ext || ext !== ALLOWED_MIME_TYPES.get(file.mimetype)) {
      return cb(new ApiError(400, 'Only JPG, PNG, and WebP image files are allowed.'));
    }
    return cb(null, true);
  };

  const upload = multer({
    storage,
    fileFilter,
    limits: {
      fileSize: maxSizeBytes,
      files: 3,
      fields: 25,
      fieldSize: 100 * 1024,
    },
  });

  const validate = (middleware) => (req, res, next) => {
    middleware(req, res, async (err) => {
      if (err instanceof multer.MulterError) {
        return next(new ApiError(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400, 'Artwork upload exceeds the allowed size or fields.'));
      }
      if (err) return next(err);
      try {
        for (const file of requestFiles(req)) {
          const bytes = await fs.promises.readFile(file.path);
          if (!matchesImageFormat(bytes, path.extname(file.filename))) {
            throw new ApiError(400, 'Artwork content must be a valid JPG, PNG, or WebP image.');
          }
        }
      } catch (validationError) {
        await discardUploads(req);
        return next(validationError);
      }
      return next();
    });
  };

  return {
    single: (field) => validate(upload.single(field)),
    fields: (fields) => validate(upload.fields(fields)),
  };
}

function toPublicUploadUrl(subdir, filename) {
  if (!filename) return null;
  return `/uploads/${subdir}/${filename}`;
}

module.exports = {
  UPLOADS_ROOT,
  createImageUploader,
  discardUploads,
  toPublicUploadUrl,
};
