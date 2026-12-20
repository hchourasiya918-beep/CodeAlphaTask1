// Business logic, kept free of Express so it can be tested on its own.
const db = require('./db');
const { hashPassword, verifyPassword } = require('./auth');

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const FREE_SHIPPING_THRESHOLD = 99900; // paise (₹999)
const SHIPPING_FEE = 4900; // paise (₹49)

function parsePositiveId(raw) {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function slugify(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function withProductImage(p) {
  return p ? { ...p, image: `/images/${slugify(p.name)}.svg` } : p;
}

const SORT_CLAUSES = {
  featured: 'ORDER BY id ASC',
  price_asc: 'ORDER BY price ASC, id ASC',
  price_desc: 'ORDER BY price DESC, id ASC',
  name_asc: 'ORDER BY name COLLATE NOCASE ASC, id ASC',
};

// ---------- Products ----------
function listProducts({ q, category, sort, inStock } = {}) {
  const where = [];
  const args = [];
  if (q && String(q).trim()) {
    where.push("(name LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\')");
    const escaped = String(q).trim().replace(/[\\%_]/g, '\\$&');
    const like = `%${escaped}%`;
    args.push(like, like);
  }
  if (category && String(category).trim()) {
    where.push('category = ?');
    args.push(String(category).trim());
  }
  if (inStock === true || inStock === '1' || inStock === 'true') {
    where.push('stock > 0');
  }
  const orderBy = Object.prototype.hasOwnProperty.call(SORT_CLAUSES, sort) ? SORT_CLAUSES[sort] : SORT_CLAUSES.featured;
  const sql =
    'SELECT * FROM products' + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ' + orderBy;
  return db.prepare(sql).all(...args).map(withProductImage);
}

function listCategories() {
  return db.prepare('SELECT DISTINCT category FROM products ORDER BY category').all().map((r) => r.category);
}

function getProduct(id) {
  const numId = parsePositiveId(id);
  const p = numId ? db.prepare('SELECT * FROM products WHERE id = ?').get(numId) : null;
  if (!p) throw new HttpError(404, 'Product not found');
  return withProductImage(p);
}

// ---------- Users ----------
function publicUser(u) {
  return u ? { id: u.id, name: u.name, email: u.email } : null;
}

function getUser(id) {
  return publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id)));
}

function registerUser({ name, email, password }) {
  name = String(name || '').trim();
  email = String(email || '').trim().toLowerCase();
  password = String(password || '');
  if (name.length < 2 || name.length > 80) throw new HttpError(400, 'Please enter your name (2-80 characters)');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new HttpError(400, 'Please enter a valid email address');
  if (password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
  if (password.length > 200) throw new HttpError(400, 'Password is too long');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
    throw new HttpError(409, 'An account with this email already exists');
  }
  const r = db
    .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
    .run(name, email, hashPassword(password));
  return getUser(Number(r.lastInsertRowid));
}

function authenticate({ email, password }) {
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email || '').trim().toLowerCase());
  // Same error for unknown email and wrong password.
  if (!u || !verifyPassword(String(password || ''), u.password_hash)) {
    throw new HttpError(401, 'Incorrect email or password');
  }
  return publicUser(u);
}

// ---------- Orders ----------
function validateShipping(s) {
  s = s || {};
  const out = {
    name: String(s.name || '').trim(),
    phone: String(s.phone || '').trim(),
    address: String(s.address || '').trim(),
    city: String(s.city || '').trim(),
    pincode: String(s.pincode || '').trim(),
  };
  if (out.name.length < 2) throw new HttpError(400, 'Enter the recipient name');
  if (!/^[0-9+\-\s]{8,15}$/.test(out.phone)) throw new HttpError(400, 'Enter a valid phone number');
  if (out.address.length < 5) throw new HttpError(400, 'Enter the delivery address');
  if (out.city.length < 2) throw new HttpError(400, 'Enter the city');
  if (!/^[0-9]{6}$/.test(out.pincode)) throw new HttpError(400, 'Enter a valid 6-digit PIN code');
  return out;
}

function placeOrder(userId, items, shipping) {
  if (!Array.isArray(items) || items.length === 0) throw new HttpError(400, 'Your cart is empty');
  if (items.length > 50) throw new HttpError(400, 'Too many items in one order');

  // Merge duplicate lines and validate quantities.
  const wanted = new Map();
  for (const it of items) {
    const id = parsePositiveId(it && it.id);
    const qty = Number(it && it.qty);
    if (!id || !Number.isInteger(qty) || qty < 1 || qty > 99) {
      throw new HttpError(400, 'Invalid item in cart');
    }
    const merged = (wanted.get(id) || 0) + qty;
    if (merged > 99) throw new HttpError(400, 'Maximum quantity per item is 99');
    wanted.set(id, merged);
  }
  const ship = validateShipping(shipping);

  // Everything below is one transaction: stock check, stock decrement, order insert.
  db.exec('BEGIN IMMEDIATE');
  try {
    const getP = db.prepare('SELECT * FROM products WHERE id = ?');
    const lines = [];
    let subtotal = 0;
    for (const [id, qty] of wanted) {
      const p = getP.get(id);
      if (!p) throw new HttpError(404, 'A product in your cart no longer exists');
      if (p.stock < qty) {
        throw new HttpError(409, p.stock === 0 ? `${p.name} is out of stock` : `Only ${p.stock} of ${p.name} left in stock`);
      }
      lines.push({ p, qty });
      subtotal += p.price * qty;
    }
    const shippingFee = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
    const total = subtotal + shippingFee;

    const r = db
      .prepare(
        `INSERT INTO orders (user_id, subtotal, shipping_fee, total, status,
                             ship_name, ship_phone, ship_address, ship_city, ship_pincode)
         VALUES (?, ?, ?, ?, 'confirmed', ?, ?, ?, ?, ?)`
      )
      .run(userId, subtotal, shippingFee, total, ship.name, ship.phone, ship.address, ship.city, ship.pincode);
    const orderId = Number(r.lastInsertRowid);

    const insItem = db.prepare(
      'INSERT INTO order_items (order_id, product_id, name, unit_price, quantity) VALUES (?, ?, ?, ?, ?)'
    );
    const decStock = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');
    for (const { p, qty } of lines) {
      insItem.run(orderId, p.id, p.name, p.price, qty);
      decStock.run(qty, p.id);
    }
    db.exec('COMMIT');
    return getOrder(userId, orderId);
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

function getOrder(userId, orderId) {
  const numId = parsePositiveId(orderId);
  const o = numId ? db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(numId, userId) : null;
  if (!o) throw new HttpError(404, 'Order not found');
  o.items = db
    .prepare('SELECT product_id, name, unit_price, quantity FROM order_items WHERE order_id = ? ORDER BY id')
    .all(o.id)
    .map(withProductImage);
  return o;
}

function listOrders(userId) {
  const orders = db.prepare('SELECT id FROM orders WHERE user_id = ? ORDER BY id DESC').all(userId);
  return orders.map((o) => getOrder(userId, o.id));
}

module.exports = {
  HttpError,
  listProducts,
  listCategories,
  getProduct,
  getUser,
  registerUser,
  authenticate,
  placeOrder,
  getOrder,
  listOrders,
  FREE_SHIPPING_THRESHOLD,
  SHIPPING_FEE,
};
