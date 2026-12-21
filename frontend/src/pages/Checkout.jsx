import { useState } from 'react';
import { api } from '../api.js';
import { useStore } from '../store.jsx';
import { money } from '../utils.js';

export default function Checkout() {
  const { cart, totals, user, clear, toast } = useStore();
  const [form, setForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    address: '',
    note: '',
    payment: 'cash',
    birth: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  if (done) {
    return (
      <div className="empty big success">
        <div className="check" aria-hidden="true">✓</div>
        <h1>Thank you, order #{done.id} is placed</h1>
        <p>
          Total {money(done.total_cents)} ({done.payment === 'cash' ? 'pay cash on delivery' : 'pay by bank transfer'}). We will call{' '}
          <b>{done.phone}</b> to confirm.
        </p>
        <p className="muted">
          Keep your order number and phone to <a href="#/track">track the order</a>.
        </p>
        <a className="btn" href="#/">Keep shopping</a>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="empty big">
        <h1>Nothing to check out</h1>
        <a className="btn" href="#/">Browse drinks</a>
      </div>
    );
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const order = await api.post('/orders', {
        customer: { name: form.name, phone: form.phone, address: form.address, note: form.note },
        payment: form.payment,
        birth_date: form.birth || undefined,
        items: cart.map((x) => ({ product_id: x.id, qty: x.qty })),
      });
      clear();
      setDone(order);
      toast(`Order #${order.id} placed`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="two-col">
      <form className="card form" onSubmit={submit}>
        <h1>Delivery details</h1>
        {!user && (
          <p className="muted">
            Checking out as a guest. <a href="#/login">Sign in</a> to keep your order history.
          </p>
        )}
        <label>
          Full name
          <input value={form.name} onChange={set('name')} required minLength={2} maxLength={80} autoComplete="name" />
        </label>
        <label>
          Phone number
          <input value={form.phone} onChange={set('phone')} required inputMode="tel" placeholder="012 345 678" autoComplete="tel" />
        </label>
        <label>
          Delivery address
          <textarea value={form.address} onChange={set('address')} required minLength={5} maxLength={300} rows={3} placeholder="Street, house number, district" />
        </label>
        <label>
          Note for the driver (optional)
          <input value={form.note} onChange={set('note')} maxLength={300} />
        </label>
        {(cart.some((x) => x.alcohol) || error.includes('birth date')) && (
          <label>
            Birth date (your cart has beer, and we check ID at delivery)
            <input type="date" value={form.birth} onChange={set('birth')} required />
          </label>
        )}
        <fieldset>
          <legend>Payment</legend>
          <label className="radio"><input type="radio" name="pay" checked={form.payment === 'cash'} onChange={() => setForm((f) => ({ ...f, payment: 'cash' }))} /> Cash on delivery</label>
          <label className="radio"><input type="radio" name="pay" checked={form.payment === 'transfer'} onChange={() => setForm((f) => ({ ...f, payment: 'transfer' }))} /> Bank transfer (we send details by phone)</label>
        </fieldset>
        {error && <div className="alert bad" role="alert">{error}</div>}
        <button className="btn block" disabled={busy}>{busy ? 'Placing order…' : `Place order · ${money(totals.total)}`}</button>
      </form>

      <aside className="card summary">
        <h2>Your order</h2>
        {cart.map((x) => (
          <div className="sum-row" key={x.id}>
            <span>{x.qty} × {x.name}</span>
            <span>{money(x.price_cents * x.qty)}</span>
          </div>
        ))}
        <hr />
        <div className="sum-row"><span>Delivery</span><span>{totals.delivery === 0 ? 'Free' : money(totals.delivery)}</span></div>
        <div className="sum-row total"><span>Total</span><span>{money(totals.total)}</span></div>
      </aside>
    </div>
  );
}
