create table public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default '' check (char_length(title) <= 300),
  content jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb
    check (jsonb_typeof(content) = 'object' and content->>'type' is not distinct from 'doc'),
  content_text text not null default '',
  entry_date date not null,
  revision bigint not null default 0 check (revision >= 0),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);

create index entries_owner_date_idx
  on public.entries (user_id, entry_date desc, created_at desc, id desc);

create table public.user_preferences (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  background_path text check (background_path is null or split_part(background_path, '/', 1) = user_id::text),
  background_overlay integer not null default 80 check (background_overlay between 0 and 100),
  background_position text not null default 'center' check (background_position in ('center', 'top', 'bottom')),
  background_fit text not null default 'cover' check (background_fit in ('cover', 'contain')),
  updated_at timestamptz not null default clock_timestamp()
);

create function public.touch_diary_row() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  -- Preferences use this value for conditional updates, so it must advance for every write.
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  return new;
end;
$$;

create trigger entries_touch before update on public.entries
  for each row execute function public.touch_diary_row();
create trigger preferences_touch before update on public.user_preferences
  for each row execute function public.touch_diary_row();
revoke all on function public.touch_diary_row() from public, anon, authenticated;

alter table public.entries enable row level security;
alter table public.user_preferences enable row level security;
revoke all on public.entries, public.user_preferences from public, anon, authenticated;
grant select, insert, update, delete on public.entries, public.user_preferences to authenticated;

create policy entries_owner on public.entries for all to authenticated
using ((select auth.uid()) = user_id and (select auth.jwt()->>'is_anonymous') is distinct from 'true')
with check ((select auth.uid()) = user_id and (select auth.jwt()->>'is_anonymous') is distinct from 'true');

create policy preferences_owner on public.user_preferences for all to authenticated
using ((select auth.uid()) = user_id and (select auth.jwt()->>'is_anonymous') is distinct from 'true')
with check ((select auth.uid()) = user_id and (select auth.jwt()->>'is_anonymous') is distinct from 'true');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('diary-backgrounds', 'diary-backgrounds', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy backgrounds_read on storage.objects for select to authenticated
using (
  bucket_id = 'diary-backgrounds'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select auth.jwt()->>'is_anonymous') is distinct from 'true'
);

create policy backgrounds_upload on storage.objects for insert to authenticated
with check (
  bucket_id = 'diary-backgrounds'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select auth.jwt()->>'is_anonymous') is distinct from 'true'
);

create policy backgrounds_delete on storage.objects for delete to authenticated
using (
  bucket_id = 'diary-backgrounds'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select auth.jwt()->>'is_anonymous') is distinct from 'true'
);
