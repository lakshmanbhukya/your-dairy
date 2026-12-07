alter table public.entries
  add column preview text generated always as (left(content_text, 160)) stored not null;
