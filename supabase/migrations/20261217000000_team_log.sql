-- BTM Team Log database (Supabase).
--
-- This file is the only thing that decides who can read and write what; the web page enforces
-- nothing. Reads go through row-level security; every write goes through a function below that
-- checks who is asking. The `authenticated` role gets no insert, update or delete on any table.
-- Tests: tests/db (npm test), run against this file on PGlite.
--
-- Sign-in must be Supabase's Microsoft (azure) provider, locked to BTM's tenant, with a
-- @btm-financial.com address. Keep every other sign-in method (email, phone, anonymous) switched off.
-- As a second guard, other admins can give roles (admin, Director) only after a person's first
-- sign-in; only the owner can make someone admin or Director straight away.

-- ---- Helpers --------------------------------------------------------------------------------------
create schema if not exists btm;
grant usage on schema btm to authenticated;

-- The clock. Tests fix it with the btm.now setting; clients can't set it (PostgREST runs no SET).
create function btm.now() returns timestamptz language sql stable set search_path = '' as
  $$ select coalesce(nullif(current_setting('btm.now', true), '')::timestamptz, pg_catalog.now()) $$;

-- Days are India-time dates.
create function btm.today() returns date language sql stable set search_path = '' as
  $$ select (btm.now() at time zone 'Asia/Kolkata')::date $$;

-- Keep these two in step with src/lib/access.ts.
create function btm.owner() returns text language sql immutable set search_path = '' as
  $$ select 'dkumar@btm-financial.com'::text $$;
create function btm.btm_address(e text) returns boolean language sql immutable set search_path = '' as
  $$ select coalesce(e ~ '^[^@]+@btm-financial[.]com$', false) $$;

create function btm.my_email() returns text language sql stable set search_path = '' as
  $$ select lower(auth.jwt() ->> 'email') $$;

-- Signed in with Microsoft (BTM's tenant only, set in Supabase's Azure provider) with a BTM address.
create function btm.via_microsoft() returns boolean language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'provider' = 'azure', false)
     and btm.btm_address(btm.my_email())
$$;

create function btm.is_owner() returns boolean language sql stable set search_path = '' as
  $$ select btm.via_microsoft() and btm.my_email() = btm.owner() $$;

-- ---- Tables ---------------------------------------------------------------------------------------
create table public.people (
  email text primary key check (email = lower(email) and btm.btm_address(email)),
  name text not null check (char_length(name) between 1 and 80),
  admin boolean not null default false,
  director boolean not null default false,
  active boolean not null default true,
  added_at timestamptz not null default btm.now(),
  added_by text not null,
  invited_at timestamptz,
  last_sign_in_at timestamptz,
  -- True once the person has any line; people with history are switched off, never removed.
  has_history boolean not null default false,
  -- Their team leader (one per person), the leader's name, and when they were set.
  lead text,
  lead_name text,
  lead_since timestamptz,
  -- Profile, edited by the person themself. The photo is a small JPEG the app shrinks to 160 px.
  title text check (title is null or char_length(title) <= 80),
  phone text check (phone is null or (char_length(phone) <= 30 and phone ~ '^[0-9+() .-]*$')),
  photo text check (photo is null or (char_length(photo) < 40000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$')),
  -- When they last opened their Inbox.
  inbox_seen_at timestamptz,
  check ((lead is null and lead_name is null and lead_since is null)
      or (lead is not null and lead <> email and btm.btm_address(lead)
          and char_length(lead_name) between 1 and 80 and lead_since is not null))
);

create table public.items (
  id text primary key default gen_random_uuid()::text,
  owner text not null,
  text text not null check (char_length(text) between 3 and 250),
  status text not null check (status in ('done', 'progress', 'planned', 'waiting')),
  project text check (project is null or char_length(project) <= 40),
  date date not null,
  target date,
  done_date date,
  created_at timestamptz not null default btm.now(),
  updated_at timestamptz not null default btm.now(),
  -- Set when an admin or team leader assigned this line to its owner.
  assigned_by text,
  assigned_by_name text,
  comment_count integer not null default 0 check (comment_count >= 0),
  check ((status = 'done') = (done_date is not null)),
  check (done_date is null or done_date >= date),
  check ((assigned_by is null) = (assigned_by_name is null))
);
create index items_owner_date on public.items (owner, date);
create index items_owner_done on public.items (owner, done_date);
create index items_owner_status on public.items (owner, status);

create table public.projects (
  id text primary key default gen_random_uuid()::text,
  name text not null check (char_length(name) between 1 and 40),
  active boolean not null default true,
  sort_order integer not null default 0
);

create table public.comments (
  id text primary key default gen_random_uuid()::text,
  item_id text not null references public.items (id) on delete cascade,
  author text not null,
  author_name text not null,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default btm.now()
);
create index comments_item on public.comments (item_id, created_at);

-- ---- Who is asking (needs the people table) ------------------------------------------------
create function btm.on_team() returns boolean language sql stable security definer set search_path = '' as $$
  select btm.via_microsoft() and (
    btm.my_email() = btm.owner()
    or exists (select 1 from public.people p where p.email = btm.my_email() and p.active))
$$;

create function btm.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select btm.on_team() and (
    btm.is_owner() or exists (select 1 from public.people p where p.email = btm.my_email() and p.admin))
$$;

create function btm.sees_all() returns boolean language sql stable security definer set search_path = '' as $$
  select btm.on_team() and (
    btm.is_owner() or exists (select 1 from public.people p where p.email = btm.my_email() and (p.admin or p.director)))
$$;

-- Team leaders: the person whose record names me as their leader, set after my current record was
-- created (so a leader who was removed and added again doesn't get their old team back).
create function btm.leads(e text) returns boolean language sql stable security definer set search_path = '' as $$
  select btm.on_team() and exists (
    select 1 from public.people p join public.people m on m.email = btm.my_email()
    where p.email = e and p.lead = btm.my_email() and p.lead_since > m.added_at)
$$;

create function btm.can_see(owner text) returns boolean language sql stable set search_path = '' as
  $$ select btm.on_team() and (owner = btm.my_email() or btm.sees_all() or btm.leads(owner)) $$;

-- Today and the 6 days before it.
create function btm.in_window(d date) returns boolean language sql stable set search_path = '' as
  $$ select d <= btm.today() and d > btm.today() - 7 $$;

grant execute on all functions in schema btm to authenticated;

-- ---- Reading --------------------------------------------------------------------------------------
alter table public.people enable row level security;
alter table public.items enable row level security;
alter table public.projects enable row level security;
alter table public.comments enable row level security;

-- Your own record (even when switched off, so the app can say why); Directors and admins read
-- everyone; team leaders read the people who name them as leader.
create policy people_read on public.people for select to authenticated using (
  (btm.via_microsoft() and email = btm.my_email())
  or btm.sees_all()
  or (btm.on_team() and lead = btm.my_email())
);

create policy items_read on public.items for select to authenticated using (btm.can_see(owner));

create policy projects_read on public.projects for select to authenticated using (btm.on_team());

create policy comments_read on public.comments for select to authenticated using (
  exists (select 1 from public.items i where i.id = item_id and btm.can_see(i.owner))
);

revoke all on public.people, public.items, public.projects, public.comments from public, anon, authenticated;
grant select on public.people, public.items, public.projects, public.comments to authenticated;

-- Live updates in the app.
alter publication supabase_realtime add table public.people, public.items, public.projects, public.comments;
