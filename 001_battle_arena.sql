-- Battle Arena MVP schema and server-side rules.
-- Run this entire file in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.users (
  uid uuid primary key references auth.users(id) on delete cascade,
  ign text not null,
  ff_uid text not null unique,
  coins integer not null default 0 check (coins >= 0),
  role text not null default 'player' check (role in ('player','admin')),
  is_banned boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  mode text not null check (mode in ('Solo','Duo','Squad')),
  map text not null,
  entry_coins integer not null default 0 check (entry_coins >= 0),
  prize_pool integer not null default 0 check (prize_pool >= 0),
  max_slots integer not null check (max_slots > 0),
  slots_filled integer not null default 0 check (slots_filled between 0 and max_slots),
  start_time timestamptz not null,
  room_id text,
  room_password text,
  status text not null default 'upcoming'
    check (status in ('upcoming','live','completed','cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists public.registrations (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id),
  user_id uuid not null references public.users(uid),
  team_members jsonb not null default '[]'::jsonb,
  status text not null default 'registered'
    check (status in ('registered','confirmed','cancelled','disputed')),
  created_at timestamptz not null default now()
);

create unique index if not exists one_active_registration
on public.registrations(match_id,user_id)
where status in ('registered','confirmed');

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(uid),
  type text not null check (type in ('entry_fee','prize','refund','ad_reward','admin_adjustment')),
  amount integer not null check (amount > 0),
  utr_or_ref text,
  status text not null default 'completed'
    check (status in ('pending','approved','rejected','completed')),
  created_at timestamptz not null default now()
);

create unique index if not exists unique_ad_reference
on public.transactions(utr_or_ref)
where type='ad_reward' and utr_or_ref is not null;

create table if not exists public.match_results (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id),
  user_id uuid not null references public.users(uid),
  placement integer,
  kills integer not null default 0,
  screenshot_url text,
  dispute_status text not null default 'none'
    check (dispute_status in ('none','pending','under_review','resolved')),
  dispute_note text,
  unique(match_id,user_id)
);

-- Create profile automatically from signup metadata.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.users(uid,ign,ff_uid)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'ign','Player'),
    coalesce(new.raw_user_meta_data->>'ff_uid','PENDING-' || new.id::text)
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_ba on auth.users;
create trigger on_auth_user_created_ba
after insert on auth.users
for each row execute function public.handle_new_user();

-- Public match view deliberately excludes room credentials.
create or replace view public.public_matches as
select id,title,mode,map,entry_coins,prize_pool,max_slots,slots_filled,start_time,status
from public.matches;

-- Each signed-in player can see only their own match registrations.
create or replace view public.my_matches as
select r.id as registration_id,r.match_id,r.status as registration_status,
       m.title,m.mode,m.start_time,m.status
from public.registrations r join public.matches m on m.id=r.match_id
where r.user_id=auth.uid();

alter table public.users enable row level security;
alter table public.matches enable row level security;
alter table public.registrations enable row level security;
alter table public.transactions enable row level security;
alter table public.match_results enable row level security;

-- Remove direct writes. All privileged balance/slot operations use RPC.
revoke all on public.users from anon, authenticated;
revoke all on public.matches from anon, authenticated;
revoke all on public.registrations from anon, authenticated;
revoke all on public.transactions from anon, authenticated;
revoke all on public.match_results from anon, authenticated;

grant select on public.users to authenticated;
grant select on public.matches to authenticated;
grant select on public.registrations to authenticated;
grant select on public.transactions to authenticated;
grant select on public.public_matches to authenticated;
grant select on public.my_matches to authenticated;

-- SECURITY DEFINER helper avoids recursive RLS checks when policies test admin role.
create or replace function public.is_admin()
returns boolean language sql stable security definer
set search_path=''
as $$
  select exists(select 1 from public.users where uid=auth.uid() and role='admin' and is_banned=false);
$$;

drop policy if exists "users read own profile" on public.users;
create policy "users read own profile" on public.users for select to authenticated
using (uid=auth.uid() or public.is_admin());

drop policy if exists "users edit own ign" on public.users;
create policy "users edit own ign" on public.users for update to authenticated
using (uid=auth.uid()) with check (uid=auth.uid());

drop policy if exists "matches admin read" on public.matches;
create policy "matches admin read" on public.matches for select to authenticated
using (public.is_admin());

drop policy if exists "registrations own or admin" on public.registrations;
create policy "registrations own or admin" on public.registrations for select to authenticated
using (user_id=auth.uid() or public.is_admin());

drop policy if exists "transactions own or admin" on public.transactions;
create policy "transactions own or admin" on public.transactions for select to authenticated
using (user_id=auth.uid() or public.is_admin());

-- Restrict profile columns. No client-side balance, role or ban updates.
grant update(ign) on public.users to authenticated;

create or replace function public.join_match(p_match_id uuid,p_team_members jsonb default '[]'::jsonb)
returns jsonb language plpgsql security definer
set search_path=''
as $$
declare u public.users%rowtype; m public.matches%rowtype; rid uuid; expected integer;
begin
  if auth.uid() is null then raise exception 'Login required'; end if;
  select * into u from public.users where uid=auth.uid() for update;
  if not found or u.is_banned then raise exception 'Account unavailable'; end if;
  select * into m from public.matches where id=p_match_id for update;
  if not found then raise exception 'Match not found'; end if;
  if m.status<>'upcoming' or m.start_time<=now() then raise exception 'Registration closed'; end if;
  if m.slots_filled>=m.max_slots then raise exception 'Match full'; end if;
  expected:=case m.mode when 'Solo' then 0 when 'Duo' then 1 else 3 end;
  if jsonb_typeof(coalesce(p_team_members,'[]'::jsonb))<>'array'
     or jsonb_array_length(coalesce(p_team_members,'[]'::jsonb))<>expected then
    raise exception 'Invalid team member count';
  end if;
  if u.coins<m.entry_coins then raise exception 'Insufficient coins'; end if;
  if exists(select 1 from public.registrations where match_id=p_match_id and user_id=auth.uid() and status in ('registered','confirmed')) then
    raise exception 'Already registered';
  end if;
  update public.users set coins=coins-m.entry_coins where uid=auth.uid();
  insert into public.registrations(match_id,user_id,team_members)
  values(p_match_id,auth.uid(),coalesce(p_team_members,'[]'::jsonb)) returning id into rid;
  update public.matches set slots_filled=slots_filled+1 where id=p_match_id;
  if m.entry_coins>0 then
    insert into public.transactions(user_id,type,amount,utr_or_ref,status)
    values(auth.uid(),'entry_fee',m.entry_coins,'entry:'||rid::text,'completed');
  end if;
  return jsonb_build_object('success',true,'registration_id',rid);
end;
$$;

create or replace function public.get_match_room(p_match_id uuid)
returns jsonb language plpgsql security definer
set search_path=''
as $$
declare out_room record;
begin
  if auth.uid() is null then raise exception 'Login required'; end if;
  if not exists(
    select 1 from public.users u
    join public.registrations r on r.user_id=u.uid
    join public.matches m on m.id=r.match_id
    where u.uid=auth.uid() and not u.is_banned
      and r.match_id=p_match_id and r.status in ('registered','confirmed')
      and m.status in ('upcoming','live')
      and m.start_time>now() and m.start_time<=now()+interval '15 minutes'
  ) then raise exception 'Room details are available only to registered players within 15 minutes of start'; end if;
  select room_id,room_password into out_room from public.matches where id=p_match_id;
  if out_room.room_id is null or out_room.room_password is null then raise exception 'Room details not published yet'; end if;
  return jsonb_build_object('room_id',out_room.room_id,'room_password',out_room.room_password);
end;
$$;

create or replace function public.admin_create_match(
  p_title text,p_mode text,p_map text,p_entry_coins integer,
  p_prize_pool integer,p_max_slots integer,p_start_time timestamptz
)
returns uuid language plpgsql security definer
set search_path=''
as $$
declare mid uuid;
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  if p_entry_coins<0 or p_prize_pool<0 or p_max_slots<1 or p_start_time<=now() then
    raise exception 'Invalid match settings';
  end if;
  insert into public.matches(title,mode,map,entry_coins,prize_pool,max_slots,start_time)
  values(p_title,p_mode,p_map,p_entry_coins,p_prize_pool,p_max_slots,p_start_time)
  returning id into mid;
  return mid;
end;
$$;

create or replace function public.admin_set_room(p_match_id uuid,p_room_id text,p_room_password text)
returns void language plpgsql security definer
set search_path=''
as $$
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  update public.matches set room_id=nullif(p_room_id,''),room_password=nullif(p_room_password,'')
  where id=p_match_id and status in ('upcoming','live');
  if not found then raise exception 'Match not found or cannot update room'; end if;
end;
$$;

create or replace function public.admin_cancel_match(p_match_id uuid)
returns void language plpgsql security definer
set search_path=''
as $$
declare r record; m public.matches%rowtype;
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  select * into m from public.matches where id=p_match_id for update;
  if not found or m.status in ('cancelled','completed') then raise exception 'Match cannot be cancelled'; end if;
  for r in select id,user_id from public.registrations where match_id=p_match_id and status in ('registered','confirmed') for update loop
    update public.users set coins=coins+m.entry_coins where uid=r.user_id;
    if m.entry_coins>0 then
      insert into public.transactions(user_id,type,amount,utr_or_ref,status)
      values(r.user_id,'refund',m.entry_coins,'refund:'||r.id::text,'completed');
    end if;
    update public.registrations set status='cancelled' where id=r.id;
  end loop;
  update public.matches set status='cancelled',slots_filled=0 where id=p_match_id;
end;
$$;

-- This is a development placeholder, NOT proof of a completed ad view.
-- Replace with server-side verification of your ad network's signed reward callback.
create or replace function public.request_ad_reward(p_reference text)
returns jsonb language plpgsql security definer
set search_path=''
as $$
begin
  raise exception 'Ad rewards are not enabled yet. Integrate and verify a signed ad-network callback before enabling coin credits.';
end;
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.join_match(uuid,jsonb) from public;
revoke all on function public.get_match_room(uuid) from public;
revoke all on function public.admin_create_match(text,text,text,integer,integer,integer,timestamptz) from public;
revoke all on function public.admin_set_room(uuid,text,text) from public;
revoke all on function public.admin_cancel_match(uuid) from public;
revoke all on function public.request_ad_reward(text) from public;

grant execute on function public.join_match(uuid,jsonb) to authenticated;
grant execute on function public.get_match_room(uuid) to authenticated;
grant execute on function public.admin_create_match(text,text,text,integer,integer,integer,timestamptz) to authenticated;
grant execute on function public.admin_set_room(uuid,text,text) to authenticated;
grant execute on function public.admin_cancel_match(uuid) to authenticated;
grant execute on function public.request_ad_reward(text) to authenticated;

-- ADMIN BOOTSTRAP:
-- 1) Sign up in the app using officialyashyadav206@gmail.com.
-- 2) Confirm the email if Supabase email confirmation is enabled.
-- 3) Run the following statement separately in SQL Editor:
-- update public.users u set role='admin'
-- from auth.users a
-- where a.id=u.uid and lower(a.email)=lower('officialyashyadav206@gmail.com');
