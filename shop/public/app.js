// Shared frontend utilities: API client, cart store, header/footer shell, icons, toast.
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

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function productImgSrc(p) {
  if (p && typeof p.image === 'string' && p.image.startsWith('/images/')) return p.image;
  return '/images/placeholder.svg';
}

// Inline SVG icons (strictly self-hosted, crisp at any DPR).
const Icons = {
  cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>',
  truck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>',
  rotate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
  box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
  arrowRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>',
};

// Prices are integer paise; shipping mirrors the server (server remains the source of truth).
const FREE_SHIPPING_OVER = 99900;
const SHIPPING_FEE = 4900;
function money(paise) {
  return '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function progressWidthClass(subtotal) {
  const pct = Math.min(100, Math.max(0, Math.round((subtotal / FREE_SHIPPING_OVER) * 10) * 10));
  return `w-${pct}`;
}

function stockBadge(stock) {
  if (stock === 0) return '<span class="pill pill-err">Out of stock</span>';
  if (stock <= 10) return `<span class="pill pill-warn">Only ${stock} left</span>`;
  return '<span class="pill pill-ok">In stock</span>';
}

// Reusable product card HTML.
function productCardHtml(p) {
  const out = p.stock === 0;
  const imgBadge = out
    ? '<span class="pill pill-err pill-float">Sold out</span>'
    : p.stock <= 10
      ? `<span class="pill pill-warn pill-float">Only ${p.stock} left</span>`
      : '';
  return `
    <article class="card">
      <a href="/product.html?id=${p.id}" class="card-media" aria-label="View ${esc(p.name)}">
        <img src="${esc(productImgSrc(p))}" alt="${esc(p.name)}" loading="lazy" width="400" height="300">
        ${imgBadge}
      </a>
      <div class="body">
        <span class="cat">${esc(p.category)}</span>
        <a class="name" href="/product.html?id=${p.id}">${esc(p.name)}</a>
        <p class="desc">${esc(p.description)}</p>
        ${p.price >= FREE_SHIPPING_OVER ? '<div class="card-meta"><span class="pill pill-brand">Free shipping</span></div>' : ''}
        <div class="actions">
          <span class="price">${money(p.price)}</span>
          <button class="btn dark small" data-add="${p.id}" data-stock="${p.stock}" data-name="${esc(p.name)}" ${out ? 'disabled' : ''}>
            ${out ? 'Sold out' : 'Add to cart'}
          </button>
        </div>
      </div>
    </article>`;
}

// Fallback handler for broken product images without inline onerror (CSP compliant).
document.addEventListener('error', (e) => {
  const t = e.target;
  if (t && t.tagName === 'IMG' && t.src && !t.dataset.fallbackApplied) {
    t.dataset.fallbackApplied = '1';
    t.src = '/images/placeholder.svg';
  }
}, true);

// ---------- Cart (kept in localStorage; server re-prices and validates at checkout) ----------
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
  add(id, qty = 1, maxStock = 99) {
    const cap = Math.min(99, Math.max(0, Number.isFinite(maxStock) ? maxStock : 99));
    if (cap === 0) return false;
    const items = this.get();
    const line = items.find((i) => i.id === id);
    if (line && line.qty >= cap) return false;
    const nextQty = Math.min(cap, (line ? line.qty : 0) + qty);
    if (line) line.qty = nextQty;
    else items.push({ id, qty: nextQty });
    this.save(items);
    return true;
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
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

// ---------- Shared Header & Footer ----------
let currentUser = null;

function navActive(href) {
  const path = location.pathname;
  if (href === '/') return path === '/' || path === '/index.html' ? ' aria-current="page"' : '';
  return path === href ? ' aria-current="page"' : '';
}

function userInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function renderFooter() {
  const footer = document.getElementById('site-footer');
  if (!footer) return;
  footer.className = 'site';
  footer.innerHTML = `
    <div class="container">
      <div class="footer-grid">
        <div class="footer-brand">
          <a class="logo" href="/">
            <img class="logo-mark" src="/favicon.svg" alt="" width="34" height="34">
            <span>Mini<span class="logo-accent">Shop</span></span>
          </a>
          <p>Curated everyday essentials across electronics, fashion, home living, and books — crafted with simple, reliable checkout.</p>
        </div>
        <div>
          <h3>Shop</h3>
          <ul class="footer-links">
            <li><a href="/">All Products</a></li>
            <li><a href="/?category=Electronics">Electronics</a></li>
            <li><a href="/?category=Fashion">Fashion</a></li>
            <li><a href="/?category=Home">Home</a></li>
            <li><a href="/?category=Books">Books</a></li>
          </ul>
        </div>
        <div>
          <h3>Account</h3>
          <ul class="footer-links">
            <li><a href="/orders.html">My Orders</a></li>
            <li><a href="/cart.html">Shopping Cart</a></li>
            <li><a href="/login.html">Log In</a></li>
            <li><a href="/register.html">Create Account</a></li>
          </ul>
        </div>
        <div>
          <h3>Store Info</h3>
          <ul class="footer-links">
            <li>Free shipping over ${money(FREE_SHIPPING_OVER)}</li>
            <li>Flat ${money(SHIPPING_FEE)} standard shipping</li>
            <li>Pay on Delivery (Demo)</li>
            <li>7-day easy returns</li>
          </ul>
        </div>
      </div>
      <div class="footer-bottom">
        <span>&copy; ${new Date().getFullYear()} MiniShop. Demo storefront — no real payments are processed.</span>
        <span>Built with Express, SQLite &amp; Vanilla JS</span>
      </div>
    </div>`;
}

async function initPage() {
  // Announcement bar
  if (!document.querySelector('.announcement')) {
    const bar = document.createElement('div');
    bar.className = 'announcement';
    bar.innerHTML = `Free shipping on orders over <strong>${money(FREE_SHIPPING_OVER)}</strong> &middot; Pay on Delivery available &middot; Demo store`;
    document.body.prepend(bar);
  }

  const header = document.getElementById('site-header');
  try {
    currentUser = (await API.get('/api/me')).user;
  } catch { currentUser = null; }

  const firstName = currentUser ? currentUser.name.split(' ')[0] : '';
  header.innerHTML = `
    <div class="container header-inner">
      <a class="logo" href="/">
        <img class="logo-mark" src="/favicon.svg" alt="" width="34" height="34">
        <span>Mini<span class="logo-accent">Shop</span></span>
      </a>
      <button class="menu-toggle" id="menu-toggle" type="button" aria-label="Toggle navigation" aria-expanded="false" aria-controls="main-nav">
        ${Icons.menu}
      </button>
      <nav class="main" id="main-nav" aria-label="Primary">
        <a class="nav-link" href="/"${navActive('/')}>Shop</a>
        ${currentUser
          ? `<a class="nav-link" href="/orders.html"${navActive('/orders.html')}>My orders</a>
             <span class="user-chip" title="${esc(currentUser.email)}">
               <span class="user-avatar" aria-hidden="true">${esc(userInitials(currentUser.name))}</span>
               <span>${esc(firstName)}</span>
             </span>
             <button class="linklike" id="logout-btn" type="button">Log out</button>`
          : `<a class="nav-link" href="/login.html"${navActive('/login.html')}>Log in</a>
             <a class="nav-link" href="/register.html"${navActive('/register.html')}>Sign up</a>`}
        <a class="cart-link" href="/cart.html"${navActive('/cart.html')}>
          ${Icons.cart}
          <span>Cart</span>
          <span class="badge" id="cart-count">0</span>
        </a>
      </nav>
    </div>`;

  updateCartBadge();
  renderFooter();

  const toggle = document.getElementById('menu-toggle');
  const nav = document.getElementById('main-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
    });
  }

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
