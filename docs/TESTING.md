# Release verification

Automated: `npm test` (model, validation, JSON transfer, HTML escaping, mocked Vercel API); `npm run test:html` (HTML actual DOM round-trip, folders and unsafe URLs); `npm run build` (Vite); `npm run test:rules` (Firestore emulator). CI uses standard public GitHub runners, no secrets and a demo project. Java 21 is recommended. On 27 December 2026, the isolated Hobby sandbox passed all 14 tests (8 pure/model/provider-mock, 2 HTML DOM, 4 Firestore emulator groups), the Vite production build, and the production dependency audit (zero reported vulnerabilities) after upgrading to Firebase 13.5.1. The lockfile was generated and byte-verified from that dependency installation. The CI workflow repeats the checks. GitHub Actions also passed for commit `fe049e2`. Never run rule tests against a real project.

## Production smoke test results

The functional baseline is live at https://bookmark-vault-jet.vercel.app/. On 28 December 2026: Google and GitHub real sign-in passed; Firebase correctly detected a shared email, linking succeeded, and GitHub login then opened the same account. Synthetic bookmark create/edit/delete, tags, search, favorites, collection creation/assignment/deletion (preserves links as unfiled), and live updates in two separate tabs passed. Sign-out hid the library; all synthetic bookmarks and collections were removed. The deployed Firestore rules were checked in Firebase Rules Playground (anonymous denial, owner read/delete, another UID denied read/delete, malformed create denied). No personal bookmarks were imported or exported.

Remaining before broad promotion: verify two physically separate devices and a separate live UID, HTML/JSON import and export through the production UI, optional real Vercel import with a user-authorized token, mobile/keyboard accessibility, and quota-abuse protection. Automated tests cover the import/export formats, mocked provider results and two-UID ownership, but are not a substitute for those live checks.

## Rich preview, theme and collections release

- Run server tests: deny anonymous, invalid/mismatched/expired JWTs, private/mixed DNS, IP literals, redirected private endpoints, invalid images and query-bearing URLs. Verify metadata head parsing and favicon fallback, client cache key isolation and TTL.
- Add an authorized synthetic public HTTPS bookmark with published OG metadata and favicon. Confirm no iframe or site scripts, title/description fill when blank; enter a custom title/description and verify it is preserved. Reload and confirm cached icon/cover. Try a private/query-bearing or inaccessible URL and confirm fallback.
- In Settings, test Automatic, On demand, Off and Clear cache. Change System/Light/Dark, reload, confirm preference and that System follows OS. Check profile avatar fallback, all grid options and mobile.
- Create and rename a synthetic collection via visible toolbar/Settings. Assign a bookmark and delete the collection (Undo available), then verify its bookmark stays Unfiled. Delete synthetic data and verify reload after sync.
- Deployed Firestore rules are unchanged; ownership and preferences tests must pass. Never use private links for test requests.

## Live smoke test checklist (after Firebase and Vercel setup)

- Open production in a fresh browser; both sign-in buttons work and unauthenticated view has no bookmark data. Explicitly test real Google and GitHub sign-ins. Connect the other provider from the account menu if desired; same UID/library.
- As Google account A: create a collection and save a synthetic HTTP(S) link with title, notes and tags. Edit/rename, favorite/unfavorite, filter by collection, tag, favorite, search and sort. Verify invalid schemes are rejected. Test manual Render URL.
- Open another browser/device signed into the same account. Add/edit/delete and see both devices sync. Confirm collection deletion leaves bookmarks unfiled. Test read-only offline indicator and reconnection. Test a sign-out and verify previous library is no longer displayed.
- Sign into separate GitHub account B (not linked to A) in a different browser context. Verify empty independent library. Automated rule tests verify unauthorized create/get/list/update/delete against A's paths, including unauthenticated access, group queries and arbitrary paths; run them against the exact deployed rules. Do not use A's real data.
- Import synthetic Netscape HTML and JSON fixtures with nested folders, invalid schemes and duplicates. Confirm preview counts; import; export JSON/HTML; reimport into a fresh test account to verify tags, favorites, notes and collection names. Use test links, never commit exports.
- With explicit consent only, use a temporary Vercel token; inspect import preview, verify that projects without a known production alias/URL are not imported. Check invalid/revoked token and cancellation. If CORS fails, use the one-shot script. Confirm token never appears in database, app storage, export, URL, or logs, and revoke afterward.
- Validate layout in narrow viewport, keyboard navigation, screen reader labels, error and empty states. Verify `npm run build` after final styling changes. Confirm Firebase Spark and Vercel Hobby before launch.

## Known design constraints

Server timestamps are not preserved on import (imported links get new created times). One collection per link; multiple tags. Library-wide read on initial connect and no server-side search. Browser HTML exports are compatible with standard bookmark import; some metadata is app-specific. Vercel API results are previewed, not written until the user confirms import. A fixed host prevents token exfiltration via user-chosen API URLs; direct requests may fail due to CORS. The metadata-only function is not a general proxy; it returns bounded validated metadata and images and has no server-side storage. There is no scheduled import, paid resource or analytics.


## Remembered Vercel Smart Sync

- Automated tests use a generated test-only AES-GCM key, mocked Firebase identity and Vercel responses: verify same-origin POST, ID-token/UID ownership, account/project binding, ciphertext tamper rejection, expiration, no token in JSON, fixed upstream host, bounded request data, invalid credentials, temporary rate limits, and cookie deletion. Check that a new request with only the Firebase ID token and cookie can sync without resubmitting the Vercel token.
- Verify the deployed function rejects unsigned requests. Production must configure the server-only Secret `VAULT_VERCEL_COOKIE_KEY`; no real provider token should be used in CI.
- With the account owner's explicit consent, authorize a temporary minimum-scope Vercel token in the production UI. Verify production URLs are imported only once, reload and check that the UI restores the remembered connection. Close/reopen and sign out/sign in as the same UID; verify continued sync without another token. Check a different UID cannot see the connection. Inspect only cookie flags, not cookie values. Disconnect and confirm reload no longer syncs; revoke the temporary token at Vercel. Do not import or delete personal data without the owner's consent.
