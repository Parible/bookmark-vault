# Release verification

Automated: `npm test` (model, validation, JSON transfer, HTML escaping, mocked Vercel API); `npm run test:html` (HTML actual DOM round-trip, folders and unsafe URLs); `npm run build` (Vite); `npm run test:rules` (Firestore emulator). CI uses standard public GitHub runners, no secrets and a demo project. Java 21 is recommended. On 27 December 2026, the isolated Hobby sandbox passed all 14 tests (8 pure/model/provider-mock, 2 HTML DOM, 4 Firestore emulator groups), the Vite production build, and the production dependency audit (zero reported vulnerabilities) after upgrading to Firebase 13.5.1. The lockfile was generated and byte-verified from that dependency installation. The CI workflow repeats the checks. GitHub Actions also passed for commit `fe049e2`. Never run rule tests against a real project.

## Production smoke test results

The functional baseline is live at https://bookmark-vault-jet.vercel.app/. On 28 December 2026: Google and GitHub real sign-in passed; Firebase correctly detected a shared email, linking succeeded, and GitHub login then opened the same account. Synthetic bookmark create/edit/delete, tags, search, favorites, collection creation/assignment/deletion (preserves links as unfiled), and live updates in two separate tabs passed. Sign-out hid the library; all synthetic bookmarks and collections were removed. The deployed Firestore rules were checked in Firebase Rules Playground (anonymous denial, owner read/delete, another UID denied read/delete, malformed create denied). No personal bookmarks were imported or exported.

Remaining before broad promotion: verify two physically separate devices and a separate live UID, HTML/JSON import and export through the production UI, optional real Vercel import with a user-authorized token, mobile/keyboard accessibility, and quota-abuse protection. Automated tests cover the import/export formats, mocked provider results and two-UID ownership, but are not a substitute for those live checks.

## Gallery live preview, grid and settings update

- Publish the new `firestore.rules`. Verify owners can write preferences and read their own settings; separate/anonymous UIDs and arbitrary paths are denied. New screenshot writes are denied, and legacy records remain owner-only.
- Add a synthetic embeddable HTTPS bookmark. No iframe should render until clicking Live preview with the default setting. Verify the page is framed with sandbox, no referrer and no app proxy; close it and confirm the iframe is removed. Test Details preview, a blocked site, and the always-available Open site fallback. Verify HTTP, local/IP, same-origin and unsafe schemes cannot frame.
- In Settings, switch layouts between compact, comfortable, large and list. Reload and open a second tab to check saved grid size. Switch to Off to disable previews. Explicitly enable Automatic only in a test library: check at most three visible eligible frames, no URL with query/fragment automatically loads, and the frames pause in list view, settings, dialogs and hidden tabs. Confirm consent is browser-local and that sign-out clears visible frames. Restore On demand.
- Delete a synthetic bookmark and collection, use Undo, then delete again and wait for the message to close. Confirm the other tab updates.
- With old rules, bookmarks must still save; settings must clearly indicate when grid changes are temporary rather than synced. Do not use real personal URLs for test previews.

## Live smoke test checklist (after Firebase and Vercel setup)

- Open production in a fresh browser; both sign-in buttons work and unauthenticated view has no bookmark data. Explicitly test real Google and GitHub sign-ins. Connect the other provider from the account menu if desired; same UID/library.
- As Google account A: create a collection and save a synthetic HTTP(S) link with title, notes and tags. Edit/rename, favorite/unfavorite, filter by collection, tag, favorite, search and sort. Verify invalid schemes are rejected. Test manual Render URL.
- Open another browser/device signed into the same account. Add/edit/delete and see both devices sync. Confirm collection deletion leaves bookmarks unfiled. Test read-only offline indicator and reconnection. Test a sign-out and verify previous library is no longer displayed.
- Sign into separate GitHub account B (not linked to A) in a different browser context. Verify empty independent library. Automated rule tests verify unauthorized create/get/list/update/delete against A's paths, including unauthenticated access, group queries and arbitrary paths; run them against the exact deployed rules. Do not use A's real data.
- Import synthetic Netscape HTML and JSON fixtures with nested folders, invalid schemes and duplicates. Confirm preview counts; import; export JSON/HTML; reimport into a fresh test account to verify tags, favorites, notes and collection names. Use test links, never commit exports.
- With explicit consent only, use a temporary Vercel token; inspect import preview, verify that projects without a known production alias/URL are not imported. Check invalid/revoked token and cancellation. If CORS fails, use the one-shot script. Confirm token never appears in database, app storage, export, URL, or logs, and revoke afterward.
- Validate layout in narrow viewport, keyboard navigation, screen reader labels, error and empty states. Verify `npm run build` after final styling changes. Confirm Firebase Spark and Vercel Hobby before launch.

## Known design constraints

Server timestamps are not preserved on import (imported links get new created times). One collection per link; multiple tags. Library-wide read on initial connect and no server-side search. Browser HTML exports are compatible with standard bookmark import; some metadata is app-specific. Vercel API results are previewed, not written until the user confirms import. A fixed host prevents token exfiltration via user-chosen API URLs; direct requests may fail due to CORS. There is no server proxy, scheduled import, paid resource or analytics.
