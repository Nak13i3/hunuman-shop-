import express from 'express';
import { Router } from 'express';
import { adminRequired, authOptional, authRequired, checkPassword, hashPassword, makeLimiter, signToken } from './auth.js';
import { config } from './config.js';
import { q } from './db.js';
import { changeStatus, fetchOrders, placeOrder } from './orders.js';
import { STATUSES } from './pricing.js';
import { getSettings, saveSettings } from './settings.js';
import { formatLowStock, formatNewOrder, sendTelegram } from './telegram.js';
import * as v from './validate.js';
import { broadcast } from './ws.js';

export const router = Router();

const loginFails = makeLimiter({ max: 8, windowMs: 5 * 60 * 1000 });
const orderHits = makeLimiter({ max: 10, windowMs: 10 * 60 * 1000 });
const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, phone: u.phone, role: u.role });

// ---------------------------------------------------------------- public shop

router.get('/health', (_req, res) => res.json({ ok: true }));

router.get('/config', (_req, res) =>
  res.json({
    min_age: config.minAge, shop: config.shop, delivery_fee_cents: config.pricing.deliveryFeeCents,
    free_delivery_over_cents: config.pricing.freeOverCents,
  }),
);

router.get('/categories', async (_req, res) => {
  const { rows } = await q('SELECT id, name FROM categories ORDER BY name');
  res.json(rows);
});

const PRODUCT_COLS = `p.id, p.category_id, c.name AS category, p.name, p.description, p.size,
  p.price_cents, p.stock, p.color, p.kind, p.active, p.alcohol, p.image_v, p.featured`;

router.get('/products', async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 60) : '';
  const category = req.query.category ? Number(req.query.category) : null;
  const { rows } = await q(
    `SELECT ${PRODUCT_COLS} FROM products p LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.active
       AND ($1::int IS NULL OR p.category_id = $1)
       AND ($2 = '' OR p.name ILIKE '%' || $2 || '%' OR p.description ILIKE '%' || $2 || '%')
     ORDER BY p.stock = 0, p.name`,
    [Number.isInteger(category) ? category : null, search],
  );
  res.json(rows);
});

const IMAGE_TYPES = [
  ['image/jpeg', [0xff, 0xd8, 0xff]],
  ['image/png', [0x89, 0x50, 0x4e, 0x47]],
];
function sniffImage(b) {
  for (const [mime, sig] of IMAGE_TYPES) if (sig.every((x, i) => b[i] === x)) return mime;
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

router.get('/products/:id/image', async (req, res) => {
  const { rows } = await q('SELECT mime, data FROM product_images WHERE product_id = $1', [v.id(req.params.id, 'Product')]);
  if (!rows[0]) throw new v.ApiError(404, 'No image');
  res.set({ 'content-type': rows[0].mime, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' });
  res.send(rows[0].data);
});

router.get('/products/:id', async (req, res) => {
  const { rows } = await q(
    `SELECT ${PRODUCT_COLS} FROM products p LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.id = $1 AND p.active`,
    [v.id(req.params.id, 'Product')],
  );
  if (!rows[0]) throw new v.ApiError(404, 'Product not found');
  res.json(rows[0]);
});

// ------------------------------------------------------------------- accounts

router.post('/auth/register', async (req, res) => {
  const b = req.body || {};
  const user = {
    email: v.email(b.email),
    name: v.str(b.name, 'Name', { min: 2, max: 80 }),
    phone: b.phone ? v.phone(b.phone) : '',
  };
  const pass = v.password(b.password);
  const exists = await q('SELECT 1 FROM users WHERE email = $1', [user.email]);
  if (exists.rowCount) throw new v.ApiError(409, 'An account with this email already exists');
  const { rows } = await q(
    `INSERT INTO users (email, name, phone, password_hash) VALUES ($1,$2,$3,$4) RETURNING *`,
    [user.email, user.name, user.phone, await hashPassword(pass)],
  );
  res.status(201).json({ token: signToken(rows[0]), user: publicUser(rows[0]) });
});

router.post('/auth/login', async (req, res) => {
  const key = req.ip;
  if (loginFails.blocked(key)) throw new v.ApiError(429, 'Too many failed attempts. Try again in a few minutes.');
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const pass = typeof req.body?.password === 'string' ? req.body.password : '';
  const { rows } = await q('SELECT * FROM users WHERE email = $1', [email]);
  const user = rows[0];
  if (!user || !(await checkPassword(pass, user.password_hash))) {
    loginFails.hit(key);
    throw new v.ApiError(401, 'Invalid email or password');
  }
  loginFails.clear(key);
  res.json({ token: signToken(user), user: publicUser(user) });
});

router.get('/auth/me', authRequired, async (req, res) => {
  const { rows } = await q('SELECT * FROM users WHERE id = $1', [req.user.id]);
  if (!rows[0]) throw new v.ApiError(401, 'Please sign in');
  res.json(publicUser(rows[0]));
});

// --------------------------------------------------------------------- orders

router.post('/orders', authOptional, async (req, res) => {
  if (orderHits.blocked(req.ip)) throw new v.ApiError(429, 'Too many orders from this connection. Please wait a few minutes.');
  const b = req.body || {};
  const c = b.customer || {};
  const customer = {
    name: v.str(c.name, 'Name', { min: 2, max: 80 }),
    phone: v.phone(c.phone),
    address: v.str(c.address, 'Delivery address', { min: 5, max: 300 }),
    note: v.str(c.note, 'Note', { max: 300, optional: true }),
  };
  const payment = v.oneOf(b.payment || 'cash', 'Payment', ['cash', 'transfer']);

  const { order, items, lowStock } = await placeOrder({
    userId: req.user?.id,
    customer,
    payment,
    items: b.items,
    birthDate: b.birth_date,
  });
  orderHits.hit(req.ip);

  const full = { ...order, items };
  broadcast('order_new', full);
  sendTelegram(formatNewOrder(order, items));
  for (const p of lowStock) {
    broadcast('low_stock', p);
    sendTelegram(formatLowStock(p));
  }
  res.status(201).json(full);
});

// Guests can look up an order with its number + the phone number used.
router.get('/orders/track', async (req, res) => {
  const orderId = v.id(req.query.id, 'Order');
  const digits = v.phoneDigits(req.query.phone);
  const [order] = await fetchOrders({ where: 'o.id = $1', params: [orderId], limit: 1 });
  if (!order || !digits || v.phoneDigits(order.phone) !== digits) throw new v.ApiError(404, 'No order found with that number and phone');
  res.json(order);
});

router.get('/orders/mine', authRequired, async (req, res) => {
  res.json(await fetchOrders({ where: 'o.user_id = $1', params: [req.user.id], limit: 50 }));
});

// ---------------------------------------------------------------------- admin

router.use('/admin', adminRequired);

router.get('/admin/stats', async (req, res) => {
  const days = Math.min(90, Math.max(7, Number(req.query.days) || 14));
  const tz = config.tz;
  const [daily, totals, top, status, categories] = await Promise.all([
    q(
      `WITH d AS (
         SELECT g::date AS day FROM generate_series(
           (now() AT TIME ZONE $1::text)::date - ($2::int - 1), (now() AT TIME ZONE $1::text)::date, interval '1 day') g)
       SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
              COUNT(o.id)::int AS orders,
              COALESCE(SUM(o.total_cents), 0)::int AS revenue_cents
       FROM d LEFT JOIN orders o
         ON (o.created_at AT TIME ZONE $1::text)::date = d.day AND o.status <> 'cancelled'
       GROUP BY d.day ORDER BY d.day`,
      [tz, days],
    ),
    q(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
         COUNT(*) FILTER (WHERE status <> 'cancelled' AND (created_at AT TIME ZONE $1::text)::date = (now() AT TIME ZONE $1::text)::date)::int AS orders_today,
         COALESCE(SUM(total_cents) FILTER (WHERE status <> 'cancelled' AND (created_at AT TIME ZONE $1::text)::date = (now() AT TIME ZONE $1::text)::date), 0)::int AS revenue_today_cents,
         COALESCE(SUM(total_cents) FILTER (WHERE status <> 'cancelled' AND created_at > now() - interval '30 days'), 0)::int AS revenue_30d_cents,
         COUNT(*) FILTER (WHERE status <> 'cancelled' AND created_at > now() - interval '30 days')::int AS orders_30d
       FROM orders`,
      [tz],
    ),
    q(
      `SELECT i.name, SUM(i.qty)::int AS qty, SUM(i.qty * i.unit_price_cents)::int AS revenue_cents
       FROM order_items i JOIN orders o ON o.id = i.order_id
       WHERE o.status <> 'cancelled' AND o.created_at > now() - ($1::int * interval '1 day')
       GROUP BY i.name ORDER BY qty DESC LIMIT 6`,
      [days],
    ),
    q('SELECT status, COUNT(*)::int AS n FROM orders GROUP BY status'),
    q(
      `SELECT COALESCE(c.name, 'Other') AS name, SUM(i.qty * i.unit_price_cents)::int AS revenue_cents
       FROM order_items i JOIN orders o ON o.id = i.order_id
       LEFT JOIN products p ON p.id = i.product_id LEFT JOIN categories c ON c.id = p.category_id
       WHERE o.status <> 'cancelled' AND o.created_at > now() - ($1::int * interval '1 day')
       GROUP BY 1 ORDER BY 2 DESC`,
      [days],
    ),
  ]);
  const { low_stock_threshold } = await getSettings();
  const low = await q('SELECT COUNT(*)::int AS n FROM products WHERE active AND stock <= $1', [low_stock_threshold]);
  res.json({
    days,
    ...totals.rows[0],
    low_stock: low.rows[0].n,
    low_stock_threshold,
    daily: daily.rows,
    top_products: top.rows,
    by_status: Object.fromEntries(STATUSES.map((s) => [s, status.rows.find((r) => r.status === s)?.n || 0])),
    by_category: categories.rows,
  });
});

router.get('/admin/orders', async (req, res) => {
  const status = req.query.status ? v.oneOf(String(req.query.status), 'Status', STATUSES) : null;
  res.json(await fetchOrders({ where: '($1::text IS NULL OR o.status = $1)', params: [status], limit: 200 }));
});

router.patch('/admin/orders/:id/status', async (req, res) => {
  const to = v.oneOf(req.body?.status, 'Status', STATUSES);
  const order = await changeStatus(v.id(req.params.id, 'Order'), to);
  broadcast('order_updated', { id: order.id, status: order.status });
  res.json(order);
});

router.get('/admin/products', async (_req, res) => {
  const { rows } = await q(
    `SELECT ${PRODUCT_COLS} FROM products p LEFT JOIN categories c ON c.id = p.category_id ORDER BY p.id DESC`,
  );
  res.json(rows);
});

function productInput(b, partial = false) {
  const out = {};
  const has = (k) => !partial || b[k] !== undefined;
  if (has('name')) out.name = v.str(b.name, 'Name', { min: 2, max: 80 });
  if (has('description')) out.description = v.str(b.description, 'Description', { max: 500, optional: true });
  if (has('size')) out.size = v.str(b.size, 'Size', { max: 30, optional: true });
  if (has('price_cents')) out.price_cents = v.int(b.price_cents, 'Price', { min: 0, max: 10_000_000 });
  if (has('stock')) out.stock = v.int(b.stock, 'Stock', { min: 0, max: 1_000_000 });
  if (has('color')) out.color = v.color(b.color || '#0b6e4f');
  if (has('kind')) out.kind = v.oneOf(b.kind || 'bottle', 'Kind', ['bottle', 'can', 'carton']);
  if (has('active')) out.active = Boolean(b.active ?? true);
  if (has('featured')) out.featured = Boolean(b.featured);
  if (has('alcohol')) out.alcohol = Boolean(b.alcohol);
  if (has('category_id')) out.category_id = b.category_id ? v.int(b.category_id, 'Category', { min: 1 }) : null;
  return out;
}

router.put('/admin/products/:id/image', express.raw({ type: () => true, limit: '3mb' }), async (req, res) => {
  const id = v.id(req.params.id, 'Product');
  const mime = Buffer.isBuffer(req.body) ? sniffImage(req.body) : null;
  if (!mime) throw new v.ApiError(400, 'Upload a JPG, PNG or WebP image up to 3 MB');
  const exists = await q('SELECT 1 FROM products WHERE id = $1', [id]);
  if (!exists.rowCount) throw new v.ApiError(404, 'Product not found');
  await q(
    `INSERT INTO product_images (product_id, mime, data) VALUES ($1,$2,$3)
     ON CONFLICT (product_id) DO UPDATE SET mime = EXCLUDED.mime, data = EXCLUDED.data`,
    [id, mime, req.body],
  );
  await q('UPDATE products SET image_v = image_v + 1 WHERE id = $1', [id]);
  res.json({ ok: true });
});

router.delete('/admin/products/:id/image', async (req, res) => {
  const id = v.id(req.params.id, 'Product');
  await q('DELETE FROM product_images WHERE product_id = $1', [id]);
  await q('UPDATE products SET image_v = 0 WHERE id = $1', [id]);
  res.json({ ok: true });
});

router.post('/admin/products', async (req, res) => {
  const p = productInput(req.body || {});
  const { rows } = await q(
    `INSERT INTO products (category_id, name, description, size, price_cents, stock, color, kind, active, alcohol, featured)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
    [p.category_id, p.name, p.description, p.size, p.price_cents, p.stock, p.color, p.kind, p.active, p.alcohol ?? false, p.featured ?? false],
  );
  res.status(201).json({ id: rows[0].id });
});

router.put('/admin/products/:id', async (req, res) => {
  const p = productInput(req.body || {}, true);
  const keys = Object.keys(p);
  if (!keys.length) throw v.bad('Nothing to update');
  const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(', ');
  const { rowCount } = await q(`UPDATE products SET ${sets} WHERE id = $1`, [v.id(req.params.id, 'Product'), ...keys.map((k) => p[k])]);
  if (!rowCount) throw new v.ApiError(404, 'Product not found');
  res.json({ ok: true });
});

router.delete('/admin/products/:id', async (req, res) => {
  const { rowCount } = await q('DELETE FROM products WHERE id = $1', [v.id(req.params.id, 'Product')]);
  if (!rowCount) throw new v.ApiError(404, 'Product not found');
  res.json({ ok: true });
});

router.post('/admin/categories', async (req, res) => {
  const name = v.str(req.body?.name, 'Category name', { min: 2, max: 40 });
  const { rows } = await q(
    'INSERT INTO categories (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id, name',
    [name],
  );
  res.status(201).json(rows[0]);
});

router.get('/admin/settings', async (_req, res) => {
  const s = await getSettings();
  res.json({
    low_stock_threshold: s.low_stock_threshold,
    telegram_enabled: s.telegram_enabled,
    telegram_chat_id: s.telegram_chat_id,
    telegram_token_set: Boolean(s.telegram_token),
    telegram_token_hint: s.telegram_token ? `…${s.telegram_token.slice(-4)}` : '',
  });
});

router.put('/admin/settings', async (req, res) => {
  const b = req.body || {};
  const patch = {};
  if (b.low_stock_threshold !== undefined) patch.low_stock_threshold = v.int(b.low_stock_threshold, 'Low-stock threshold', { min: 0, max: 10000 });
  if (b.telegram_enabled !== undefined) patch.telegram_enabled = Boolean(b.telegram_enabled);
  if (b.telegram_chat_id !== undefined) patch.telegram_chat_id = v.str(b.telegram_chat_id, 'Chat ID', { max: 60, optional: true });
  if (b.telegram_token) patch.telegram_token = v.str(b.telegram_token, 'Bot token', { max: 120 });
  await saveSettings(patch);
  res.json({ ok: true });
});

router.post('/admin/settings/test', async (_req, res) => {
  const r = await sendTelegram('✅ Hanuman Beverage shop: Telegram alerts are working.', { force: true });
  res.json(r);
});
