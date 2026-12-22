import { useEffect, useState } from 'react';
import { api, uploadImage } from '../api.js';
import Bottle from '../components/Bottle.jsx';
import Modal from '../components/Modal.jsx';
import { useStore } from '../store.jsx';
import { money, photo } from '../utils.js';

const EMPTY = { name: '', description: '', size: '', price: '', stock: '', color: '#0b6e4f', kind: 'bottle', category_id: '', active: true, alcohol: false, featured: false };

function ProductForm({ product, cats, onSaved, onClose, onNewCategory }) {
  const { toast } = useStore();
  const [f, setF] = useState(
    product
      ? { ...product, price: (product.price_cents / 100).toFixed(2), category_id: product.category_id || '' }
      : { ...EMPTY, category_id: cats[0]?.id || '' },
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError('');
    const dollars = Number(f.price);
    if (!Number.isFinite(dollars) || dollars < 0) return setError('Price must be a number like 1.20');
    setBusy(true);
    const body = {
      name: f.name, description: f.description, size: f.size, color: f.color, kind: f.kind, active: f.active, alcohol: f.alcohol, featured: f.featured,
      price_cents: Math.round(dollars * 100), stock: Number(f.stock), category_id: f.category_id ? Number(f.category_id) : null,
    };
    try {
      let id = product?.id;
      if (product) await api.put(`/admin/products/${id}`, body);
      else id = (await api.post('/admin/products', body)).id;
      if (file) await uploadImage(`/admin/products/${id}/image`, file);
      else if (removePhoto) await api.del(`/admin/products/${id}/image`);
      toast(product ? 'Product updated' : 'Product added');
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={product ? `Edit ${product.name}` : 'Add product'} onClose={onClose} wide>
      <form className="form grid2" onSubmit={submit}>
        <label className="span2">Name<input value={f.name} onChange={set('name')} required minLength={2} maxLength={80} /></label>
        <label>
          Category
          <div className="row tight">
            <select value={f.category_id} onChange={set('category_id')}>
              <option value="">None</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <button type="button" className="btn small ghost" onClick={onNewCategory}>+ New</button>
          </div>
        </label>
        <label>Size<input value={f.size} onChange={set('size')} placeholder="330 ml" maxLength={30} /></label>
        <label>Price (USD)<input value={f.price} onChange={set('price')} required inputMode="decimal" placeholder="1.20" /></label>
        <label>Stock<input type="number" min="0" step="1" value={f.stock} onChange={set('stock')} required /></label>
        <label>
          Shape
          <select value={f.kind} onChange={set('kind')}>
            <option value="bottle">Bottle</option>
            <option value="can">Can</option>
            <option value="carton">Carton</option>
          </select>
        </label>
        <label>
          Colour
          <div className="row tight">
            <input type="color" value={f.color} onChange={set('color')} className="color" />
            <Bottle color={f.color} kind={f.kind} size={28} />
          </div>
        </label>
        <label className="span2">
          Photo (JPG, PNG or WebP, up to 3 MB)
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { setFile(e.target.files[0] || null); setRemovePhoto(false); }} />
          {product?.image_v > 0 && !file && (
            <span className="row tight">
              <img className="photo-mini" src={photo(product)} alt="" />
              <button type="button" className="btn small ghost" onClick={() => setRemovePhoto((r) => !r)}>{removePhoto ? 'Keep photo' : 'Remove photo'}</button>
            </span>
          )}
        </label>
        <label className="span2">Description<textarea value={f.description} onChange={set('description')} rows={3} maxLength={500} /></label>
        <label className="radio span2"><input type="checkbox" checked={f.active} onChange={set('active')} /> Visible in the shop</label>
        <label className="radio span2"><input type="checkbox" checked={f.alcohol} onChange={set('alcohol')} /> Alcohol (18+)</label>
        <label className="radio span2"><input type="checkbox" checked={f.featured} onChange={set('featured')} /> Show on the home page banner (best with a transparent photo)</label>
        {error && <div className="alert bad span2" role="alert">{error}</div>}
        <div className="span2 actions end">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save product'}</button>
        </div>
      </form>
    </Modal>
  );
}

function StockCell({ p, onSaved }) {
  const { toast } = useStore();
  const [v, setV] = useState(String(p.stock));
  useEffect(() => setV(String(p.stock)), [p.stock]);

  async function save() {
    if (v === String(p.stock)) return;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0) {
      toast('Stock must be a whole number', 'bad');
      return setV(String(p.stock));
    }
    try {
      await api.put(`/admin/products/${p.id}`, { stock: n });
      toast(`${p.name}: stock set to ${n}`);
      onSaved();
    } catch (e) {
      toast(e.message, 'bad');
      setV(String(p.stock));
    }
  }
  return (
    <input
      className={`stock-input${p.stock === 0 ? ' bad' : p.stock <= 10 ? ' warn' : ''}`}
      type="number" min="0" value={v}
      onChange={(e) => setV(e.target.value)} onBlur={save}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      aria-label={`Stock for ${p.name}`}
    />
  );
}

export default function Products({ version }) {
  const { toast } = useStore();
  const [items, setItems] = useState(null);
  const [cats, setCats] = useState([]);
  const [editing, setEditing] = useState(null); // product | 'new' | null
  const [q, setQ] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    api.get('/admin/products').then((r) => { setItems(r); setError(''); }).catch((e) => setError(e.message));
    api.get('/categories').then(setCats).catch(() => {});
  };
  useEffect(load, [version]);

  async function remove(p) {
    if (!window.confirm(`Delete "${p.name}"? Past orders keep its name.`)) return;
    try {
      await api.del(`/admin/products/${p.id}`);
      toast('Product deleted');
      load();
    } catch (e) {
      toast(e.message, 'bad');
    }
  }

  async function toggle(p) {
    try {
      await api.put(`/admin/products/${p.id}`, { active: !p.active });
      load();
    } catch (e) {
      toast(e.message, 'bad');
    }
  }

  async function newCategory() {
    const name = window.prompt('New category name');
    if (!name) return;
    try {
      await api.post('/admin/categories', { name });
      load();
    } catch (e) {
      toast(e.message, 'bad');
    }
  }

  if (error) return <div className="alert bad">{error}</div>;
  if (!items) return <div className="muted pad">Loading products…</div>;
  const shown = items.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <div className="toolbar">
        <input className="search" type="search" placeholder="Search products…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search products" />
        <button className="btn" onClick={() => setEditing('new')}>+ Add product</button>
      </div>
      <div className="card table-wrap">
        <table>
          <thead><tr><th></th><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Shop</th><th></th></tr></thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.id} className={p.active ? '' : 'off'}>
                <td><div className="mini" style={{ background: p.image_v ? '#fff' : `${p.color}1f` }}>{p.image_v ? <img className="photo" src={photo(p)} alt="" /> : <Bottle color={p.color} kind={p.kind} size={26} />}</div></td>
                <td><b>{p.name}</b><div className="muted">{p.size}</div></td>
                <td>{p.category || '—'}</td>
                <td>{money(p.price_cents)}</td>
                <td><StockCell p={p} onSaved={load} /></td>
                <td>
                  <button className={`switch${p.active ? ' on' : ''}`} onClick={() => toggle(p)} role="switch" aria-checked={p.active} aria-label={`${p.name} visible in shop`}><i /></button>
                </td>
                <td>
                  <div className="actions end">
                    <button className="btn small ghost" onClick={() => setEditing(p)}>Edit</button>
                    <button className="btn small ghost danger" onClick={() => remove(p)}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <div className="empty">No products found.</div>}
      </div>
      {editing && (
        <ProductForm
          product={editing === 'new' ? null : editing}
          cats={cats}
          onNewCategory={newCategory}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
    </>
  );
}
