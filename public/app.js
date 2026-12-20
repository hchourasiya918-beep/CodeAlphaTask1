// Shared helpers: API client, cart (localStorage), header/nav, toast.
const API = {
  async request(method, url, body) {
    const res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'Request failed');
      err.status = res.status;
      throw err;
    }
    return data;
  },
  get(url) { return this.request('GET', url); },
  post(url, body) { return this.request('POST', url, body || {}); },
};

// Escape text before putting it in innerHTML.
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Prices are integer paise.
function money(paise) {
  return '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// ---------- Cart (kept in the browser; the server re-prices everything at checkout) ----------
const Cart = {
  KEY: 'shop_cart_v1',
  get() {
    try {
      const raw = JSON.parse(localStorage.getItem(this.KEY) || '[]');
      return Array.isArray(raw) ? raw.filter((i) => Number.isInteger(i.id) && Number.isInteger(i.qty) && i.qty > 0) : [];
    } catch { return []; }
  },
  save(items) {
    try { localStorage.setItem(this.KEY, JSON.stringify(items)); } catch {}
    updateCartBadge();
  },
  add(id, qty = 1) {
    const items = this.get();
    const line = items.find((i) => i.id === id);
    if (line) line.qty = Math.min(99, line.qty + qty);
    else items.push({ id, qty: Math.min(99, qty) });
    this.save(items);
  },
  setQty(id, qty) {
    let items = this.get();
    if (qty <= 0) items = items.filter((i) => i.id !== id);
    else items = items.map((i) => (i.id === id ? { ...i, qty: Math.min(99, qty) } : i));
    this.save(items);
  },
  remove(id) { this.save(this.get().filter((i) => i.id !== id)); },
  clear() { this.save([]); },
  count() { return this.get().reduce((n, i) => n + i.qty, 0); },
};

function updateCartBadge() {
  const el = document.getElementById('cart-count');
  if (el) el.textContent = Cart.count();
}

// ---------- Toast ----------
let toastTimer;
function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
}

// ---------- Header / session ----------
let currentUser = null;

async function initPage() {
  const header = document.getElementById('site-header');
  try {
    currentUser = (await API.get('/api/me')).user;
  } catch { currentUser = null; }

  header.innerHTML = `
    <div class="container">
      <a class="logo" href="/">🛍️ MiniShop</a>
      <nav class="main">
        <a href="/">Shop</a>
        ${currentUser
          ? `<a href="/orders.html">My orders</a>
             <span class="muted">Hi, ${esc(currentUser.name.split(' ')[0])}</span>
             <button class="linklike" id="logout-btn">Log out</button>`
          : `<a href="/login.html">Log in</a><a href="/register.html">Sign up</a>`}
        <a href="/cart.html">Cart<span class="badge" id="cart-count">0</span></a>
      </nav>
    </div>`;
  updateCartBadge();

  const out = document.getElementById('logout-btn');
  if (out) out.addEventListener('click', async () => {
    await API.post('/api/logout');
    location.href = '/';
  });
  return currentUser;
}

// Only allow same-site relative redirects after login.
function safeNext(raw) {
  return typeof raw === 'string' && /^\/[A-Za-z0-9_\-./?=&]*$/.test(raw) && !raw.startsWith('//') ? raw : '/';
}
