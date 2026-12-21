import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useStore } from '../store.jsx';

export default function Settings() {
  const { toast } = useStore();
  const [s, setS] = useState(null);
  const [token, setTokenValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const load = () => api.get('/admin/settings').then(setS).catch((e) => toast(e.message, 'bad'));
  useEffect(() => { load(); }, []);

  if (!s) return <div className="muted pad">Loading settings…</div>;

  async function save(e) {
    e?.preventDefault();
    setBusy(true);
    try {
      await api.put('/admin/settings', {
        low_stock_threshold: Number(s.low_stock_threshold),
        telegram_enabled: s.telegram_enabled,
        telegram_chat_id: s.telegram_chat_id,
        ...(token ? { telegram_token: token } : {}),
      });
      setTokenValue('');
      toast('Settings saved');
      await load();
      return true;
    } catch (err) {
      toast(err.message, 'bad');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setTestResult(null);
    if (!(await save())) return;
    const r = await api.post('/admin/settings/test').catch((e) => ({ ok: false, error: e.message }));
    setTestResult(r);
  }

  return (
    <form className="card form narrow-left" onSubmit={save}>
      <h2>Stock alerts</h2>
      <label>
        Low-stock threshold
        <input type="number" min="0" value={s.low_stock_threshold} onChange={(e) => setS({ ...s, low_stock_threshold: e.target.value })} />
        <small className="muted">Products with this many or fewer left are flagged, and Telegram is told when stock drops below it.</small>
      </label>

      <h2>Telegram alerts</h2>
      <p className="muted">Get a message on your phone for every new order and every low-stock warning. Create a bot with @BotFather, then message it once and copy your chat ID.</p>
      <label className="radio"><input type="checkbox" checked={s.telegram_enabled} onChange={(e) => setS({ ...s, telegram_enabled: e.target.checked })} /> Send Telegram alerts</label>
      <label>
        Bot token {s.telegram_token_set && <span className="muted">(saved: {s.telegram_token_hint})</span>}
        <input type="password" value={token} onChange={(e) => setTokenValue(e.target.value)} placeholder={s.telegram_token_set ? 'Leave empty to keep the saved token' : '123456:ABC-DEF…'} autoComplete="off" />
      </label>
      <label>Chat ID<input value={s.telegram_chat_id} onChange={(e) => setS({ ...s, telegram_chat_id: e.target.value })} placeholder="e.g. 123456789" /></label>
      {testResult && (
        <div className={`alert ${testResult.ok ? 'ok' : 'bad'}`} role="status">
          {testResult.ok ? 'Test message sent. Check Telegram.' : `Could not send: ${testResult.error}`}
        </div>
      )}
      <div className="actions">
        <button className="btn" disabled={busy}>Save settings</button>
        <button type="button" className="btn ghost" disabled={busy} onClick={test}>Save &amp; send test message</button>
      </div>
    </form>
  );
}
