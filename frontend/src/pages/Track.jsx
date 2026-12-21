import { useState } from 'react';
import { api } from '../api.js';
import OrderCard from '../components/OrderCard.jsx';

export default function Track() {
  const [id, setId] = useState('');
  const [phone, setPhone] = useState('');
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setOrder(null);
    try {
      setOrder(await api.get(`/orders/track?id=${encodeURIComponent(id.replace('#', ''))}&phone=${encodeURIComponent(phone)}`));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form className="card form narrow" onSubmit={submit}>
        <h1>Track your order</h1>
        <label>Order number<input value={id} onChange={(e) => setId(e.target.value)} required inputMode="numeric" placeholder="e.g. 128" /></label>
        <label>Phone number used at checkout<input value={phone} onChange={(e) => setPhone(e.target.value)} required inputMode="tel" /></label>
        {error && <div className="alert bad" role="alert">{error}</div>}
        <button className="btn block" disabled={busy}>{busy ? 'Looking…' : 'Find my order'}</button>
      </form>
      {order && (
        <div className="narrow-wrap">
          <OrderCard o={order} />
        </div>
      )}
    </>
  );
}
