import { bad } from './validate.js';

export const STATUSES = ['pending', 'confirmed', 'delivered', 'cancelled'];

// Which status changes the admin may make.
const FLOW = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

export const canTransition = (from, to) => (FLOW[from] || []).includes(to);

/**
 * Validate the cart sent by the browser and merge duplicate products.
 * Prices are NEVER taken from the client - only product ids and quantities.
 */
export function normalizeItems(items) {
  if (!Array.isArray(items) || items.length === 0) throw bad('Your cart is empty');
  if (items.length > 50) throw bad('Too many different products in one order');
  const merged = new Map();
  for (const it of items) {
    const productId = Number(it?.product_id);
    const qty = Number(it?.qty);
    if (!Number.isInteger(productId) || productId < 1) throw bad('Invalid product in cart');
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) throw bad('Quantity must be between 1 and 99');
    merged.set(productId, Math.min(99, (merged.get(productId) || 0) + qty));
  }
  return [...merged].map(([product_id, qty]) => ({ product_id, qty }));
}

/** Subtotal, delivery fee (free above a threshold) and total, all in cents. */
export function priceOrder(lines, { deliveryFeeCents, freeOverCents }) {
  const subtotal = lines.reduce((s, l) => s + l.unit_price_cents * l.qty, 0);
  const delivery = subtotal === 0 || subtotal >= freeOverCents ? 0 : deliveryFeeCents;
  return { subtotal_cents: subtotal, delivery_cents: delivery, total_cents: subtotal + delivery };
}
