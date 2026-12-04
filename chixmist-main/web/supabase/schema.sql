-- ChixMist database schema for Supabase.
-- Run once in Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Safe to re-run: it drops nothing that holds data except the helper functions/policies it recreates.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- One row per login (created automatically on sign-up by the trigger below).
create table if not exists public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  full_name      text,
  email          text,
  role           text not null default 'driver' check (role in ('admin', 'operator', 'driver')),
  employee_id    text,
  contact_number text,
  address        text,
  age            int,
  id_number      text,
  operator_id    uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now()
);
alter table public.profiles add column if not exists operator_id uuid references public.profiles (id) on delete set null;

-- One row per transport truck / main controller.
create table if not exists public.trucks (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique,               -- e.g. TRK-0123
  plate_number text,
  name         text,
  driver_id    uuid references public.profiles (id) on delete set null,
  zones        smallint not null default 4,
  device_key   text not null unique default encode(gen_random_bytes(24), 'hex'),
  last_seen_at timestamptz,
  created_at   timestamptz not null default now()
);

create table if not exists public.trips (
  id                  uuid primary key default gen_random_uuid(),
  truck_id            uuid not null references public.trucks (id) on delete cascade,
  driver_id           uuid references public.profiles (id) on delete set null,
  start_time          timestamptz not null default now(),
  end_time            timestamptz,
  departure_point     text,
  destination         text,
  num_chickens        int,
  departure_weight_kg numeric(10, 2),
  arrival_weight_kg   numeric(10, 2),
  status              text not null default 'in_progress'
                      check (status in ('in_progress', 'completed', 'cancelled')),
  notes               text,
  created_by          uuid references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now()
);
create index if not exists trips_truck_start_idx on public.trips (truck_id, start_time desc);

-- Zone readings uploaded by the main controller ("type":"reading" lines of queue.jsonl).
create table if not exists public.readings (
  id            bigint generated always as identity primary key,
  truck_id      uuid not null references public.trucks (id) on delete cascade,
  trip_id       uuid references public.trips (id) on delete set null,
  zone          smallint not null,
  temperature_c real not null,
  humidity_pct  real not null,
  thi           real not null,
  thi_class     text,
  recorded_at   timestamptz not null,
  boot          int not null default 0,
  uptime_s      int not null default 0,
  unique (truck_id, boot, uptime_s, zone)          -- re-uploads are ignored
);
create index if not exists readings_truck_time_idx on public.readings (truck_id, recorded_at desc);
create index if not exists readings_trip_idx on public.readings (trip_id);

-- Every other queued record: warning, mist, auto, manual, node, system, boot, settings.
create table if not exists public.events (
  id          bigint generated always as identity primary key,
  truck_id    uuid not null references public.trucks (id) on delete cascade,
  trip_id     uuid references public.trips (id) on delete set null,
  type        text not null,
  level       text,                                -- warnings: Optimal | Caution | Extreme
  zones_count smallint,
  payload     jsonb not null default '{}'::jsonb,
  recorded_at timestamptz not null,
  is_read     boolean not null default false,
  dedupe_key  text not null,
  unique (truck_id, dedupe_key)
);
create index if not exists events_truck_time_idx on public.events (truck_id, recorded_at desc);

-- Live state of each main controller, overwritten on every check-in (every ~15 s).
create table if not exists public.device_status (
  truck_id     uuid primary key references public.trucks (id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  outputs      smallint not null default 0,          -- bit i = output i is ON (Pump 1, Pump 2)
  manual       smallint not null default 0,          -- bit i = output i was switched on by hand
  system_on    boolean not null default true,
  misting      boolean not null default false,
  signal       smallint,                             -- 4G signal, 0-31
  boot         int,
  uptime_s     int
);

-- Remote pump commands from the dashboard. The controller picks them up on
-- its next check-in and reports back done/failed. Unanswered commands expire after 2 min.
create table if not exists public.commands (
  id         bigint generated always as identity primary key,
  truck_id   uuid not null references public.trucks (id) on delete cascade,
  output     smallint,                               -- 0-3, null for all_off
  action     text not null check (action in ('on', 'off', 'all_off')),
  status     text not null default 'pending' check (status in ('pending', 'sent', 'done', 'failed', 'expired')),
  result     text,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  sent_at    timestamptz,
  done_at    timestamptz
);
create index if not exists commands_truck_idx on public.commands (truck_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('admin', 'operator') from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false)
$$;

-- True when the signed-in user is the driver assigned to the truck.
create or replace function public.drives_truck(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.trucks tr
    where tr.id = t
      and (
        tr.driver_id = auth.uid()
        or exists (
          select 1 from public.profiles p
          where p.id = tr.driver_id and p.operator_id = auth.uid()
        )
      )
  )
$$;

-- Create a profile for every new auth user.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    -- Only the server (service role) may create non-driver accounts via metadata.
    case when new.raw_app_meta_data ->> 'role' in ('admin', 'operator', 'driver')
         then new.raw_app_meta_data ->> 'role' else 'driver' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Non-admins cannot change anyone's role (including their own).
create or replace function public.protect_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_admin() then
    raise exception 'Only an admin can change roles';
  end if;
  return new;
end $$;

drop trigger if exists profiles_protect_role on public.profiles;
create trigger profiles_protect_role
  before update on public.profiles
  for each row execute function public.protect_role();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- Staff (admin/operator) see everything; drivers see their own truck's data.
-- The device ingest API uses the service role key and bypasses RLS.
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.trucks   enable row level security;
alter table public.trips    enable row level security;
alter table public.readings enable row level security;
alter table public.events   enable row level security;
alter table public.device_status enable row level security;
alter table public.commands enable row level security;

drop policy if exists device_status_select on public.device_status;
create policy device_status_select on public.device_status for select to authenticated
  using (public.is_staff() or public.drives_truck(truck_id));

-- Everyone who can see the truck sees its commands; only staff can send them.
drop policy if exists commands_select on public.commands;
create policy commands_select on public.commands for select to authenticated
  using (public.is_staff() or public.drives_truck(truck_id));
drop policy if exists commands_insert on public.commands;
create policy commands_insert on public.commands for insert to authenticated
  with check (public.is_admin() and status = 'pending');

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or public.is_staff()
    or operator_id = auth.uid()
    or exists (select 1 from public.trucks t where t.driver_id = profiles.id and t.driver_id = auth.uid())
  );
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (
    id = auth.uid()
    or public.is_admin()
    or (public.my_role() = 'operator' and role = 'driver' and operator_id = auth.uid())
  )
  with check (
    id = auth.uid()
    or public.is_admin()
    or (public.my_role() = 'operator' and role = 'driver' and operator_id = auth.uid())
  );
drop policy if exists profiles_delete on public.profiles;
create policy profiles_delete on public.profiles for delete to authenticated
  using (public.is_admin());

drop policy if exists trucks_select on public.trucks;
create policy trucks_select on public.trucks for select to authenticated
  using (
    public.is_staff()
    or driver_id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = trucks.driver_id and p.operator_id = auth.uid())
  );
drop policy if exists trucks_write on public.trucks;
create policy trucks_write on public.trucks for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists trips_select on public.trips;
create policy trips_select on public.trips for select to authenticated
  using (public.is_staff() or public.drives_truck(truck_id));
drop policy if exists trips_write on public.trips;
create policy trips_write on public.trips for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists readings_select on public.readings;
create policy readings_select on public.readings for select to authenticated
  using (public.is_staff() or public.drives_truck(truck_id));

drop policy if exists events_select on public.events;
create policy events_select on public.events for select to authenticated
  using (public.is_staff() or public.drives_truck(truck_id));
drop policy if exists events_mark_read on public.events;
create policy events_mark_read on public.events for update to authenticated
  using (public.is_staff() or public.drives_truck(truck_id))
  with check (public.is_staff() or public.drives_truck(truck_id));

-- Hide the device key from everyone but admins (column privilege).
revoke select on public.trucks from authenticated;
grant select (id, code, plate_number, name, driver_id, zones, last_seen_at, created_at)
  on public.trucks to authenticated;

-- Admin-only: read a truck's device key.
create or replace function public.truck_device_key(t uuid) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return (select device_key from public.trucks where id = t);
end $$;

-- Admin-only: issue a new device key (old one stops working).
create or replace function public.rotate_device_key(t uuid) returns text
language plpgsql security definer set search_path = public as $$
declare k text := encode(gen_random_bytes(24), 'hex');
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update public.trucks set device_key = k where id = t;
  return k;
end $$;

-- ---------------------------------------------------------------------------
-- Realtime: push new readings/events/trips to the open dashboards.
-- ---------------------------------------------------------------------------
do $$
begin
  begin alter publication supabase_realtime add table public.readings; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.events;   exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.trips;    exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.device_status; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.commands; exception when duplicate_object then null; end;
end $$;

-- ---------------------------------------------------------------------------
-- After your first sign-up, make yourself admin (replace the email):
--   update public.profiles set role = 'admin' where email = 'you@example.com';
-- ---------------------------------------------------------------------------
