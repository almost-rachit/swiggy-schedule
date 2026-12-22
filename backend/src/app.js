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

const DEFAULT_ALLOWED_ORIGINS = [
  'https://swiggy-schedule-frontend.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

function normalizeOrigin(value) {
  return String(value || '').trim().replace(/\/+$/, '');
}

const allowedOrigins = Array.from(
  new Set(
    [
      ...DEFAULT_ALLOWED_ORIGINS,
      process.env.FRONTEND_URL,
      ...(env.allowedOrigins || []),
      ...String(process.env.ALLOWED_ORIGINS || '').split(','),
    ]
      .map(normalizeOrigin)
      .filter(Boolean)
  )
);

const corsOptions = {
  origin(origin, callback) {
    const clean = normalizeOrigin(origin);
    if (!clean || allowedOrigins.includes(clean)) {
      return callback(null, true);
    }
    const corsErr = new Error(`Origin not allowed by CORS policy: ${origin}`);
    corsErr.statusCode = 403;
    corsErr.code = 'CORS_FORBIDDEN';
    return callback(corsErr);
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
  exposedHeaders: ['X-Request-Id', 'Retry-After', 'X-RateLimit-Remaining'],
  optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));
app.use((req, res, next) => {
  if (req.method === 'OPTIONS') {
    const origin = normalizeOrigin(req.headers.origin);
    if (!origin || allowedOrigins.includes(origin)) {
      if (origin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
      }
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      return res.status(204).end();
    }
  }
  return next();
});
app.use(express.json({ limit: '1mb' }));

// Rate limiters (relaxed under NODE_ENV=test unless explicitly testing via middleware/env)
const authRateLimiter = createRateLimiter({
  name: 'auth',
  windowMs: 60_000,
  maxRequests: Number(process.env.AUTH_RATE_LIMIT_MAX || (env.nodeEnv === 'test' ? 1000 : 60)),
  skip: (req) => req.method === 'OPTIONS',
});
const automationRunLimiter = createRateLimiter({
  name: 'automation-run',
  windowMs: 60_000,
  maxRequests: Number(process.env.AUTOMATION_RATE_LIMIT_MAX || (env.nodeEnv === 'test' ? 1000 : 30)),
  skip: (req) => req.method === 'OPTIONS',
});
const apiRateLimiter = createRateLimiter({
  name: 'api',
  windowMs: 60_000,
  maxRequests: Number(process.env.API_RATE_LIMIT_MAX || (env.nodeEnv === 'test' ? 2000 : 400)),
  skip: (req) => req.method === 'OPTIONS' || req.path.startsWith('/health'),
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
