import { useEffect, useState } from 'react';
import { adminCancelMatch, adminCreateMatch, adminListMatches, adminSetRoom } from '../lib/api';

const initial={title:'',mode:'Solo',map:'Bermuda',entry_coins:0,prize_pool:100,max_slots:48,start_time:''};

export default function Admin({profile}) {
  const [form,setForm]=useState(initial);
  const [matches,setMatches]=useState([]);
  const [msg,setMsg]=useState('');
  const [busy,setBusy]=useState(false);
  async function load(){try{setMatches(await adminListMatches());}catch(e){setMsg(e.message);}}
  useEffect(()=>{if(profile?.role==='admin')load();},[profile?.role]);
  if(profile?.role!=='admin') return <div className="empty">Admin access required.</div>;

  async function create(e){e.preventDefault();setBusy(true);try{await adminCreateMatch(form);setMsg('Match created.');setForm(initial);await load();}catch(err){setMsg(err.message);}finally{setBusy(false);}}
  async function saveRoom(id){const room=window.prompt('Room ID');if(room===null)return;const pass=window.prompt('Room password');if(pass===null)return;try{await adminSetRoom(id,room,pass);setMsg('Room credentials saved.');}catch(e){setMsg(e.message);}}
  async function cancel(id){if(!window.confirm('Cancel this match and refund all active registrations?'))return;try{await adminCancelMatch(id);setMsg('Match cancelled and refunds processed.');await load();}catch(e){setMsg(e.message);}}

  return <>
    <h1 className="page-title">Admin dashboard</h1>
    {msg && <div className="notice">{msg}</div>}
    <section className="panel">
      <h2>Create tournament</h2>
      <form className="form-grid" onSubmit={create}>
        <label>Title<input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
        <label>Mode<select value={form.mode} onChange={e=>setForm({...form,mode:e.target.value})}><option>Solo</option><option>Duo</option><option>Squad</option></select></label>
        <label>Map<input required value={form.map} onChange={e=>setForm({...form,map:e.target.value})}/></label>
        <label>Entry coins<input type="number" min="0" value={form.entry_coins} onChange={e=>setForm({...form,entry_coins:e.target.value})}/></label>
        <label>Prize pool<input type="number" min="0" value={form.prize_pool} onChange={e=>setForm({...form,prize_pool:e.target.value})}/></label>
        <label>Max slots<input type="number" min="1" value={form.max_slots} onChange={e=>setForm({...form,max_slots:e.target.value})}/></label>
        <label className="wide">Start time<input required type="datetime-local" value={form.start_time} onChange={e=>setForm({...form,start_time:e.target.value})}/></label>
        <button className="primary wide" disabled={busy}>{busy?'Creating…':'Create match'}</button>
      </form>
    </section>
    <h2 className="section-title">Manage tournaments</h2>
    {matches.map(m=><article className="match-card" key={m.id}>
      <div className="match-top"><span className="mode-tag">{m.mode}</span><span className="muted">{m.status}</span></div>
      <h3>{m.title}</h3><p className="muted">{m.slots_filled}/{m.max_slots} slots · {new Date(m.start_time).toLocaleString()}</p>
      <div className="admin-actions"><button className="secondary" onClick={()=>saveRoom(m.id)}>Set room</button><button className="danger" disabled={m.status==='cancelled'||m.status==='completed'} onClick={()=>cancel(m.id)}>Cancel + refund</button></div>
    </article>)}
  </>;
}
