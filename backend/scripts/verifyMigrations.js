import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATIONS_DIR = path.resolve(__dirname, '../../supabase/migrations');

export function verifyMigrationsDir(migrationsDir = MIGRATIONS_DIR) {
  const issues = [];
  if (!fs.existsSync(migrationsDir)) {
    return { ok: false, count: 0, files: [], issues: [`Missing migrations directory: ${migrationsDir}`] };
  }

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  if (files.length === 0) {
    return { ok: false, count: 0, files: [], issues: ['No .sql migration files found'] };
  }

  let expectedNum = 1;
  for (const file of files) {
    const match = file.match(/^(\d{3})_[a-z0-9_]+\.sql$/);
    if (!match) {
      issues.push(`Invalid migration filename format: ${file}`);
      continue;
    }

    const num = Number(match[1]);
    if (num !== expectedNum) {
      issues.push(`Non-sequential migration number in ${file} (expected ${String(expectedNum).padStart(3, '0')})`);
    }
    expectedNum = num + 1;

    const fullPath = path.join(migrationsDir, file);
    const sql = fs.readFileSync(fullPath, 'utf-8').trim();
    if (!sql) {
      issues.push(`Empty migration file: ${file}`);
      continue;
    }

    // Check basic idempotency guards for tables and indexes
    const lines = sql
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('--'));

    const normalized = lines.join(' ').toLowerCase();

    if (/\bcreate\s+table\s+(?!if\s+not\s+exists\b)/.test(normalized)) {
      issues.push(`Non-idempotent CREATE TABLE in ${file} (missing IF NOT EXISTS)`);
    }
    if (/\bcreate\s+(?:unique\s+)?index\s+(?!if\s+not\s+exists\b)/.test(normalized)) {
      issues.push(`Non-idempotent CREATE INDEX in ${file} (missing IF NOT EXISTS)`);
    }

    // Check for obviously stale/non-existent table names introduced by mistake
    if (/\bmeal_occurrences\b/.test(normalized)) {
      issues.push(`Invalid table reference 'meal_occurrences' in ${file} (use scheduled_orders)`);
    }
    if (/\bschedules\s*\([^)]*\bis_active\b/.test(normalized)) {
      issues.push(`Invalid column reference 'is_active' on schedules in ${file} (use active)`);
    }
  }

  return {
    ok: issues.length === 0,
    count: files.length,
    files,
    issues,
  };
}

// Run as CLI script when executed directly
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const result = verifyMigrationsDir();
  console.log(`Checked ${result.count} SQL migrations in ${MIGRATIONS_DIR}`);
  for (const file of result.files) {
    console.log(`  - ${file}`);
  }

  const dbConfigured = Boolean(process.env.SUPABASE_DB_URL);
  console.log(
    `Remote DB URL configured: ${dbConfigured ? 'yes (manual apply ready)' : 'no (Demo Mode safe)'}`
  );

  if (!result.ok) {
    console.error('\nMigration verification failed:');
    for (const issue of result.issues) {
      console.error(`  ✗ ${issue}`);
    }
    process.exit(1);
  }
  console.log('MIGRATIONS_OK');
}
