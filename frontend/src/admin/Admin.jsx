import { useEffect, useState } from 'react';
import { getToken } from '../api.js';
import { useStore } from '../store.jsx';
import { money } from '../utils.js';
import Dashboard from './Dashboard.jsx';
import Orders from './Orders.jsx';
import Products from './Products.jsx';
import Settings from './Settings.jsx';

const TABS = [
  ['/admin', 'Dashboard'],
  ['/admin/orders', 'Orders'],
  ['/admin/products', 'Products'],
  ['/admin/settings', 'Settings'],
];

export default function Admin({ route }) {
  const { user, ready, toast } = useStore();
  const [version, setVersion] = useState(0); // bumped on every live event so tabs refetch
  const [live, setLive] = useState(false);
  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    if (!isAdmin) return undefined;
    let ws;
    let timer;
    let closed = false;
    let delay = 1000;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      ws = new WebSocket(`${proto}://${window.location.host}/ws?token=${encodeURIComponent(getToken())}`);
      ws.onopen = () => {
        setLive(true);
        delay = 1000;
      };
      ws.onmessage = (e) => {
        let msg;
        try {
          msg = JSON.parse(e.data);
        } catch {
          return;
        }
        if (msg.type === 'order_new') toast(`New order #${msg.data.id} · ${money(msg.data.total_cents)} · ${msg.data.customer_name}`, 'info');
        if (msg.type === 'low_stock') toast(`Low stock: ${msg.data.name} (${msg.data.stock} left)`, 'warn');
        if (msg.type !== 'hello') setVersion((v) => v + 1);
      };
      ws.onclose = () => {
        setLive(false);
        if (!closed) timer = setTimeout(connect, (delay = Math.min(delay * 2, 15000)));
      };
    };
    connect();
    return () => {
      closed = true;
      clearTimeout(timer);
      ws?.close();
    };
  }, [isAdmin, toast]);

  if (!ready) return <div className="muted pad">Loading…</div>;
  if (!isAdmin) {
    return (
      <div className="empty big">
        <h1>Admin area</h1>
        <p>{user ? 'This account is not an administrator.' : 'Please sign in with the admin account.'}</p>
        {!user && <a className="btn" href="#/login">Sign in</a>}
      </div>
    );
  }

  const tab = route === '/admin' || route === '/admin/' ? '/admin' : TABS.find(([p]) => p === route)?.[0] || '/admin';
  return (
    <>
      <div className="admin-bar">
        <nav className="tabs" aria-label="Admin">
          {TABS.map(([path, label]) => (
            <a key={path} href={`#${path}`} className={tab === path ? 'on' : ''}>
              {label}
            </a>
          ))}
        </nav>
        <span className={`live ${live ? 'on' : ''}`} title="Live order updates">
          <i /> {live ? 'Live' : 'Reconnecting…'}
        </span>
      </div>
      {tab === '/admin' && <Dashboard version={version} />}
      {tab === '/admin/orders' && <Orders version={version} />}
      {tab === '/admin/products' && <Products version={version} />}
      {tab === '/admin/settings' && <Settings />}
    </>
  );
}
