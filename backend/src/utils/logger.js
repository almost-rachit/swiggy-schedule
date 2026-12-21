import { redactSensitiveKeys } from '../utils/sanitize.js';

function emit(level, event, meta = {}) {
  if (process.env.NODE_ENV === 'test' && level !== 'error') return;
  const payload = JSON.stringify(
    redactSensitiveKeys({
      level,
      event,
      timestamp: new Date().toISOString(),
      ...meta,
    })
  );
  if (level === 'error') {
    console.error(payload);
  } else if (level === 'warn') {
    console.warn(payload);
  } else {
    console.log(payload);
  }
}

export const logger = {
  info: (event, meta) => emit('info', event, meta),
  warn: (event, meta) => emit('warn', event, meta),
  error: (event, meta) => emit('error', event, meta),
};
