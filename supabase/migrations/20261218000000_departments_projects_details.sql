-- BTM Team Log: departments, adding a person with a team leader, personal projects, task details.
-- Applied on top of 20261217000000_team_log.sql (already live). New function parameters have defaults, so
-- the published website mostly keeps working until the new one goes live; publish straight after applying,
-- since its project list now shows only the projects people may use.

-- ---- Columns --------------------------------------------------------------------------------------
alter table public.people add column department text
  check (department is null or char_length(department) between 1 and 40);

-- Projects belong to one person now. Projects already there (the owner's Daily Tracker projects) are theirs.
alter table public.projects add column owner text;
update public.projects set owner = btm.owner() where owner is null;
-- Anyone could tag a line with those shared projects. A line someone else logged keeps its project: that
-- person gets their own copy of it (same name, order and on/off), and their lines move to the copy.
insert into public.projects (id, name, active, sort_order, owner)
select distinct md5(i.owner || '|' || p.id), p.name, p.active, p.sort_order, i.owner
from public.items i join public.projects p on p.id = i.project
where i.owner <> p.owner;
update public.items i set project = md5(i.owner || '|' || i.project)
from public.projects p
where p.id = i.project and p.owner <> i.owner;
alter table public.projects alter column owner set not null;
create index projects_owner on public.projects (owner);

-- Optional details under a line, several lines of text.
alter table public.items add column details text check (details is null or char_length(details) <= 1000);

-- A project's name is seen by whoever can see its owner's lines.
drop policy projects_read on public.projects;
create policy projects_read on public.projects for select to authenticated using (btm.can_see(owner));

-- A line's project: none, the old "Other", or one of the line owner's own projects.
create function btm.project_ok(p_project text, p_owner text) returns boolean language sql stable security definer set search_path = '' as $$
  select p_project is null or p_project = 'other'
      or exists (select 1 from public.projects pr where pr.id = p_project and pr.owner = p_owner)
$$;

-- ---- People ---------------------------------------------------------------------------------------
-- Admins add people, with a department and a team leader if they like. The leader must be switched on
-- and have signed in at least once. New people start as plain members, unless the owner adds them as
-- admin or Director.
drop function public.add_person(text, text, boolean, boolean);
create function public.add_person(p_email text, p_name text, p_admin boolean, p_director boolean,
                                  p_department text default null, p_lead text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e text := lower(btrim(p_email));
  leader public.people;
begin
  if not btm.is_admin() then perform btm.deny(); end if;
  if (coalesce(p_admin, false) or coalesce(p_director, false)) and not btm.is_owner() then perform btm.deny(); end if;
  if nullif(btrim(p_lead), '') is not null then
    select * into leader from public.people where email = lower(btrim(p_lead));
    if not found or not leader.active or leader.last_sign_in_at is null or leader.email = e then perform btm.deny(); end if;
  end if;
  insert into public.people (email, name, admin, director, active, added_by, department, lead, lead_name, lead_since)
  values (e, btrim(p_name), coalesce(p_admin, false), coalesce(p_director, false), true, btm.my_email(),
          nullif(btrim(p_department), ''), leader.email, leader.name,
          case when leader.email is not null then btm.now() end);
end $$;

-- Admins change name, department, roles, on/off and team leader. (As before, plus department.)
create or replace function public.update_person(p_email text, p_patch jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  t public.people;
  leader public.people;
  new_lead text;
begin
  if not btm.is_admin() then perform btm.deny(); end if;
  if not btm.only_keys(p_patch, array['name', 'admin', 'director', 'active', 'lead', 'department']) then perform btm.invalid('person'); end if;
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
    active = case when p_patch ? 'active' then (p_patch ->> 'active')::boolean else active end,
    department = case when p_patch ? 'department' then nullif(btrim(p_patch ->> 'department'), '') else department end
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

-- ---- Personal projects ----------------------------------------------------------------------------
-- Anyone on the team adds a project to their own list. A name they already have (ignoring case) is
-- reused (and brought back if it was retired) instead of added twice.
create or replace function public.add_project(p_name text) returns text language plpgsql security definer set search_path = '' as $$
declare
  me text := btm.my_email();
  n text := btrim(p_name);
  existing text;
  new_id text;
begin
  if not btm.on_team() then perform btm.deny(); end if;
  select id into existing from public.projects where owner = me and lower(name) = lower(n) limit 1;
  if existing is not null then
    update public.projects set active = true where id = existing and not active;
    return existing;
  end if;
  insert into public.projects (name, active, sort_order, owner)
  values (n, true, (select coalesce(max(sort_order), 0) + 1 from public.projects where owner = me), me)
  returning id into new_id;
  return new_id;
end $$;

-- Only a project's owner renames, retires or reorders it.
create or replace function public.update_project(p_id text, p_patch jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not btm.on_team() then perform btm.deny(); end if;
  if not btm.only_keys(p_patch, array['name', 'active', 'sort_order']) then perform btm.invalid('project'); end if;
  update public.projects set
    name = case when p_patch ? 'name' then btrim(p_patch ->> 'name') else name end,
    active = case when p_patch ? 'active' then (p_patch ->> 'active')::boolean else active end,
    sort_order = case when p_patch ? 'sort_order' then (p_patch ->> 'sort_order')::integer else sort_order end
  where id = p_id and owner = btm.my_email();
  if not found then perform btm.deny(); end if;
end $$;

-- The owner's Daily Tracker import: as before; its projects are the owner's own.
create or replace function public.import_history(p_projects jsonb, p_lines jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me text := btm.my_email();
  n_lines integer := jsonb_array_length(p_lines);
  n_added integer;
  n_closed integer;
begin
  if not btm.is_owner() then perform btm.deny(); end if;
  insert into public.projects (id, name, active, sort_order, owner)
    select p ->> 'id', p ->> 'name', coalesce((p ->> 'active')::boolean, true), coalesce((p ->> 'order')::integer, 0), me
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

-- ---- Lines: projects and details -----------------------------------------------------------------
drop function public.add_item(text, text, text, date, date);
create function public.add_item(p_text text, p_status text, p_project text, p_date date, p_target date,
                                p_details text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare new_id text;
begin
  if not btm.on_team() then perform btm.deny(); end if;
  if p_date is null or p_date > btm.today() or (not btm.in_window(p_date) and not btm.is_owner()) then
    perform btm.deny();
  end if;
  if char_length(p_text) > btm.max_text() then perform btm.invalid('text'); end if;
  if not btm.project_ok(p_project, btm.my_email()) then perform btm.invalid('project'); end if;
  insert into public.items (owner, text, status, project, date, target, done_date, details)
  values (btm.my_email(), p_text, p_status, p_project, p_date, p_target, case when p_status = 'done' then p_date end,
          nullif(p_details, ''))
  returning id into new_id;
  update public.people set has_history = true where email = btm.my_email() and not has_history;
  return new_id;
end $$;

-- As before, plus details (which follow the words' rules) and the project check.
create or replace function public.update_item(p_id text, p_patch jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  o public.items;
  n public.items;
  me text := btm.my_email();
  in_window boolean;
  wording boolean;
begin
  if not btm.on_team() then perform btm.deny(); end if;
  if not btm.only_keys(p_patch, array['text', 'status', 'project', 'date', 'target', 'details']) then perform btm.invalid('line'); end if;
  select * into o from public.items where id = p_id for update;
  if not found then perform btm.invalid('line'); end if;
  n := o;
  if p_patch ? 'text' then n.text := p_patch ->> 'text'; end if;
  if p_patch ? 'status' then n.status := p_patch ->> 'status'; end if;
  if p_patch ? 'project' then n.project := p_patch ->> 'project'; end if;
  if p_patch ? 'date' then n.date := (p_patch ->> 'date')::date; end if;
  if p_patch ? 'target' then n.target := (p_patch ->> 'target')::date; end if;
  if p_patch ? 'details' then n.details := nullif(p_patch ->> 'details', ''); end if;
  in_window := coalesce(btm.in_window(o.date) and btm.in_window(n.date), false);
  wording := n.text is distinct from o.text or n.project is distinct from o.project or n.details is distinct from o.details;
  if n.project is distinct from o.project and not btm.project_ok(n.project, o.owner) then perform btm.invalid('project'); end if;
  if o.owner = me then
    if n.text is distinct from o.text and char_length(n.text) > btm.max_text() then perform btm.invalid('text'); end if;
    if o.assigned_by is not null
       and (wording or n.date is distinct from o.date or n.target is distinct from o.target) then
      perform btm.deny();
    end if;
    if not in_window and (o.status = 'done' or wording or n.date is distinct from o.date) then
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
    done_date = n.done_date, details = n.details, updated_at = btm.now()
  where id = o.id;
end $$;

-- Assigning: as before, plus details, and the project must be one of the assignee's.
drop function public.assign_task(text, text, text, date);
create function public.assign_task(p_to text, p_text text, p_project text, p_target date, p_details text default null) returns text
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
  if not btm.project_ok(p_project, t.email) then perform btm.invalid('project'); end if;
  insert into public.items (owner, text, status, project, date, target, assigned_by, assigned_by_name, details)
  values (t.email, p_text, 'planned', p_project, btm.today(), p_target, btm.my_email(), btm.my_name(), nullif(p_details, ''))
  returning id into new_id;
  update public.people set has_history = true where email = t.email and not has_history;
  return new_id;
end $$;

-- ---- Who may call the functions -------------------------------------------------------------------
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to authenticated;
