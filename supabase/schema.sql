-- African Village: the whole database. Run once in Supabase > SQL Editor.
-- Rules live here, not in the browser: price, duration, free times and who may see customer data.

-- ============ TABLES ============

-- One row with everything the salon can switch or type in "Shop" and "Hours".
create table public.settings (
  id int primary key default 1 check (id = 1),
  name text not null default 'African Village' check (length(name) between 1 and 80),
  phone text not null default '' check (length(phone) <= 40),
  whatsapp text not null default '' check (length(whatsapp) <= 40),
  email text not null default '' check (length(email) <= 120),
  street text not null default '' check (length(street) <= 120),
  city text not null default '' check (length(city) <= 120),
  maps_url text not null default '' check (maps_url = '' or maps_url ~ '^https://'),
  facebook text not null default '' check (facebook = '' or facebook ~ '^https://'),
  instagram text not null default '' check (instagram = '' or instagram ~ '^https://'),
  notice text not null default '' check (length(notice) <= 300),
  about text not null default '' check (length(about) <= 1000),
  owner_name text not null default '' check (length(owner_name) <= 120),
  vat_id text not null default '' check (length(vat_id) <= 40),
  legal_note text not null default '' check (length(legal_note) <= 1000),
  customers_at_once int not null default 1 check (customers_at_once between 1 and 20),
  notice_hours int not null default 2 check (notice_hours between 0 and 336),
  days_ahead int not null default 60 check (days_ahead between 1 and 365),
  auto_confirm boolean not null default false,
  booking_on boolean not null default true,
  live boolean not null default false,
  check (not live or length(trim(owner_name)) > 2)  -- a public website needs the owner in the imprint
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  sort int not null default 0,
  name text not null check (length(trim(name)) between 1 and 80),
  name_en text not null default '' check (length(name_en) <= 80),
  name_da text not null default '' check (length(name_da) <= 80),
  minutes int not null default 60 check (minutes between 15 and 720),
  price_cents int not null default 0 check (price_cents between 0 and 1000000),
  by_length boolean not null default false,
  photo text not null default '' check (photo ~ '^((images/)?[a-z0-9-]+\.(jpg|webp|png))?$'),  -- "images/..." is an example picture of the website, anything else a photo of the salon
  active boolean not null default true
);

-- Extra money and time for longer hair. Used by services with by_length = true.
create table public.lengths (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  name_en text not null default '' check (length(name_en) <= 80),
  name_da text not null default '' check (length(name_da) <= 80),
  add_minutes int not null default 0 check (add_minutes between 0 and 720),
  add_cents int not null default 0 check (add_cents between 0 and 1000000)
);

-- dow: 0 = Sunday ... 6 = Saturday. No row = closed. Two rows on one day = a break in between.
create table public.opening_hours (
  dow int not null check (dow between 0 and 6),
  open_min int not null check (open_min >= 0),
  close_min int not null check (close_min <= 1440),
  primary key (dow, open_min),
  check (open_min < close_min)
);

create table public.closed_days (day date primary key);

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  path text not null unique check (path ~ '^[a-z0-9-]+\.(jpg|webp|png)$'),
  cover boolean not null default false
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  day date not null,
  start_min int not null check (start_min >= 0),
  end_min int not null check (end_min <= 1440),
  style text not null default '',  -- text copy, so changing the price list never changes old bookings
  price_cents int not null default 0 check (price_cents between 0 and 10000000),  -- the agreed price, and the final one once it is done
  name text not null,  -- empty = the personal details were removed
  phone text not null default '',
  note text not null default '',
  lang text not null default 'de' check (lang in ('de','en','da')),
  status text not null default 'pending' check (status in ('pending','confirmed','done','missed','cancelled')),  -- "done" counts as income
  by_salon boolean not null default false,
  places int not null default 1 check (places in (1, 99)),  -- 99 = a break, blocks everybody
  announced boolean not null default false,  -- the salon's phones got a message about it
  check (start_min < end_min)
);
create index bookings_day on public.bookings (day);

-- Costs and other income the salon types in. The income from appointments comes from the bookings that are done.
-- An overview, not a cash register: the kind of payment is left out on purpose, because in Germany a program that
-- records cash payments needs a certified security device (AEAO on section 146a AO, number 1.2).
create table public.entries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  day date not null check (day between '2020-01-01' and '2100-01-01'),
  cents int not null check (cents between -10000000 and 10000000),  -- costs are negative
  category text not null,
  note text not null default '' check (length(note) <= 200),
  check (case when category in ('walk_in','sale','other_in') then cents > 0 when category in ('goods','rent','wages','power','other_out') then cents < 0 else false end)
);
create index entries_day on public.entries (day);

-- What the salon wants to remember about a customer. The key comes from the function person().
create table public.customer_notes (key text primary key, note text not null check (length(note) between 1 and 1000));

-- Only people in this list can open the salon panel. A login alone is not enough.
create table public.admins (user_id uuid primary key references auth.users(id) on delete cascade);
-- Logins are made by hand in the Supabase dashboard, nobody can sign up. The first one belongs to the salon, everybody after that has to be added here.
create function public.first_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.admins select new.id where not exists (select 1 from public.admins);
  return null;
end $$;
create trigger first_admin after insert on auth.users for each row execute function public.first_admin();

-- Messages to the salon's phones. The function in supabase/functions/notify fills the first table on its first run.
create table public.push_sender (id int primary key default 1 check (id = 1), url text not null, api_key text not null, public_key text not null, private_key jsonb not null);  -- api_key: the PUBLIC key of the project, every call needs it
create table public.push_targets (
  endpoint text primary key check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  lang text not null default 'de' check (lang in ('de','en'))
);

-- ============ HELPERS ============

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;

create function public.require_admin() returns void
language plpgsql stable security definer set search_path = '' as
$$ begin if not public.is_admin() then raise exception 'denied' using errcode = '42501'; end if; end $$;

create function public.today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Europe/Berlin')::date $$;

-- The same person, however the number was written: "0170 ...", "+49 170 ..." and "0049 170 ...". Without a number the name counts.
create function public.person(p_phone text, p_name text) returns text
language sql immutable set search_path = '' as $$
  select case when d in ('', '+') then lower(trim(p_name)) when d like '+%' then substr(d, 2) when d like '00%' then substr(d, 3)
              when d like '0%' then '49' || substr(d, 2) when length(d) = 8 then '45' || d else d end  -- eight digits = Denmark
  from (select regexp_replace(replace(p_phone, '(0)', ''), '[^0-9+]', '', 'g') as d) x
$$;

-- Is there room during the whole time span? p_places: 1 = a customer, 99 = a break. p_skip: a booking that is being moved.
create function public.has_room(p_day date, p_start int, p_end int, p_places int default 1, p_skip uuid default null) returns boolean
language sql stable security definer set search_path = '' as $$
  with cap as (select customers_at_once as n from public.settings),
  b as (
    select start_min, end_min, places from public.bookings
    where day = p_day and status not in ('missed', 'cancelled') and start_min < p_end and end_min > p_start and id is distinct from p_skip
  ), moments as (select p_start as t union select start_min from b where start_min > p_start)
  select coalesce(max((select sum(b.places) from b where b.start_min <= m.t and b.end_min > m.t)), 0)
         + least(p_places, (select n from cap)) <= (select n from cap)
  from moments m
$$;

-- All bookings of one day wait in line, so two people can never get the same place.
create function public.lock_day(p_day date) returns void
language sql security definer set search_path = '' as
$$ select pg_advisory_xact_lock(7201, p_day - date '2000-01-01') $$;

-- ============ WEBSITE ============

-- Everything the website shows, in one request. "busy" has times only, never names or numbers.
create function public.site() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'settings', (select to_jsonb(s) - 'id' from public.settings s),
    'services', coalesce((select jsonb_agg(to_jsonb(x) order by x.sort, x.name) from public.services x where x.active or public.is_admin()), '[]'),
    'lengths', coalesce((select jsonb_agg(to_jsonb(x) order by x.add_cents, x.add_minutes, x.name) from public.lengths x), '[]'),
    'hours', coalesce((select jsonb_agg(to_jsonb(x) order by x.dow, x.open_min) from public.opening_hours x), '[]'),
    'closed', coalesce((select jsonb_agg(x.day order by x.day) from public.closed_days x where x.day >= current_date - 1), '[]'),
    'photos', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'path', x.path, 'cover', x.cover) order by x.cover desc, x.created_at desc) from public.photos x), '[]'),
    'busy', coalesce((select jsonb_agg(jsonb_build_object('day', x.day, 'start_min', x.start_min, 'end_min', x.end_min, 'places', x.places))
                      from public.bookings x where x.status not in ('missed', 'cancelled') and x.day between current_date - 1 and current_date + 366), '[]'),
    'push', case when public.is_admin() then (select public_key from public.push_sender) end
  )
$$;

create function public.book(p_service uuid, p_length uuid, p_day date, p_start int,
  p_name text, p_phone text, p_note text, p_lang text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.settings; s public.services; l public.lengths;
  now_local timestamp := now() at time zone 'Europe/Berlin';
  digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  dur int; cents int; what text; st text;
begin
  select * into cfg from public.settings;
  if not cfg.booking_on then raise exception 'off'; end if;
  if length(trim(coalesce(p_name, ''))) not between 2 and 80 or length(digits) not between 6 and 16
     or length(p_phone) > 30 or length(coalesce(p_note, '')) > 500 then raise exception 'invalid'; end if;

  select * into s from public.services where id = p_service and active;
  if not found then raise exception 'changed'; end if;
  dur := s.minutes; cents := s.price_cents; what := s.name;
  if s.by_length and exists (select 1 from public.lengths) then
    select * into l from public.lengths where id = p_length;
    if not found then raise exception 'changed'; end if;
    dur := dur + l.add_minutes; if cents > 0 then cents := cents + l.add_cents; end if;  -- 0 = price on request
    what := what || ', ' || l.name;
  end if;

  if p_day is null or p_start is null or p_day > now_local::date + cfg.days_ahead
     or p_day + make_interval(mins => p_start) < now_local + make_interval(hours => cfg.notice_hours)
     or exists (select 1 from public.closed_days where day = p_day)
     or not exists (select 1 from public.opening_hours h where h.dow = extract(dow from p_day)
                    and p_start >= h.open_min and p_start + dur <= h.close_min and (p_start - h.open_min) % 30 = 0)
  then raise exception 'unavailable'; end if;

  perform pg_advisory_xact_lock(7200);  -- website requests one after the other, so the two limits always count right
  if (select count(*) from public.bookings b where not b.by_salon and b.status in ('pending', 'confirmed') and b.day >= now_local::date
      and public.person(b.phone, '') = public.person(p_phone, '')) >= 3
     or (select count(*) from public.bookings b where not b.by_salon and b.created_at > now() - interval '1 hour') >= 40
  then raise exception 'too_many'; end if;

  perform public.lock_day(p_day);
  if not public.has_room(p_day, p_start, p_start + dur) then raise exception 'unavailable'; end if;

  st := case when cfg.auto_confirm then 'confirmed' else 'pending' end;
  insert into public.bookings (day, start_min, end_min, style, price_cents, name, phone, note, lang, status)
  values (p_day, p_start, p_start + dur, what, cents, trim(p_name), trim(p_phone), trim(coalesce(p_note, '')),
          case when p_lang in ('de', 'en', 'da') then p_lang else 'de' end, st);
  return st;
end $$;

-- ============ SALON PANEL ============

-- Phone bookings, breaks and moving a booking (p_id). The salon may ignore opening hours; p_force also ignores a full calendar.
create function public.admin_book(p_id uuid, p_day date, p_start int, p_minutes int, p_style text, p_cents int,
  p_name text, p_phone text, p_note text, p_break boolean, p_force boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare n int := case when p_break then 99 else 1 end;
begin
  perform public.require_admin();
  if p_day is null or length(trim(coalesce(p_name, ''))) = 0 then raise exception 'invalid'; end if;
  perform public.lock_day(p_day);
  if not coalesce(p_force, false) and not public.has_room(p_day, p_start, p_start + p_minutes, n, p_id) then raise exception 'overlap'; end if;
  if p_id is null then
    insert into public.bookings (day, start_min, end_min, style, price_cents, name, phone, note, status, by_salon, places)
    values (p_day, p_start, p_start + p_minutes, coalesce(p_style, ''), coalesce(p_cents, 0), trim(p_name),
            coalesce(trim(p_phone), ''), coalesce(trim(p_note), ''), 'confirmed', true, n);
  else
    update public.bookings set day = p_day, start_min = p_start, end_min = p_start + p_minutes, style = coalesce(p_style, ''),
      price_cents = coalesce(p_cents, 0), name = trim(p_name), phone = coalesce(trim(p_phone), ''), note = coalesce(trim(p_note), ''),
      status = case when status = 'done' and p_day <= public.today() then 'done' else 'confirmed' end, places = n where id = p_id;
    if not found then raise exception 'changed'; end if;
  end if;
end $$;

-- p_cents: the final price, given together with "done".
create function public.set_status(p_id uuid, p_status text, p_cents int default null) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings;
begin
  perform public.require_admin();
  perform public.lock_day((select day from public.bookings where id = p_id));
  select * into b from public.bookings where id = p_id;
  if not found then raise exception 'changed'; end if;
  if p_status in ('done', 'missed') and (b.day > public.today() or b.places <> 1) then raise exception 'invalid'; end if;
  if b.status in ('missed', 'cancelled') and p_status not in ('missed', 'cancelled') and not public.has_room(b.day, b.start_min, b.end_min, b.places) then
    raise exception 'overlap'; end if;
  update public.bookings set status = p_status, price_cents = coalesce(p_cents, price_cents) where id = p_id;
end $$;

-- Several appointments at once, each with the agreed price.
create function public.finish(p_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  update public.bookings set status = 'done' where id = any(p_ids) and status = 'confirmed' and places = 1 and day <= public.today();
end $$;

-- ---- Customers: nobody has to type them in, they come from the bookings ----

create function public.history() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return jsonb_build_object(
    'bookings', coalesce((select jsonb_agg(to_jsonb(b) || jsonb_build_object('key', public.person(b.phone, b.name)) order by b.day desc, b.start_min desc)
                          from public.bookings b where b.name <> '' and b.places = 1), '[]'),
    'notes', coalesce((select jsonb_object_agg(n.key, n.note) from public.customer_notes n), '{}'));
end $$;

create function public.save_note(p_key text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  if trim(p_note) = '' then delete from public.customer_notes where key = p_key; return; end if;
  if not exists (select 1 from public.bookings where name <> '' and public.person(phone, name) = p_key) then raise exception 'changed'; end if;
  insert into public.customer_notes values (p_key, trim(p_note)) on conflict (key) do update set note = excluded.note;
end $$;

-- A customer wants their details removed: name, number and notes go, open appointments are cancelled. Day, style and price stay for the accounts.
create function public.forget(p_key text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  update public.bookings set status = case when status in ('pending', 'confirmed') and day >= public.today() then 'cancelled' else status end, name = '', phone = '', note = ''
    where name <> '' and places = 1 and public.person(phone, name) = p_key;
  if not found then raise exception 'changed'; end if;
  delete from public.customer_notes where key = p_key;
end $$;

-- ---- Accounts ----

-- Everything between two days, plus the sums of all months. "open": appointments that are over, but not ticked off yet, so their income is missing.
create function public.accounts(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return (
    with x as (
      select id, day, created_at, price_cents as cents, 'booking' as category, style as note from public.bookings where status = 'done' and price_cents > 0
      union all select id, day, created_at, cents, category, note from public.entries
    ), m as (select to_char(day, 'YYYY-MM') as month, coalesce(sum(cents) filter (where cents > 0), 0) as earned, -coalesce(sum(cents) filter (where cents < 0), 0) as spent from x group by 1)
    select jsonb_build_object(
      'entries', coalesce((select jsonb_agg(to_jsonb(x) - 'created_at' order by x.day desc, x.created_at desc, x.id) from x where x.day between p_from and p_to), '[]'),
      'months', coalesce((select jsonb_agg(to_jsonb(m) order by m.month) from m), '[]'),
      'open', (select count(*) from public.bookings where status = 'confirmed' and places = 1 and day between public.today() - 365 and public.today() - 1)));
end $$;

-- Replaces the whole week in one step: [{"dow":1,"open_min":600,"close_min":1200}, ...]
create function public.save_hours(p_hours jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  delete from public.opening_hours where true;
  insert into public.opening_hours select dow, open_min, close_min
    from jsonb_to_recordset(p_hours) as x(dow int, open_min int, close_min int);
  if exists (select 1 from public.opening_hours a join public.opening_hours b
             on a.dow = b.dow and a.open_min < b.open_min and a.close_min > b.open_min) then raise exception 'invalid'; end if;
end $$;

create function public.sort_services(p_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  update public.services set sort = coalesce(array_position(p_ids, id), 999) where true;
end $$;

create function public.set_cover(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  update public.photos set cover = (id = p_id) where true;
end $$;

-- ============ MESSAGES TO THE SALON'S PHONES ============

create function public.push_on(p_endpoint text, p_p256dh text, p_auth text, p_lang text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  insert into public.push_targets values (p_endpoint, p_p256dh, p_auth, case when p_lang = 'en' then 'en' else 'de' end)
    on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, lang = excluded.lang;
end $$;

create function public.push_off(p_endpoint text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  delete from public.push_targets where endpoint = p_endpoint;
end $$;

-- The next three are only for the function "notify".
create function public.push_setup(p_url text, p_key text, p_public text, p_private jsonb) returns void
language sql security definer set search_path = '' as
$$ insert into public.push_sender (url, api_key, public_key, private_key) values (p_url, p_key, p_public, p_private)
   on conflict (id) do update set url = excluded.url, api_key = excluded.api_key $$;  -- the pair of keys never changes, the phones are tied to it

create function public.push_drop(p_endpoint text) returns void
language sql security definer set search_path = '' as
$$ delete from public.push_targets where endpoint = p_endpoint $$;

-- What has to be sent. Every booking is handed out once.
create function public.push_take() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare fresh jsonb;
begin
  with x as (
    update public.bookings set announced = true
    where not announced and not by_salon and status <> 'cancelled' and created_at > now() - interval '1 day' and exists (select 1 from public.push_sender)
    returning day, start_min, style, status
  ) select jsonb_agg(to_jsonb(x)) into fresh from x;
  return jsonb_build_object('sender', (select to_jsonb(s) from public.push_sender s), 'targets', (select jsonb_agg(to_jsonb(t)) from public.push_targets t), 'fresh', fresh);
end $$;

-- After every online booking the database calls the function. If that fails, the booking still counts.
create function public.announce() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(url := s.url, headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', s.api_key), timeout_milliseconds := 10000) from public.push_sender s;
  return null;
exception when others then return null; end $$;
create trigger announce after insert on public.bookings for each row when (not new.by_salon) execute function public.announce();
do $$ begin create extension if not exists pg_net with schema extensions; exception when others then raise notice 'pg_net is not available: %', sqlerrm; end $$;

-- ============ WHO MAY DO WHAT ============

do $$ declare t text; begin
  foreach t in array array['settings','services','lengths','opening_hours','closed_days','photos','bookings','entries','customer_notes','admins','push_sender','push_targets'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
  -- The panel edits these tables directly.
  foreach t in array array['settings','services','lengths','closed_days','photos','entries'] loop
    execute format('create policy "salon" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
revoke insert, delete on public.settings from authenticated;
-- Bookings are only written by the functions above, so every change passes the rules.
create policy "salon" on public.bookings for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, delete on public.bookings to authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;
grant usage on schema public to anon, authenticated;
grant execute on function public.site(), public.book(uuid, uuid, date, int, text, text, text, text) to anon, authenticated;
grant execute on function public.is_admin(), public.admin_book(uuid, date, int, int, text, int, text, text, text, boolean, boolean), public.set_status(uuid, text, int), public.finish(uuid[]),
  public.history(), public.save_note(text, text), public.forget(text), public.accounts(date, date), public.save_hours(jsonb), public.sort_services(uuid[]), public.set_cover(uuid), public.push_on(text, text, text, text), public.push_off(text) to authenticated;
grant usage on schema public to service_role;
grant execute on function public.push_setup(text, text, text, jsonb), public.push_drop(text), public.push_take() to service_role;

-- Photos: everyone can look, only the salon can add or delete.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('photos', 'photos', true, 5242880, array['image/jpeg','image/webp','image/png']) on conflict (id) do nothing;
create policy "salon photos" on storage.objects for all to authenticated
  using (bucket_id = 'photos' and public.is_admin()) with check (bucket_id = 'photos' and public.is_admin());

-- Privacy: one year after the appointment name, number and notes are removed, every night. Day, style and price stay for the accounts.
create function public.tidy() returns void
language sql security definer set search_path = '' as $$
  delete from public.bookings where day < current_date - 365 and (places <> 1 or status in ('pending', 'missed', 'cancelled'));
  update public.bookings set name = '', phone = '', note = '' where day < current_date - 365 and name <> '';
  delete from public.customer_notes n where not exists (select 1 from public.bookings b where b.name <> '' and public.person(b.phone, b.name) = n.key);
$$;
revoke execute on function public.tidy() from public, anon, authenticated;
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('tidy', '15 3 * * *', 'select public.tidy()');
exception when others then raise notice 'pg_cron is not available: %', sqlerrm; end $$;

-- ============ START VALUES ============
-- Prices, durations, hours and pictures are EXAMPLES. The salon changes them in the panel and then opens the website.

insert into public.settings (phone, email, street, city, maps_url, facebook) values
  ('+49 1521 0425855', 'Villageafrican@yahoo.com', 'Doktor-Todsen-Straße 7', '24937 Flensburg',
   'https://maps.app.goo.gl/wJfXRauGVb8HByVp6', 'https://www.facebook.com/p/African-Village-100063554831506/');
insert into public.services (sort, name, name_en, name_da, minutes, price_cents, by_length, photo) values
  (1, 'Box Braids', 'Box braids', 'Box braids', 240, 12000, true, 'images/box-braids.webp'),
  (2, 'Knotless Braids', 'Knotless braids', 'Knotless braids', 270, 15000, true, 'images/knotless-braids.webp'),
  (3, 'Cornrows', 'Cornrows', 'Cornrows', 90, 5000, false, 'images/cornrows.webp'),
  (4, 'Twists', 'Twists', 'Twists', 210, 11000, true, 'images/twists.webp'),
  (5, 'Dreadlocks pflegen', 'Dreadlock care', 'Pleje af dreadlocks', 120, 7000, false, 'images/dreadlocks.webp'),
  (6, 'Extensions', 'Hair extensions', 'Hair extensions', 180, 13000, false, 'images/extensions.webp');
insert into public.lengths (name, name_en, name_da, add_minutes, add_cents) values
  ('Schulterlang', 'Shoulder length', 'Skulderlængde', 0, 0),
  ('Rückenlang', 'Mid-back', 'Midt på ryggen', 60, 3000),
  ('Hüftlang', 'Waist length', 'Hoftelængde', 120, 6000);
insert into public.opening_hours select d, 600, 1200 from generate_series(1, 6) d;
-- Public holidays in Schleswig-Holstein 2027. Later years: one button in the panel.
insert into public.closed_days select unnest(array['2027-01-01','2027-03-26','2027-03-29','2027-05-01','2027-05-06',
  '2027-05-17','2027-10-03','2027-10-31','2027-12-25','2027-12-26']::date[]);
