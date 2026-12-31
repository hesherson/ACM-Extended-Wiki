-- One ordered collection per Discord account. A client may replace only
-- the revision it read. The user id never changes during an update.
create table public.wiki_bookmarks (
  user_id uuid primary key references auth.users (id) on delete cascade,
  revision uuid not null default gen_random_uuid(),
  items jsonb not null default '[]'::jsonb,
  constraint wiki_bookmarks_items check (
    jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 2000
    and octet_length(items::text) <= 1048576
  )
);

alter table public.wiki_bookmarks enable row level security;
revoke all on public.wiki_bookmarks from public, anon, authenticated;
grant select, insert (user_id, revision, items), update (revision, items) on public.wiki_bookmarks to authenticated;

create policy own_discord_bookmarks on public.wiki_bookmarks
  for all to authenticated
  using (
    user_id = (select auth.uid())
    and (select auth.jwt() -> 'app_metadata' ->> 'provider') = 'discord'
  )
  with check (
    user_id = (select auth.uid())
    and (select auth.jwt() -> 'app_metadata' ->> 'provider') = 'discord'
  );
