// Express server: REST API + static frontend.
const express = require('express');
const path = require('path');
const svc = require('./services');
const auth = require('./auth');
const db = require('./db');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '50kb' }));

// Security headers (strict CSP with self-hosted assets and external page scripts).
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
  );
  next();
});

// Attach the logged-in user (if any) to every request.
app.use((req, res, next) => {
  const uid = auth.userIdFromRequest(req);
  req.user = uid ? svc.getUser(uid) : null;
  next();
});

function requireLogin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please log in to continue' });
  next();
}

// Tiny in-memory throttle for login/register (per IP): 10 attempts per 15 minutes.
const THROTTLE_WINDOW_MS = 15 * 60 * 1000;
const attempts = new Map();
function throttle(req, res, next) {
  const key = req.ip;
  const now = Date.now();
  if (attempts.size > 1000) {
    for (const [ip, times] of attempts) {
      if (times.every((t) => now - t >= THROTTLE_WINDOW_MS)) attempts.delete(ip);
    }
  }
  const rec = (attempts.get(key) || []).filter((t) => now - t < THROTTLE_WINDOW_MS);
  if (rec.length >= 10) return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
  rec.push(now);
  attempts.set(key, rec);
  next();
}

// ---------- Health ----------
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', uptime: Math.round(process.uptime()) });
});

// ---------- Products ----------
app.get('/api/products', (req, res) => {
  res.json(
    svc.listProducts({
      q: req.query.q,
      category: req.query.category,
      sort: req.query.sort,
      inStock: req.query.in_stock,
    })
  );
});
app.get('/api/categories', (req, res) => res.json(svc.listCategories()));
app.get('/api/products/:id', (req, res) => res.json(svc.getProduct(req.params.id)));

// ---------- Accounts ----------
app.post('/api/register', throttle, (req, res) => {
  const user = svc.registerUser(req.body || {});
  auth.setSessionCookie(res, user.id);
  res.status(201).json(user);
});
app.post('/api/login', throttle, (req, res) => {
  const user = svc.authenticate(req.body || {});
  auth.setSessionCookie(res, user.id);
  res.json(user);
});
app.post('/api/logout', (req, res) => {
  auth.clearSessionCookie(res);
  res.json({ ok: true });
});
app.get('/api/me', (req, res) => res.json({ user: req.user }));

// ---------- Orders ----------
app.post('/api/orders', requireLogin, (req, res) => {
  const { items, shipping } = req.body || {};
  res.status(201).json(svc.placeOrder(req.user.id, items, shipping));
});
app.get('/api/orders', requireLogin, (req, res) => res.json(svc.listOrders(req.user.id)));
app.get('/api/orders/:id', requireLogin, (req, res) => res.json(svc.getOrder(req.user.id, req.params.id)));

// ---------- Static frontend ----------
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Errors ----------
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
app.use((req, res, next) => {
  if (req.method === 'GET' && req.accepts('html')) {
    return res.status(404).sendFile(path.join(__dirname, 'public', '404.html'));
  }
  next();
});
app.use((err, req, res, next) => {
  if (err instanceof svc.HttpError) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
});

const PORT = process.env.PORT || 3000;
const server = app.listen(PORT, () => console.log(`MiniShop running at http://localhost:${PORT}`));

function shutdown() {
  server.close(() => {
    try { db.close(); } catch {}
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
