const express = require('express');
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const requireAuth = require('../middleware/authMiddleware');
const requireRole = require('../middleware/roleMiddleware');
const ApiError = require('../utils/ApiError');
const { binding } = require('../services/accountSessions');
const account = require('../services/customerAccountService');
const email = require('../services/accountEmailService');
const avatar = require('../services/accountAvatarService');
const { clearSessionCookie } = require('../controllers/authController');

const router = express.Router();
const identity = (req) => ({ id: req.user.id, sessionId: req.sessionId });
const action = (operation) => (req, res, next) => Promise.resolve()
  .then(() => operation(req, res)).catch(next);
const reply = (res, data = {}) => res.json({ success: true, ...data });
const revoke = (res) => { clearSessionCookie(res); return reply(res); };
const sensitive = rateLimit({
  windowMs: 15 * 60 * 1000, max: 50, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => 'settings:' + req.user.id,
  message: { success: false, message: 'Too many settings requests. Try again shortly.' },
});
const uploadLimit = rateLimit({
  windowMs: 15 * 60 * 1000, max: 12, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => 'avatar:' + req.user.id,
  message: { success: false, message: 'Too many uploads. Try again shortly.' },
});
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 3, fieldSize: 24, parts: 5 },
}).single('avatar');

router.use(requireAuth, (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  return next();
});

function requireAccountBinding(req, res, next) {
  if (!['GET', 'HEAD'].includes(req.method) && req.get('X-Account-Session') !== binding(req.sessionId)) {
    return next(new ApiError(409, 'Your session changed. Reload My Account and try again.'));
  }
  return next();
}

router.get('/deletion-eligibility', requireRole('user'), action(async (req, res) => reply(res, await account.checkDeletion(identity(req)))));
router.delete('/', requireRole('user'), requireAccountBinding, sensitive, action(async (req, res) => {
  const key = await account.deleteAccount(identity(req), req.body);
  await avatar.discardAvatar(key);
  return revoke(res);
}));

router.use(requireAccountBinding);

router.get('/', (req, res) => reply(res, { user: req.user, binding: binding(req.sessionId) }));
router.patch('/profile', action(async (req, res) => reply(res, { user: await account.updateName(identity(req), req.body) })));
router.get('/avatar/:key', action(async (req, res) => res.type('image/webp').send(await avatar.getAvatar(req.user, req.params.key))));
router.post('/avatar', uploadLimit, (req, res, next) => upload(req, res, (error) => {
  if (!error) return next();
  if (error instanceof multer.MulterError) {
    const large = error.code === 'LIMIT_FILE_SIZE';
    return next(new ApiError(large ? 413 : 400, large ? 'The profile picture must be 5 MB or smaller.' : 'Upload one image with valid crop parameters.'));
  }
  return next(error);
}), action(async (req, res) => reply(res, { user: await avatar.saveAvatar(identity(req), req.file, req.body) })));
router.delete('/avatar', action(async (req, res) => reply(res, { user: await avatar.removeAvatar(identity(req)) })));

router.put('/password', sensitive, action(async (req, res) => {
  await account.changePassword(identity(req), req.body);
  return revoke(res);
}));
router.post('/sessions/revoke', sensitive, action(async (req, res) => {
  await account.logoutAll(identity(req), req.body);
  return revoke(res);
}));
router.post('/email-change', sensitive, action(async (req, res) => reply(res, await email.requestChange(identity(req), req.body))));
router.delete('/email-change', sensitive, action(async (req, res) => {
  await email.cancelChange(identity(req));
  return reply(res);
}));
router.post('/email-change/resend', sensitive, action(async (req, res) => reply(res, await email.requestChange(identity(req), req.body, true))));
router.post('/email-change/verify', sensitive, action(async (req, res) => {
  await email.confirmChange(identity(req), req.body);
  return revoke(res);
}));

module.exports = router;
