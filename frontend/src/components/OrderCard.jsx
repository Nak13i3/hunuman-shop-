import { STATUS, dateTime, money } from '../utils.js';

/** Read-only order summary used by "My account" and "Track order". */
export default function OrderCard({ o }) {
  const st = STATUS[o.status];
  return (
    <article className="card order">
      <header>
        <strong>Order #{o.id}</strong>
        <span className={`pill ${st.cls}`}>{st.label}</span>
        <span className="muted push">{dateTime(o.created_at)}</span>
      </header>
      <ul>
        {o.items.map((i, n) => (
          <li key={n}>
            <span>{i.qty} × {i.name}</span>
            <span>{money(i.qty * i.unit_price_cents)}</span>
          </li>
        ))}
        <li className="muted"><span>Delivery</span><span>{o.delivery_cents ? money(o.delivery_cents) : 'Free'}</span></li>
        <li className="total"><span>Total ({o.payment === 'cash' ? 'cash' : 'transfer'})</span><span>{money(o.total_cents)}</span></li>
      </ul>
      <div className="muted">{o.address}</div>
    </article>
  );
}
