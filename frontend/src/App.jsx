import Logo from './components/Logo.jsx';
import Admin from './admin/Admin.jsx';
import Account from './pages/Account.jsx';
import Auth from './pages/Auth.jsx';
import Cart from './pages/Cart.jsx';
import Checkout from './pages/Checkout.jsx';
import Shop from './pages/Shop.jsx';
import Track from './pages/Track.jsx';
import { useStore } from './store.jsx';
import { go, money, useRoute } from './utils.js';

export default function App() {
  const route = useRoute();
  const { totals, user, cfg } = useStore();
  const shop = cfg.shop || {};
  const inAdmin = route.startsWith('/admin');

  let page;
  if (inAdmin) page = <Admin route={route} />;
  else if (route === '/cart') page = <Cart />;
  else if (route === '/checkout') page = <Checkout />;
  else if (route === '/login') page = <Auth />;
  else if (route === '/account') page = <Account />;
  else if (route === '/track') page = <Track />;
  else page = <Shop />;

  return (
    <>
      {!inAdmin && (
        <div className="topbar">
          <div className="wrap">
            <span>{shop.hours}</span>
            <span>
              Order by phone: <a href={`tel:${(shop.phone || '').replace(/\s/g, '')}`}>{shop.phone}</a>
            </span>
          </div>
        </div>
      )}
      <header className="site-header">
        <div className="wrap bar">
          <a className="brand" href="#/" aria-label="Hanuman Beverage home">
            <Logo />
            <span>
              Hanuman <b>Beverage</b>
            </span>
          </a>
          <nav aria-label="Main">
            <a href="#/" className={route === '/' ? 'on' : ''}>
              Shop
            </a>
            <a href="#/track" className={route === '/track' ? 'on' : ''}>
              Track order
            </a>
            {user?.role === 'admin' && (
              <a href="#/admin" className={inAdmin ? 'on' : ''}>
                Admin
              </a>
            )}
            <a href={user ? '#/account' : '#/login'} className={route === '/account' || route === '/login' ? 'on' : ''}>
              {!user ? 'Sign in' : user.role === 'admin' ? 'Account' : user.name.split(' ')[0]}
            </a>
            <button className="cart-btn" onClick={() => go('/cart')} aria-label={`Cart, ${totals.count} items`}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 4h2l2.4 11.2a2 2 0 002 1.6h7.7a2 2 0 002-1.5L21 8H6" />
                <circle cx="10" cy="20.5" r="1.2" />
                <circle cx="17" cy="20.5" r="1.2" />
              </svg>
              {totals.count > 0 && <span className="badge-count">{totals.count}</span>}
            </button>
          </nav>
        </div>
      </header>
      <main className={inAdmin ? 'wrap admin-wrap' : 'wrap'}>{page}</main>
      {!inAdmin && (
        <footer className="site-footer">
          <div className="wrap foot-grid">
            <div>
              <b>{shop.name}</b>
              <p>Cold drinks delivered across Phnom Penh. Cash on delivery or bank transfer.</p>
            </div>
            <div>
              <b>Contact</b>
              <p>{shop.address}</p>
              <p><a href={`tel:${(shop.phone || '').replace(/\s/g, '')}`}>{shop.phone}</a></p>
              {shop.email && <p><a href={`mailto:${shop.email}`}>{shop.email}</a></p>}
              {shop.telegram && <p><a href={`https://t.me/${shop.telegram}`} target="_blank" rel="noreferrer">Telegram @{shop.telegram}</a></p>}
            </div>
            <div>
              <b>Delivery</b>
              <p>{shop.hours}</p>
              <p>Free delivery over {money(cfg.free_delivery_over_cents)}</p>
              <p><a href="#/track">Track your order</a></p>
            </div>
          </div>
          <div className="wrap foot-legal">
            <span>© {new Date().getFullYear()} {shop.name}</span>
            <span>Beer is sold to customers aged 18 and over only. Please drink responsibly.</span>
          </div>
        </footer>
      )}
    </>
  );
}
