alter table public.entries add column deleted_at timestamptz;

create index entries_owner_trash_idx
  on public.entries (user_id, deleted_at desc, id desc)
  where deleted_at is not null;
