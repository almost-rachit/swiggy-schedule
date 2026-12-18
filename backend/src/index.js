import app from './app.js';
import { env } from './config/env.js';
import { startAutomationWorker } from './services/automationWorker.js';

app.listen(env.port, () => {
  console.log(
    `Swiggy Scheduled Meals API running on http://localhost:${env.port} (mode=${
      env.isDemoMode ? 'DEMO' : 'SUPABASE'
    })`
  );
  if (env.nodeEnv !== 'test') {
    startAutomationWorker(30000);
  }
});
