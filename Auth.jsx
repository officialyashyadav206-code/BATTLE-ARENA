import { useState } from 'react';
import { signIn, signUp } from '../lib/api';
import { configured } from '../lib/supabase';

export default function Auth({ onDone, setupMode = false }) {
  const [isSignup, setIsSignup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [ign, setIgn] = useState('');
  const [ffUid, setFfUid] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault(); setBusy(true); setMessage('');
    try {
      if (isSignup) {
        const result = await signUp(email, password, ign, ffUid);
        setMessage(result.session ? 'Account created.' : 'Check your email to confirm your account, then log in.');
        if (result.session) onDone?.();
      } else {
        await signIn(email, password); onDone?.();
      }
    } catch (err) { setMessage(err.message); }
    finally { setBusy(false); }
  }

  return <div className="auth-wrap">
    <div className="auth-card">
      <div className="brand big">⚔ BATTLE <b>ARENA</b></div>
      <p className="muted">Free Fire community tournaments</p>
      {setupMode && <div className="notice error">Backend setup required. Create a Supabase project, run the included SQL migration, then copy .env.example to .env and add your project URL and publishable key.</div>}
      {!setupMode && <form onSubmit={submit}>
        {isSignup && <>
          <label>In-game name (IGN)</label><input required value={ign} onChange={e=>setIgn(e.target.value)} placeholder="Your game name"/>
          <label>Free Fire UID</label><input required value={ffUid} onChange={e=>setFfUid(e.target.value)} placeholder="Your player UID"/>
        </>}
        <label>Email</label><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/>
        <label>Password</label><input type="password" minLength="8" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/>
        <button className="primary full" disabled={busy}>{busy ? 'Please wait…' : isSignup ? 'Create account' : 'Login'}</button>
      </form>}
      {message && <p className="notice">{message}</p>}
      {!setupMode && <button className="link-btn" onClick={()=>setIsSignup(!isSignup)}>
        {isSignup ? 'Already registered? Login' : 'New player? Create account'}
      </button>}
      <p className="tiny muted">Virtual community points only. No cash betting or gambling.</p>
    </div>
  </div>;
}
