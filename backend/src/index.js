/**
 * index.js — Express backend for the Automated Data Cleaning Tool.
 * Handles sessions, auth, file uploads, and proxies requests to the Python engine.
 * WebSocket server for real-time cleaning progress updates.
 */
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const http = require('http');
const path = require('path');

const { connectDB } = require('./config/db');
const { initRedis } = require('./config/redis');
const { initWebSocket, broadcast } = require('./services/websocket');
const { errorHandler } = require('./middleware/errorHandler');
const { ensureUploadDir } = require('./utils/uploads');

// Routes
const uploadRoutes = require('./routes/upload');
const sessionRoutes = require('./routes/session');
const cleaningRoutes = require('./routes/cleaning');
const exportRoutes = require('./routes/export');
const pipelineRoutes = require('./routes/pipeline');
const authRoutes = require('./routes/auth');

const app = express();
const server = http.createServer(app);

// ── Middleware ───────────────────────────────────────────────────────
app.use(cors({
  // Allow the configured FRONTEND_URL in production, and allow any
  // localhost origin during development so different Vite ports work.
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const frontendUrl = process.env.FRONTEND_URL;
    if (frontendUrl && origin === frontendUrl) return callback(null, true);
    if (process.env.NODE_ENV !== 'production' && origin.startsWith('http://localhost')) return callback(null, true);
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(morgan('dev'));
// Session middleware is registered after Redis initialization in bootstrap()

// ── Routes registered in bootstrap() ────────────────────────────────


// ── Bootstrap ─────────────────────────────────────────────────────────
async function bootstrap() {
  await connectDB();
  await initRedis();
  // Require session after Redis init so the session module can access
  // a ready Redis client via getRedis().
  const { sessionMiddleware } = require('./config/session');
  // Register session middleware after Redis is ready so the Redis client
  // returned by `getRedis()` is not null when building the store.
  app.use(sessionMiddleware);
  
  // ── Routes (Registered after session middleware) ────────────────────
  app.use('/auth', authRoutes);
  app.use('/api/upload', uploadRoutes);
  app.use('/api/session', sessionRoutes);
  app.use('/api/cleaning', cleaningRoutes);
  app.use('/api/export', exportRoutes);
  app.use('/api/pipeline', pipelineRoutes);

  // ── Internal endpoint for python-engine to broadcast WS events ──────
  app.post('/api/internal/ws-broadcast', (req, res) => {
    const { sessionId, ...payload } = req.body;
    if (sessionId && payload.type) {
      broadcast(sessionId, payload);
    }
    res.status(204).end();
  });

  // ── Root and health checks ──────────────────────────────────────────
  app.get('/', (req, res) => res.json({ status: 'ok', service: 'auto-data-cleaner-backend', version: '1.0.0' }));
  app.get('/health', (req, res) => res.json({ status: 'ok', ts: new Date().toISOString() }));

  // ── Error handler (must be last) ─────────────────────────────────────
  app.use(errorHandler);

  await ensureUploadDir();
  initWebSocket(server);


  const PORT = process.env.PORT || 4000;
  server.listen(PORT, () => {
    console.log(`🚀  Backend running on http://localhost:${PORT}`);
  });
}


bootstrap().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
