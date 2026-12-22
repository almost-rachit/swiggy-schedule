import crypto from 'crypto';
import { env } from '../config/env.js';
import { getSupabaseAnonClient, getSupabaseUserClient } from '../config/supabase.js';
import { scheduleStore } from '../db/scheduleStore.js';

export function isGuestLoginEnabled() {
  if (env.isDemoMode) return true;
  return String(process.env.ALLOW_GUEST_LOGIN || '').toLowerCase() !== 'false';
}

// Deterministic HMAC secret so every Vercel serverless instance signs/verifies guest tokens identically
const DEMO_TOKEN_SECRET =
  process.env.DEMO_TOKEN_SECRET ||
  (process.env.SUPABASE_SERVICE_ROLE_KEY
    ? crypto
        .createHash('sha256')
        .update(`${process.env.SUPABASE_SERVICE_ROLE_KEY}:guest-session`)
        .digest('hex')
    : 'swiggy-schedule-dev-guest-secret-v1');

export function issueDemoToken(user, ttlSeconds = 86400) {
  const payload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    is_guest: Boolean(user.is_guest),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', DEMO_TOKEN_SECRET)
    .update(encoded)
    .digest('base64url');
  return `demo.${encoded}.${sig}`;
}

export function verifyDemoToken(token) {
  if (!token || typeof token !== 'string' || !token.startsWith('demo.')) {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [, encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', DEMO_TOKEN_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload?.sub || !payload?.exp) return null;
    if (payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

/**
 * Verifies Bearer JWT on every protected route.
 * Never trusts x-user-id headers for authorization.
 */
export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';

    if (!token) {
      const message = 'Missing Authorization Bearer token';
      return res.status(401).json({
        error: { code: 'UNAUTHORIZED', message },
        code: 'UNAUTHORIZED',
        message,
        requestId: req.id || null,
      });
    }

    // Accept valid signed guest/demo tokens unless ALLOW_GUEST_LOGIN=false
    if (token.startsWith('demo.')) {
      if (!isGuestLoginEnabled()) {
        const message = 'Guest sessions are disabled in this environment';
        return res.status(401).json({
          error: { code: 'GUEST_LOGIN_DISABLED', message },
          code: 'GUEST_LOGIN_DISABLED',
          message,
          requestId: req.id || null,
        });
      }
      const payload = verifyDemoToken(token);
      if (!payload) {
        const message = 'Invalid or expired demo session token';
        return res.status(401).json({
          error: { code: 'UNAUTHORIZED', message },
          code: 'UNAUTHORIZED',
          message,
          requestId: req.id || null,
        });
      }
      if (env.isDemoMode) {
        const profile = await scheduleStore.getProfileById(payload.sub);
        if (!profile && !payload.is_guest) {
          const message = 'User account not found';
          return res.status(401).json({
            error: { code: 'UNAUTHORIZED', message },
            code: 'UNAUTHORIZED',
            message,
            requestId: req.id || null,
          });
        }
        req.user = {
          id: profile?.id || payload.sub,
          email: profile?.email || payload.email,
          name: profile?.name || payload.name || 'Rachit (Guest)',
          is_guest: Boolean(payload.is_guest),
        };
      } else {
        // Stateless guest verification across Vercel serverless Lambdas
        req.user = {
          id: payload.sub,
          email: payload.email,
          name: payload.name || 'Rachit (Guest)',
          is_guest: true,
        };
      }
      req.isDemo = true;
      req.accessToken = token;
      req.dbClient = null;
      return next();
    }

    if (env.isDemoMode) {
      const message = 'Invalid or expired demo session token';
      return res.status(401).json({
        error: { code: 'UNAUTHORIZED', message },
        code: 'UNAUTHORIZED',
        message,
        requestId: req.id || null,
      });
    }

    const anonClient = getSupabaseAnonClient();
    const { data, error } = await anonClient.auth.getUser(token);
    if (error || !data?.user) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid or expired Supabase access token',
      });
    }

    req.user = {
      id: data.user.id,
      email: data.user.email,
      name: data.user.user_metadata?.name || data.user.email?.split('@')[0] || 'User',
    };
    req.accessToken = token;
    req.dbClient = getSupabaseUserClient(token);
    return next();
  } catch (err) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Authentication verification failed',
    });
  }
}

/**
 * Optional auth middleware for public-or-authenticated routes (e.g. /api/catalogue).
 * Attaches req.user and req.dbClient when a valid Bearer token is provided;
 * silently continues without req.user for unauthenticated requests.
 */
export async function optionalAuth(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
    if (!token) return next();

    if (token.startsWith('demo.')) {
      if (!isGuestLoginEnabled()) return next();
      const payload = verifyDemoToken(token);
      if (!payload) return next();
      req.user = {
        id: payload.sub,
        email: payload.email,
        name: payload.name || 'Rachit (Guest)',
        is_guest: Boolean(payload.is_guest),
      };
      req.isDemo = true;
      req.accessToken = token;
      req.dbClient = null;
      return next();
    }

    if (env.isDemoMode) {
      return next();
    }

    const anonClient = getSupabaseAnonClient();
    const { data, error } = await anonClient.auth.getUser(token);
    if (!error && data?.user) {
      req.user = {
        id: data.user.id,
        email: data.user.email,
        name: data.user.user_metadata?.name || data.user.email?.split('@')[0] || 'User',
      };
      req.accessToken = token;
      req.dbClient = getSupabaseUserClient(token);
    }
  } catch {
    // Public fallback on optional auth failure
  }
  return next();
}
