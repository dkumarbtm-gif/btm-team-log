-- BTM Team Log: a description and links on each project, set by its owner, and filled in from the owner's
-- Daily Tracker import where still empty. Applied on top of the two earlier migrations (already live).
-- The published website keeps working: the new keys and fields are optional.

-- Up to 5 links, each a label (1-40 characters) and an http(s) address (up to 500 characters).
create function btm.links_ok(p jsonb) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(p) = 'array' and jsonb_array_length(p) <= 5
     and not exists (
       select 1 from jsonb_array_elements(p) l
       where case when jsonb_typeof(l) <> 'object' then true
             else exists (select 1 from jsonb_object_keys(l) k where k not in ('label', 'url'))
               or jsonb_typeof(l -> 'label') is distinct from 'string'
               or jsonb_typeof(l -> 'url') is distinct from 'string'
               or char_length(btrim(l ->> 'label')) not between 1 and 40
               or char_length(l ->> 'url') > 500
               or (l ->> 'url') !~* '^https?://[^[:space:]/]+'
             end), false)
$$;

-- The same links, with labels and addresses trimmed.
create function btm.clean_links(p jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('label', btrim(l ->> 'label'), 'url', btrim(l ->> 'url')) order by n), '[]'::jsonb)
  from jsonb_array_elements(p) with ordinality as t(l, n)
$$;

alter table public.projects add column description text check (description is null or char_length(description) <= 300);
alter table public.projects add column links jsonb not null default '[]'::jsonb check (btm.links_ok(links));
-- Set once the owner saves a description or links (even clearing them): the import then leaves them alone.
alter table public.projects add column details_edited boolean not null default false;

-- Only a project's owner renames, retires, reorders or describes it.
create or replace function public.update_project(p_id text, p_patch jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not btm.on_team() then perform btm.deny(); end if;
  if not btm.only_keys(p_patch, array['name', 'active', 'sort_order', 'description', 'links']) then perform btm.invalid('project'); end if;
  if p_patch ? 'description' and char_length(btrim(coalesce(p_patch ->> 'description', ''))) > 300 then perform btm.invalid('project'); end if;
  if p_patch ? 'links' and not btm.links_ok(p_patch -> 'links') then perform btm.invalid('project'); end if;
  update public.projects set
    name = case when p_patch ? 'name' then btrim(p_patch ->> 'name') else name end,
    active = case when p_patch ? 'active' then (p_patch ->> 'active')::boolean else active end,
    sort_order = case when p_patch ? 'sort_order' then (p_patch ->> 'sort_order')::integer else sort_order end,
    description = case when p_patch ? 'description' then nullif(btrim(p_patch ->> 'description'), '') else description end,
    links = case when p_patch ? 'links' then btm.clean_links(p_patch -> 'links') else links end,
    details_edited = details_edited or p_patch ? 'description' or p_patch ? 'links'
  where id = p_id and owner = btm.my_email();
  if not found then perform btm.deny(); end if;
end $$;

-- The owner's Daily Tracker import: as before, and each tracker project's "about" and "link" fill the
-- description and links of the owner's projects with that id or name, only where still empty and never
-- once the owner has edited them.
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
  update public.projects pr set
    description = coalesce(pr.description, nullif(left(btrim(src.about), 300), '')),
    links = case when pr.links = '[]'::jsonb and btm.links_ok(src.links) then src.links else pr.links end
  from (
    select p ->> 'id' as id, lower(btrim(p ->> 'name')) as name, p ->> 'about' as about,
           jsonb_build_array(jsonb_build_object(
             'label', left(coalesce(substring(btrim(p ->> 'link') from '^https?://([^/?#]+)'), ''), 40),
             'url', btrim(p ->> 'link'))) as links
    from jsonb_array_elements(p_projects) p
  ) src
  where pr.owner = me and (pr.id = src.id or lower(pr.name) = src.name) and not pr.details_edited
    and (pr.description is null or pr.links = '[]'::jsonb);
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

-- ---- Who may call the functions -------------------------------------------------------------------
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to authenticated;
