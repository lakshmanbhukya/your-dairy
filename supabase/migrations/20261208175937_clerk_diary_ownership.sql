begin;

drop policy entries_owner on public.entries;
drop policy preferences_owner on public.user_preferences;
drop policy backgrounds_read on storage.objects;
drop policy backgrounds_upload on storage.objects;
drop policy backgrounds_delete on storage.objects;

alter table public.entries
  drop constraint entries_user_id_fkey,
  alter column user_id drop default,
  alter column user_id type text using user_id::text;

alter table public.user_preferences
  drop constraint user_preferences_user_id_fkey,
  alter column user_id drop default,
  alter column user_id type text using user_id::text;

create schema diary_private;
revoke all on schema diary_private from public, anon, authenticated;

-- Set by a database administrator to the issuer registered with Supabase Auth.
create table diary_private.clerk_config (
  singleton boolean primary key default true check (singleton),
  issuer text not null check (issuer ~ '^https://[a-zA-Z0-9.-]+$')
);
revoke all on diary_private.clerk_config from public, anon, authenticated;

create function diary_private.clerk_subject() returns text
language sql stable security definer set search_path = '' as $$
  select token.claims->>'sub'
  from diary_private.clerk_config as config
  cross join (select auth.jwt() as claims) as token
  where token.claims->>'iss' = config.issuer
    and token.claims->>'sub' ~ '^user_[a-zA-Z0-9]+$'
    and token.claims->>'sid' ~ '^sess_[a-zA-Z0-9]+$'
    and coalesce(token.claims->>'sts', 'active') = 'active';
$$;
revoke all on function diary_private.clerk_subject() from public, anon, authenticated;
grant execute on function diary_private.clerk_subject() to authenticated;

create policy entries_owner on public.entries for all to authenticated
using (user_id = (select diary_private.clerk_subject()))
with check (user_id = (select diary_private.clerk_subject()));

create policy preferences_owner on public.user_preferences for all to authenticated
using (user_id = (select diary_private.clerk_subject()))
with check (user_id = (select diary_private.clerk_subject()));

create policy backgrounds_read on storage.objects for select to authenticated
using (
  bucket_id = 'diary-backgrounds'
  and (storage.foldername(name))[1] = (select diary_private.clerk_subject())
);

create policy backgrounds_upload on storage.objects for insert to authenticated
with check (
  bucket_id = 'diary-backgrounds'
  and (storage.foldername(name))[1] = (select diary_private.clerk_subject())
);

create policy backgrounds_delete on storage.objects for delete to authenticated
using (
  bucket_id = 'diary-backgrounds'
  and (storage.foldername(name))[1] = (select diary_private.clerk_subject())
);

commit;
