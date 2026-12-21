import Bottle from '../components/Bottle.jsx';
import { useStore } from '../store.jsx';
import { go, money } from '../utils.js';

export default function Cart() {
  const { cart, setQty, totals, cfg } = useStore();

  if (cart.length === 0) {
    return (
      <div className="empty big">
        <h1>Your cart is empty</h1>
        <p>Add a few cold drinks and they will show up here.</p>
        <a className="btn" href="#/">Browse drinks</a>
      </div>
    );
  }

  const toFree = cfg.free_delivery_over_cents - totals.subtotal;
  return (
    <div className="two-col">
      <section>
        <h1>Your cart</h1>
        <div className="card list">
          {cart.map((x) => (
            <div className="line" key={x.id}>
              <div className="mini" style={{ background: `${x.color}1f` }}>
                <Bottle color={x.color} kind={x.kind} size={34} />
              </div>
              <div className="grow">
                <strong>{x.name}</strong>
                <div className="muted">{x.size} · {money(x.price_cents)} each</div>
              </div>
              <div className="stepper">
                <button onClick={() => setQty(x.id, x.qty - 1)} aria-label={`Less ${x.name}`}>−</button>
                <span>{x.qty}</span>
                <button onClick={() => setQty(x.id, x.qty + 1)} aria-label={`More ${x.name}`} disabled={x.qty >= Math.min(99, x.stock)}>+</button>
              </div>
              <div className="line-total">{money(x.price_cents * x.qty)}</div>
              <button className="icon-btn" onClick={() => setQty(x.id, 0)} aria-label={`Remove ${x.name}`}>×</button>
            </div>
          ))}
        </div>
      </section>

      <aside className="card summary">
        <h2>Order summary</h2>
        <div className="sum-row"><span>Subtotal</span><span>{money(totals.subtotal)}</span></div>
        <div className="sum-row"><span>Delivery</span><span>{totals.delivery === 0 ? 'Free' : money(totals.delivery)}</span></div>
        <div className="sum-row total"><span>Total</span><span>{money(totals.total)}</span></div>
        {toFree > 0 && (
          <div className="free-bar">
            <div style={{ width: `${Math.min(100, (totals.subtotal / cfg.free_delivery_over_cents) * 100)}%` }} />
            <span>Add {money(toFree)} more for free delivery</span>
          </div>
        )}
        <button className="btn block" onClick={() => go('/checkout')}>Checkout</button>
      </aside>
    </div>
  );
}
