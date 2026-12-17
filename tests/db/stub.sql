-- What a Supabase project already has before our migration runs, as far as our SQL relies on it.
-- Loaded only in tests (PGlite); Supabase provides the real thing.

create role anon nologin;
create role authenticated nologin;

-- auth.jwt(): the signed-in person's token claims, as Supabase sets them for each request.
create schema auth;
create function auth.jwt() returns jsonb language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
grant usage on schema auth to anon, authenticated;

-- auth.uid(): the signed-in user's id. auth.identities: one row per way a user signs in (here, the
-- Microsoft sign-in), with the email that provider vouched for. Signed-in users can't read it.
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
create table auth.identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  provider text not null,
  email text
);

-- Supabase gives anon and authenticated everything on new objects in public by default, so the
-- migration must take it away; mirror that here so a missing revoke shows up in tests.
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;

-- Realtime reads changes from this publication.
create publication supabase_realtime;
