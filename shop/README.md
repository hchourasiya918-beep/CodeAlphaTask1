# MiniShop – basic e-commerce site

Frontend: HTML, CSS, vanilla JavaScript. Backend: Express.js (Node). Database: SQLite.

## Features

- Product listing with search and category filter
- Product details page (quantity picker, stock status)
- Shopping cart (kept in the browser, quantities clamped to stock)
- User registration / login / logout (scrypt-hashed passwords, signed HttpOnly session cookie)
- Checkout and order processing: the server re-prices every item, checks stock, decrements stock and
  writes the order in a single database transaction (all or nothing)
- Order history per user
- SQLite tables: `users`, `products`, `orders`, `order_items`

## Run it

Requires Node.js 22.13 or newer (uses the built-in `node:sqlite`, so there is nothing to compile).

```bash
npm install
npm start
# open http://localhost:3000
```

The database file `shop.db` is created and seeded with 14 sample products on first start.

```bash
npm test      # runs the business-logic tests against a temporary database
```

## Environment variables

| Name             | Purpose                                                        |
|------------------|----------------------------------------------------------------|
| `PORT`           | Port to listen on (default 3000)                               |
| `DB_FILE`        | SQLite file path (default `./shop.db`)                         |
| `SESSION_SECRET` | Cookie-signing secret (default: random, saved in `.session_secret`) |
| `NODE_ENV`       | Set to `production` to mark the session cookie `Secure` (needs HTTPS) |

## Project layout

```
server.js        Express routes and middleware
services.js      Business logic (products, accounts, orders)
auth.js          Password hashing and session cookies
db.js            Schema and seed data
public/          Pages: index, product, cart, checkout, orders, login, register
test/            Logic tests
```

## API

| Method | Path                | Auth | Description              |
|--------|---------------------|------|--------------------------|
| GET    | `/api/products`     |      | List (`?q=`, `?category=`) |
| GET    | `/api/products/:id` |      | Product details          |
| GET    | `/api/categories`   |      | Category names           |
| POST   | `/api/register`     |      | Create account and log in |
| POST   | `/api/login`        |      | Log in                   |
| POST   | `/api/logout`       |      | Log out                  |
| GET    | `/api/me`           |      | Current user or `null`   |
| POST   | `/api/orders`       | yes  | Place order `{items:[{id,qty}], shipping:{...}}` |
| GET    | `/api/orders`       | yes  | Your orders              |
| GET    | `/api/orders/:id`   | yes  | One of your orders       |

## Notes for going beyond a demo

- No real payment is taken; orders are saved as "confirmed".
- Add a payment gateway (e.g. Razorpay or Stripe) before taking real orders.
- Serve over HTTPS and set `NODE_ENV=production`.
- The login throttle is in-memory and per process; use a shared store if you run several instances.
