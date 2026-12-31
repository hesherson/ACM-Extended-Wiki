-- Evaluate the Discord claim once per statement, alongside the account id.
alter policy own_discord_bookmarks on public.wiki_bookmarks
  using (
    user_id = (select auth.uid())
    and ((select auth.jwt()) -> 'app_metadata' ->> 'provider') = 'discord'
  )
  with check (
    user_id = (select auth.uid())
    and ((select auth.jwt()) -> 'app_metadata' ->> 'provider') = 'discord'
  );
