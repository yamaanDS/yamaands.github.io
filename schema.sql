-- =====================================================================
-- Portfolio CMS schema for Supabase (PostgreSQL).
-- Run this whole file ONCE in: Supabase Dashboard -> SQL Editor -> New query.
-- It is safe to run again: every statement is idempotent.
--
-- Model
--   site_content      two rows: 'draft' (what you edit) and 'published'
--                     (what visitors see). Each holds the whole site as JSON.
--   content_versions  a copy of every publish, for history / rollback.
--   admins            which logged-in users may edit, and their role:
--                       admin  = edit + publish + manage media
--                       editor = edit drafts and upload, cannot publish
--   storage bucket 'media' for uploaded images, PDFs and MP3 music (public read).
--
-- Security
--   Row Level Security is on for every table. Visitors (anon key) can read
--   ONLY the published row. Everything else needs a logged-in user listed
--   in public.admins. Publishing runs through a function that re-checks
--   the role on the server, so a modified browser cannot bypass it.
-- =====================================================================

-- ---------- roles ----------
create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  role       text not null default 'admin' check (role in ('admin', 'editor')),
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

drop policy if exists "admins: read own row" on public.admins;
create policy "admins: read own row" on public.admins
  for select to authenticated using (user_id = auth.uid());
-- no insert/update/delete policies: roles are managed from the SQL editor only

create or replace function public.is_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid() and role = 'admin');
$$;

-- ---------- content ----------
create table if not exists public.site_content (
  id         text primary key check (id in ('draft', 'published')),
  data       jsonb not null check (
               jsonb_typeof(data) = 'object'
               and data ? 'profile' and data ? 'sections'
               and pg_column_size(data) < 3000000),          -- ~3 MB ceiling
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
alter table public.site_content enable row level security;

drop policy if exists "content: public reads published" on public.site_content;
create policy "content: public reads published" on public.site_content
  for select to anon, authenticated using (id = 'published');

drop policy if exists "content: editors read draft" on public.site_content;
create policy "content: editors read draft" on public.site_content
  for select to authenticated using (id = 'draft' and public.is_editor());

drop policy if exists "content: editors insert draft" on public.site_content;
create policy "content: editors insert draft" on public.site_content
  for insert to authenticated with check (id = 'draft' and public.is_editor());

drop policy if exists "content: editors update draft" on public.site_content;
create policy "content: editors update draft" on public.site_content
  for update to authenticated
  using (id = 'draft' and public.is_editor())
  with check (id = 'draft' and public.is_editor());
-- The 'published' row has no write policy: only publish_content() can change it.

create or replace function public.touch_site_content() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end $$;
drop trigger if exists site_content_touch on public.site_content;
create trigger site_content_touch before insert or update on public.site_content
  for each row execute function public.touch_site_content();

-- ---------- history ----------
create table if not exists public.content_versions (
  id           bigserial primary key,
  data         jsonb not null,
  note         text check (char_length(note) <= 200),
  published_at timestamptz not null default now(),
  published_by uuid references auth.users (id) on delete set null
);
alter table public.content_versions enable row level security;
drop policy if exists "versions: editors read" on public.content_versions;
create policy "versions: editors read" on public.content_versions
  for select to authenticated using (public.is_editor());

-- Publish: copy the draft to 'published' and keep a version (last 60 kept).
create or replace function public.publish_content(note text default null)
returns timestamptz
language plpgsql security definer set search_path = public as $$
declare d jsonb; t timestamptz := now();
begin
  if not public.is_admin() then
    raise exception 'Only admins can publish' using errcode = '42501';
  end if;
  select data into d from public.site_content where id = 'draft';
  if d is null then raise exception 'There is no draft to publish'; end if;

  insert into public.site_content (id, data) values ('published', d)
    on conflict (id) do update set data = excluded.data;
  insert into public.content_versions (data, note, published_by)
    values (d, left(note, 200), auth.uid());
  delete from public.content_versions
    where id not in (select id from public.content_versions order by id desc limit 60);
  return t;
end $$;

-- Restore an older version into the draft (you then review and publish).
create or replace function public.restore_version(version_id bigint)
returns void
language plpgsql security definer set search_path = public as $$
declare d jsonb;
begin
  if not public.is_editor() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select data into d from public.content_versions where id = version_id;
  if d is null then raise exception 'Version not found'; end if;
  insert into public.site_content (id, data) values ('draft', d)
    on conflict (id) do update set data = excluded.data;
end $$;

-- Small public "ping" used by the keep-alive GitHub Action.
create or replace function public.ping() returns text
language sql stable as $$ select 'ok'::text $$;

revoke all on function public.publish_content(text) from public, anon;
revoke all on function public.restore_version(bigint) from public, anon;
grant execute on function public.publish_content(text) to authenticated;
grant execute on function public.restore_version(bigint) to authenticated;
grant execute on function public.is_editor() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.ping() to anon, authenticated;

-- ---------- media storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 10485760,               -- 10 MB per file
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf', 'audio/mpeg'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "media: editors list" on storage.objects;
create policy "media: editors list" on storage.objects
  for select to authenticated using (bucket_id = 'media' and public.is_editor());

drop policy if exists "media: editors upload" on storage.objects;
create policy "media: editors upload" on storage.objects
  for insert to authenticated with check (bucket_id = 'media' and public.is_editor());

drop policy if exists "media: editors replace" on storage.objects;
create policy "media: editors replace" on storage.objects
  for update to authenticated
  using (bucket_id = 'media' and public.is_editor())
  with check (bucket_id = 'media' and public.is_editor());

drop policy if exists "media: admins delete" on storage.objects;
create policy "media: admins delete" on storage.objects
  for delete to authenticated using (bucket_id = 'media' and public.is_admin());

-- =====================================================================
-- LAST STEP (edit the email, then run just these lines):
-- after creating your login in Authentication -> Users, make it an admin.
--
-- insert into public.admins (user_id, role)
-- select id, 'admin' from auth.users where email = 'sameyulyamaan@gmail.com'
-- on conflict (user_id) do update set role = 'admin';
-- =====================================================================
