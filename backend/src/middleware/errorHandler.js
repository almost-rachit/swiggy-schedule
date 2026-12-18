export function notFoundHandler(req, res, _next) {
  const message = `Route ${req.method} ${req.originalUrl} does not exist`;
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message,
    },
    message,
  });
}

export function errorHandler(err, _req, res, _next) {
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';
  const code =
    err.code ||
    (statusCode === 404
      ? 'NOT_FOUND'
      : statusCode === 409
      ? 'CONFLICT'
      : statusCode >= 500
      ? 'INTERNAL_ERROR'
      : 'VALIDATION_ERROR');

  if (statusCode >= 500) {
    console.error('[Backend Error]', err);
  }

  res.status(statusCode).json({
    error: {
      code,
      message,
      ...(err.details ? { details: err.details } : {}),
    },
    message,
  });
}
