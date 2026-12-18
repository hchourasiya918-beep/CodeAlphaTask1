// SQLite database (Node's built-in node:sqlite, so no native modules to compile).
const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const db = new DatabaseSync(process.env.DB_FILE || path.join(__dirname, 'shop.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

// All money is stored as integer paise (1 rupee = 100 paise) to avoid float errors.
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT    NOT NULL,
    email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT    NOT NULL,
    created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS products (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL,
    category    TEXT    NOT NULL,
    description TEXT    NOT NULL,
    price       INTEGER NOT NULL CHECK (price >= 0),
    stock       INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    emoji       TEXT    NOT NULL DEFAULT '📦'
  );

  CREATE TABLE IF NOT EXISTS orders (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id      INTEGER NOT NULL REFERENCES users(id),
    subtotal     INTEGER NOT NULL,
    shipping_fee INTEGER NOT NULL,
    total        INTEGER NOT NULL,
    status       TEXT    NOT NULL DEFAULT 'confirmed',
    ship_name    TEXT    NOT NULL,
    ship_phone   TEXT    NOT NULL,
    ship_address TEXT    NOT NULL,
    ship_city    TEXT    NOT NULL,
    ship_pincode TEXT    NOT NULL,
    created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id),
    name       TEXT    NOT NULL,   -- snapshot, so old orders survive product edits
    unit_price INTEGER NOT NULL,   -- snapshot
    quantity   INTEGER NOT NULL CHECK (quantity > 0)
  );

  CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
  CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id);
`);

function seed() {
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM products').get();
  if (n > 0) return;
  const rows = [
    ['Wireless Earbuds', 'Electronics', 'Bluetooth 5.3 earbuds with noise reduction and a 24-hour battery case.', 249900, 40, '🎧'],
    ['Smart Watch', 'Electronics', 'Fitness tracking, heart-rate monitor, sleep tracking and 7-day battery life.', 399900, 25, '⌚'],
    ['Portable Speaker', 'Electronics', 'Water-resistant 20W speaker with deep bass and 12 hours of playtime.', 189900, 30, '🔊'],
    ['Mechanical Keyboard', 'Electronics', 'Compact hot-swappable keyboard with tactile switches and RGB backlight.', 349900, 18, '⌨️'],
    ['Cotton T-Shirt', 'Fashion', 'Soft 100% combed cotton crew-neck tee. Pre-shrunk, regular fit.', 49900, 120, '👕'],
    ['Denim Jacket', 'Fashion', 'Classic mid-wash denim jacket with a comfortable relaxed fit.', 189900, 35, '🧥'],
    ['Running Shoes', 'Fashion', 'Lightweight breathable running shoes with cushioned midsole.', 299900, 50, '👟'],
    ['Canvas Backpack', 'Fashion', '22L water-resistant backpack with padded laptop sleeve.', 129900, 60, '🎒'],
    ['Ceramic Coffee Mug Set', 'Home', 'Set of 4 handcrafted 300ml stoneware mugs, dishwasher safe.', 69900, 80, '☕'],
    ['Desk Lamp', 'Home', 'Adjustable LED desk lamp with 3 colour temperatures and USB charging port.', 99900, 45, '💡'],
    ['Scented Candle Trio', 'Home', 'Three hand-poured soy wax candles: lavender, sandalwood and vanilla.', 59900, 70, '🕯️'],
    ['Atomic Habits', 'Books', 'James Clear on building good habits and breaking bad ones, one tiny change at a time.', 49900, 90, '📘'],
    ['The Psychology of Money', 'Books', 'Morgan Housel on how behaviour shapes the way we think about money.', 39900, 75, '📗'],
    ['Deep Work', 'Books', 'Cal Newport on focused success in a distracted world.', 44900, 55, '📕'],
  ];
  const ins = db.prepare(
    'INSERT INTO products (name, category, description, price, stock, emoji) VALUES (?, ?, ?, ?, ?, ?)'
  );
  db.exec('BEGIN');
  try {
    for (const r of rows) ins.run(...r);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
seed();

module.exports = db;
