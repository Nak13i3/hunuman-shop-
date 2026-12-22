import { useEffect, useState } from 'react';

export const photo = (p) => (p.image_v ? `/api/products/${p.id}/image?v=${p.image_v}` : '');
export const money = (cents) => `$${((cents || 0) / 100).toFixed(2)}`;

export function dateTime(iso) {
  const d = new Date(iso);
  return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function timeAgo(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export const STATUS = {
  pending: { label: 'Pending', cls: 'warn' },
  confirmed: { label: 'Confirmed', cls: 'info' },
  delivered: { label: 'Delivered', cls: 'ok' },
  cancelled: { label: 'Cancelled', cls: 'bad' },
};

/** "#/admin/orders" -> "/admin/orders". The whole app uses hash routing so nginx needs no extra rules. */
export function useRoute() {
  const read = () => window.location.hash.replace(/^#/, '') || '/';
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onChange = () => {
      setRoute(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export const go = (path) => {
  window.location.hash = path;
};
