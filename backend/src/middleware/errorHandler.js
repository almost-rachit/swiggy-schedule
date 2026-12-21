import { redactSensitiveKeys } from '../utils/sanitize.js';
import { logger } from '../utils/logger.js';

export function notFoundHandler(req, res, _next) {
  const message = `Route ${req.method} ${req.originalUrl} does not exist`;
  const requestId = req.id || null;
  res.status(404).json({
    error: {
      code: 'ROUTE_NOT_FOUND',
      message,
    },
    code: 'ROUTE_NOT_FOUND',
    message,
    requestId,
  });
}

export function errorHandler(err, req, res, _next) {
  const requestId = req?.id || null;

  // Handle malformed JSON request bodies cleanly with HTTP 400
  if (err && err.type === 'entity.parse.failed') {
    const message = 'Invalid JSON payload in request body';
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message,
      },
      code: 'INVALID_JSON',
      message,
      requestId,
    });
  }

  const statusCode = err?.statusCode || err?.status || 500;
  const rawMessage = err?.message || 'Internal Server Error';
  const isProd = process.env.NODE_ENV === 'production';
  // Never leak raw stack traces or internal server details in production 5xx responses
  const message =
    statusCode >= 500 && isProd ? 'An unexpected internal error occurred' : rawMessage;
  const code =
    err?.code ||
    (statusCode === 404
      ? 'NOT_FOUND'
      : statusCode === 409
      ? 'CONFLICT'
      : statusCode === 401
      ? 'UNAUTHORIZED'
      : statusCode === 403
      ? 'FORBIDDEN'
      : statusCode === 429
      ? 'RATE_LIMIT_EXCEEDED'
      : statusCode >= 500
      ? 'INTERNAL_ERROR'
      : 'VALIDATION_ERROR');

  if (statusCode >= 500 && process.env.NODE_ENV !== 'test') {
    logger.error('http_request_failed', {
      requestId,
      method: req?.method,
      path: req?.originalUrl,
      statusCode,
      code,
      message: rawMessage,
    });
  }

  const safeDetails =
    statusCode >= 500 && isProd
      ? undefined
      : err?.details
      ? redactSensitiveKeys(err.details)
      : undefined;

  return res.status(statusCode).json({
    error: {
      code,
      message,
      ...(safeDetails ? { details: safeDetails } : {}),
    },
    code,
    message,
    requestId,
    ...(safeDetails ? { details: safeDetails } : {}),
  });
}
