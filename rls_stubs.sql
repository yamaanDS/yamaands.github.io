-- Minimal stand-ins for Supabase's auth/storage schemas (testing only).
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
create schema storage;
create table storage.buckets(id text primary key, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid() primary key, bucket_id text, name text);
alter table storage.objects enable row level security;
grant usage on schema auth, storage, public to anon, authenticated;
grant all on storage.objects to authenticated;
grant execute on function auth.uid() to anon, authenticated;
insert into auth.users values
 ('11111111-1111-1111-1111-111111111111','admin@x.com'),
 ('22222222-2222-2222-2222-222222222222','editor@x.com'),
 ('33333333-3333-3333-3333-333333333333','stranger@x.com');
-- after schema.sql also run:
-- grant select,insert,update,delete on all tables in schema public to anon, authenticated; grant usage on all sequences in schema public to authenticated;
-- insert into public.admins values ('11111111-1111-1111-1111-111111111111','admin'),('22222222-2222-2222-2222-222222222222','editor');
