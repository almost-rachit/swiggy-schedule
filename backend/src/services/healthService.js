import { env } from '../config/env.js';
import { getSupabaseClient } from '../config/supabase.js';

export function getHealthStatus() {
  const supabaseClient = getSupabaseClient();

  return {
    status: 'ok',
    service: 'swiggy-scheduled-meals-backend',
    phase: 1,
    mode: env.isDemoMode ? 'demo' : 'supabase',
    supabaseConfigured: Boolean(supabaseClient),
    timestamp: new Date().toISOString(),
  };
}
