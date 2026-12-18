import { useEffect, useState } from 'react';
import { fetchHealthStatus } from '../services/healthService.js';

export function useHealthCheck() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    fetchHealthStatus()
      .then((data) => {
        if (active) {
          setHealth(data);
          setError('');
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Backend unreachable');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return { health, loading, error };
}
