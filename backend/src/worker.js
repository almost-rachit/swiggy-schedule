import { env } from './config/env.js';
import { startAutomationWorker, stopAutomationWorker } from './services/automationWorker.js';

const POLL_INTERVAL_MS = Number(process.env.AUTOMATION_POLL_INTERVAL_MS || 30000);

console.log(
  `Swiggy Scheduled Meals Automation Worker starting (mode=${
    env.isDemoMode ? 'DEMO' : 'SUPABASE'
  }, interval=${POLL_INTERVAL_MS}ms)`
);

startAutomationWorker(POLL_INTERVAL_MS);

function shutdown(signal) {
  console.log(`Received ${signal}, stopping automation worker...`);
  stopAutomationWorker();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
