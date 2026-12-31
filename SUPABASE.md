# Discord bookmarks

The [white Discord symbol](https://cdn.prod.website-files.com/6257adef93867e50d84d30e2/66e3d7f4ef6498ac018f2c55_Symbol.svg) comes from [Discord’s brand assets](https://discord.com/branding). Keep the artwork unchanged.

The published wiki uses the public project URL and publishable key in [bookmark-sync.js](src/bookmark-sync.js). Opening Bookmarks checks whether Supabase has Discord enabled. Readers with a session also reconnect on page load. The offline copy always uses device storage.

## Connect Discord

1. In the [Discord Developer Portal](https://discord.com/developers/applications), open the wiki application. Add `https://nfonchrbeeiktepahpdy.supabase.co/auth/v1/callback` to its OAuth2 redirects.
2. In [Supabase Auth providers](https://supabase.com/dashboard/project/nfonchrbeeiktepahpdy/auth/providers), enable Discord. Enter the client ID and secret there. Keep secrets and privileged database keys out of source control, issues, chats and screenshots. Disable unrelated login methods for this project.
3. In [Auth URL configuration](https://supabase.com/dashboard/project/nfonchrbeeiktepahpdy/auth/url-configuration), set the site URL to `https://hesherson.github.io/ACM-Extended-Wiki/`. Allow the exact redirect `https://hesherson.github.io/ACM-Extended-Wiki/index.html`.
4. Open Bookmarks on the live wiki. Select **Sign in with Discord**. Finish in the same browser tab so the proof key for code exchange (PKCE) verifier stays available.

See the [Supabase Discord guide](https://supabase.com/docs/guides/auth/social-sign-in/auth-discord) and [PKCE flow](https://supabase.com/docs/guides/auth/sessions/pkce-flow).

## Verify sign in

* While signed out, select the bookmark beside a heading. Sign in with Discord. Check that the heading is saved on return. Select **Import device bookmarks** to copy previous local saves.
* Open another browser with the same Discord account. Confirm the order, destination and highlighted text. Make changes from each browser, then reopen Bookmarks on both.
* Check a different Discord account in a fresh browser. Its list must be independent. Sign out to return to device bookmarks. Existing device saves remain on that browser.
* Cancel a sign in, lose connectivity during a save and test **Retry**. A failed save remains in the current tab until retry. Verify the offline download without networking.
* The hosted wiki requires Discord for changes to the bookmark library. Reading stays public. The downloaded wiki saves locally.

## Storage and maintenance

[The migrations](supabase/migrations) define the private collection in `public.wiki_bookmarks`. For a replacement project, apply them in filename order, update the URLs above and set only the new project URL and publishable key in the client. Enforce [row level security](https://supabase.com/docs/guides/database/postgres/row-level-security) before making the table available. A Discord account can read and update only its own row.

Each row stores the ordered bookmarks, selected text, language and short surrounding text used to locate highlights. The collection is limited to 2,000 entries and 1MiB. A revision check protects writes across devices. Deleting an account from Supabase Auth removes its collection. Revoke its sessions first.

Run `node scripts/check_bookmark_sync.mjs` with Playwright installed to exercise local browser fixtures. The official Supabase browser bundle is version pinned and integrity checked. When changing versions, verify the new SHA384 digest against the package before updating both fields in the loader.
