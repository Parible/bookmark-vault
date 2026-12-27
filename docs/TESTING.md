# Release verification

Automated: `npm test` (model, validation, JSON transfer, HTML escaping, mocked Vercel API); `npm run test:html` (HTML actual DOM round-trip, folders and unsafe URLs); `npm run build` (Vite); `npm run test:rules` (Firestore emulator). CI uses standard public GitHub runners, no secrets and a demo project. Java 21 is recommended. The local environment could run dependency-free tests; the isolated Hobby sandbox also passed the HTML DOM tests and Vite production build. The lockfile was generated and byte-verified from that dependency installation. The CI workflow repeats all automated release checks. Never run rule tests against a real project.

## Live smoke test (after Firebase and Vercel setup)

- Open production in a fresh browser; both sign-in buttons work and unauthenticated view has no bookmark data. Explicitly test real Google and GitHub sign-ins. Connect the other provider from the account menu if desired; same UID/library.
- As Google account A: create a collection and save a synthetic HTTP(S) link with title, notes and tags. Edit/rename, favorite/unfavorite, filter by collection, tag, favorite, search and sort. Verify invalid schemes are rejected. Test manual Render URL.
- Open another browser/device signed into the same account. Add/edit/delete and see both devices sync. Confirm collection deletion leaves bookmarks unfiled. Test read-only offline indicator and reconnection. Test a sign-out and verify previous library is no longer displayed.
- Sign into separate GitHub account B (not linked to A) in a different browser context. Verify empty independent library. Automated rule tests verify unauthorized create/get/list/update/delete against A's paths, including unauthenticated access, group queries and arbitrary paths; run them against the exact deployed rules. Do not use A's real data.
- Import synthetic Netscape HTML and JSON fixtures with nested folders, invalid schemes and duplicates. Confirm preview counts; import; export JSON/HTML; reimport into a fresh test account to verify tags, favorites, notes and collection names. Use test links, never commit exports.
- With explicit consent only, use a temporary Vercel token; inspect import preview, verify that projects without a known production alias/URL are not imported. Check invalid/revoked token and cancellation. If CORS fails, use the one-shot script. Confirm token never appears in database, app storage, export, URL, or logs, and revoke afterward.
- Validate layout in narrow viewport, keyboard navigation, screen reader labels, error and empty states. Verify `npm run build` after final styling changes. Confirm Firebase Spark and Vercel Hobby before launch.

## Known design constraints

Server timestamps are not preserved on import (imported links get new created times). One collection per link; multiple tags. Library-wide read on initial connect and no server-side search. Browser HTML exports are compatible with standard bookmark import; some metadata is app-specific. Vercel API results are previewed, not written until the user confirms import. A fixed host prevents token exfiltration via user-chosen API URLs; direct requests may fail due to CORS. There is no server proxy, scheduled import, paid resource or analytics.
