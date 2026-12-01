const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');
const env = require('./config/env');

const app = express();

// Trust proxy for Render / Cloud deployments (for correct client IP extraction in audit logs)
app.set('trust proxy', 1);

// Ensure uploads/ directory exists on server startup
const uploadsDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// 1. Dynamic Cross-Origin Resource Sharing (CORS) - MUST run before Helmet, RateLimit, and all routes
const isOriginAllowed = (origin) => {
  // Allow requests with no origin (like mobile apps, curl, server-to-server, Postman)
  if (!origin) return true;

  const cleanOrigin = origin.trim().replace(/\/+$/, '');

  const explicitOrigins = [
    process.env.CLIENT_ORIGIN,
    env.CLIENT_ORIGIN,
    'https://secur-evidence-vault.vercel.app',
    'http://localhost:5173',
    'http://localhost:3000',
  ]
    .filter(Boolean)
    .map((o) => o.trim().replace(/\/+$/, ''));

  if (explicitOrigins.includes(cleanOrigin)) {
    return true;
  }

  // Allow any *.vercel.app domain (production & preview deployments) and localhost ports
  const vercelSubdomainRegex = /^https:\/\/([a-zA-Z0-9-]+\.)*vercel\.app$/i;
  const localhostRegex = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;
  if (vercelSubdomainRegex.test(cleanOrigin) || localhostRegex.test(cleanOrigin)) {
    return true;
  }

  return false;
};

const corsOptions = {
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin', 'Range'],
  exposedHeaders: ['Content-Disposition', 'Content-Range', 'Accept-Ranges'],
  optionsSuccessStatus: 200,
};

// Explicit preflight & CORS header guarantee on every single response (including 4xx/5xx/429)
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      req.headers['access-control-request-headers'] ||
        'Content-Type, Authorization, X-Requested-With, Accept, Origin, Range'
    );
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Range, Accept-Ranges');
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  next();
});

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// Expose helper on app instance for Socket.io and tests
app.isOriginAllowed = isOriginAllowed;

// 2. Security Headers via Helmet
// Allow cross-origin framing from Vercel deployments and cross-origin resource loading
app.use(
  helmet({
    frameguard: false, // Disables X-Frame-Options to allow framing from authorized origins
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        frameAncestors: ["'self'", 'https://secur-evidence-vault.vercel.app', '*.vercel.app'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:', '*'],
        mediaSrc: ["'self'", 'data:', 'blob:', 'https:', '*'],
        connectSrc: ["'self'", 'https://secur-evidence-vault.vercel.app', '*.vercel.app', '*'],
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// Serve /uploads statically with Cross-Origin-Resource-Policy and CORS headers
app.use(
  '/uploads',
  (req, res, next) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
    next();
  },
  express.static(uploadsDir)
);

// 3. Global Rate Limiter (skips health checks and exhibit media streams to avoid thumbnail throttling)
const globalLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: Math.max(env.RATE_LIMIT_MAX_REQUESTS || 100, 2000),
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/health' || req.path.endsWith('/stream'),
  message: {
    success: false,
    error: 'Too many requests from this IP. Please try again after 15 minutes.',
  },
});
app.use('/api', globalLimiter);

// 4. Request Parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// 5. Health Check Endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'UP',
    system: 'Cryptographic Digital Evidence Vault',
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
  });
});

// 6. Application API Routes
const authRoutes = require('./routes/auth.routes');
const evidenceRoutes = require('./routes/evidence.routes');
const auditRoutes = require('./routes/audit.routes');

app.use('/api/auth', authRoutes);
app.use('/api/evidence', evidenceRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/audit-logs', auditRoutes);

// 7. Centralized 404 Handler
app.use((req, res, next) => {
  res.status(404).json({
    success: false,
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// 7. Global Error Handler
app.use((err, req, res, next) => {
  // Avoid leaking internal stack trace in production
  const statusCode = err.status || err.statusCode || 500;
  console.error(`[Unhandled Error] ${req.method} ${req.url}:`, err);

  res.status(statusCode).json({
    success: false,
    error: err.message || 'Internal Server Error',
    ...(env.NODE_ENV === 'development' ? { stack: err.stack } : {}),
  });
});

module.exports = app;

