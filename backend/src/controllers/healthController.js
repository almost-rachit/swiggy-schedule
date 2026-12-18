import { getHealthStatus } from '../services/healthService.js';

export function healthCheck(_req, res) {
  const health = getHealthStatus();
  res.status(200).json(health);
}
