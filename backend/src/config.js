const env = process.env;

function must(key) {
  if (!env[key]) throw new Error(`${key} is required (copy .env.example to .env)`);
  return env[key];
}

export const config = {
  port: Number(env.PORT || 4000),
  databaseUrl: env.DATABASE_URL || 'postgres://hanuman:hanuman@localhost:5432/hanuman',
  jwtSecret: must('JWT_SECRET'),
  // The admin account always follows these two values, so .env is the single source of truth.
  adminEmail: (env.ADMIN_EMAIL || 'admin@hanuman.local').toLowerCase(),
  adminPassword: must('ADMIN_PASSWORD'),
  tz: env.SHOP_TZ || 'Asia/Phnom_Penh',
  shop: {
    name: env.SHOP_NAME || 'Hanuman Beverage',
    phone: env.SHOP_PHONE || '012 345 678',
    email: env.SHOP_EMAIL || '',
    address: env.SHOP_ADDRESS || 'Phnom Penh, Cambodia',
    hours: env.SHOP_HOURS || 'Open daily 8:00 - 21:00',
    telegram: env.SHOP_TELEGRAM || '',
  },
  minAge: Number(env.MIN_AGE) || 18,
  seedDemo: env.SEED_DEMO === 'true',
  pricing: {
    deliveryFeeCents: Number(env.DELIVERY_FEE_CENTS ?? 100),
    freeOverCents: Number(env.FREE_DELIVERY_OVER_CENTS ?? 2000),
  },
  telegram: { token: env.TELEGRAM_BOT_TOKEN || '', chatId: env.TELEGRAM_CHAT_ID || '' },
};
