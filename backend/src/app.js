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
import notificationRoutes from './routes/notificationRoutes.js';
import orderHistoryRoutes from './routes/orderHistoryRoutes.js';
import pushRoutes from './routes/pushRoutes.js';
import automationRoutes from './routes/automationRoutes.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

const app = express();

const allowedOrigins = (env.frontendUrl || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

if (env.nodeEnv !== 'production' && !allowedOrigins.includes('http://127.0.0.1:5173')) {
  allowedOrigins.push('http://127.0.0.1:5173');
}

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
  })
);
app.use(express.json());

app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/schedules', scheduleRoutes);
app.use('/api/catalogue', catalogueRoutes);
app.use('/api/preferences', preferencesRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/confirmations', confirmationRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/orders', orderHistoryRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/automation', automationRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
