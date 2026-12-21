import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from '../config/env.js';
import { getSupabaseClient } from '../config/supabase.js';
import { getDemoStoreHealth } from '../db/scheduleStore.js';
import { getAutomationWorkerState } from './automationWorker.js';
import { getLocalDatePartsInTimezone } from '../utils/timezone.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATIONS_DIR = path.resolve(__dirname, '../../../supabase/migrations');

function getMigrationsSummary() {
  try {
    if (!fs.existsSync(MIGRATIONS_DIR)) return { count: 0, latest: null };
    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    return {
      count: files.length,
      latest: files[files.length - 1] || null,
    };
  } catch {
    return { count: 0, latest: null };
  }
}

export function getHealthStatus() {
  const supabaseClient = getSupabaseClient();
  const now = new Date();
  const ist = getLocalDatePartsInTimezone(now, 'Asia/Kolkata');
  const istSec = String(
    new Intl.DateTimeFormat('en-GB', {
      second: '2-digit',
      timeZone: 'Asia/Kolkata',
    }).format(now)
  ).padStart(2, '0');

  return {
    status: 'ok',
    service: 'swiggy-scheduled-meals-backend',
    phase: 7,
    mode: env.isDemoMode ? 'demo' : 'supabase',
    supabaseConfigured: Boolean(supabaseClient),
    uptime_seconds: Math.round(process.uptime()),
    timestamp: now.toISOString(),
    timestamp_ist: `${ist.dateStr} ${String(ist.hour).padStart(2, '0')}:${String(
      ist.minute
    ).padStart(2, '0')}:${istSec} IST`,
  };
}

export async function getReadinessStatus() {
  const supabaseClient = getSupabaseClient();
  const worker = getAutomationWorkerState();
  const migrations = getMigrationsSummary();

  let storeHealth;
  if (!supabaseClient) {
    storeHealth = getDemoStoreHealth();
  } else {
    try {
      const checkPromise = supabaseClient.from('restaurants').select('id').limit(1);
      const timeoutPromise = new Promise((_, reject) => {
        const t = setTimeout(() => reject(new Error('Supabase health check timed out')), 4000);
        if (typeof t.unref === 'function') t.unref();
      });
      const { error } = await Promise.race([checkPromise, timeoutPromise]);
      storeHealth = error
        ? { ok: false, mode: 'supabase', error: error.message }
        : { ok: true, mode: 'supabase' };
    } catch (err) {
      storeHealth = { ok: false, mode: 'supabase', error: err.message };
    }
  }

  return {
    status: storeHealth.ok ? 'ready' : 'degraded',
    ready: Boolean(storeHealth.ok),
    service: 'swiggy-scheduled-meals-backend',
    version: '1.0.0',
    env: env.nodeEnv,
    mode: env.isDemoMode ? 'demo' : 'supabase',
    storage: storeHealth,
    worker: {
      running: worker.running,
      interval_ms: worker.interval_ms,
      last_run_at: worker.last_run_at,
      in_flight: worker.in_flight,
    },
    migrations,
    gemini_configured: env.gemini.configured,
    timestamp: new Date().toISOString(),
  };
}
