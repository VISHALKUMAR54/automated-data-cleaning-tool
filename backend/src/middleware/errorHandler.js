class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
  }
}

function errorHandler(err, req, res, next) {
  // Don't log 404s as errors
  if (err.statusCode !== 404) {
    console.error(`[ERROR] ${err.code || 'UNKNOWN'}:`, err.message);
  }

  const statusCode = err.statusCode || 500;
  const code = err.code || 'INTERNAL_ERROR';
  const message = err.isOperational ? err.message : 'An unexpected error occurred.';

  res.status(statusCode).json({
    status: 'error',
    code,
    message,
  });
}

module.exports = { AppError, errorHandler };
