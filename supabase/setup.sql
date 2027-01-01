-- Run this once in Supabase: SQL Editor > New query > paste > Run. Running it again is safe.
-- Every rule below means: a signed-in account can only reach its own photos.

create table if not exists public.shots (
  owner   uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  id      bigint not null,
  edit    jsonb  not null,
  mode    text,
  updated bigint not null,
  primary key (owner, id)
);
alter table public.shots enable row level security;
revoke all on public.shots from anon;
grant select, insert, update, delete on public.shots to authenticated;

drop policy if exists "own shots" on public.shots;
create policy "own shots" on public.shots for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

-- A private bucket. Files are kept in a folder named after the account.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 20971520, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "own photos" on storage.objects;
create policy "own photos" on storage.objects for all to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
