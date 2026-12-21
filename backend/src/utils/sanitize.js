// Removes ASCII control characters (except standard spaces) and trims.
export function stripControlChars(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim();
}

export function sanitizeText(value, { maxLength = 80 } = {}) {
  const clean = stripControlChars(value);
  return clean.length > maxLength ? clean.slice(0, maxLength).trim() : clean;
}

export function sanitizeStringArray(arr, { maxItems = 30, maxItemLength = 60 } = {}) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of arr) {
    if (typeof raw !== 'string') continue;
    const clean = sanitizeText(raw, { maxLength: maxItemLength });
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

/**
 * Masks card/account identifiers so raw PAN or account numbers are never returned or stored.
 * Example: "4111-2222-3333-4444" -> "****4444"
 */
export function maskPaymentIdentifier(value) {
  if (!value || typeof value !== 'string') return null;
  const digits = value.replace(/\D/g, '');
  if (digits.length < 4) return '****';
  return `****${digits.slice(-4)}`;
}

const SENSITIVE_KEY_RE =
  /^(authorization|cookie|set-cookie|password|password_hash|secret|token|access_token|refresh_token|apikey|api_key|gemini_api_key|cvv|cvc|pan|card_number)$/i;

export function redactSensitiveKeys(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const out = Array.isArray(obj) ? [] : {};
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_KEY_RE.test(k)) {
      out[k] = '[REDACTED]';
    } else if (v && typeof v === 'object') {
      out[k] = redactSensitiveKeys(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}
