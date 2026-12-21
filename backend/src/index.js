import app from './app.js';
import { env } from './config/env.js';
import { validateProductionEnv } from './config/validateProdEnv.js';
import { flushDemoState } from './db/scheduleStore.js';
import { logger } from './utils/logger.js';
import {
  startAutomationWorker,
  stopAutomationWorker,
} from './services/automationWorker.js';

if (env.nodeEnv === 'production') {
  const check = validateProductionEnv(process.env);
  if (check.warnings.length > 0) {
    for (const w of check.warnings) {
      logger.warn('prod_env_warning', { message: w });
    }
  }
  if (!check.ok) {
    logger.error('prod_env_invalid', { errors: check.errors });
    process.exit(1);
  }
}

const server = app.listen(env.port, () => {
  logger.info('server_started', {
    port: env.port,
    mode: env.isDemoMode ? 'DEMO' : 'SUPABASE',
  });
  if (env.nodeEnv !== 'test') {
    startAutomationWorker(30000);
  }
});

let shuttingDown = false;
function gracefulShutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('server_shutdown_started', { signal });

  stopAutomationWorker();
  try {
    flushDemoState();
  } catch (err) {
    logger.error('demo_state_flush_failed', { signal, message: err.message });
  }

  const forceExitTimer = setTimeout(() => {
    process.exit(1);
  }, 5000);
  if (typeof forceExitTimer.unref === 'function') forceExitTimer.unref();

  server.close(() => {
    clearTimeout(forceExitTimer);
    process.exit(0);
  });
}

if (env.nodeEnv !== 'test') {
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
}
