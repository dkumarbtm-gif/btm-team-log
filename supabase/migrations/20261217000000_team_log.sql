-- BTM Team Log database (Supabase).
--
-- This file is the only thing that decides who can read and write what; the web page enforces
-- nothing. Reads go through row-level security; every write goes through a function below that
-- checks who is asking. The `authenticated` role gets no insert, update or delete on any table.
-- Tests: tests/db (npm test), run against this file on PGlite.
--
-- Sign-in must be Supabase's Microsoft (azure) provider, locked to BTM's tenant, with a
-- @btm-financial.com address. Keep every other sign-in method (email, phone, anonymous) switched off,
-- and keep Auth's "Confirm email" and "Secure email change" on. Who is asking is the email on the
-- account's Microsoft identity (btm.my_email), so changing an account's email grants nothing.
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

-- Who is asking: the email Microsoft vouched for when this account signed in (its azure identity),
-- and only while the token carries that same email. An account's own email can be changed through
-- Supabase's user settings; its Microsoft identity can't, so nobody can become someone else that way.
create function btm.my_email() returns text language sql stable security definer set search_path = '' as $$
  select lower(i.email) from auth.identities i
  where i.user_id = auth.uid() and i.provider = 'azure' and lower(i.email) = lower(auth.jwt() ->> 'email')
  limit 1
$$;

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

-- ---- Writing --------------------------------------------------------------------------------------
-- Every write is one of these functions. They run as the table owner (security definer) after
-- checking who is asking. Refusals raise 42501 (not allowed) or 22023 (not valid); the app checks
-- first, so people normally see its plain-English message instead.
create function btm.deny() returns void language plpgsql set search_path = '' as
  $$ begin raise exception 'Not allowed.' using errcode = '42501'; end $$;
create function btm.invalid(what text) returns void language plpgsql set search_path = '' as
  $$ begin raise exception 'Not valid: %', what using errcode = '22023'; end $$;
-- The patch is an object whose keys are all in `allowed`.
create function btm.only_keys(p jsonb, allowed text[]) returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'object' and not exists (select 1 from jsonb_object_keys(p) k where k <> all (allowed))
$$;

-- On every sign-in: creates the owner's record the first time, and stamps the sign-in time for
-- anyone on the team. Does nothing for people who aren't on the team.
create function public.ensure_me() returns void language plpgsql security definer set search_path = '' as $$
declare
  me text := btm.my_email();
  nm text := left(coalesce(nullif(btrim(auth.jwt() -> 'user_metadata' ->> 'full_name'), ''),
                           nullif(btrim(auth.jwt() -> 'user_metadata' ->> 'name'), ''), 'Owner'), 80);
begin
  if not btm.via_microsoft() then perform btm.deny(); end if;
  if me = btm.owner() then
    insert into public.people (email, name, admin, active, added_by) values (me, nm, true, true, me)
    on conflict (email) do nothing;
  end if;
  update public.people set last_sign_in_at = btm.now() where email = me and active;
end $$;

-- Each person: their own name, job title, phone and photo.
create function public.update_profile(p_patch jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not btm.on_team() then perform btm.deny(); end if;
  if not btm.only_keys(p_patch, array['name', 'title', 'phone', 'photo']) then perform btm.invalid('profile'); end if;
  update public.people set
    name = case when p_patch ? 'name' then p_patch ->> 'name' else name end,
    title = case when p_patch ? 'title' then p_patch ->> 'title' else title end,
    phone = case when p_patch ? 'phone' then p_patch ->> 'phone' else phone end,
    photo = case when p_patch ? 'photo' then p_patch ->> 'photo' else photo end
  where email = btm.my_email();
  if not found then perform btm.deny(); end if;
end $$;

-- Admins add people. New people start as plain members, unless the owner adds them as admin or Director.
create function public.add_person(p_email text, p_name text, p_admin boolean, p_director boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not btm.is_admin() then perform btm.deny(); end if;
  if (coalesce(p_admin, false) or coalesce(p_director, false)) and not btm.is_owner() then perform btm.deny(); end if;
  insert into public.people (email, name, admin, director, active, added_by)
  values (lower(btrim(p_email)), btrim(p_name), coalesce(p_admin, false), coalesce(p_director, false), true, btm.my_email());
end $$;

-- Admins change name, roles, on/off and team leader. Roles are given only after the person's first
-- sign-in (unless by the owner). A new leader must be switched on and have signed in; lead_since is
-- stamped whenever the leader changes. The owner always stays switched on and admin.
create function public.update_person(p_email text, p_patch jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  t public.people;
  leader public.people;
  new_lead text;
begin
  if not btm.is_admin() then perform btm.deny(); end if;
  if not btm.only_keys(p_patch, array['name', 'admin', 'director', 'active', 'lead']) then perform btm.invalid('person'); end if;
  select * into t from public.people where email = lower(p_email) for update;
  if not found then perform btm.invalid('person'); end if;
  if t.email = btm.owner()
     and ((p_patch ? 'active' and (p_patch ->> 'active')::boolean is distinct from true)
          or (p_patch ? 'admin' and (p_patch ->> 'admin')::boolean is distinct from true)) then
    perform btm.deny();
  end if;
  if ((p_patch ? 'admin' and coalesce((p_patch ->> 'admin')::boolean, false) and not t.admin)
      or (p_patch ? 'director' and coalesce((p_patch ->> 'director')::boolean, false) and not t.director))
     and t.last_sign_in_at is null and not btm.is_owner() then
    perform btm.deny();
  end if;
  update public.people set
    name = case when p_patch ? 'name' then btrim(p_patch ->> 'name') else name end,
    admin = case when p_patch ? 'admin' then (p_patch ->> 'admin')::boolean else admin end,
    director = case when p_patch ? 'director' then (p_patch ->> 'director')::boolean else director end,
    active = case when p_patch ? 'active' then (p_patch ->> 'active')::boolean else active end
  where email = t.email;
  if p_patch ? 'lead' then
    new_lead := lower(p_patch ->> 'lead');
    if new_lead is null then
      update public.people set lead = null, lead_name = null, lead_since = null where email = t.email;
    elsif new_lead is distinct from t.lead then
      select * into leader from public.people where email = new_lead;
      if not found or not leader.active or leader.last_sign_in_at is null or leader.email = t.email then
        perform btm.deny();
      end if;
      update public.people set lead = leader.email, lead_name = leader.name, lead_since = btm.now() where email = t.email;
    end if;
  end if;
end $$;

-- Only people with no log lines (added by mistake); others are switched off instead. Removing someone
-- also clears them as leader of anyone who names them.
create function public.remove_person(p_email text) returns void language plpgsql security definer set search_path = '' as $$
declare t public.people;
begin
  if not btm.is_admin() then perform btm.deny(); end if;
  select * into t from public.people where email = lower(p_email);
  if not found or t.email = btm.owner() or t.has_history then perform btm.deny(); end if;
  update public.people set lead = null, lead_name = null, lead_since = null where lead = t.email;
  delete from public.people where email = t.email;
end $$;

create function public.mark_invited(p_email text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not btm.is_admin() then perform btm.deny(); end if;
  update public.people set invited_at = btm.now() where email = lower(p_email);
  if not found then perform btm.invalid('person'); end if;
end $$;

create function public.add_project(p_name text) returns text language plpgsql security definer set search_path = '' as $$
declare new_id text;
begin
  if not btm.is_admin() then perform btm.deny(); end if;
  insert into public.projects (name, active, sort_order)
  values (btrim(p_name), true, (select coalesce(max(sort_order), 0) + 1 from public.projects))
  returning id into new_id;
  return new_id;
end $$;

create function public.update_project(p_id text, p_patch jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not btm.is_admin() then perform btm.deny(); end if;
  if not btm.only_keys(p_patch, array['name', 'active', 'sort_order']) then perform btm.invalid('project'); end if;
  update public.projects set
    name = case when p_patch ? 'name' then btrim(p_patch ->> 'name') else name end,
    active = case when p_patch ? 'active' then (p_patch ->> 'active')::boolean else active end,
    sort_order = case when p_patch ? 'sort_order' then (p_patch ->> 'sort_order')::integer else sort_order end
  where id = p_id;
  if not found then perform btm.invalid('project'); end if;
end $$;

-- The owner brings in their Daily Tracker history. Lines keep their tracker-… names, so running it
-- again adds nothing; earlier Up next lines (tracker-next-…) no longer in the list and still open are
-- marked done today. Never dated in the future.
create function public.import_history(p_projects jsonb, p_lines jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me text := btm.my_email();
  n_lines integer := jsonb_array_length(p_lines);
  n_added integer;
  n_closed integer;
begin
  if not btm.is_owner() then perform btm.deny(); end if;
  insert into public.projects (id, name, active, sort_order)
    select p ->> 'id', p ->> 'name', coalesce((p ->> 'active')::boolean, true), coalesce((p ->> 'order')::integer, 0)
    from jsonb_array_elements(p_projects) p
  on conflict (id) do nothing;
  if exists (select 1 from jsonb_array_elements(p_lines) l
             where coalesce(l ->> 'id', '') !~ '^tracker-'
                or (l ->> 'date')::date > btm.today()
                or (l ->> 'doneDate')::date > btm.today()) then
    perform btm.invalid('line');
  end if;
  with added as (
    insert into public.items (id, owner, text, status, project, date, target, done_date)
    select l ->> 'id', me, l ->> 'text', l ->> 'status', l ->> 'project', (l ->> 'date')::date,
           (l ->> 'target')::date, (l ->> 'doneDate')::date
    from jsonb_array_elements(p_lines) l
    on conflict (id) do nothing
    returning 1)
  select count(*) into n_added from added;
  with closed as (
    update public.items set status = 'done', done_date = btm.today(), updated_at = btm.now()
    where owner = me and id like 'tracker-next-%' and status <> 'done'
      and id not in (select l ->> 'id' from jsonb_array_elements(p_lines) l)
    returning 1)
  select count(*) into n_closed from closed;
  if n_added > 0 then update public.people set has_history = true where email = me; end if;
  return jsonb_build_object('added', n_added, 'skipped', n_lines - n_added, 'closed', n_closed);
end $$;

-- ---- Log lines ------------------------------------------------------------------------------------
-- The owner's lines may be up to 250 characters (history brought in from the Daily Tracker).
create function btm.max_text() returns integer language sql stable set search_path = '' as
  $$ select case when btm.is_owner() then 250 else 120 end $$;

-- A new line of your own, in the 7-day window. Only the owner may add lines before the window
-- (bringing in old history); nobody adds lines in the future.
create function public.add_item(p_text text, p_status text, p_project text, p_date date, p_target date) returns text
language plpgsql security definer set search_path = '' as $$
declare new_id text;
begin
  if not btm.on_team() then perform btm.deny(); end if;
  if p_date is null or p_date > btm.today() or (not btm.in_window(p_date) and not btm.is_owner()) then
    perform btm.deny();
  end if;
  if char_length(p_text) > btm.max_text() then perform btm.invalid('text'); end if;
  insert into public.items (owner, text, status, project, date, target, done_date)
  values (btm.my_email(), p_text, p_status, p_project, p_date, p_target, case when p_status = 'done' then p_date end)
  returning id into new_id;
  update public.people set has_history = true where email = btm.my_email() and not has_history;
  return new_id;
end $$;

-- Changing a line. Your own lines: in the window anything can change (the date stays in the window);
-- older lines that aren't done change status and target only, so carried-over work can finish; older
-- done lines are frozen. Assigned tasks: the person they were given to changes the status only;
-- admins and that person's current team leader change the words, project and due date while it isn't
-- done. done_date is the India day it's marked done, and clears when it leaves done.
create function public.update_item(p_id text, p_patch jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  o public.items;
  n public.items;
  me text := btm.my_email();
  in_window boolean;
begin
  if not btm.on_team() then perform btm.deny(); end if;
  if not btm.only_keys(p_patch, array['text', 'status', 'project', 'date', 'target']) then perform btm.invalid('line'); end if;
  select * into o from public.items where id = p_id for update;
  if not found then perform btm.invalid('line'); end if;
  n := o;
  if p_patch ? 'text' then n.text := p_patch ->> 'text'; end if;
  if p_patch ? 'status' then n.status := p_patch ->> 'status'; end if;
  if p_patch ? 'project' then n.project := p_patch ->> 'project'; end if;
  if p_patch ? 'date' then n.date := (p_patch ->> 'date')::date; end if;
  if p_patch ? 'target' then n.target := (p_patch ->> 'target')::date; end if;
  in_window := coalesce(btm.in_window(o.date) and btm.in_window(n.date), false);
  if o.owner = me then
    if n.text is distinct from o.text and char_length(n.text) > btm.max_text() then perform btm.invalid('text'); end if;
    if o.assigned_by is not null
       and (n.text is distinct from o.text or n.project is distinct from o.project
            or n.date is distinct from o.date or n.target is distinct from o.target) then
      perform btm.deny();
    end if;
    if not in_window
       and (o.status = 'done' or n.text is distinct from o.text or n.project is distinct from o.project
            or n.date is distinct from o.date) then
      perform btm.deny();
    end if;
  elsif o.assigned_by is not null and (btm.is_admin() or btm.leads(o.owner)) then
    if o.status = 'done' or n.status is distinct from o.status or n.date is distinct from o.date then perform btm.deny(); end if;
    if n.text is distinct from o.text and char_length(n.text) > 120 then perform btm.invalid('text'); end if;
  else
    perform btm.deny();
  end if;
  n.done_date := case when n.status <> 'done' then null when o.status <> 'done' then btm.today() else o.done_date end;
  update public.items set text = n.text, status = n.status, project = n.project, date = n.date, target = n.target,
    done_date = n.done_date, updated_at = btm.now()
  where id = o.id;
end $$;

-- Deleting a line: your own, if it's in the window or not done (never a task assigned to you).
-- Withdrawing a task: admins and the person's current team leader, while it isn't done. Its comments go too.
create function public.delete_item(p_id text) returns void language plpgsql security definer set search_path = '' as $$
declare o public.items;
begin
  if not btm.on_team() then perform btm.deny(); end if;
  select * into o from public.items where id = p_id for update;
  if not found then perform btm.invalid('line'); end if;
  if o.owner = btm.my_email() then
    if o.assigned_by is not null or not (btm.in_window(o.date) or o.status <> 'done') then perform btm.deny(); end if;
  elsif o.assigned_by is not null and (btm.is_admin() or btm.leads(o.owner)) then
    if o.status = 'done' then perform btm.deny(); end if;
  else
    perform btm.deny();
  end if;
  delete from public.items where id = o.id;
end $$;

-- ---- Assigned tasks, comments and the Inbox ---------------------------------------------------------
create function btm.my_name() returns text language sql stable security definer set search_path = '' as
  $$ select coalesce((select name from public.people where email = btm.my_email()), btm.my_email()) $$;

-- Admins assign to anyone switched on; team leaders to their own team; never to yourself. The task is
-- a line in the person's log, dated today (India time), planned, marked with who assigned it.
create function public.assign_task(p_to text, p_text text, p_project text, p_target date) returns text
language plpgsql security definer set search_path = '' as $$
declare
  t public.people;
  new_id text;
begin
  if not btm.on_team() then perform btm.deny(); end if;
  select * into t from public.people where email = lower(btrim(p_to));
  if not found or not t.active or t.email = btm.my_email() or not (btm.is_admin() or btm.leads(t.email)) then
    perform btm.deny();
  end if;
  if char_length(p_text) > 120 then perform btm.invalid('text'); end if;
  insert into public.items (owner, text, status, project, date, target, assigned_by, assigned_by_name)
  values (t.email, p_text, 'planned', p_project, btm.today(), p_target, btm.my_email(), btm.my_name())
  returning id into new_id;
  update public.people set has_history = true where email = t.email and not has_history;
  return new_id;
end $$;

-- Comments: the line's owner, their current team leader and admins write; anyone who can see the
-- line reads (Directors read only, except on their own lines). Up to 500 characters.
create function public.add_comment(p_item text, p_body text) returns text language plpgsql security definer set search_path = '' as $$
declare
  o public.items;
  new_id text;
begin
  if not btm.on_team() then perform btm.deny(); end if;
  select * into o from public.items where id = p_item for update;
  if not found then perform btm.invalid('line'); end if;
  if not (o.owner = btm.my_email() or btm.is_admin() or btm.leads(o.owner)) then perform btm.deny(); end if;
  insert into public.comments (item_id, author, author_name, body)
  values (o.id, btm.my_email(), btm.my_name(), btrim(p_body))
  returning id into new_id;
  update public.items set comment_count = comment_count + 1 where id = o.id;
  return new_id;
end $$;

-- Only the author deletes a comment; nobody edits one.
create function public.delete_comment(p_id text) returns void language plpgsql security definer set search_path = '' as $$
declare c public.comments;
begin
  if not btm.on_team() then perform btm.deny(); end if;
  select * into c from public.comments where id = p_id;
  if not found then perform btm.invalid('comment'); end if;
  if c.author <> btm.my_email() then perform btm.deny(); end if;
  delete from public.comments where id = c.id;
  update public.items set comment_count = greatest(comment_count - 1, 0) where id = c.item_id;
end $$;

create function public.mark_inbox_seen() returns void language plpgsql security definer set search_path = '' as $$
begin
  if not btm.on_team() then perform btm.deny(); end if;
  update public.people set inbox_seen_at = btm.now() where email = btm.my_email();
end $$;

-- New since you last opened the Inbox: tasks assigned to you, and comments by others on your lines or
-- on lines where you've commented. Newest first, at most 50. Runs with your own reading rights.
create function public.inbox() returns setof jsonb language sql stable security invoker set search_path = '' as $$
  with me as (
    select btm.my_email() as email,
           (select p.inbox_seen_at from public.people p where p.email = btm.my_email()) as seen
  )
  select x.e from (
    select jsonb_build_object('kind', 'task', 'at', i.created_at, 'item', to_jsonb(i), 'comment', null) as e, i.created_at as at
    from public.items i, me
    where i.owner = me.email and i.assigned_by is not null and i.assigned_by <> me.email
      and (me.seen is null or i.created_at > me.seen)
    union all
    select jsonb_build_object('kind', 'comment', 'at', c.created_at, 'item', to_jsonb(i), 'comment', to_jsonb(c)), c.created_at
    from public.comments c join public.items i on i.id = c.item_id, me
    where c.author <> me.email and (me.seen is null or c.created_at > me.seen)
      and (i.owner = me.email
           or exists (select 1 from public.comments mine where mine.item_id = i.id and mine.author = me.email))
  ) x
  order by x.at desc
  limit 50
$$;

-- ---- Who may call the functions -------------------------------------------------------------------
-- Supabase lets everyone run new functions by default; only signed-in people may run these.
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to authenticated;
