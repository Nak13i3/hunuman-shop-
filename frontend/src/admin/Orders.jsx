import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useStore } from '../store.jsx';
import { STATUS, dateTime, money } from '../utils.js';

const NEXT = {
  pending: [['confirmed', 'Confirm', 'btn small']],
  confirmed: [['delivered', 'Mark delivered', 'btn small']],
};
const CAN_CANCEL = ['pending', 'confirmed'];

const cell = (v) => {
  const s = String(v ?? '').replace(/^([=+\-@\t\r])/, "'$1");
  return `"${s.replace(/"/g, '""')}"`;
};

function exportCsv(orders) {
  const head = ['Order', 'Date', 'Status', 'Name', 'Phone', 'Address', 'Items', 'Payment', 'Total USD', 'Check ID'];
  const rows = orders.map((o) => [
    o.id, o.created_at, o.status, o.customer_name, o.phone, o.address,
    o.items.map((i) => `${i.qty} x ${i.name}`).join('; '), o.payment, (o.total_cents / 100).toFixed(2), o.check_id ? 'yes' : 'no',
  ]);
  const csv = [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
  a.download = `orders-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function Orders({ version }) {
  const { toast } = useStore();
  const [orders, setOrders] = useState(null);
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(0);

  const load = () => api.get('/admin/orders').then((o) => { setOrders(o); setError(''); }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [version]);

  async function change(o, status) {
    if (status === 'cancelled' && !window.confirm(`Cancel order #${o.id}? The drinks go back into stock.`)) return;
    setBusy(o.id);
    try {
      await api.patch(`/admin/orders/${o.id}/status`, { status });
      toast(`Order #${o.id} is now ${STATUS[status].label.toLowerCase()}`);
      await load();
    } catch (e) {
      toast(e.message, 'bad');
    } finally {
      setBusy(0);
    }
  }

  if (error) return <div className="alert bad">{error}</div>;
  if (!orders) return <div className="muted pad">Loading orders…</div>;

  const count = (s) => orders.filter((o) => o.status === s).length;
  const shown = filter === 'all' ? orders : orders.filter((o) => o.status === filter);

  return (
    <>
      <div className="chips">
        <button className={`chip${filter === 'all' ? ' on' : ''}`} onClick={() => setFilter('all')}>All ({orders.length})</button>
        {Object.keys(STATUS).map((s) => (
          <button key={s} className={`chip${filter === s ? ' on' : ''}`} onClick={() => setFilter(s)}>
            {STATUS[s].label} ({count(s)})
          </button>
        ))}
        <button className="btn small ghost push" onClick={() => exportCsv(shown)} disabled={shown.length === 0}>Export CSV</button>
      </div>
      {shown.length === 0 && <div className="empty">No orders here.</div>}
      <div className="orders admin-orders">
        {shown.map((o) => (
          <article className="card order" key={o.id}>
            <header>
              <strong>#{o.id}</strong>
              <span className={`pill ${STATUS[o.status].cls}`}>{STATUS[o.status].label}</span>
              <span className="muted push">{dateTime(o.created_at)}</span>
            </header>
            <div className="who">
              <b>{o.customer_name}</b> · <a href={`tel:${o.phone.replace(/\s/g, '')}`}>{o.phone}</a>
              <div className="muted">{o.address}{o.note ? ` — “${o.note}”` : ''}</div>
            </div>
            {o.check_id && <div className="alert warn">18+ order: check ID at delivery</div>}
            <ul>
              {o.items.map((i, n) => (
                <li key={n}><span>{i.qty} × {i.name}</span><span>{money(i.qty * i.unit_price_cents)}</span></li>
              ))}
              <li className="total"><span>Total · {o.payment === 'cash' ? 'cash on delivery' : 'bank transfer'}</span><span>{money(o.total_cents)}</span></li>
            </ul>
            {(NEXT[o.status] || CAN_CANCEL.includes(o.status)) && (
              <div className="actions">
                {(NEXT[o.status] || []).map(([to, label, cls]) => (
                  <button key={to} className={cls} disabled={busy === o.id} onClick={() => change(o, to)}>{label}</button>
                ))}
                {CAN_CANCEL.includes(o.status) && (
                  <button className="btn small ghost danger" disabled={busy === o.id} onClick={() => change(o, 'cancelled')}>Cancel</button>
                )}
              </div>
            )}
          </article>
        ))}
      </div>
    </>
  );
}
