import test from 'node:test';
import assert from 'node:assert/strict';
import { validateProductionEnv } from '../src/config/validateProdEnv.js';

const VALID_SUPABASE_ENV = {
  NODE_ENV: 'production',
  DEMO_MODE: 'false',
  ALLOWED_ORIGINS: 'https://autopilot.example.com,https://app.example.com',
  SUPABASE_URL: 'https://abc123def456.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.anonkeypayload123456',
  SUPABASE_SERVICE_ROLE_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.servicekeypayload123',
  GEMINI_API_KEY: 'AIzaSyREAL_LOOKING_KEY_999999999',
  GEMINI_TIMEOUT_MS: '8000',
  VAPID_PUBLIC_KEY: 'BPublicKeyExample1234567890',
  VAPID_PRIVATE_KEY: 'PrivateKeyExample1234567890',
  VAPID_SUBJECT: 'mailto:ops@example.com',
};

test('accepts valid production Supabase configuration with zero errors or warnings', () => {
  const result = validateProductionEnv(VALID_SUPABASE_ENV);
  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);
});

test('accepts valid production DEMO_MODE configuration with strong secret and emits persistence warning', () => {
  const result = validateProductionEnv({
    NODE_ENV: 'production',
    DEMO_MODE: 'true',
    FRONTEND_URL: 'https://demo.example.com',
    DEMO_TOKEN_SECRET: 'a-very-strong-random-demo-secret-32chars',
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, []);
  assert.ok(result.warnings.some((w) => w.includes('persistent disk')));
  assert.ok(result.warnings.some((w) => w.includes('VAPID')));
  assert.ok(result.warnings.some((w) => w.includes('GEMINI_API_KEY')));
});

test('rejects missing, wildcard, and malformed ALLOWED_ORIGINS', () => {
  const missing = validateProductionEnv({ ...VALID_SUPABASE_ENV, ALLOWED_ORIGINS: '', FRONTEND_URL: '' });
  assert.equal(missing.ok, false);
  assert.ok(missing.errors.some((e) => e.includes('ALLOWED_ORIGINS')));

  const wildcard = validateProductionEnv({ ...VALID_SUPABASE_ENV, ALLOWED_ORIGINS: '*' });
  assert.equal(wildcard.ok, false);
  assert.ok(wildcard.errors.some((e) => e.includes('wildcard')));

  const malformed = validateProductionEnv({ ...VALID_SUPABASE_ENV, ALLOWED_ORIGINS: 'not-a-url' });
  assert.equal(malformed.ok, false);
  assert.ok(malformed.errors.some((e) => e.includes('Invalid origin')));

  const httpOrigin = validateProductionEnv({ ...VALID_SUPABASE_ENV, ALLOWED_ORIGINS: 'http://staging.example.com' });
  assert.equal(httpOrigin.ok, true);
  assert.ok(httpOrigin.warnings.some((w) => w.includes('Non-HTTPS')));
});

test('rejects missing or placeholder Supabase credentials when DEMO_MODE=false', () => {
  const bad = validateProductionEnv({
    ...VALID_SUPABASE_ENV,
    SUPABASE_URL: 'http://your-project.supabase.co',
    SUPABASE_ANON_KEY: 'your-supabase-anon-key-placeholder',
    SUPABASE_SERVICE_ROLE_KEY: 'short',
  });
  assert.equal(bad.ok, false);
  assert.equal(bad.errors.length, 3);
  assert.ok(bad.errors.some((e) => e.includes('SUPABASE_URL')));
  assert.ok(bad.errors.some((e) => e.includes('SUPABASE_ANON_KEY')));
  assert.ok(bad.errors.some((e) => e.includes('SUPABASE_SERVICE_ROLE_KEY')));
});

test('rejects short or placeholder DEMO_TOKEN_SECRET when DEMO_MODE=true', () => {
  const tooShort = validateProductionEnv({
    NODE_ENV: 'production',
    DEMO_MODE: 'true',
    ALLOWED_ORIGINS: 'https://demo.example.com',
    DEMO_TOKEN_SECRET: 'short-secret',
  });
  assert.equal(tooShort.ok, false);
  assert.ok(tooShort.errors.some((e) => e.includes('DEMO_TOKEN_SECRET')));

  const placeholder = validateProductionEnv({
    NODE_ENV: 'production',
    DEMO_MODE: 'true',
    ALLOWED_ORIGINS: 'https://demo.example.com',
    DEMO_TOKEN_SECRET: 'change-me-in-production-now',
  });
  assert.equal(placeholder.ok, false);
  assert.ok(placeholder.errors.some((e) => e.includes('DEMO_TOKEN_SECRET')));
});

test('rejects partial VAPID keys, invalid VAPID_SUBJECT, and invalid GEMINI_TIMEOUT_MS', () => {
  const partialVapid = validateProductionEnv({
    ...VALID_SUPABASE_ENV,
    VAPID_PRIVATE_KEY: '',
  });
  assert.equal(partialVapid.ok, false);
  assert.ok(partialVapid.errors.some((e) => e.includes('VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY')));

  const badSubject = validateProductionEnv({
    ...VALID_SUPABASE_ENV,
    VAPID_SUBJECT: 'ops@example.com',
  });
  assert.equal(badSubject.ok, false);
  assert.ok(badSubject.errors.some((e) => e.includes('VAPID_SUBJECT')));

  const badTimeout = validateProductionEnv({
    ...VALID_SUPABASE_ENV,
    GEMINI_TIMEOUT_MS: '100',
  });
  assert.equal(badTimeout.ok, false);
  assert.ok(badTimeout.errors.some((e) => e.includes('GEMINI_TIMEOUT_MS')));
});

test('never echoes secret values in errors or warnings', () => {
  const secretToken = 'super-secret-value-never-leak-987654';
  const res = validateProductionEnv({
    ...VALID_SUPABASE_ENV,
    DEMO_MODE: 'true',
    DEMO_TOKEN_SECRET: 'short-' + secretToken.slice(0, 4),
    SUPABASE_SERVICE_ROLE_KEY: secretToken,
    VAPID_PRIVATE_KEY: '',
  });
  const combined = [...res.errors, ...res.warnings].join('\n');
  assert.equal(combined.includes(secretToken), false);
  assert.equal(combined.includes('short-supe'), false);
});
