# Sofa (formerly Telly)

A film, TV and book tracker for a household: shared or private custom lists, per-list episode progress, Hardcover book ratings/reviews, and Goodreads CSV import. A PWA at https://sofa.app.haddow.me.

## Worth knowing

- Lists (`media_list`): each list has one media kind (`movie`, `tv`, `book`) and is shared (`owner_id` null) or private (`owner_id` = `user.id`). Items live in `list_item`, per-list episode ticks in `list_episode_watch`. Legacy `watchlist` and `episode_watch` tables remain until a follow-up cleanup PR for zero-downtime deploy.
- Titles come live from TMDB (`tmdb.ts`), books from Hardcover GraphQL (`hardcover.ts`), not D1: D1 keeps only what's ours (and OMDb scores, kept a week for the free key's 1,000 lookups a day).
- Exception: each show's next episode is copied to its `list_item` row (`episodes.ts`), so Up next loads without TMDB.
- Want/Done states are one table (`list_item`), split by `isItemDone` (`lists.ts`): films and books by `seen_at`, books in progress by `started_at`, shows by their ticked episodes in that list.
- Alerts: an hourly cron, 07–21 UTC (`worker/entry.js` → `/check` → `alerts.ts`), checks video `list_item` rows once a day, 12 a run (longest ago first). Shared-list alerts go to the household; private-list alerts go only to the owner.
- Local dev and e2e use made-up titles and books (`fake-apis.ts`) unless `.dev.vars` has `TMDB_TOKEN` / `HARDCOVER_TOKEN`; e2e and `shot.sh` always do (`FAKE_APIS=1`). Add to the fakes when a test needs a new field.
- Credits: keep TMDB, JustWatch, OMDb and Hardcover credits on the settings page.
- Toggles (episode and season ticks, watchlist, Seen it, book status) show on the tap through `stayShowing` (`forms.ts`) and go back if refused; a tap before the reload is in does nothing.
- Secrets: `GOOGLE_CLIENT_SECRET`, `TMDB_TOKEN`, `OMDB_KEY`, `HARDCOVER_TOKEN` (from `hardcover.app/account/api`), `VAPID_PRIVATE_KEY`, `CRON_SECRET`.

## Review focus

TMDB fields that can be missing or empty, and Workers CPU when parsing big TMDB responses.

- Pages scroll in the layout's `.scroll`, not the window, with the tab bar over it (so iOS can't strand it mid-screen). SvelteKit's scroll handling doesn't apply: the layout keeps scroll positions itself, and tapping the iPhone status bar no longer jumps to the top (tapping the open tab does).
