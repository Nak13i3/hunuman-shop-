import assert from 'node:assert/strict';
import test from 'node:test';
import { canTransition, normalizeItems, priceOrder } from '../src/pricing.js';
import * as v from '../src/validate.js';

const fees = { deliveryFeeCents: 100, freeOverCents: 2000 };

test('normalizeItems merges duplicates and caps quantity', () => {
  const out = normalizeItems([{ product_id: 3, qty: 2 }, { product_id: 3, qty: 5 }, { product_id: 4, qty: 1 }]);
  assert.deepEqual(out, [{ product_id: 3, qty: 7 }, { product_id: 4, qty: 1 }]);
  assert.equal(normalizeItems([{ product_id: 1, qty: 99 }, { product_id: 1, qty: 99 }])[0].qty, 99);
});

test('normalizeItems rejects bad carts', () => {
  assert.throws(() => normalizeItems([]), /empty/);
  assert.throws(() => normalizeItems('x'), /empty/);
  assert.throws(() => normalizeItems([{ product_id: 1, qty: 0 }]), /Quantity/);
  assert.throws(() => normalizeItems([{ product_id: 1, qty: 1.5 }]), /Quantity/);
  assert.throws(() => normalizeItems([{ product_id: -1, qty: 1 }]), /Invalid product/);
  assert.throws(() => normalizeItems([{ qty: 1 }]), /Invalid product/);
});

test('priceOrder adds a delivery fee under the free-delivery threshold', () => {
  assert.deepEqual(priceOrder([{ unit_price_cents: 80, qty: 3 }], fees), { subtotal_cents: 240, delivery_cents: 100, total_cents: 340 });
});

test('priceOrder gives free delivery at or above the threshold', () => {
  assert.equal(priceOrder([{ unit_price_cents: 1000, qty: 2 }], fees).delivery_cents, 0);
  assert.equal(priceOrder([{ unit_price_cents: 1999, qty: 1 }], fees).delivery_cents, 100);
});

test('order status flow', () => {
  assert.ok(canTransition('pending', 'confirmed'));
  assert.ok(canTransition('confirmed', 'delivered'));
  assert.ok(canTransition('pending', 'cancelled'));
  assert.ok(!canTransition('delivered', 'cancelled'));
  assert.ok(!canTransition('cancelled', 'pending'));
  assert.ok(!canTransition('pending', 'delivered'));
});

test('email, phone and password validation', () => {
  assert.equal(v.email(' Dara@Mail.COM '), 'dara@mail.com');
  assert.throws(() => v.email('nope'), /not valid/);
  assert.equal(v.phone('012 345 678'), '012 345 678');
  assert.equal(v.phone('+855 12 345 678'), '+855 12 345 678');
  assert.throws(() => v.phone('abc'), /not valid/);
  assert.throws(() => v.phone('123'), /8-15/);
  assert.throws(() => v.password('short'), /8 characters/);
  assert.equal(v.phoneDigits('+855 (12) 345-678'), '85512345678');
});

test('number, id and colour validation', () => {
  assert.equal(v.int('15', 'Stock'), 15);
  assert.throws(() => v.int(-1, 'Stock'), /whole number/);
  assert.throws(() => v.int(2.5, 'Stock'), /whole number/);
  assert.throws(() => v.int('abc', 'Stock'), /whole number/);
  assert.equal(v.id('7'), 7);
  assert.throws(() => v.id('x'), /not found/);
  assert.equal(v.color('#AABBCC'), '#aabbcc');
  assert.throws(() => v.color('red'), /Color/);
  assert.throws(() => v.oneOf('x', 'Status', ['a', 'b']), /one of/);
});

test('str trims, enforces length and optional', () => {
  assert.equal(v.str('  hi  ', 'Name'), 'hi');
  assert.equal(v.str('', 'Note', { optional: true }), '');
  assert.throws(() => v.str('', 'Name'), /required/);
  assert.throws(() => v.str('a'.repeat(5), 'Name', { max: 3 }), /too long/);
  assert.throws(() => v.str(5, 'Name'), /text/);
});
