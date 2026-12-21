import { config } from './config.js';
import { q } from './db.js';

const DEFAULTS = { low_stock_threshold: '10', telegram_enabled: 'true', telegram_token: '', telegram_chat_id: '' };

/** Settings saved in the database, falling back to .env values for Telegram. */
export async function getSettings() {
  const { rows } = await q('SELECT key, value FROM settings');
  const s = { ...DEFAULTS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
  return {
    low_stock_threshold: Number(s.low_stock_threshold) || 10,
    telegram_enabled: s.telegram_enabled === 'true',
    telegram_token: s.telegram_token || config.telegram.token,
    telegram_chat_id: s.telegram_chat_id || config.telegram.chatId,
  };
}

export async function saveSettings(patch) {
  for (const [key, value] of Object.entries(patch)) {
    await q(
      `INSERT INTO settings (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [key, String(value)],
    );
  }
}
