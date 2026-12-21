function isPlaceholder(value) {
  if (!value || typeof value !== 'string') return true;
  const v = value.trim().toLowerCase();
  return (
    !v ||
    v.includes('your-project') ||
    v.includes('your-supabase') ||
    v.includes('your-gemini') ||
    v.includes('your-vapid') ||
    v.includes('change-me') ||
    v.includes('placeholder')
  );
}

/**
 * Validates required production environment configuration.
 * Never logs secret values. Returns { ok, errors, warnings }.
 */
export function validateProductionEnv(rawEnv = process.env) {
  const errors = [];
  const warnings = [];
  const isDemoMode = rawEnv.DEMO_MODE === 'true';

  // 1. Allowed Origins / Frontend URL (no wildcards)
  const originsStr = String(rawEnv.ALLOWED_ORIGINS || rawEnv.FRONTEND_URL || '').trim();
  if (!originsStr) {
    errors.push('ALLOWED_ORIGINS or FRONTEND_URL is required in production.');
  } else {
    const list = originsStr
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (list.length === 0) {
      errors.push('ALLOWED_ORIGINS / FRONTEND_URL must contain at least one origin.');
    }
    for (const origin of list) {
      if (origin === '*') {
        errors.push('ALLOWED_ORIGINS must not contain wildcard "*".');
      } else if (!/^https?:\/\/[^/\s]+$/.test(origin)) {
        errors.push(`Invalid origin format in ALLOWED_ORIGINS: "${origin}"`);
      } else if (!origin.startsWith('https://')) {
        warnings.push(`Non-HTTPS origin configured in production: "${origin}"`);
      }
    }
  }

  // 2. Database & Auth Mode
  if (isDemoMode) {
    const demoSecret = String(rawEnv.DEMO_TOKEN_SECRET || '').trim();
    if (isPlaceholder(demoSecret) || demoSecret.length < 16) {
      errors.push(
        'DEMO_TOKEN_SECRET (>= 16 chars, non-placeholder) is required when DEMO_MODE=true in production.'
      );
    }
    warnings.push(
      'DEMO_MODE=true is active in production. Attach a persistent disk for backend/data/demo-db.json.'
    );
  } else {
    const supaUrl = String(rawEnv.SUPABASE_URL || '').trim();
    const anonKey = String(rawEnv.SUPABASE_ANON_KEY || '').trim();
    const serviceKey = String(rawEnv.SUPABASE_SERVICE_ROLE_KEY || '').trim();

    if (isPlaceholder(supaUrl) || !supaUrl.startsWith('https://')) {
      errors.push('SUPABASE_URL (valid https:// URL) is required when DEMO_MODE=false.');
    }
    if (isPlaceholder(anonKey) || anonKey.length < 20) {
      errors.push('SUPABASE_ANON_KEY is required when DEMO_MODE=false.');
    }
    if (isPlaceholder(serviceKey) || serviceKey.length < 20) {
      errors.push('SUPABASE_SERVICE_ROLE_KEY is required when DEMO_MODE=false.');
    }
  }

  // 3. Optional VAPID Web Push keys (must be configured as a complete pair)
  const vapidPub = String(rawEnv.VAPID_PUBLIC_KEY || '').trim();
  const vapidPriv = String(rawEnv.VAPID_PRIVATE_KEY || '').trim();
  const vapidSub = String(rawEnv.VAPID_SUBJECT || '').trim();
  const hasPub = Boolean(vapidPub && !isPlaceholder(vapidPub));
  const hasPriv = Boolean(vapidPriv && !isPlaceholder(vapidPriv));
  if (hasPub !== hasPriv) {
    errors.push(
      'VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY must both be configured together for Web Push.'
    );
  } else if (hasPub && hasPriv) {
    if (!vapidSub.startsWith('mailto:') && !vapidSub.startsWith('https://')) {
      errors.push('VAPID_SUBJECT must start with "mailto:" or "https://".');
    }
  } else {
    warnings.push('VAPID keys not set; Web Push will gracefully fall back to in-app notifications.');
  }

  // 4. Optional Gemini config
  const geminiKey = String(rawEnv.GEMINI_API_KEY || '').trim();
  if (!geminiKey || isPlaceholder(geminiKey)) {
    warnings.push('GEMINI_API_KEY not set; AI recommendations will use the deterministic fallback engine.');
  }
  if (rawEnv.GEMINI_TIMEOUT_MS !== undefined && rawEnv.GEMINI_TIMEOUT_MS !== '') {
    const t = Number(rawEnv.GEMINI_TIMEOUT_MS);
    if (!Number.isFinite(t) || t < 500) {
      errors.push('GEMINI_TIMEOUT_MS must be a number >= 500.');
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
  };
}
