import { useEffect, useState } from 'react';
import { api } from '../api.js';
import Bottle from '../components/Bottle.jsx';
import Modal from '../components/Modal.jsx';
import { useStore } from '../store.jsx';
import { money } from '../utils.js';

function ProductCard({ p, onOpen }) {
  const { add, toast } = useStore();
  const out = p.stock === 0;
  const low = !out && p.stock <= 10;
  return (
    <article className={`card product${out ? ' sold-out' : ''}`}>
      <button className="thumb" style={{ background: `${p.color}1f` }} onClick={() => onOpen(p)} aria-label={`View ${p.name}`}>
        <Bottle color={p.color} kind={p.kind} size={92} />
        {p.alcohol && <span className="tag age">18+</span>}
        {out && <span className="tag bad">Sold out</span>}
        {low && <span className="tag warn">Only {p.stock} left</span>}
      </button>
      <div className="p-body">
        <div className="p-cat">{p.category || 'Drinks'} · {p.size}</div>
        <h3>{p.name}</h3>
        <div className="p-row">
          <strong>{money(p.price_cents)}</strong>
          <button
            className="btn small"
            disabled={out}
            onClick={() => {
              add(p, 1);
              toast(`${p.name} added to cart`);
            }}
          >
            {out ? 'Sold out' : 'Add'}
          </button>
        </div>
      </div>
    </article>
  );
}

function ProductModal({ p, onClose }) {
  const { add, toast } = useStore();
  const [qty, setQty] = useState(1);
  const out = p.stock === 0;
  const max = Math.min(99, p.stock);
  return (
    <Modal title={p.name} onClose={onClose}>
      <div className="detail">
        <div className="detail-art" style={{ background: `${p.color}1f` }}>
          <Bottle color={p.color} kind={p.kind} size={150} />
        </div>
        <div>
          <div className="p-cat">{p.category} · {p.size}</div>
          <p>{p.description}</p>
          <div className="price-big">{money(p.price_cents)}</div>
          <p className="muted">{out ? 'Currently sold out.' : p.stock <= 10 ? `Only ${p.stock} left in stock.` : 'In stock, ready to deliver.'}</p>
          {!out && (
            <div className="row">
              <div className="stepper" aria-label="Quantity">
                <button onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Less">−</button>
                <span>{qty}</span>
                <button onClick={() => setQty((q) => Math.min(max, q + 1))} aria-label="More">+</button>
              </div>
              <button
                className="btn"
                onClick={() => {
                  add(p, qty);
                  toast(`${qty} × ${p.name} added to cart`);
                  onClose();
                }}
              >
                Add to cart · {money(p.price_cents * qty)}
              </button>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

export default function Shop() {
  const [cats, setCats] = useState([]);
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);
  const { cfg } = useStore();

  useEffect(() => {
    api.get('/categories').then(setCats).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      const qs = new URLSearchParams();
      if (category) qs.set('category', category);
      if (search.trim()) qs.set('search', search.trim());
      api
        .get(`/products?${qs}`)
        .then((r) => {
          setItems(r);
          setError('');
        })
        .catch((e) => setError(e.message));
    }, 200);
    return () => clearTimeout(t);
  }, [category, search]);

  return (
    <>
      <section className="hero">
        <div>
          <span className="eyebrow">Phnom Penh delivery</span>
          <h1>Cold drinks, delivered to your door.</h1>
          <p>
            Sodas, coconut water, iced tea and more from Hanuman Beverage. Free delivery on orders over{' '}
            {money(cfg.free_delivery_over_cents)}.
          </p>
          <a className="btn light" href="#shop">Shop drinks</a>
        </div>
        <div className="hero-art" aria-hidden="true">
          <Bottle color="#7a1f1f" kind="can" size={92} />
          <Bottle color="#4aa37c" kind="carton" size={116} />
          <Bottle color="#b7a14a" kind="bottle" size={100} />
        </div>
      </section>

      <section id="shop" className="shop-tools">
        <div className="chips" role="tablist" aria-label="Categories">
          <button className={`chip${category === '' ? ' on' : ''}`} onClick={() => setCategory('')}>All</button>
          {cats.map((c) => (
            <button key={c.id} className={`chip${String(c.id) === String(category) ? ' on' : ''}`} onClick={() => setCategory(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
        <input
          className="search"
          type="search"
          placeholder="Search drinks…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search drinks"
        />
      </section>

      {error && <div className="alert bad">{error}</div>}
      {!items && !error && <div className="muted pad">Loading drinks…</div>}
      {items && items.length === 0 && <div className="empty">No drinks match your search.</div>}
      <div className="grid">
        {items?.map((p) => (
          <ProductCard key={p.id} p={p} onOpen={setOpen} />
        ))}
      </div>
      {open && <ProductModal p={open} onClose={() => setOpen(null)} />}
    </>
  );
}
