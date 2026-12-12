const ApiError = require('../utils/ApiError');
const env = require('../config/env');

function notFoundHandler(req, res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || 500;
  const isOperational = Boolean(err.isOperational);

  if (!isOperational && env.NODE_ENV !== 'test') {
    // Express body parsing errors can contain the raw request, including a password.
    const diagnostic = Object.hasOwn(err, 'body') ? { type: err.type, statusCode } : err;
    console.error('Unhandled backend error:', diagnostic);
  }

  const response = {
    success: false,
    message: isOperational ? err.message : 'An unexpected server error occurred.',
  };

  if (err.details) {
    response.errors = err.details;
  }

  return res.status(statusCode).json(response);
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
