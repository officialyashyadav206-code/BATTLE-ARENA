import { useEffect, useState } from 'react';
import { requestAdCoins, walletHistory } from '../lib/api';

export default function WalletPage({ profile, onRefresh }) {
  const [history,setHistory] = useState([]);
  const [reference,setReference] = useState('');
  const [msg,setMsg] = useState('');
  const [busy,setBusy] = useState(false);
  async function load(){try{setHistory(await walletHistory());}catch(e){setMsg(e.message);}}
  useEffect(()=>{load();},[]);
  async function claim(e){
    e.preventDefault(); setBusy(true); setMsg('');
    try { await requestAdCoins(reference.trim()); setMsg('Reward request submitted for validation.'); setReference(''); await load(); await onRefresh?.(); }
    catch(err){setMsg(err.message);}
    finally{setBusy(false);}
  }
  return <>
    <h1 className="page-title">My wallet</h1>
    <div className="wallet-card"><span>VIRTUAL COIN BALANCE</span><strong>{profile?.coins ?? 0}</strong><small>Community points • Not cash</small></div>
    <section className="panel">
      <h2>Ad reward claim</h2>
      <p className="muted">After a rewarded ad completes, the app should receive a verified ad callback. For this starter, the reference field is a placeholder and the backend applies a daily limit. Never award coins solely because a user typed a reference.</p>
      <form onSubmit={claim}>
        <label>Verified ad reward reference</label>
        <input required value={reference} onChange={e=>setReference(e.target.value)} placeholder="Reward callback reference"/>
        <button className="primary full" disabled={busy}>{busy?'Submitting…':'Submit reward claim'}</button>
      </form>
    </section>
    {msg && <div className="notice">{msg}</div>}
    <h2 className="section-title">Transaction history</h2>
    {history.map(t=><div className="history-row" key={t.id}><div><b>{t.type.replaceAll('_',' ')}</b><small>{new Date(t.created_at).toLocaleString()}</small></div><div className="history-amount">{t.amount} coins<small>{t.status}</small></div></div>)}
    {!history.length && <div className="empty">No transactions yet.</div>}
  </>;
}
