import { getHealthStatus, getReadinessStatus } from '../services/healthService.js';

export function healthCheck(_req, res) {
  const health = getHealthStatus();
  res.status(200).json(health);
}

export async function readinessCheck(_req, res, next) {
  try {
    const readiness = await getReadinessStatus();
    res.status(readiness.ready ? 200 : 503).json(readiness);
  } catch (err) {
    next(err);
  }
}
