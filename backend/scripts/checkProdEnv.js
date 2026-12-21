import dotenv from 'dotenv';
import { validateProductionEnv } from '../src/config/validateProdEnv.js';

dotenv.config();

const result = validateProductionEnv(process.env);

if (result.warnings.length > 0) {
  console.warn('Warnings:');
  for (const w of result.warnings) {
    console.warn(`  ! ${w}`);
  }
}

if (!result.ok) {
  console.error('Production environment validation failed:');
  for (const err of result.errors) {
    console.error(`  ✗ ${err}`);
  }
  process.exit(1);
}

console.log('PROD_ENV_OK');
