import { env } from './config/env.js';
import { startAutomationWorker, stopAutomationWorker } from './services/automationWorker.js';
import { logger } from './utils/logger.js';

const POLL_INTERVAL_MS = Number(process.env.AUTOMATION_POLL_INTERVAL_MS || 30000);

logger.info('automation_worker_starting', {
  mode: env.isDemoMode ? 'DEMO' : 'SUPABASE',
  intervalMs: POLL_INTERVAL_MS,
});

startAutomationWorker(POLL_INTERVAL_MS);

function shutdown(signal) {
  logger.info('automation_worker_stopping', { signal });
  stopAutomationWorker();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
