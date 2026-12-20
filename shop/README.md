# MiniShop

Modern demo e-commerce storefront powered by **Express.js**, **SQLite (`node:sqlite`)**, and **vanilla HTML/CSS/JS** with zero native compilation.

## Features

- **Editorial storefront**: Hero banner, trust highlights strip, live debounced search with clear button, category filter pills, in-stock filter, and multi-option sorting (`featured`, `price_asc`, `price_desc`, `name_asc`) synced with the URL.
- **Custom visual assets**: Cohesive self-hosted SVG product illustrations for all catalog items (`public/images/`) plus a custom brand mark and favicon (`public/favicon.svg`).
- **Product details**: Breadcrumb navigation, real-time stock status badges, free-shipping eligibility indicator, quantity stepper, **Add to cart** & **Buy now**, delivery perks, and related products.
- **Shopping cart**: Live server sync, free-shipping progress bar, automatic stock clamping notices, clear-cart action, and sticky order summary.
- **Atomic checkout**: 3-step progress indicator, inline field-level validation, server-side re-pricing, stock check, stock decrement, and order creation inside a single SQLite `BEGIN IMMEDIATE` transaction.
- **User accounts**: Registration, login, and logout using `scrypt` password hashing, signed `HttpOnly` / `SameSite=Lax` cookies, per-IP auth throttling, and password visibility toggle.
- **Order history**: Confirmation banner, order summary metadata, itemized thumbnails with links, status indicators, and one-click **Reorder items**.
- **Hardened headers**: Strict `Content-Security-Policy` (`script-src 'self'; style-src 'self'`), `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy`. All page scripts live under `public/js/` with zero inline JavaScript or inline CSS.

## Run locally

Requires **Node.js 22.13 or newer** (uses built-in `node:sqlite`).

```bash
npm install
npm start
# Open http://localhost:3000
```

The database file `shop.db` is created and seeded with 14 sample products on first start.

```bash
npm test      # runs business-logic tests against a temporary database
```

## Environment variables

| Name             | Purpose                                                             |
|------------------|---------------------------------------------------------------------|
| `PORT`           | Port to listen on (default `3000`)                                  |
| `DB_FILE`        | SQLite file path (default `./shop.db`)                              |
| `SESSION_SECRET` | Cookie-signing secret (default: random, saved in `.session_secret`) |
| `NODE_ENV`       | Set to `production` to mark the session cookie `Secure` (HTTPS)     |

## Project layout

```text
server.js            Express routes, security headers, 404 fallback, graceful shutdown
services.js          Business logic (products, sorting, accounts, transactional orders)
auth.js              scrypt password hashing and HMAC-signed session cookies
db.js                SQLite schema and seed data
public/
  index.html         Storefront catalog with hero, filters, and skeletons
  product.html       Product detail page with related items
  cart.html          Shopping cart with free-shipping progress bar
  checkout.html      Checkout flow with stepper and field-level validation
  orders.html        Order history with thumbnails and reorder action
  login.html         Split-layout login page
  register.html      Split-layout registration page
  404.html           Custom not-found page
  style.css          Unified design system and responsive styles
  app.js             Shared API client, cart store, header/footer shell, icons
  favicon.svg        Brand mark / favicon
  images/            Self-hosted SVG product illustrations + placeholder fallback
  js/                CSP-compliant page modules (home, product, cart, checkout, orders, auth, notfound)
test/
  logic.test.js      Unit tests for services, auth, cookies, filtering, sorting, and orders
```

## API

| Method | Path                | Auth | Description |
|--------|---------------------|------|-------------|
| GET    | `/api/health`       |      | Server health check (`{ status, uptime }`) |
| GET    | `/api/products`     |      | List products (`?q=`, `?category=`, `?sort=`, `?in_stock=1`) |
| GET    | `/api/products/:id` |      | Product details |
| GET    | `/api/categories`   |      | Distinct category names |
| POST   | `/api/register`     |      | Create account and log in |
| POST   | `/api/login`        |      | Log in |
| POST   | `/api/logout`       |      | Log out |
| GET    | `/api/me`           |      | Current user or `null` |
| POST   | `/api/orders`       | yes  | Place order `{ items: [{ id, qty }], shipping: { ... } }` |
| GET    | `/api/orders`       | yes  | List authenticated user's orders |
| GET    | `/api/orders/:id`   | yes  | Get one order belonging to the authenticated user |

## Notes for production

- No real payment is taken; orders are saved as `"confirmed"` (Pay on Delivery demo).
- Integrate a payment gateway (e.g., Razorpay or Stripe) before accepting real payments.
- Serve over HTTPS and set `NODE_ENV=production`.
- The in-memory auth throttle is per-process; replace with a shared store (e.g., Redis) for multi-instance deployments.
