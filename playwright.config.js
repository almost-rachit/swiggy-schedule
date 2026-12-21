import { defineConfig } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const e2eDbPath = path.join(__dirname, 'e2e', '.tmp', 'e2e-demo-db.json');

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [['list']],
  globalSetup: './e2e/globalSetup.js',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: 'rm -rf ../e2e/.tmp && node src/index.js',
      cwd: path.join(__dirname, 'backend'),
      url: 'http://127.0.0.1:4100/api/health',
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        ...process.env,
        PORT: '4100',
        TZ: 'UTC',
        DEMO_MODE: 'true',
        DEMO_DB_PATH: e2eDbPath,
        ALLOWED_ORIGINS: 'http://127.0.0.1:4173,http://localhost:4173',
        AUTH_RATE_LIMIT_MAX: '100',
        AUTOMATION_RATE_LIMIT_MAX: '100',
        API_RATE_LIMIT_MAX: '1000',
      },
    },
    {
      command: 'npx vite preview --port 4173 --host 127.0.0.1 --strictPort',
      cwd: path.join(__dirname, 'frontend'),
      url: 'http://127.0.0.1:4173',
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        ...process.env,
        VITE_PROXY_TARGET: 'http://127.0.0.1:4100',
      },
    },
  ],
});
