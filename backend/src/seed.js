import { readFile } from 'node:fs/promises';
import { hashPassword } from './auth.js';
import { config } from './config.js';
import { q, tx } from './db.js';

const CATEGORIES = ['Beer', 'Water & energy'];

// name, category, size, price (cents), stock, colour, kind, description
// name, category index, size, price (cents), stock, colour, shape, description, photo file
const PRODUCTS = [
  ['Hanuman Black', 0, '330 ml', 110, 200, '#1c1c24', 'can', 'Hanuman Black beer in a 330 ml can. 18+ only.', 'black-can'],
  ['Hanuman Black Bottle', 0, '330 ml', 130, 120, '#2a1a10', 'bottle', 'Hanuman Black dark beer in a 330 ml bottle. 18+ only.', 'black-bottle'],
  ['Hanuman Premium Lager', 0, '330 ml', 110, 200, '#1d4fa3', 'can', 'Hanuman Premium Lager in a 330 ml can. 18+ only.', 'premium-can'],
  ['Hanuman Premium Lager Bottle', 0, '330 ml', 120, 150, '#b8791f', 'bottle', 'Hanuman Premium Lager in a 330 ml bottle. 18+ only.', 'premium-bottle'],
  ['Hanuman Zero Sugar', 0, '330 ml', 110, 120, '#d9a441', 'can', 'Hanuman Sugar Free beer in a 330 ml can. 18+ only.', 'zero-sugar'],
  ['Hanuman Mineral Water', 1, '330 ml', 40, 400, '#2f8fd0', 'bottle', 'Natural mineral water in a 330 ml bottle.', 'water'],
  ['King Kong Energy Drink', 1, '250 ml', 90, 150, '#2f9e44', 'can', 'King Kong energy drink in a 250 ml can.', 'king-kong'],
];

const NAMES = ['Sokha Chan', 'Dara Kim', 'Srey Pich', 'Vireak Sao', 'Sreyneang Lim', 'Rithy Heng', 'Bopha Ly', 'Kosal Meas', 'Chenda Ouk', 'Piseth Tep'];
const STREETS = ['St. 271, Toul Kork', 'St. 51, Daun Penh', 'St. 163, 7 Makara', 'Mao Tse Toung Blvd, Boeng Keng Kang', 'St. 598, Sen Sok'];

/** Small deterministic random generator so every demo has the same history. */
function rng(seed) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

export async function seed() {
  const cats = await q('SELECT COUNT(*)::int AS n FROM categories');
  if (cats.rows[0].n === 0) {
    for (const name of CATEGORIES) await q('INSERT INTO categories (name) VALUES ($1)', [name]);
  }
  if (!config.seedDemo) return;
  const prods = await q('SELECT COUNT(*)::int AS n FROM products');
  if (prods.rows[0].n > 0) return;

  console.log('[seed] inserting demo products, a demo customer and 30 days of orders');
  const catIds = (await q('SELECT id FROM categories ORDER BY id')).rows.map((r) => r.id);
  const demoHash = await hashPassword('demo1234');

  await tx(async (c) => {
    const { rows: users } = await c.query(
      `INSERT INTO users (email, name, phone, password_hash) VALUES ('demo@hanuman.local','Demo Customer','012 345 678',$1)
       ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
      [demoHash],
    );
    const demoUser = users[0].id;

    const products = [];
    for (const [name, cat, size, price, stock, color, kind, description, photo] of PRODUCTS) {
      const { rows } = await c.query(
        `INSERT INTO products (category_id, name, description, size, price_cents, stock, color, kind)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id, name, price_cents`,
        [catIds[cat], name, description, size, price, stock, color, kind],
      );
      const img = await readFile(new URL(`../seed-images/${photo}.webp`, import.meta.url));
      await c.query('INSERT INTO product_images (product_id, mime, data) VALUES ($1, $2, $3)', [rows[0].id, 'image/webp', img]);
      await c.query('UPDATE products SET image_v = 1, featured = $2 WHERE id = $1', [rows[0].id, ['black-can', 'black-bottle', 'premium-can', 'premium-bottle'].includes(photo)]);
      products.push(rows[0]);
    }

    await c.query("UPDATE products SET alcohol = TRUE WHERE category_id = (SELECT id FROM categories WHERE name = 'Beer')");

    const rand = rng(42);
    const pick = (list) => list[Math.floor(rand() * list.length)];
    for (let daysAgo = 29; daysAgo >= 0; daysAgo--) {
      const count = 2 + Math.floor(rand() * 4) + (daysAgo < 10 ? 1 : 0);
      for (let n = 0; n < count; n++) {
        const lines = new Map();
        for (let k = 0, kinds = 1 + Math.floor(rand() * 3); k < kinds; k++) {
          const p = pick(products);
          lines.set(p.id, { ...p, qty: 1 + Math.floor(rand() * 6) });
        }
        const subtotal = [...lines.values()].reduce((s, l) => s + l.price_cents * l.qty, 0);
        const delivery = subtotal >= config.pricing.freeOverCents ? 0 : config.pricing.deliveryFeeCents;
        const roll = rand();
        let status = roll < 0.88 ? 'delivered' : roll < 0.95 ? 'cancelled' : 'confirmed';
        if (daysAgo === 0) status = n === 0 ? 'confirmed' : 'pending';
        const name = pick(NAMES);
        const { rows } = await c.query(
          `INSERT INTO orders (user_id, customer_name, phone, address, payment, status, subtotal_cents, delivery_cents, total_cents, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, now() - make_interval(days => $10, hours => $11), now() - make_interval(days => $10, hours => $11))
           RETURNING id`,
          [rand() < 0.2 ? demoUser : null, name, `0${10 + Math.floor(rand() * 89)} ${100 + Math.floor(rand() * 899)} ${100 + Math.floor(rand() * 899)}`,
            pick(STREETS), rand() < 0.7 ? 'cash' : 'transfer', status, subtotal, delivery, subtotal + delivery,
            daysAgo, daysAgo === 0 ? Math.floor(rand() * 3) : Math.floor(rand() * 12)],
        );
        for (const l of lines.values()) {
          await c.query(
            'INSERT INTO order_items (order_id, product_id, name, unit_price_cents, qty) VALUES ($1,$2,$3,$4,$5)',
            [rows[0].id, l.id, l.name, l.price_cents, l.qty],
          );
        }
      }
    }
  });
}
