import { useEffect, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api.js';
import { STATUS, money, timeAgo } from '../utils.js';

const GREEN = '#0b6e4f';
const SAFFRON = '#f4a300';

function Tile({ label, value, hint, tone }) {
  return (
    <div className={`tile ${tone || ''}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      {hint && <small>{hint}</small>}
    </div>
  );
}

export default function Dashboard({ version }) {
  const [days, setDays] = useState(14);
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/admin/stats?days=${days}`).then((s) => { setStats(s); setError(''); }).catch((e) => setError(e.message));
  }, [days, version]);

  useEffect(() => {
    api.get('/admin/orders').then((o) => setRecent(o.slice(0, 6))).catch(() => {});
  }, [version]);

  if (error) return <div className="alert bad">{error}</div>;
  if (!stats) return <div className="muted pad">Loading dashboard…</div>;

  const daily = stats.daily.map((d) => ({ ...d, label: d.day.slice(5), revenue: d.revenue_cents / 100 }));
  const topMax = Math.max(1, ...stats.by_category.map((c) => c.revenue_cents));

  return (
    <>
      <div className="tiles">
        <Tile label="Orders today" value={stats.orders_today} hint={money(stats.revenue_today_cents)} />
        <Tile label="Pending orders" value={stats.pending} tone={stats.pending ? 'warn' : ''} hint={stats.pending ? 'Need confirming' : 'All handled'} />
        <Tile label="Revenue, 30 days" value={money(stats.revenue_30d_cents)} hint={`${stats.orders_30d} orders`} />
        <Tile label="Low stock" value={stats.low_stock} tone={stats.low_stock ? 'bad' : ''} hint={`${stats.low_stock_threshold} or fewer left`} />
      </div>

      <section className="card panel">
        <div className="panel-head">
          <h2>Revenue per day</h2>
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Range">
            <option value={7}>Last 7 days</option>
            <option value={14}>Last 14 days</option>
            <option value={30}>Last 30 days</option>
          </select>
        </div>
        <div className="chart">
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={daily} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
              <defs>
                <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={GREEN} stopOpacity={0.35} />
                  <stop offset="1" stopColor={GREEN} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#e9e0cf" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#6b7a70' }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
              <YAxis tick={{ fontSize: 12, fill: '#6b7a70' }} tickLine={false} axisLine={false} tickFormatter={(v) => `$${v}`} />
              <Tooltip formatter={(v, n) => (n === 'revenue' ? [`$${Number(v).toFixed(2)}`, 'Revenue'] : [v, 'Orders'])} labelFormatter={(l) => `Day ${l}`} />
              <Area type="monotone" dataKey="revenue" stroke={GREEN} strokeWidth={2.5} fill="url(#rev)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="cols">
        <section className="card panel">
          <h2>Best sellers</h2>
          {stats.top_products.length === 0 ? (
            <p className="muted">No sales in this period.</p>
          ) : (
            <div className="chart">
              <ResponsiveContainer width="100%" height={Math.max(160, stats.top_products.length * 40)}>
                <BarChart data={stats.top_products} layout="vertical" margin={{ left: 0, right: 16 }}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 12, fill: '#1f2a24' }} tickLine={false} axisLine={false} />
                  <Tooltip formatter={(v) => [v, 'Units sold']} cursor={{ fill: 'rgba(11,110,79,.06)' }} />
                  <Bar dataKey="qty" fill={SAFFRON} radius={[0, 6, 6, 0]} barSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="card panel">
          <h2>Sales by category</h2>
          {stats.by_category.map((c) => (
            <div className="bar-row" key={c.name}>
              <span>{c.name}</span>
              <div className="meter"><div style={{ width: `${(c.revenue_cents / topMax) * 100}%` }} /></div>
              <b>{money(c.revenue_cents)}</b>
            </div>
          ))}
          <h2 className="mt">Orders by status</h2>
          <div className="pills">
            {Object.entries(stats.by_status).map(([k, n]) => (
              <span key={k} className={`pill ${STATUS[k].cls}`}>{STATUS[k].label}: {n}</span>
            ))}
          </div>
        </section>
      </div>

      <section className="card panel">
        <div className="panel-head">
          <h2>Latest orders</h2>
          <a href="#/admin/orders">View all</a>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>#</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th>When</th></tr></thead>
            <tbody>
              {recent.map((o) => (
                <tr key={o.id}>
                  <td>#{o.id}</td>
                  <td>{o.customer_name}</td>
                  <td>{o.items.reduce((s, i) => s + i.qty, 0)}</td>
                  <td>{money(o.total_cents)}</td>
                  <td><span className={`pill ${STATUS[o.status].cls}`}>{STATUS[o.status].label}</span></td>
                  <td className="muted">{timeAgo(o.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
