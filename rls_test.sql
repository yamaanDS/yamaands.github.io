-- Run against a scratch PostgreSQL: psql -f rls_stubs.sql, then ../supabase/schema.sql, then this file.
\set QUIET on
\pset footer off
create or replace function pg_temp.try(sql text) returns text language plpgsql as $$
declare n int; begin execute sql; get diagnostics n = row_count; return 'ALLOWED ('||n||' rows)';
exception when others then return 'BLOCKED: '||sqlerrm; end $$;
create or replace function pg_temp.as_user(uid text) returns void language sql as $$ select set_config('request.jwt.claim.sub', uid, false) $$;
\set draft '''{"profile":{"name":"draft by X"},"sections":[]}'''

\echo '=== VISITOR (anon) ==='
set role anon;
select 'anon sees rows: '||string_agg(id, ',') as r from public.site_content;
select 'anon write draft: '||pg_temp.try($$insert into public.site_content(id,data) values('draft','{"profile":{},"sections":[]}')$$) as r;
select 'anon change published: '||pg_temp.try($$update public.site_content set data='{"profile":{"name":"hacked"},"sections":[]}' where id='published'$$) as r;
select 'anon publish: '||pg_temp.try($$select public.publish_content('x')$$) as r;
select 'anon read versions: '||count(*) from public.content_versions;
select 'anon read admins: '||count(*) from public.admins;
reset role;

\echo '=== STRANGER (logged in, not in admins) ==='
set role authenticated; select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select 'stranger sees rows: '||coalesce(string_agg(id, ','),'') as r from public.site_content;
select 'stranger write draft: '||pg_temp.try($$insert into public.site_content(id,data) values('draft','{"profile":{},"sections":[]}')$$) as r;
select 'stranger publish: '||pg_temp.try($$select public.publish_content('x')$$) as r;
select 'stranger make self admin: '||pg_temp.try($$insert into public.admins values('33333333-3333-3333-3333-333333333333','admin')$$) as r;
select 'stranger upload: '||pg_temp.try($$insert into storage.objects(bucket_id,name) values('media','x.png')$$) as r;
reset role;

\echo '=== EDITOR ==='
set role authenticated; select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select 'editor write draft: '||pg_temp.try($$insert into public.site_content(id,data) values('draft','{"profile":{"name":"by editor"},"sections":[]}') on conflict(id) do update set data=excluded.data$$) as r;
select 'editor read draft: '||(select data->'profile'->>'name' from public.site_content where id='draft') as r;
select 'editor bad shape: '||pg_temp.try($$update public.site_content set data='{"oops":1}' where id='draft'$$) as r;
select 'editor overwrite published directly: '||pg_temp.try($$update public.site_content set data='{"profile":{},"sections":[]}' where id='published'$$) as r;
select 'editor publish: '||pg_temp.try($$select public.publish_content('x')$$) as r;
select 'editor promote self: '||pg_temp.try($$update public.admins set role='admin' where user_id=auth.uid()$$) as r;
select 'editor upload: '||pg_temp.try($$insert into storage.objects(bucket_id,name) values('media','projects/a.png')$$) as r;
select 'editor upload other bucket: '||pg_temp.try($$insert into storage.objects(bucket_id,name) values('secret','a.png')$$) as r;
select 'editor delete media: '||pg_temp.try($$delete from storage.objects where bucket_id='media'$$) as r;
reset role;

\echo '=== ADMIN ==='
set role authenticated; select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select 'admin write draft: '||pg_temp.try($$update public.site_content set data='{"profile":{"name":"v1 by admin"},"sections":[]}' where id='draft'$$) as r;
select 'admin publish #1: '||pg_temp.try($$select public.publish_content('first')$$) as r;
select 'admin write draft 2: '||pg_temp.try($$update public.site_content set data='{"profile":{"name":"v2"},"sections":[]}' where id='draft'$$) as r;
select 'admin publish #2: '||pg_temp.try($$select public.publish_content('second')$$) as r;
select 'versions: '||string_agg(id||':'||note||':'||(data->'profile'->>'name'), ' | ' order by id) as r from public.content_versions;
select 'restore v1 into draft: '||pg_temp.try($$select public.restore_version((select min(id) from public.content_versions))$$) as r;
select 'draft now: '||(select data->'profile'->>'name' from public.site_content where id='draft') as r;
select 'admin delete media: '||pg_temp.try($$delete from storage.objects where bucket_id='media'$$) as r;
reset role;

\echo '=== VISITOR sees after publish ==='
set role anon; select pg_temp.as_user('');
select 'published name: '||(data->'profile'->>'name') as r from public.site_content;
select 'ping: '||public.ping() as r;
reset role;
select 'updated_by recorded: '||(updated_by is not null) as r from public.site_content where id='draft';
