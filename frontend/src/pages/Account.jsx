import { useEffect, useState } from 'react';
import { api } from '../api.js';
import OrderCard from '../components/OrderCard.jsx';
import { useStore } from '../store.jsx';
import { go } from '../utils.js';

export default function Account() {
  const { user, ready, logout } = useStore();
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    api.get('/orders/mine').then(setOrders).catch((e) => setError(e.message));
  }, [user]);

  if (!ready) return <div className="muted pad">Loading…</div>;
  if (!user) {
    return (
      <div className="empty big">
        <h1>Please sign in</h1>
        <a className="btn" href="#/login">Sign in</a>
      </div>
    );
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Hello, {user.name}</h1>
          <p className="muted">{user.email}</p>
        </div>
        <button className="btn ghost" onClick={() => { logout(); go('/'); }}>Sign out</button>
      </div>
      <h2>My orders</h2>
      {error && <div className="alert bad">{error}</div>}
      {orders && orders.length === 0 && <div className="empty">You have no orders yet. <a href="#/">Start shopping</a></div>}
      <div className="orders">{orders?.map((o) => <OrderCard key={o.id} o={o} />)}</div>
    </>
  );
}
