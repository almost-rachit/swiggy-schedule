import crypto from 'crypto';

const VALID_REQUEST_ID_RE = /^[a-zA-Z0-9._-]{1,128}$/;

export function requestIdMiddleware(req, res, next) {
  const incoming = req.headers['x-request-id'];
  const id =
    typeof incoming === 'string' && VALID_REQUEST_ID_RE.test(incoming.trim())
      ? incoming.trim()
      : crypto.randomUUID();
  req.id = id;
  res.setHeader('X-Request-Id', id);
  next();
}
