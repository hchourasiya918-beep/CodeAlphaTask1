// Tests for the business-logic layer (no Express needed).
// Run: npm test   (uses a throwaway database file)
const os = require('os');
const path = require('path');
const fs = require('fs');
const assert = require('assert');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'shop-test-'));
process.env.DB_FILE = path.join(tmp, 'test.db');
process.env.SESSION_SECRET = 'test-secret';

const svc = require('../services');
const auth = require('../auth');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { console.error('FAIL  ' + name + '\n      ' + e.message); process.exitCode = 1; }
}
function throwsStatus(fn, status) {
  try { fn(); } catch (e) { assert.strictEqual(e.status, status, `expected ${status}, got ${e.status} (${e.message})`); return; }
  assert.fail('expected an error');
}

const ship = { name: 'Asha Rao', phone: '9876543210', address: '12 MG Road', city: 'Indore', pincode: '452001' };

test('products are seeded, searchable and filterable', () => {
  const all = svc.listProducts();
  assert.ok(all.length >= 10);
  assert.ok(svc.listProducts({ q: 'earbuds' }).length === 1);
  assert.ok(svc.listProducts({ category: 'Books' }).every((p) => p.category === 'Books'));
  assert.deepStrictEqual(svc.listCategories(), ['Books', 'Electronics', 'Fashion', 'Home']);
  assert.strictEqual(svc.listProducts({ q: "x' OR '1'='1" }).length, 0); // parameterised queries
});

test('product details / 404', () => {
  assert.strictEqual(svc.getProduct(1).name, 'Wireless Earbuds');
  throwsStatus(() => svc.getProduct(99999), 404);
});

let user;
test('register + login', () => {
  user = svc.registerUser({ name: 'Asha Rao', email: 'Asha@Example.com', password: 'correct horse' });
  assert.strictEqual(user.email, 'asha@example.com');
  assert.ok(!('password_hash' in user));
  assert.deepStrictEqual(svc.authenticate({ email: 'asha@example.com', password: 'correct horse' }), user);
  throwsStatus(() => svc.authenticate({ email: 'asha@example.com', password: 'wrong' }), 401);
  throwsStatus(() => svc.authenticate({ email: 'nobody@example.com', password: 'x' }), 401);
});

test('registration validation + duplicate email', () => {
  throwsStatus(() => svc.registerUser({ name: 'A', email: 'a@b.co', password: 'longenough' }), 400);
  throwsStatus(() => svc.registerUser({ name: 'Bob', email: 'not-an-email', password: 'longenough' }), 400);
  throwsStatus(() => svc.registerUser({ name: 'Bob', email: 'bob@b.co', password: 'short' }), 400);
  throwsStatus(() => svc.registerUser({ name: 'Asha 2', email: 'ASHA@example.com', password: 'longenough' }), 409);
});

test('passwords are hashed, session tokens are tamper-proof and expire', () => {
  const h = auth.hashPassword('secret123');
  assert.ok(!h.includes('secret123'));
  assert.ok(auth.verifyPassword('secret123', h));
  assert.ok(!auth.verifyPassword('secret124', h));
  const tok = auth.createSessionToken(7);
  assert.strictEqual(auth._verify(tok).uid, 7);
  const [body, mac] = tok.split('.');
  const forged = Buffer.from(JSON.stringify({ uid: 1, exp: 9999999999 })).toString('base64url') + '.' + mac;
  assert.strictEqual(auth._verify(forged), null);
  assert.strictEqual(auth._verify('garbage'), null);
});

test('order: totals computed server-side, stock decremented, shipping rule', () => {
  const before = svc.getProduct(5).stock; // T-shirt, ₹499
  const o = svc.placeOrder(user.id, [{ id: 5, qty: 2 }], ship); // ₹998 < ₹999 -> shipping applies
  assert.strictEqual(o.subtotal, 99800);
  assert.strictEqual(o.shipping_fee, svc.SHIPPING_FEE);
  assert.strictEqual(o.total, 99800 + svc.SHIPPING_FEE);
  assert.strictEqual(o.items.length, 1);
  assert.strictEqual(svc.getProduct(5).stock, before - 2);

  const o2 = svc.placeOrder(user.id, [{ id: 1, qty: 1 }, { id: 1, qty: 1 }], ship); // duplicates merged
  assert.strictEqual(o2.items.length, 1);
  assert.strictEqual(o2.items[0].quantity, 2);
  assert.strictEqual(o2.shipping_fee, 0);
  assert.strictEqual(o2.total, 249900 * 2);
});

test('order: client cannot set prices; bad input rejected', () => {
  const o = svc.placeOrder(user.id, [{ id: 12, qty: 1, price: 1 }], ship);
  assert.strictEqual(o.items[0].unit_price, 49900);
  throwsStatus(() => svc.placeOrder(user.id, [], ship), 400);
  throwsStatus(() => svc.placeOrder(user.id, [{ id: 1, qty: 0 }], ship), 400);
  throwsStatus(() => svc.placeOrder(user.id, [{ id: 1, qty: -3 }], ship), 400);
  throwsStatus(() => svc.placeOrder(user.id, [{ id: 1, qty: 1.5 }], ship), 400);
  throwsStatus(() => svc.placeOrder(user.id, [{ id: 99999, qty: 1 }], ship), 404);
  throwsStatus(() => svc.placeOrder(user.id, [{ id: 1, qty: 1 }], { ...ship, pincode: '12' }), 400);
});

test('order: insufficient stock rolls back everything', () => {
  const stock4 = svc.getProduct(4).stock;
  const stock2 = svc.getProduct(2).stock;
  const ordersBefore = svc.listOrders(user.id).length;
  throwsStatus(() => svc.placeOrder(user.id, [{ id: 4, qty: 1 }, { id: 2, qty: stock2 + 1 }], ship), 409);
  assert.strictEqual(svc.getProduct(4).stock, stock4); // first line must not have been deducted
  assert.strictEqual(svc.listOrders(user.id).length, ordersBefore);
});

test('orders are private to their owner', () => {
  const other = svc.registerUser({ name: 'Other Person', email: 'other@example.com', password: 'another-pass' });
  const mine = svc.listOrders(user.id);
  assert.ok(mine.length >= 3);
  assert.strictEqual(svc.listOrders(other.id).length, 0);
  throwsStatus(() => svc.getOrder(other.id, mine[0].id), 404);
});

console.log(`\n${passed} passed${process.exitCode ? ', with failures' : ''}`);
fs.rmSync(tmp, { recursive: true, force: true });
