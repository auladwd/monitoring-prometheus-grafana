const express = require('express');
const client = require('prom-client');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(express.json());

// --- Prometheus Registry & Default Metrics ---
const register = new client.Registry();
register.setDefaultLabels({
  app: 'observability-demo-api',
  env: process.env.NODE_ENV || 'production',
});

client.collectDefaultMetrics({ register });

// --- Custom Application Metrics ---
const httpRequestsTotal = new client.Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests received',
  labelNames: ['method', 'route', 'status_code'],
  registers: [register],
});

const httpRequestDurationSeconds = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request latency in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [register],
});

const httpActiveRequests = new client.Gauge({
  name: 'http_active_requests',
  help: 'Number of in-flight HTTP requests',
  registers: [register],
});

const appErrorsTotal = new client.Counter({
  name: 'app_errors_total',
  help: 'Total number of application errors',
  labelNames: ['route', 'type'],
  registers: [register],
});

// --- Structured JSON Logger (for Loki / Promtail) ---
function logEvent(level, message, meta = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    service: 'observability-demo-api',
    message,
    ...meta,
  };
  const output = JSON.stringify(entry);
  if (level === 'error') {
    console.error(output);
  } else {
    console.log(output);
  }
}

// --- Instrumentation Middleware ---
app.use((req, res, next) => {
  if (req.path === '/metrics') {
    return next();
  }

  const start = process.hrtime.bigint();
  httpActiveRequests.inc();

  res.on('finish', () => {
    const durationSeconds = Number(process.hrtime.bigint() - start) / 1e9;
    const route = req.route ? req.route.path : req.path;
    const statusCode = String(res.statusCode);

    httpActiveRequests.dec();
    httpRequestsTotal.inc({ method: req.method, route, status_code: statusCode });
    httpRequestDurationSeconds.observe(
      { method: req.method, route, status_code: statusCode },
      durationSeconds
    );

    logEvent(res.statusCode >= 500 ? 'error' : 'info', 'HTTP request completed', {
      method: req.method,
      route,
      status_code: res.statusCode,
      duration_ms: Number((durationSeconds * 1000).toFixed(2)),
    });
  });

  next();
});

// --- In-Memory Data Store ---
const tasks = [
  { id: 1, title: 'Configure Prometheus scrape targets', status: 'done' },
  { id: 2, title: 'Build Grafana RED method dashboard', status: 'done' },
  { id: 3, title: 'Test Alertmanager firing rules', status: 'pending' },
];

// --- Routes ---
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    uptime_seconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

app.get('/metrics', async (req, res) => {
  try {
    res.set('Content-Type', register.contentType);
    res.end(await register.metrics());
  } catch (err) {
    res.status(500).end(err.message);
  }
});

app.get('/api/tasks', (req, res) => {
  res.json({ count: tasks.length, tasks });
});

app.post('/api/tasks', (req, res) => {
  const { title } = req.body || {};
  if (!title || typeof title !== 'string') {
    appErrorsTotal.inc({ route: '/api/tasks', type: 'validation_error' });
    return res.status(400).json({ error: 'Task title is required' });
  }
  const newTask = { id: tasks.length + 1, title: title.trim(), status: 'pending' };
  tasks.push(newTask);
  res.status(201).json(newTask);
});

// Simulates high latency for testing p95/p99 dashboards & latency alerts
app.get('/api/slow', (req, res) => {
  const delayMs = 1500 + Math.floor(Math.random() * 1000);
  setTimeout(() => {
    res.json({ message: 'Slow response completed', delay_ms: delayMs });
  }, delayMs);
});

// Simulates a 500 error for testing error-rate alerts & Loki error filtering
app.get('/api/error', (req, res) => {
  appErrorsTotal.inc({ route: '/api/error', type: 'simulated_failure' });
  logEvent('error', 'Simulated internal server failure triggered', {
    route: '/api/error',
    error_code: 'ERR_SIMULATED_500',
  });
  res.status(500).json({ error: 'Simulated internal server error' });
});

// Simulates brief CPU work for container CPU metrics
app.get('/api/stress', (req, res) => {
  const end = Date.now() + 500;
  let result = 0;
  while (Date.now() < end) {
    result += Math.sqrt(Math.random());
  }
  res.json({ message: 'CPU stress burst completed', sample: result });
});

// Receives Alertmanager webhook notifications and logs them for Loki
app.post('/webhook/alerts', (req, res) => {
  const { status, alerts = [] } = req.body || {};
  logEvent(status === 'firing' ? 'error' : 'info', 'Alertmanager webhook received', {
    alert_status: status || 'unknown',
    alert_count: alerts.length,
    alerts: alerts.map((a) => ({
      name: a.labels?.alertname,
      severity: a.labels?.severity,
      summary: a.annotations?.summary,
    })),
  });
  res.status(200).json({ received: true });
});

const server = app.listen(PORT, '0.0.0.0', () => {
  logEvent('info', `Observability Demo API listening on port ${PORT}`);
});

function shutdown(signal) {
  logEvent('info', `Received ${signal}, shutting down gracefully`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
