import { supabase, configured } from './supabase';

function requireBackend() {
  if (!configured || !supabase) {
    throw new Error('Backend not configured. Add your Supabase URL and key to .env.');
  }
}

export async function getSession() {
  requireBackend();
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

export async function signIn(email, password) {
  requireBackend();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signUp(email, password, ign, ffUid) {
  requireBackend();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { ign, ff_uid: ffUid } }
  });
  if (error) throw error;
  return data;
}

export async function signOut() {
  requireBackend();
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function getProfile(userId) {
  requireBackend();
  const { data, error } = await supabase.from('users')
    .select('uid, ign, ff_uid, coins, role, is_banned')
    .eq('uid', userId).single();
  if (error) throw error;
  return data;
}

export async function listMatches(mode = 'All') {
  requireBackend();
  let q = supabase.from('public_matches').select('*')
    .eq('status', 'upcoming').order('start_time');
  if (mode !== 'All') q = q.eq('mode', mode);
  const { data, error } = await q;
  if (error) throw error;
  return data ?? [];
}

export async function joinMatch(matchId, teamMembers = []) {
  requireBackend();
  const { data, error } = await supabase.rpc('join_match', {
    p_match_id: matchId,
    p_team_members: teamMembers
  });
  if (error) throw error;
  return data;
}

export async function myRegistrations() {
  requireBackend();
  const { data, error } = await supabase.from('my_matches').select('*')
    .order('start_time', { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function revealRoom(matchId) {
  requireBackend();
  const { data, error } = await supabase.rpc('get_match_room', { p_match_id: matchId });
  if (error) throw error;
  return data;
}

export async function walletHistory() {
  requireBackend();
  const { data, error } = await supabase.from('transactions')
    .select('id,type,amount,status,utr_or_ref,created_at')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function requestAdCoins(reference) {
  requireBackend();
  const { data, error } = await supabase.rpc('request_ad_reward', {
    p_reference: reference
  });
  if (error) throw error;
  return data;
}

export async function adminCreateMatch(form) {
  requireBackend();
  const { data, error } = await supabase.rpc('admin_create_match', {
    p_title: form.title,
    p_mode: form.mode,
    p_map: form.map,
    p_entry_coins: Number(form.entry_coins),
    p_prize_pool: Number(form.prize_pool),
    p_max_slots: Number(form.max_slots),
    p_start_time: new Date(form.start_time).toISOString()
  });
  if (error) throw error;
  return data;
}

export async function adminSetRoom(matchId, roomId, password) {
  requireBackend();
  const { error } = await supabase.rpc('admin_set_room', {
    p_match_id: matchId, p_room_id: roomId, p_room_password: password
  });
  if (error) throw error;
}

export async function adminCancelMatch(matchId) {
  requireBackend();
  const { error } = await supabase.rpc('admin_cancel_match', { p_match_id: matchId });
  if (error) throw error;
}

export async function adminListMatches() {
  requireBackend();
  const { data, error } = await supabase.from('matches')
    .select('id,title,mode,status,start_time,max_slots,slots_filled,entry_coins,prize_pool')
    .order('start_time', { ascending: false });
  if (error) throw error;
  return data ?? [];
}
