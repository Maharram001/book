-- ═══════════════════════════════════════════════════════════════
--  Booking site database — paste into Supabase → SQL Editor → Run.
--  BEFORE RUNNING: change the two values in step 2.
--  Safe to run again later (e.g. to change the password).
-- ═══════════════════════════════════════════════════════════════

-- 1. Private settings (not reachable from the website's API)
create schema if not exists private;
revoke all on schema private from anon, authenticated;

create table if not exists private.settings (
  key   text primary key,
  value text not null
);

-- 2. ▼▼▼ CHANGE THESE TWO VALUES ▼▼▼
insert into private.settings (key, value) values
  ('romantic_password', 'CHANGE-ME'),          -- password for the Romantic option
  ('owner_email',       'you@example.com')     -- the email you sign in to the dashboard with
on conflict (key) do update set value = excluded.value;

-- 3. Bookings table
create table if not exists public.bookings (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  relation    text not null check (relation in ('friend', 'romantic')),
  name        text not null check (char_length(name) between 1 and 60),
  activities  text[] not null check (cardinality(activities) between 1 and 20),
  date        date not null,
  time        time not null,
  note        text check (note is null or char_length(note) <= 500),
  status      text not null default 'pending' check (status in ('pending', 'accepted', 'declined'))
);

alter table public.bookings enable row level security;
revoke all on public.bookings from anon;
grant select, update, delete on public.bookings to authenticated;

-- 4. Only the owner (signed in with owner_email) can see and manage bookings
create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(
    lower(auth.jwt() ->> 'email') = lower((select value from private.settings where key = 'owner_email')),
    false);
$$;

drop policy if exists "owner reads"   on public.bookings;
drop policy if exists "owner updates" on public.bookings;
drop policy if exists "owner deletes" on public.bookings;
create policy "owner reads"   on public.bookings for select to authenticated using (public.is_owner());
create policy "owner updates" on public.bookings for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "owner deletes" on public.bookings for delete to authenticated using (public.is_owner());
-- No insert policy on purpose: visitors can only add bookings through submit_booking() below.

-- 5. Password check for the "Romantic" option (the password never reaches the browser)
create or replace function public.check_romantic_password(p_password text)
returns boolean language plpgsql volatile security definer set search_path = ''
as $$
declare ok boolean;
begin
  select p_password = value into ok from private.settings where key = 'romantic_password';
  if not coalesce(ok, false) then
    perform pg_sleep(1);  -- slows down guessing
    return false;
  end if;
  return true;
end;
$$;

-- 6. The only way visitors can create a booking
create or replace function public.submit_booking(
  p_relation   text,
  p_name       text,
  p_activities text[],
  p_date       date,
  p_time       time,
  p_note       text default null,
  p_password   text default null
) returns uuid language plpgsql volatile security definer set search_path = ''
as $$
declare new_id uuid;
begin
  if p_relation = 'romantic' and not public.check_romantic_password(coalesce(p_password, '')) then
    raise exception 'wrong_password';
  end if;
  if p_date < current_date then
    raise exception 'date_in_past';
  end if;

  insert into public.bookings (relation, name, activities, date, time, note)
  values (p_relation, btrim(p_name), p_activities, p_date, p_time, nullif(btrim(coalesce(p_note, '')), ''))
  returning id into new_id;
  return new_id;
end;
$$;

revoke all on function public.check_romantic_password(text) from public;
revoke all on function public.submit_booking(text, text, text[], date, time, text, text) from public;
grant execute on function public.check_romantic_password(text) to anon, authenticated;
grant execute on function public.submit_booking(text, text, text[], date, time, text, text) to anon, authenticated;
grant execute on function public.is_owner() to authenticated;

-- 7. Activity lists (edited from the dashboard). Friends' list is public;
--    the romantic list is only returned with the right password.
create table if not exists public.activity_lists (
  kind        text primary key check (kind in ('friend', 'romantic')),
  items       text[] not null default '{}',
  updated_at  timestamptz not null default now()
);
alter table public.activity_lists enable row level security;
revoke all on public.activity_lists from anon;
grant select, insert, update on public.activity_lists to authenticated;
drop policy if exists "owner reads lists"   on public.activity_lists;
drop policy if exists "owner adds lists"    on public.activity_lists;
drop policy if exists "owner updates lists" on public.activity_lists;
create policy "owner reads lists"   on public.activity_lists for select to authenticated using (public.is_owner());
create policy "owner adds lists"    on public.activity_lists for insert to authenticated with check (public.is_owner());
create policy "owner updates lists" on public.activity_lists for update to authenticated using (public.is_owner()) with check (public.is_owner());

insert into public.activity_lists (kind, items) values
  ('friend',   array['Play GTA VI','Watch Chungking Express','Rave party','Dinner','Breakfast','Coffee & a walk','Cinema','Board games','Cook together','Museum or gallery','Gym session','Day trip']),
  ('romantic', array['Dinner','Breakfast','Watch Chungking Express','Rave party','Coffee & a walk','Cinema','Cook together','Museum or gallery','Day trip'])
on conflict (kind) do nothing;

create or replace function public.get_activities(p_kind text, p_password text default null)
returns text[] language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_kind = 'romantic' and not public.check_romantic_password(coalesce(p_password, '')) then
    return null;
  end if;
  return (select items from public.activity_lists where kind = p_kind);
end;
$$;
revoke all on function public.get_activities(text, text) from public;
grant execute on function public.get_activities(text, text) to anon, authenticated;

-- 8. Email me when a new booking arrives (sent by the database via Resend).
--    Stays silent until a Resend API key is saved in the Vault as 'resend_api_key':
--      select vault.create_secret('re_...your key...', 'resend_api_key');
create extension if not exists pg_net with schema extensions;

create or replace function private.h(t text) returns text language sql immutable set search_path = ''
as $$ select replace(replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;') $$;

create or replace function private.notify_new_booking() returns trigger language plpgsql security definer set search_path = ''
as $$
declare k text; owner text; html text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  if k is null then return new; end if;
  select value into owner from private.settings where key = 'owner_email';
  html := '<div style="font-family:system-ui,-apple-system,sans-serif;font-size:16px;line-height:1.5;color:#12131c">'
    || '<p style="margin:0 0 6px;color:#596074">New booking waiting for you</p>'
    || '<h2 style="margin:0 0 14px;font-size:24px">' || private.h(new.name) || ' wants to book time with you</h2>'
    || '<p style="margin:0 0 14px"><b>Type:</b> ' || case when new.relation = 'romantic' then 'Romantic' else 'Friend' end
    || '<br><b>Plans:</b> ' || private.h(array_to_string(new.activities, ' · '))
    || '<br><b>When:</b> ' || to_char(new.date, 'FMDay, FMDD FMMonth YYYY') || ' at ' || to_char(new.time, 'HH24:MI') || '</p>'
    || case when new.note is not null then '<p style="margin:0 0 14px"><b>Note:</b> ' || private.h(new.note) || '</p>' else '' end
    || '<p style="margin:18px 0 0"><a href="https://maharram001.github.io/book/#dashboard" style="display:inline-block;background:#2b3bd6;color:#ffffff;padding:11px 18px;border-radius:10px;text-decoration:none;font-weight:600">Open dashboard to accept or decline</a></p></div>';
  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := jsonb_build_object('Authorization', 'Bearer ' || k, 'Content-Type', 'application/json'),
    body := jsonb_build_object(
      'from', 'Bookings <onboarding@resend.dev>',
      'to', jsonb_build_array(owner),
      'subject', 'New booking: ' || new.name || ' · ' || array_to_string(new.activities, ', '),
      'html', html)
  );
  return new;
exception when others then
  return new; -- never lose a booking because of an email problem
end;
$$;

drop trigger if exists booking_email on public.bookings;
create trigger booking_email after insert on public.bookings
  for each row execute function private.notify_new_booking();

-- 9. Anonymous visit stats (no cookies, no IPs; one random id per page load).
create table if not exists public.events (
  id      bigint generated always as identity primary key,
  at      timestamptz not null default now(),
  visit   text not null check (char_length(visit) between 6 and 40),
  name    text not null check (char_length(name) <= 30),
  detail  text check (detail is null or char_length(detail) <= 80),
  device  text check (device is null or device in ('phone', 'desktop')),
  ref     text check (ref is null or char_length(ref) <= 80)
);
create index if not exists events_at on public.events (at);
alter table public.events enable row level security;
revoke all on public.events from anon;
grant select, delete on public.events to authenticated;
drop policy if exists "owner reads events" on public.events;
drop policy if exists "owner clears events" on public.events;
create policy "owner reads events" on public.events for select to authenticated using (public.is_owner());
create policy "owner clears events" on public.events for delete to authenticated using (public.is_owner());

create or replace function public.track(p_visit text, p_name text, p_detail text default null, p_device text default null, p_ref text default null)
returns void language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_name not in ('visit', 'choose', 'unlock', 'unlock_fail', 'name', 'plan', 'when', 'review', 'sent', 'mood', 'flip', 'save', 'about') then return; end if;
  if (select count(*) from public.events where visit = p_visit) >= 150 then return; end if; -- keep one page load from flooding
  insert into public.events (visit, name, detail, device, ref)
  values (left(p_visit, 40), p_name, left(p_detail, 80), case when p_device in ('phone', 'desktop') then p_device end, left(p_ref, 80));
exception when others then return;
end;
$$;
revoke all on function public.track(text, text, text, text, text) from public;
grant execute on function public.track(text, text, text, text, text) to anon, authenticated;
