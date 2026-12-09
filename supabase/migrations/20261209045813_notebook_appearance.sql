alter table public.user_preferences
  add column background_source text not null default 'custom'
    check (char_length(background_source) <= 60 and background_source ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  add column paper_texture text not null default 'ruled'
    check (paper_texture in ('ruled', 'plain', 'dotted', 'linen'));
