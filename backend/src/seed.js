import { hashPassword } from './auth.js';
import { config } from './config.js';
import { q, tx } from './db.js';

const CATEGORIES = ['Soft drinks', 'Juices & coconut', 'Tea & coffee', 'Water & energy', 'Beer'];

// name, category, size, price (cents), stock, colour, kind, description
const PRODUCTS = [
  ['Hanuman Cola', 0, '330 ml', 80, 240, '#7a1f1f', 'can', 'Classic cola, crisp and cold. Our everyday bestseller.'],
  ['Lemon Fizz', 0, '330 ml', 80, 180, '#d9b800', 'can', 'Sparkling lemon with a clean, sharp finish.'],
  ['Orange Sparkle', 0, '330 ml', 80, 150, '#f07a00', 'can', 'Bright orange soda made with real citrus flavour.'],
  ['Ginger Zing', 0, '330 ml', 90, 70, '#c28a2c', 'bottle', 'Spicy ginger soda. Great with a squeeze of lime.'],
  ['Fresh Coconut Water', 1, '500 ml', 120, 8, '#4aa37c', 'carton', 'Naturally sweet coconut water, no added sugar.'],
  ['Sugarcane Juice', 1, '350 ml', 100, 60, '#8bc34a', 'bottle', 'Pressed sugarcane with a hint of kaffir lime.'],
  ['Mango Nectar', 1, '1 L', 220, 35, '#f5a300', 'carton', 'Thick, sweet Cambodian mango nectar for the whole family.'],
  ['Lychee Cooler', 1, '330 ml', 95, 0, '#e8788f', 'can', 'Floral lychee drink. Sold out, back soon.'],
  ['Jasmine Iced Tea', 2, '500 ml', 110, 120, '#b7a14a', 'bottle', 'Lightly sweet jasmine green tea, served cold.'],
  ['Palm Sugar Iced Coffee', 2, '250 ml', 140, 5, '#5b3a29', 'can', 'Strong coffee softened with real palm sugar.'],
  ['Pure Mineral Water', 3, '1.5 L', 60, 400, '#2f8fd0', 'bottle', 'Still mineral water for every day.'],
  ['Power Boost Energy', 3, '250 ml', 150, 90, '#1f2937', 'can', 'Energy drink with caffeine and B vitamins.'],
  ['Hanuman Lager', 4, '330 ml', 100, 200, '#e0a526', 'can', 'Crisp pale lager. 18+ only.'],
  ['Hanuman Dark', 4, '330 ml', 130, 90, '#4a2c17', 'bottle', 'Roasted dark beer. 18+ only.'],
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
    for (const [name, cat, size, price, stock, color, kind, description] of PRODUCTS) {
      const { rows } = await c.query(
        `INSERT INTO products (category_id, name, description, size, price_cents, stock, color, kind)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id, name, price_cents`,
        [catIds[cat], name, description, size, price, stock, color, kind],
      );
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
