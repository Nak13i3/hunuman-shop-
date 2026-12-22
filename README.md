# Hanuman Beverage Shop

An online shop for a drinks brand, with an admin panel. Customers browse drinks, fill a cart, check out (as a guest or with an account) and track their order. The shop owner confirms orders, manages products and stock, and watches sales on a live dashboard. A Telegram message arrives for every new order and every low-stock warning.

> The drinks, prices and customers are demo data for a student project. The bottles are drawn in code; there are no real brand assets.

**Stack:** React 18 + Vite + Recharts · Node 22 + Express 5 · PostgreSQL 16 · WebSocket (`ws`) · Docker Compose · nginx

## Features

| Area | What it does |
|---|---|
| Shop | Product grid, category filter, search, sold-out and "only N left" labels, product detail |
| Cart | Saved in the browser, quantity stepper limited by stock, delivery fee with a free-delivery progress bar |
| Checkout | Guest or signed-in, cash on delivery or bank transfer, server-side validation |
| Accounts | Register, sign in (JWT), "My orders" history, order tracking by order number + phone |
| Admin: dashboard | Orders today, pending, 30-day revenue, low stock, revenue chart, best sellers, sales by category |
| Admin: orders | Filter by status, Confirm → Delivered, Cancel (stock goes back on the shelf) |
| Admin: products | Add, edit, delete, hide from the shop, edit stock inline, new categories |
| Live updates | New orders and low-stock warnings appear instantly in the admin panel (WebSocket) |
| Telegram | Message for each new order and when a product's stock drops below the threshold |
| Security | Passwords hashed with bcrypt, JWT login, admin-only routes, login rate limit, prices read from the database (never from the browser), SQL parameters everywhere |

## Make it yours

Set `SHOP_NAME`, `SHOP_PHONE`, `SHOP_EMAIL`, `SHOP_ADDRESS`, `SHOP_HOURS` and `SHOP_TELEGRAM` in `.env`; they appear in the top bar, footer and home page. For a real shop set `SEED_DEMO=false` on the first start, then add your drinks in Admin > Products.

## Age rules

Visitors enter a birth date before the shop opens (`MIN_AGE`, default 18). Products marked **Alcohol (18+)** need a birth date at checkout, the server rejects under-age orders, and admin orders show "check ID at delivery".

## How it works

```
Browser ── HTTP ─────────────▶ nginx (shop-frontend) ── /api ──▶ Express API (shop-backend) ──▶ PostgreSQL
   ▲                                   serves React     /ws  ──▶ WebSocket hub                      (shop-db)
   └──────── live events (admin only) ◀────────────────────────────┘                  └──▶ Telegram Bot API
```

**Placing an order** is one database transaction: lock the product rows → check stock → read the real prices → insert the order and its items → subtract stock. If two customers want the last bottle, one of them gets "out of stock" and stock can never go below zero.

### Database

```
users ──< orders ──< order_items >── products >── categories
                                         settings (key/value)
```

`users(id, email, name, phone, password_hash, role)` · `categories(id, name)` · `products(id, category_id, name, description, size, price_cents, stock, color, kind, active)` · `orders(id, user_id, customer_name, phone, address, note, payment, status, subtotal_cents, delivery_cents, total_cents, created_at)` · `order_items(id, order_id, product_id, name, unit_price_cents, qty)` · `settings(key, value)`

Money is stored as whole cents (`price_cents`) so there are no rounding errors. Order items keep a copy of the product name and price, so history stays correct when a product is edited or deleted.

## Run it with Docker

1. Create your settings file and edit the values:
   ```
   copy .env.example .env        (Windows)
   cp .env.example .env          (Mac / Linux)
   ```
   Set `JWT_SECRET` and `ADMIN_PASSWORD`, and pick free `WEB_PORT` / `DB_PORT` numbers.
2. Start everything:
   ```
   docker compose up -d --build
   ```
3. Open `http://localhost:<WEB_PORT>` (for example http://localhost:8080).

| Who | Sign in with |
|---|---|
| Admin | `ADMIN_EMAIL` / `ADMIN_PASSWORD` from your `.env` (default email `admin@hanuman.local`) |
| Demo customer | `demo@hanuman.local` / `demo1234` (only when `SEED_DEMO=true`) |

Useful commands:
```
docker compose ps                    # are the 3 services healthy?
docker compose logs -f shop-backend  # API log
docker compose restart               # data is kept in the shop_pgdata volume
docker compose down                  # stop (data kept). Add -v ONLY if you want to delete all data.
```

The admin password always follows `.env`: change `ADMIN_PASSWORD`, run `docker compose up -d`, and the new password works.

**Connect Navicat / DBeaver:** host `localhost`, port = your `DB_PORT`, database `hanuman`, user `hanuman`, password = `POSTGRES_PASSWORD` (default `hanuman`).

**Same Docker project as another app?** Service and volume names start with `shop-`, so this stack can sit beside others without clashes. By default it uses its own project name (`hanuman_shop`).

## Telegram alerts

1. In Telegram, talk to **@BotFather**, send `/newbot` and copy the token.
2. Send any message to your new bot, then open `https://api.telegram.org/bot<TOKEN>/getUpdates` and copy the `chat` → `id` number.
3. In the shop, go to **Admin → Settings**, paste both, and press **Save & send test message**.

You can also put the token and chat ID in `.env` instead. The low-stock threshold is set on the same page.

## Run without Docker (development)

```
# terminal 1: PostgreSQL must be running, then
cd backend
npm install
set DATABASE_URL=postgres://user:pass@localhost:5432/hanuman      (use `export` on Mac/Linux)
set JWT_SECRET=dev-secret
set ADMIN_PASSWORD=admin12345
set SEED_DEMO=true
npm run dev

# terminal 2
cd frontend
npm install
npm run dev        # http://localhost:5173, proxies /api and /ws to port 4000
```

## Tests

```
cd backend && npm test
```
Unit tests cover cart validation, pricing and delivery fee, the order status flow, and input validation. The API was also checked end to end against PostgreSQL, including 10 customers racing for 5 items (exactly 5 win, stock never goes negative).

## API (all JSON, prefix `/api`)

| Method & path | Who | Purpose |
|---|---|---|
| `GET /products?search=&category=` · `GET /products/:id` · `GET /categories` | public | Browse the shop |
| `POST /auth/register` · `POST /auth/login` · `GET /auth/me` | public / signed in | Accounts |
| `POST /orders` | guest or customer | Place an order (`items: [{product_id, qty}]`) |
| `GET /orders/track?id=&phone=` · `GET /orders/mine` | guest / customer | Track orders |
| `GET /admin/stats?days=` | admin | Dashboard numbers and chart data |
| `GET /admin/orders?status=` · `PATCH /admin/orders/:id/status` | admin | Manage orders |
| `GET/POST /admin/products` · `PUT/DELETE /admin/products/:id` · `POST /admin/categories` | admin | Manage the catalogue |
| `GET/PUT /admin/settings` · `POST /admin/settings/test` | admin | Low-stock threshold and Telegram |
| `WS /ws?token=<jwt>` | admin | Live events: `order_new`, `order_updated`, `low_stock` |

## Folder layout

```
backend/src   index.js (start) · routes.js (API) · orders.js (checkout transaction) · pricing.js · validate.js
              auth.js (JWT, bcrypt, admin sync) · db.js (schema) · ws.js · telegram.js · settings.js · seed.js
frontend/src  App.jsx · store.jsx (cart + login) · pages/ (Shop, Cart, Checkout, Auth, Account, Track)
              admin/ (Dashboard, Orders, Products, Settings) · components/ · styles.css
docker-compose.yml · .env.example
```

## Troubleshooting

* **`required variable ADMIN_PASSWORD is missing`**: you have no `.env`. Copy `.env.example` to `.env` first.
* **`port is already allocated`**: change `WEB_PORT` or `DB_PORT` in `.env`, then `docker compose up -d`.
* **Docker cannot pull images (`no such host`)**: Docker Desktop → Settings → Docker Engine, add `"dns": ["8.8.8.8", "1.1.1.1"]`, Apply & restart.
* **Admin login fails**: check the email (`ADMIN_EMAIL`) and that you restarted the backend after editing `.env`.
* **No demo data**: demo data is only created on the first start with `SEED_DEMO=true`. To start over, `docker compose down -v` (this deletes this shop's data only if you run it from this project's folder).
