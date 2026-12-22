import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import healthRoutes from './routes/healthRoutes.js';
import authRoutes from './routes/authRoutes.js';
import scheduleRoutes from './routes/scheduleRoutes.js';
import catalogueRoutes from './routes/catalogueRoutes.js';
import preferencesRoutes from './routes/preferencesRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import confirmationRoutes from './routes/confirmationRoutes.js';
import occurrenceRoutes from './routes/occurrenceRoutes.js';
import budgetRoutes from './routes/budgetRoutes.js';
import groupRoutes from './routes/groupRoutes.js';
import availabilityRoutes from './routes/availabilityRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import orderHistoryRoutes from './routes/orderHistoryRoutes.js';
import pushRoutes from './routes/pushRoutes.js';
import mcpRoutes from './routes/mcpRoutes.js';
import recommendationRoutes from './routes/recommendationRoutes.js';
import automationRoutes from './routes/automationRoutes.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { securityHeadersMiddleware } from './middleware/securityHeaders.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

const app = express();
app.disable('x-powered-by');

app.use(requestIdMiddleware);
app.use(securityHeadersMiddleware);

const allowedOrigins = env.allowedOrigins || [];

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      const corsErr = new Error(`Origin not allowed by CORS policy: ${origin}`);
      corsErr.statusCode = 403;
      corsErr.code = 'CORS_FORBIDDEN';
      return callback(corsErr);
    },
    credentials: true,
    exposedHeaders: ['X-Request-Id', 'Retry-After', 'X-RateLimit-Remaining'],
  })
);
app.use(express.json({ limit: '1mb' }));

// Rate limiters (relaxed under NODE_ENV=test unless explicitly testing via middleware/env)
const authRateLimiter = createRateLimiter({
  name: 'auth',
  windowMs: 60_000,
  maxRequests: Number(process.env.AUTH_RATE_LIMIT_MAX || (env.nodeEnv === 'test' ? 1000 : 30)),
});
const automationRunLimiter = createRateLimiter({
  name: 'automation-run',
  windowMs: 60_000,
  maxRequests: Number(process.env.AUTOMATION_RATE_LIMIT_MAX || (env.nodeEnv === 'test' ? 1000 : 12)),
});
const apiRateLimiter = createRateLimiter({
  name: 'api',
  windowMs: 60_000,
  maxRequests: Number(process.env.API_RATE_LIMIT_MAX || (env.nodeEnv === 'test' ? 2000 : 180)),
  skip: (req) => req.path.startsWith('/health'),
});

app.use('/api', apiRateLimiter);
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRateLimiter, authRoutes);
app.use('/api/schedules', scheduleRoutes);
app.use('/api/catalogue', catalogueRoutes);
app.use('/api/preferences', preferencesRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/confirmations', confirmationRoutes);
app.use('/api/occurrences', occurrenceRoutes);
app.use('/api/budget', budgetRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/availability', availabilityRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/orders', orderHistoryRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/mcp', mcpRoutes);
app.use('/api/recommendations', recommendationRoutes);
app.use('/api/automation/run', automationRunLimiter);
app.use('/api/automation/run-now', automationRunLimiter);
app.use('/api/automation', automationRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
