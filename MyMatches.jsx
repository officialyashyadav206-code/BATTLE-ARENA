import { useEffect, useState } from 'react';
import { myRegistrations, revealRoom } from '../lib/api';

export default function MyMatches() {
  const [items,setItems] = useState([]);
  const [rooms,setRooms] = useState({});
  const [msg,setMsg] = useState('');
  async function load(){ try{setItems(await myRegistrations());}catch(e){setMsg(e.message);} }
  useEffect(()=>{load();},[]);
  async function room(id){try{const r=await revealRoom(id);setRooms(v=>({...v,[id]:r}));setMsg('');}catch(e){setMsg(e.message);}}
  return <>
    <h1 className="page-title">My matches</h1>
    {msg && <div className="notice">{msg}</div>}
    {items.map(x=><article className="match-card" key={x.registration_id}>
      <span className="mode-tag">{x.mode}</span><h3>{x.title}</h3>
      <p className="muted">{new Date(x.start_time).toLocaleString()} · {x.status}</p>
      <button className="secondary full" onClick={()=>room(x.match_id)}>Reveal room details</button>
      {rooms[x.match_id] && <div className="room-box"><b>Room ID:</b> {rooms[x.match_id].room_id}<br/><b>Password:</b> {rooms[x.match_id].room_password}</div>}
    </article>)}
    {!items.length && <div className="empty">You have not joined any matches yet.</div>}
  </>;
}
