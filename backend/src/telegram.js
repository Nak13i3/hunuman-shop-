import { getSettings } from './settings.js';

export const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const money = (cents) => `$${(cents / 100).toFixed(2)}`;

export function formatNewOrder(order, items) {
  const lines = items.map((i) => `• ${i.qty} × ${escapeHtml(i.name)}`).join('\n');
  return [
    `🛒 <b>New order #${order.id}</b> — ${money(order.total_cents)}`,
    `${escapeHtml(order.customer_name)} · ${escapeHtml(order.phone)}`,
    escapeHtml(order.address),
    lines,
    ...(order.check_id ? ['🔞 Check ID at delivery'] : []),
    order.payment === 'cash' ? 'Pay: cash on delivery' : 'Pay: bank transfer',
  ].join('\n');
}

export const formatLowStock = (p) =>
  `⚠️ <b>Low stock</b>: ${escapeHtml(p.name)} has only ${p.stock} left.`;

/**
 * Send a Telegram message. Never throws: alerts must not break an order.
 * Returns { ok, error? } so the admin "Send test" button can show the reason.
 */
export async function sendTelegram(text, { force = false } = {}) {
  try {
    const s = await getSettings();
    if (!force && !s.telegram_enabled) return { ok: false, error: 'disabled' };
    if (!s.telegram_token || !s.telegram_chat_id) return { ok: false, error: 'Telegram is not configured' };
    const res = await fetch(`https://api.telegram.org/bot${s.telegram_token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: s.telegram_chat_id, text, parse_mode: 'HTML' }),
      signal: AbortSignal.timeout(8000),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.ok) return { ok: false, error: body.description || `HTTP ${res.status}` };
    return { ok: true };
  } catch (e) {
    console.error('[telegram]', e.message);
    return { ok: false, error: e.message };
  }
}
