-- BTM Team Log: the Task overview. Assigned tasks get a priority, blockers, dependencies, approvals, a
-- revised ETA and a change history, and departments get Project Managers.
-- Applied on top of the three earlier migrations (already live). The published website keeps working until
-- the new one goes live: new function parameters have defaults and the new patch keys are optional. (One
-- thing it can't do any more is move an assigned task's due date, which now needs a reason.)

-- ---- Project Managers -----------------------------------------------------------------------------
-- The departments whose assigned tasks this person manages. They see those tasks, never the people's logs.
create function btm.departments_ok(d text[]) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(cardinality(d) <= 10
     and not exists (select 1 from unnest(d) x where x is null or char_length(x) not between 1 and 40), false)
$$;
alter table public.people add column manages text[] not null default '{}' check (btm.departments_ok(manages));

-- A list of department names, trimmed, without blanks and repeats (ignoring case), in the order given.
create function btm.clean_departments(p jsonb) returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(x.d order by x.n), '{}') from (
    select distinct on (lower(btrim(v))) btrim(v) as d, n
    from jsonb_array_elements_text(p) with ordinality as t(v, n)
    where btrim(v) <> ''
    order by lower(btrim(v)), n) x
$$;

-- I'm the Project Manager of this person's department.
create function btm.runs_department_of(e text) returns boolean language sql stable security definer set search_path = '' as $$
  select btm.on_team() and exists (
    select 1 from public.people p join public.people m on m.email = btm.my_email()
    where p.email = e and exists (select 1 from unnest(m.manages) d where lower(d) = lower(p.department)))
$$;

-- Who may give this person tasks and manage the ones they have: admins, their team leader, and the
-- Project Manager of their department.
create function btm.manages(e text) returns boolean language sql stable set search_path = '' as
  $$ select btm.is_admin() or btm.leads(e) or btm.runs_department_of(e) $$;

-- A line, as before, and also an assigned task in a department I manage.
create function btm.can_see_line(p_owner text, p_assigned_by text) returns boolean language sql stable set search_path = '' as
  $$ select btm.can_see(p_owner) or (p_assigned_by is not null and btm.runs_department_of(p_owner)) $$;

-- ---- What a task carries --------------------------------------------------------------------------
-- Used by assigned tasks only; ordinary log lines keep the defaults.
alter table public.items
  add column priority text not null default 'P3' check (priority in ('P1', 'P2', 'P3')),
  add column latest_update text check (char_length(latest_update) between 1 and 500),
  -- What's holding it up, and who.
  add column blocker text check (char_length(blocker) between 1 and 300),
  add column depends_on text[] not null default '{}' check (cardinality(depends_on) <= 10 and array_position(depends_on, null) is null),
  add column dependency text check (char_length(dependency) between 1 and 300),
  -- Who has to approve it before it can go on; null when it isn't waiting for approval.
  add column approval_from text check (char_length(approval_from) between 1 and 80),
  add column waiting_on text check (char_length(waiting_on) between 1 and 120),
  add column resolve_by date,
  -- The first due date, once it has been changed, and why it last changed.
  add column original_eta date,
  add column eta_reason text check (char_length(eta_reason) between 1 and 300),
  -- When it was last given to someone (null: when it was created).
  add column assigned_at timestamptz;
create index items_depends_on on public.items using gin (depends_on);

-- ---- Change history -------------------------------------------------------------------------------
-- One row per changed field. Written only by the trigger below, whichever function made the change.
create table public.task_changes (
  id bigint generated always as identity primary key,
  item_id text not null references public.items (id) on delete cascade,
  at timestamptz not null default btm.now(),
  by_email text not null,
  by_name text not null,
  field text not null,
  from_value text,
  to_value text,
  note text
);
create index task_changes_item on public.task_changes (item_id, id);
alter table public.task_changes enable row level security;
create policy task_changes_read on public.task_changes for select to authenticated using (
  exists (select 1 from public.items i where i.id = item_id and btm.can_see_line(i.owner, i.assigned_by))
);
revoke all on public.task_changes from public, anon, authenticated;
grant select on public.task_changes to authenticated;
alter publication supabase_realtime add table public.task_changes;

create function btm.person_name(e text) returns text language sql stable security definer set search_path = '' as
  $$ select coalesce((select name from public.people where email = e), e) $$;
create function btm.task_names(ids text[]) returns text language sql stable security definer set search_path = '' as $$
  select string_agg(i.text, '; ' order by d.n)
  from unnest(ids) with ordinality as d(id, n) join public.items i on i.id = d.id and i.assigned_by is not null
$$;
revoke all on function btm.person_name(text), btm.task_names(text[]) from public, anon, authenticated;

-- The first due date is remembered when it changes, and forgotten when the task goes back to it.
create function btm.keep_original_eta() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.target is not null and old.original_eta is null then new.original_eta := old.target; end if;
  if new.target = new.original_eta then new.original_eta := null; end if;
  return new;
end $$;
create trigger items_original_eta before update on public.items for each row
  when (new.assigned_by is not null and new.target is distinct from old.target)
  execute function btm.keep_original_eta();

create function btm.record_task_changes() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  who text := coalesce(btm.my_email(), 'system');
  who_name text := coalesce(btm.my_name(), 'System');
begin
  if tg_op = 'INSERT' then
    insert into public.task_changes (item_id, by_email, by_name, field, to_value)
    values (new.id, who, who_name, 'created', btm.person_name(new.owner));
    return null;
  end if;
  insert into public.task_changes (item_id, by_email, by_name, field, from_value, to_value, note)
  select new.id, who, who_name, c.field, c.was, c.now, c.note
  from (values
    (1, 'text', old.text is distinct from new.text, old.text, new.text, null),
    (2, 'details', old.details is distinct from new.details, old.details, new.details, null),
    (3, 'priority', old.priority is distinct from new.priority, old.priority, new.priority, null),
    (4, 'owner', old.owner is distinct from new.owner, btm.person_name(old.owner), btm.person_name(new.owner), null),
    (5, 'target', old.target is distinct from new.target, old.target::text, new.target::text, new.eta_reason),
    (6, 'status', old.status is distinct from new.status, old.status, new.status, null),
    (7, 'latest_update', old.latest_update is distinct from new.latest_update, old.latest_update, new.latest_update, null),
    (8, 'blocker', old.blocker is distinct from new.blocker, old.blocker, new.blocker, null),
    (9, 'depends_on', old.depends_on is distinct from new.depends_on, btm.task_names(old.depends_on), btm.task_names(new.depends_on), null),
    (10, 'dependency', old.dependency is distinct from new.dependency, old.dependency, new.dependency, null),
    (11, 'approval', old.approval_from is distinct from new.approval_from, old.approval_from, new.approval_from, null),
    (12, 'waiting_on', old.waiting_on is distinct from new.waiting_on, old.waiting_on, new.waiting_on, null),
    (13, 'resolve_by', old.resolve_by is distinct from new.resolve_by, old.resolve_by::text, new.resolve_by::text, null)
  ) as c(n, field, changed, was, now, note)
  where c.changed
  order by c.n;
  return null;
end $$;
create trigger items_task_created after insert on public.items for each row
  when (new.assigned_by is not null) execute function btm.record_task_changes();
create trigger items_task_changed after update on public.items for each row
  when (new.assigned_by is not null) execute function btm.record_task_changes();

-- ---- Reading --------------------------------------------------------------------------------------
drop policy items_read on public.items;
create policy items_read on public.items for select to authenticated using (btm.can_see_line(owner, assigned_by));
drop policy comments_read on public.comments;
create policy comments_read on public.comments for select to authenticated using (
  exists (select 1 from public.items i where i.id = item_id and btm.can_see_line(i.owner, i.assigned_by))
);

-- The Task overview: every assigned task you can see that isn't completed, and those completed on or after
-- p_done_from (and the task p_also, however long ago it was completed). Each comes with its person's name and department, whether you manage it, and the name and
-- state of the tasks it's waiting for (the only thing shown about a task you couldn't open yourself).
create function public.task_board(p_done_from date, p_also text default null) returns setof jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(i) || jsonb_build_object(
    'owner_name', coalesce(p.name, i.owner),
    'owner_department', p.department,
    'can_manage', btm.manages(i.owner),
    'deps', coalesce((
      select jsonb_agg(jsonb_build_object('id', w.id, 'text', w.text, 'done', w.status = 'done', 'owner_name', btm.person_name(w.owner)) order by d.n)
      from unnest(i.depends_on) with ordinality as d(id, n) join public.items w on w.id = d.id and w.assigned_by is not null), '[]'::jsonb))
  from public.items i left join public.people p on p.email = i.owner
  where i.assigned_by is not null
    and (i.status <> 'done' or i.done_date >= coalesce(p_done_from, btm.today() - 30) or i.id = p_also)
    and btm.can_see_line(i.owner, i.assigned_by)
$$;

-- The people you may give tasks to: name, email and department only.
create function public.task_people() returns setof jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('email', p.email, 'name', p.name, 'department', p.department)
  from public.people p where p.active and btm.manages(p.email)
$$;

-- As before; a task given to you again counts from when it was given to you, and so do the comments on it.
create or replace function public.inbox() returns setof jsonb language sql stable security invoker set search_path = '' as $$
  with me as (
    select btm.my_email() as email,
           (select p.inbox_seen_at from public.people p where p.email = btm.my_email()) as seen
  )
  select x.e from (
    select jsonb_build_object('kind', 'task', 'at', coalesce(i.assigned_at, i.created_at), 'item', to_jsonb(i), 'comment', null) as e,
           coalesce(i.assigned_at, i.created_at) as at
    from public.items i, me
    where i.owner = me.email and i.assigned_by is not null and i.assigned_by <> me.email
      and (me.seen is null or coalesce(i.assigned_at, i.created_at) > me.seen)
    union all
    select jsonb_build_object('kind', 'comment', 'at', c.created_at, 'item', to_jsonb(i), 'comment', to_jsonb(c)), c.created_at
    from public.comments c join public.items i on i.id = c.item_id, me
    where c.author <> me.email and (me.seen is null or c.created_at > me.seen)
      and ((i.owner = me.email and (i.assigned_at is null or c.created_at > i.assigned_at))
           or exists (select 1 from public.comments mine where mine.item_id = i.id and mine.author = me.email))
  ) x
  order by x.at desc
  limit 50
$$;

-- ---- Giving and changing tasks --------------------------------------------------------------------
-- As before, plus a priority and a starting status. Project Managers assign inside their departments, and
-- admins and Project Managers may give themselves a task.
drop function public.assign_task(text, text, text, date, text);
create function public.assign_task(p_to text, p_text text, p_project text, p_target date, p_details text default null,
                                   p_priority text default 'P3', p_status text default 'planned') returns text
language plpgsql security definer set search_path = '' as $$
declare
  t public.people;
  new_id text;
begin
  if not btm.on_team() then perform btm.deny(); end if;
  select * into t from public.people where email = lower(btrim(p_to));
  if not found or not t.active or not btm.manages(t.email) then perform btm.deny(); end if;
  if char_length(p_text) > 120 then perform btm.invalid('text'); end if;
  if not btm.project_ok(p_project, t.email) then perform btm.invalid('project'); end if;
  insert into public.items (owner, text, status, project, date, target, done_date, assigned_by, assigned_by_name, details, priority)
  values (t.email, p_text, p_status, p_project, btm.today(), p_target, case when p_status = 'done' then btm.today() end,
          btm.my_email(), btm.my_name(), nullif(p_details, ''), p_priority)
  returning id into new_id;
  update public.people set has_history = true where email = t.email and not has_history;
  return new_id;
end $$;

-- The ids in a request: a list of plain text, or refused.
create function btm.id_list(p jsonb) returns text[] language plpgsql set search_path = '' as $$
begin
  if jsonb_typeof(p) is distinct from 'array' then perform btm.invalid('depends_on'); end if;
  if exists (select 1 from jsonb_array_elements(p) v where jsonb_typeof(v) <> 'string') then perform btm.invalid('depends_on'); end if;
  return array(select v.id from jsonb_array_elements_text(p) with ordinality as v(id, k) group by v.id order by min(v.k));
end $$;

-- Changing an assigned task. The person who has it changes its status, latest update, blockers,
-- dependencies and approvals. Whoever manages it changes those and its words, details, priority, due date
-- and person. The tasks it depends on are added (link) and removed (unlink) one by one, so two people doing
-- so at once both keep their change. Moving a due date needs a reason. A completed task has to be reopened first: by whoever
-- manages it at any time, by the person themself within 7 days.
create function public.update_task(p_id text, p_patch jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  o public.items;
  n public.items;
  t public.people;
  added text[] := '{}';
  manager boolean;
begin
  if not btm.on_team() then perform btm.deny(); end if;
  if not btm.only_keys(p_patch, array['text', 'details', 'priority', 'owner', 'target', 'eta_reason', 'status', 'latest_update',
      'blocker', 'link', 'unlink', 'dependency', 'approval_from', 'waiting_on', 'resolve_by']) then
    perform btm.invalid('task');
  end if;
  select * into o from public.items where id = p_id and assigned_by is not null for update;
  if not found then perform btm.invalid('task'); end if;
  manager := btm.manages(o.owner);
  if not manager and o.owner <> btm.my_email() then perform btm.deny(); end if;

  n := o;
  if p_patch ? 'text' then n.text := btrim(p_patch ->> 'text'); end if;
  if p_patch ? 'details' then n.details := nullif(btrim(p_patch ->> 'details'), ''); end if;
  if p_patch ? 'priority' then n.priority := p_patch ->> 'priority'; end if;
  if p_patch ? 'owner' then n.owner := lower(btrim(p_patch ->> 'owner')); end if;
  if p_patch ? 'target' then n.target := (p_patch ->> 'target')::date; end if;
  if p_patch ? 'status' then n.status := p_patch ->> 'status'; end if;
  if p_patch ? 'latest_update' then n.latest_update := nullif(btrim(p_patch ->> 'latest_update'), ''); end if;
  if p_patch ? 'blocker' then n.blocker := nullif(btrim(p_patch ->> 'blocker'), ''); end if;
  if p_patch ? 'dependency' then n.dependency := nullif(btrim(p_patch ->> 'dependency'), ''); end if;
  if p_patch ? 'waiting_on' then n.waiting_on := nullif(btrim(p_patch ->> 'waiting_on'), ''); end if;
  if p_patch ? 'resolve_by' then n.resolve_by := (p_patch ->> 'resolve_by')::date; end if;
  if p_patch ? 'approval_from' then n.approval_from := nullif(btrim(p_patch ->> 'approval_from'), ''); end if;
  if p_patch ? 'unlink' then
    n.depends_on := array(select d.id from unnest(n.depends_on) with ordinality as d(id, k)
                          where not d.id = any (btm.id_list(p_patch -> 'unlink')) order by d.k);
  end if;
  if p_patch ? 'link' then
    added := array(select l.id from unnest(btm.id_list(p_patch -> 'link')) with ordinality as l(id, k)
                   where not l.id = any (n.depends_on) order by l.k);
    n.depends_on := n.depends_on || added;
  end if;

  if not manager and (n.text is distinct from o.text or n.details is distinct from o.details or n.priority is distinct from o.priority
                      or n.owner is distinct from o.owner or n.target is distinct from o.target) then
    perform btm.deny();
  end if;
  if n.text is distinct from o.text and char_length(n.text) > 120 then perform btm.invalid('text'); end if;
  if o.status = 'done' then
    if n.status = 'done' and n is distinct from o then perform btm.deny(); end if;
    if not manager and n is distinct from o and not btm.in_window(o.done_date) then perform btm.deny(); end if;
  end if;

  if n.target is distinct from o.target then
    n.eta_reason := nullif(btrim(p_patch ->> 'eta_reason'), '');
    if (o.target is not null or o.original_eta is not null) and n.eta_reason is null then perform btm.invalid('eta_reason'); end if;
  end if;

  if n.owner is distinct from o.owner then
    select * into t from public.people where email = n.owner;
    if not found or not t.active or not btm.manages(t.email) then perform btm.deny(); end if;
    n.project := null; -- projects are each person's own
    n.assigned_by := btm.my_email();
    n.assigned_by_name := btm.my_name();
    n.assigned_at := btm.now();
    n.date := btm.today(); -- it's in their day from today
    update public.people set has_history = true where email = t.email and not has_history;
  end if;

  if cardinality(added) > 0 then
    -- A new link must be another task you can see.
    if exists (select 1 from unnest(added) a(id)
               where not exists (select 1 from public.items w where w.id = a.id and w.assigned_by is not null
                                 and btm.can_see_line(w.owner, w.assigned_by))) then
      perform btm.invalid('depends_on');
    end if;
    -- One at a time, so two links made at the same moment can't close a loop between them.
    perform pg_advisory_xact_lock(hashtext('btm.task_links'));
    if exists (with recursive needs(id) as (
                 select unnest(n.depends_on)
                 union
                 select unnest(w.depends_on) from public.items w join needs on w.id = needs.id)
               select 1 from needs where id = o.id) then
      raise exception 'These tasks would be waiting for each other.' using errcode = 'BTM01';
    end if;
  end if;

  if n is not distinct from o then return; end if;
  n.done_date := case when n.status <> 'done' then null when o.status <> 'done' then btm.today() else o.done_date end;
  update public.items set text = n.text, details = n.details, priority = n.priority, owner = n.owner, project = n.project, date = n.date,
    assigned_by = n.assigned_by, assigned_by_name = n.assigned_by_name, assigned_at = n.assigned_at,
    target = n.target, eta_reason = n.eta_reason, status = n.status, done_date = n.done_date,
    latest_update = n.latest_update, blocker = n.blocker, depends_on = n.depends_on, dependency = n.dependency,
    approval_from = n.approval_from, waiting_on = n.waiting_on,
    resolve_by = n.resolve_by, updated_at = btm.now()
  where id = o.id;
end $$;

-- As before, and moving an assigned task's due date here needs a reason too.
create or replace function public.update_item(p_id text, p_patch jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  o public.items;
  n public.items;
  me text := btm.my_email();
  in_window boolean;
  wording boolean;
begin
  if not btm.on_team() then perform btm.deny(); end if;
  if not btm.only_keys(p_patch, array['text', 'status', 'project', 'date', 'target', 'details', 'eta_reason']) then perform btm.invalid('line'); end if;
  select * into o from public.items where id = p_id for update;
  if not found then perform btm.invalid('line'); end if;
  n := o;
  if p_patch ? 'text' then n.text := p_patch ->> 'text'; end if;
  if p_patch ? 'status' then n.status := p_patch ->> 'status'; end if;
  if p_patch ? 'project' then n.project := p_patch ->> 'project'; end if;
  if p_patch ? 'date' then n.date := (p_patch ->> 'date')::date; end if;
  if p_patch ? 'target' then n.target := (p_patch ->> 'target')::date; end if;
  if p_patch ? 'details' then n.details := nullif(p_patch ->> 'details', ''); end if;
  if o.assigned_by is not null and n.target is distinct from o.target then
    n.eta_reason := nullif(btrim(p_patch ->> 'eta_reason'), '');
    if (o.target is not null or o.original_eta is not null) and n.eta_reason is null then perform btm.invalid('eta_reason'); end if;
  end if;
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
    done_date = n.done_date, details = n.details, eta_reason = n.eta_reason, updated_at = btm.now()
  where id = o.id;
end $$;

-- As before for your own lines. An assigned task is withdrawn by whoever manages it while it isn't
-- completed; tasks that were waiting for it stop waiting.
create or replace function public.delete_item(p_id text) returns void language plpgsql security definer set search_path = '' as $$
declare o public.items;
begin
  if not btm.on_team() then perform btm.deny(); end if;
  select * into o from public.items where id = p_id for update;
  if not found then perform btm.invalid('line'); end if;
  if o.assigned_by is not null then
    if o.status = 'done' or not btm.manages(o.owner) then perform btm.deny(); end if;
    update public.items set depends_on = array_remove(depends_on, o.id) where depends_on @> array[o.id];
  elsif o.owner <> btm.my_email() or not (btm.in_window(o.date) or o.status <> 'done') then
    perform btm.deny();
  end if;
  delete from public.items where id = o.id;
end $$;

-- As before, and Project Managers comment on their departments' assigned tasks.
create or replace function public.add_comment(p_item text, p_body text) returns text language plpgsql security definer set search_path = '' as $$
declare
  o public.items;
  new_id text;
begin
  if not btm.on_team() then perform btm.deny(); end if;
  select * into o from public.items where id = p_item for update;
  if not found then perform btm.invalid('line'); end if;
  if not (o.owner = btm.my_email() or btm.is_admin() or btm.leads(o.owner)
          or (o.assigned_by is not null and btm.runs_department_of(o.owner))) then perform btm.deny(); end if;
  insert into public.comments (item_id, author, author_name, body)
  values (o.id, btm.my_email(), btm.my_name(), btrim(p_body))
  returning id into new_id;
  update public.items set comment_count = comment_count + 1 where id = o.id;
  return new_id;
end $$;

-- ---- People ---------------------------------------------------------------------------------------
-- As before, plus the departments someone is Project Manager of. Like the other roles, it's given only
-- after the person's first sign-in, unless by the owner.
create or replace function public.update_person(p_email text, p_patch jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  t public.people;
  leader public.people;
  new_lead text;
  new_manages text[];
begin
  if not btm.is_admin() then perform btm.deny(); end if;
  if not btm.only_keys(p_patch, array['name', 'admin', 'director', 'active', 'lead', 'department', 'manages']) then perform btm.invalid('person'); end if;
  if p_patch ? 'manages' and jsonb_typeof(p_patch -> 'manages') <> 'array' then perform btm.invalid('manages'); end if;
  select * into t from public.people where email = lower(p_email) for update;
  if not found then perform btm.invalid('person'); end if;
  if t.email = btm.owner()
     and ((p_patch ? 'active' and (p_patch ->> 'active')::boolean is distinct from true)
          or (p_patch ? 'admin' and (p_patch ->> 'admin')::boolean is distinct from true)) then
    perform btm.deny();
  end if;
  new_manages := case when p_patch ? 'manages' then btm.clean_departments(p_patch -> 'manages') else t.manages end;
  if ((p_patch ? 'admin' and coalesce((p_patch ->> 'admin')::boolean, false) and not t.admin)
      or (p_patch ? 'director' and coalesce((p_patch ->> 'director')::boolean, false) and not t.director)
      or not (new_manages <@ t.manages))
     and t.last_sign_in_at is null and not btm.is_owner() then
    perform btm.deny();
  end if;
  update public.people set
    name = case when p_patch ? 'name' then btrim(p_patch ->> 'name') else name end,
    admin = case when p_patch ? 'admin' then (p_patch ->> 'admin')::boolean else admin end,
    director = case when p_patch ? 'director' then (p_patch ->> 'director')::boolean else director end,
    active = case when p_patch ? 'active' then (p_patch ->> 'active')::boolean else active end,
    department = case when p_patch ? 'department' then nullif(btrim(p_patch ->> 'department'), '') else department end,
    manages = new_manages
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

-- ---- Who may call the functions -------------------------------------------------------------------
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to authenticated;
