import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || '';
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const hasSupabaseCredentials =
  supabaseUrl.startsWith('https://') &&
  !supabaseUrl.includes('your-project') &&
  supabaseAnonKey.length > 20 &&
  !supabaseAnonKey.includes('your-supabase');

const demoModeEnv = process.env.DEMO_MODE;
const isDemoMode = demoModeEnv === 'true' || !hasSupabaseCredentials;
const allowGuestLogin = String(process.env.ALLOW_GUEST_LOGIN || '').toLowerCase() !== 'false';

const geminiApiKey = process.env.GEMINI_API_KEY || '';
const hasGeminiKey =
  geminiApiKey.length > 10 && !geminiApiKey.includes('your-gemini');

const vapidPublicKey = process.env.VAPID_PUBLIC_KEY || '';
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY || '';
const vapidSubject = process.env.VAPID_SUBJECT || 'mailto:demo@swiggy-scheduled.local';
const hasVapidKeys =
  vapidPublicKey.length > 20 &&
  vapidPrivateKey.length > 20 &&
  !vapidPublicKey.includes('your-vapid') &&
  !vapidPrivateKey.includes('your-vapid');

const mcpUrl = (process.env.SWIGGY_MCP_URL || '').trim();
const mcpToken = (process.env.SWIGGY_MCP_TOKEN || '').trim();
const mcpEnabled =
  String(process.env.SWIGGY_MCP_ENABLED || '').toLowerCase() === 'true' && Boolean(mcpUrl);

const DEFAULT_DEV_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
];

const rawAllowedOrigins = process.env.ALLOWED_ORIGINS || process.env.FRONTEND_URL || '';
const parsedOrigins = rawAllowedOrigins
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const nodeEnv = process.env.NODE_ENV || 'development';
const allowedOrigins = Array.from(
  new Set(
    nodeEnv === 'production'
      ? parsedOrigins
      : [...parsedOrigins, ...DEFAULT_DEV_ORIGINS]
  )
);

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv,
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  allowedOrigins,
  isDemoMode,
  allowGuestLogin,
  supabase: {
    url: supabaseUrl,
    anonKey: supabaseAnonKey,
    serviceRoleKey: supabaseServiceRoleKey,
    configured: hasSupabaseCredentials,
  },
  gemini: {
    apiKey: hasGeminiKey ? geminiApiKey : '',
    model: process.env.GEMINI_MODEL || 'gemini-4-hydrogen',
    timeoutMs: Number(process.env.GEMINI_TIMEOUT_MS || 8000),
    configured: hasGeminiKey,
  },
  vapid: {
    publicKey: hasVapidKeys ? vapidPublicKey : '',
    privateKey: hasVapidKeys ? vapidPrivateKey : '',
    subject: vapidSubject,
    configured: hasVapidKeys,
  },
  mcp: {
    enabled: mcpEnabled,
    url: mcpUrl,
    token: mcpToken,
    timeoutMs: Number(process.env.SWIGGY_MCP_TIMEOUT_MS || 5000),
    mode: mcpEnabled ? 'live' : 'sandbox',
  },
};
