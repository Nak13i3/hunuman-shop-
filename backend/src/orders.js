import { ageOn } from './age.js';
import { config } from './config.js';
import { q, tx } from './db.js';
import { canTransition, normalizeItems, priceOrder } from './pricing.js';
import { getSettings } from './settings.js';
import { ApiError, bad } from './validate.js';

/**
 * Place an order in ONE transaction:
 * lock the products, check stock, read the real prices from the database,
 * decrement stock and insert the order. Two customers can never buy the last bottle.
 */
export async function placeOrder({ userId, customer, payment, items, birthDate }) {
  const wanted = normalizeItems(items);
  const { low_stock_threshold: threshold } = await getSettings();

  return tx(async (c) => {
    const ids = wanted.map((w) => w.product_id).sort((a, b) => a - b);
    const { rows: prods } = await c.query(
      `SELECT id, name, price_cents, stock, active, alcohol FROM products
       WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE`,
      [ids],
    );
    const byId = new Map(prods.map((p) => [p.id, p]));

    const lines = wanted.map((w) => {
      const p = byId.get(w.product_id);
      if (!p || !p.active) throw bad('A product in your cart is no longer available');
      if (p.stock < w.qty) {
        throw new ApiError(409, p.stock === 0 ? `${p.name} is out of stock` : `Only ${p.stock} of ${p.name} left`);
      }
      return { product_id: p.id, name: p.name, unit_price_cents: p.price_cents, qty: w.qty, before: p.stock };
    });

    const checkId = wanted.some((w) => byId.get(w.product_id).alcohol);
    if (checkId) {
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: config.tz }).format(new Date());
      const age = ageOn(birthDate, today);
      const min = Math.max(18, config.minAge);
      if (age === null) throw bad('Enter your birth date to buy beer');
      if (age < min) throw new ApiError(403, `You must be ${min} or older to buy beer`);
    }

    const totals = priceOrder(lines, config.pricing);
    const { rows } = await c.query(
      `INSERT INTO orders (user_id, customer_name, phone, address, note, payment, subtotal_cents, delivery_cents, total_cents, check_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [userId || null, customer.name, customer.phone, customer.address, customer.note, payment,
        totals.subtotal_cents, totals.delivery_cents, totals.total_cents, checkId],
    );
    const order = rows[0];

    const lowStock = [];
    for (const l of lines) {
      await c.query(
        'INSERT INTO order_items (order_id, product_id, name, unit_price_cents, qty) VALUES ($1,$2,$3,$4,$5)',
        [order.id, l.product_id, l.name, l.unit_price_cents, l.qty],
      );
      const after = l.before - l.qty;
      await c.query('UPDATE products SET stock = $2 WHERE id = $1', [l.product_id, after]);
      // Alert only when stock crosses the threshold, not on every sale below it.
      if (after <= threshold && l.before > threshold) lowStock.push({ id: l.product_id, name: l.name, stock: after });
    }

    return {
      order,
      items: lines.map(({ before, ...rest }) => rest),
      lowStock,
    };
  });
}

/** Admin changes an order's status. Cancelling puts the bottles back in stock. */
export async function changeStatus(orderId, to) {
  return tx(async (c) => {
    const { rows } = await c.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [orderId]);
    const order = rows[0];
    if (!order) throw new ApiError(404, 'Order not found');
    if (!canTransition(order.status, to)) {
      throw new ApiError(409, `An order that is ${order.status} cannot become ${to}`);
    }
    if (to === 'cancelled') {
      await c.query(
        `UPDATE products p SET stock = p.stock + i.qty
         FROM order_items i WHERE i.order_id = $1 AND i.product_id = p.id`,
        [orderId],
      );
    }
    const upd = await c.query(
      'UPDATE orders SET status = $2, updated_at = now() WHERE id = $1 RETURNING *',
      [orderId, to],
    );
    return upd.rows[0];
  });
}

/** Orders with their items as a JSON array, newest first. */
export async function fetchOrders({ where = 'TRUE', params = [], limit = 100 } = {}) {
  const { rows } = await q(
    `SELECT o.*,
            COALESCE(json_agg(json_build_object(
              'product_id', i.product_id, 'name', i.name,
              'unit_price_cents', i.unit_price_cents, 'qty', i.qty) ORDER BY i.id)
              FILTER (WHERE i.id IS NOT NULL), '[]') AS items
     FROM orders o LEFT JOIN order_items i ON i.order_id = o.id
     WHERE ${where}
     GROUP BY o.id ORDER BY o.id DESC LIMIT ${Number(limit) || 100}`,
    params,
  );
  return rows;
}
