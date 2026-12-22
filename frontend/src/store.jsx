import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken } from './api.js';

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

const CART_KEY = 'hb_cart';

function loadCart() {
  try {
    const v = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function StoreProvider({ children }) {
  const [cart, setCart] = useState(loadCart);
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken());
  const [cfg, setCfg] = useState({ delivery_fee_cents: 100, free_delivery_over_cents: 2000, shop: {} });
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      /* ignore */
    }
  }, [cart]);

  useEffect(() => {
    api.get('/config').then(setCfg).catch(() => {});
    if (getToken()) {
      api.get('/auth/me').then(setUser).catch(() => setToken('')).finally(() => setReady(true));
    }
    const onLogout = () => setUser(null);
    window.addEventListener('hb-logout', onLogout);
    return () => window.removeEventListener('hb-logout', onLogout);
  }, []);

  const toast = useCallback((message, kind = 'ok') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t.slice(-3), { id, message, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  const add = useCallback((p, qty = 1) => {
    setCart((c) => {
      const max = Math.min(99, p.stock);
      const i = c.findIndex((x) => x.id === p.id);
      const item = { id: p.id, name: p.name, price_cents: p.price_cents, size: p.size, color: p.color, kind: p.kind, alcohol: p.alcohol, stock: p.stock };
      if (i === -1) return [...c, { ...item, qty: Math.min(qty, max) }];
      const next = [...c];
      next[i] = { ...next[i], ...item, qty: Math.min(next[i].qty + qty, max) };
      return next;
    });
  }, []);

  const setQty = useCallback((id, qty) => {
    setCart((c) =>
      c.flatMap((x) => {
        if (x.id !== id) return [x];
        const q = Math.min(qty, Math.min(99, x.stock));
        return q < 1 ? [] : [{ ...x, qty: q }];
      }),
    );
  }, []);

  const clear = useCallback(() => setCart([]), []);

  const login = useCallback((token, u) => {
    setToken(token);
    setUser(u);
  }, []);

  const logout = useCallback(() => {
    setToken('');
    setUser(null);
  }, []);

  const totals = useMemo(() => {
    const subtotal = cart.reduce((s, x) => s + x.price_cents * x.qty, 0);
    const delivery = subtotal === 0 || subtotal >= cfg.free_delivery_over_cents ? 0 : cfg.delivery_fee_cents;
    return { subtotal, delivery, total: subtotal + delivery, count: cart.reduce((s, x) => s + x.qty, 0) };
  }, [cart, cfg]);

  const value = { cart, add, setQty, clear, totals, cfg, user, ready, login, logout, toast };
  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.message}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
