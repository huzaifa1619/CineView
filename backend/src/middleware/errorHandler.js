const ApiError = require('../utils/ApiError');
const env = require('../config/env');

function notFoundHandler(req, res, next) {
  next(new ApiError(404, 'Route not found.'));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || 500;
  const isOperational = Boolean(err.isOperational);

  if (!isOperational && env.NODE_ENV !== 'test') {
    // Express body parsing errors can contain the raw request, including a password.
    const diagnostic = env.NODE_ENV === 'production' || Object.hasOwn(err, 'body')
      ? { type: err.type || err.name, statusCode, ...(err.code ? { code: err.code } : {}) }
      : err;
    console.error('Unhandled backend error:', diagnostic);
  }

  const response = {
    success: false,
    message: isOperational ? err.message : 'An unexpected server error occurred.',
  };

  if (isOperational && err.details) {
    response.errors = err.details;
  }

  return res.status(statusCode).json(response);
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
