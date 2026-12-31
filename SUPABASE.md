# Discord bookmarks

The published wiki uses the public project URL and publishable key in [bookmark-sync.js](src/bookmark-sync.js). Opening Bookmarks checks whether Supabase has Discord enabled. Readers with a session also reconnect on page load. The offline copy always uses device storage.

## Connect Discord

1. In the [Discord Developer Portal](https://discord.com/developers/applications), open the wiki application. Add `https://nfonchrbeeiktepahpdy.supabase.co/auth/v1/callback` to its OAuth2 redirects.
2. In [Supabase Auth providers](https://supabase.com/dashboard/project/nfonchrbeeiktepahpdy/auth/providers), enable Discord. Enter the client ID and secret there. Keep secrets and privileged database keys out of source control, issues, chats and screenshots. Disable unrelated login methods for this project.
3. In [Auth URL configuration](https://supabase.com/dashboard/project/nfonchrbeeiktepahpdy/auth/url-configuration), set the site URL to `https://hesherson.github.io/ACM-Extended-Wiki/`. Allow the exact redirect `https://hesherson.github.io/ACM-Extended-Wiki/index.html`.
4. Open Bookmarks on the live wiki. Select **Sign in with Discord**. Finish in the same browser tab so the proof key for code exchange (PKCE) verifier stays available.

See the [Supabase Discord guide](https://supabase.com/docs/guides/auth/social-sign-in/auth-discord) and [PKCE flow](https://supabase.com/docs/guides/auth/sessions/pkce-flow).

## Verify before requiring sign in

* Save a heading and a text highlight on this device while signed out. Sign in with Discord. The account starts with its own list. Select **Import device bookmarks** to copy local saves once.
* Open another browser with the same Discord account. Confirm the order, destination and highlighted text. Make changes from each browser, then reopen Bookmarks on both.
* Check a different Discord account in a fresh browser. Its list must be independent. Sign out to return to device bookmarks. Existing device saves remain on that browser.
* Cancel a sign in, lose connectivity during a save and test **Retry**. A failed save remains in the current tab until retry. Verify the offline download without networking.
* Only after the live checks pass, set `requireSignIn:true` in [bookmark-sync.js](src/bookmark-sync.js), rebuild with `python build.py` and deploy. This gates edits on the hosted wiki. Reading stays public.

## Storage and maintenance

[The migrations](supabase/migrations) define the private collection in `public.wiki_bookmarks`. For a replacement project, apply them in filename order, update the URLs above and set only the new project URL and publishable key in the client. Enforce [row level security](https://supabase.com/docs/guides/database/postgres/row-level-security) before making the table available. A Discord account can read and update only its own row.

Each row stores the ordered bookmarks, selected text, language and short surrounding text used to locate highlights. The collection is limited to 2,000 entries and 1MiB. A revision check protects writes across devices. Deleting an account from Supabase Auth removes its collection. Revoke its sessions first.

Run `node scripts/check_bookmark_sync.mjs` with Playwright installed to exercise local browser fixtures. The official Supabase browser bundle is version pinned and integrity checked. When changing versions, verify the new SHA384 digest against the package before updating both fields in the loader.
