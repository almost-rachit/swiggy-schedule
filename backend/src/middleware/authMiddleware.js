import crypto from 'crypto';
import { env } from '../config/env.js';
import { getSupabaseAnonClient, getSupabaseUserClient } from '../config/supabase.js';
import { scheduleStore } from '../db/scheduleStore.js';

// Ephemeral server-side HMAC secret for Demo Mode signed tokens
const DEMO_TOKEN_SECRET =
  process.env.DEMO_TOKEN_SECRET || crypto.randomBytes(32).toString('hex');

export function issueDemoToken(user, ttlSeconds = 86400) {
  const payload = {
    sub: user.id,
    email: user.email,
    name: user.name,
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

    if (env.isDemoMode) {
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
      const profile = await scheduleStore.getProfileById(payload.sub);
      if (!profile) {
        const message = 'User account not found';
        return res.status(401).json({
          error: { code: 'UNAUTHORIZED', message },
          code: 'UNAUTHORIZED',
          message,
          requestId: req.id || null,
        });
      }
      req.user = {
        id: profile.id,
        email: profile.email,
        name: profile.name,
      };
      req.accessToken = token;
      req.dbClient = null;
      return next();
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

    if (env.isDemoMode) {
      const payload = verifyDemoToken(token);
      if (!payload) return next();
      const profile = await scheduleStore.getProfileById(payload.sub);
      if (!profile) return next();
      req.user = { id: profile.id, email: profile.email, name: profile.name };
      req.accessToken = token;
      req.dbClient = null;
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
