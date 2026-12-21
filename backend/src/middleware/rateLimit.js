/**
 * Default in-process Map store for single-instance deployments.
 * Pass a custom store (e.g. Redis-backed adapter implementing get/set/delete/entries/clear/size)
 * to createRateLimiter({ store }) when scaling horizontally across multiple replicas.
 */
export function createMemoryRateLimitStore() {
  const map = new Map();
  return {
    get: (key) => map.get(key),
    set: (key, value) => map.set(key, value),
    delete: (key) => map.delete(key),
    entries: () => map.entries(),
    clear: () => map.clear(),
    get size() {
      return map.size;
    },
  };
}

const defaultStore = createMemoryRateLimitStore();

/**
 * Clears all default in-memory rate-limit buckets (useful in automated tests).
 */
export function resetRateLimiters() {
  defaultStore.clear();
}

/**
 * Lightweight, zero-open-handle sliding-window rate limiter.
 * Uses lazy pruning instead of setInterval timers so tests exit cleanly.
 */
export function createRateLimiter({
  name = 'api',
  windowMs = 60_000,
  maxRequests = 120,
  store = defaultStore,
  skip = () => false,
  keyGenerator = (req) => req.ip || req.socket?.remoteAddress || 'unknown',
} = {}) {
  return function rateLimitMiddleware(req, res, next) {
    if (skip(req)) return next();

    const now = Date.now();
    const key = `${name}:${keyGenerator(req)}`;
    const cutoff = now - windowMs;

    let timestamps = store.get(key);
    if (!timestamps) {
      timestamps = [];
    } else {
      timestamps = timestamps.filter((ts) => ts > cutoff);
    }

    if (timestamps.length >= maxRequests) {
      const oldest = timestamps[0] || now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      store.set(key, timestamps);
      res.setHeader('Retry-After', String(retryAfterSec));
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', '0');

      const message = `Too many requests. Please retry in ${retryAfterSec}s.`;
      return res.status(429).json({
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message,
        },
        code: 'RATE_LIMIT_EXCEEDED',
        message,
        requestId: req.id || null,
      });
    }

    timestamps.push(now);
    store.set(key, timestamps);

    // Lazy global cleanup if bucket count grows large
    if (store.size > 5000 && typeof store.entries === 'function') {
      for (const [k, list] of store.entries()) {
        const fresh = list.filter((ts) => ts > cutoff);
        if (fresh.length === 0) store.delete(k);
        else store.set(k, fresh);
      }
    }

    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - timestamps.length)));
    return next();
  };
}
