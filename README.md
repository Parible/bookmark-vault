# Bookmark Vault

A lightweight, public-source bookmark manager with private, real-time synced libraries. Built with React, Vite, Firebase Authentication and Cloud Firestore.

**Live app:** [Bookmark Vault](https://bookmark-vault-jet.vercel.app/)

## Features

- Google and GitHub sign-in; connect a second provider from the account menu to keep the same library.
- Visual Gallery cards with real website favicons, Open Graph cover art, titles and descriptions, cached in the browser. Compact, comfortable, large and list layouts; system/light/dark themes, profile photos, starter tag suggestions and collection management.
- Create/edit/delete with a few seconds to undo, favorite toggle, full-text client-side search, tags, collection create/rename/delete, unfiled view, sorting and incremental card rendering.
- Import browser bookmarks (Netscape HTML) or JSON with a preview, validation and duplicate URL detection. Export complete libraries in either format. Nested folders become named collection paths. JSON and our HTML preserve tags, favorite status and notes; other browsers may ignore custom HTML attributes.
- Optional Smart Sync: automatically add public GitHub repository links and authorized Vercel production links while the signed-in app is open. Vercel authorization is remembered by an account-bound encrypted HttpOnly cookie, not Firestore or JavaScript-readable storage.

## Rich website previews and preferences

- Public link metadata appears automatically on visible cards; no website is embedded, scripted, or photographed. The authenticated, same-origin `/api/metadata` Vercel function retrieves bounded HTML head metadata, a verified favicon, and any available Open Graph/Twitter cover image. A compact text card or colour cover is used when a site does not publish an image, blocks requests, or requires sign-in. No third-party preview service.
- Add/Edit fetches metadata and fills an empty description and title (or a generated hostname title) without overwriting manually entered text. Saved descriptions sync through normal bookmark documents; cover art, icon and preview metadata are **not** synced or included in exports.
- Metadata is cached under the signed-in user's UID in this browser's IndexedDB, up to 120 entries shared by the browser, with a 14-day freshness window (one day for no-result responses). Two client requests run concurrently; Settings offers Automatic (default), On demand, Off and Clear cache. Refresh from the card menu. The cache can remain on disk after sign-out; clear it on shared devices. No shared server cache or metadata logging by app code.
- The function verifies Firebase ID-token signatures against Google's public signing certificates and checks project, issuer, UID, expiry, provider, and timestamps. It accepts only public HTTPS hostnames on the default port, rejects query strings/fragments, resolves and pins public IPv4 addresses on every request and redirect, blocks private and reserved destinations, caps bytes/time/redirects and validates image signatures. It never forwards a user's cookies, auth header, or referrer to the saved site. IPv6-only, HTTP, tokenized/private, blocked, and dynamic-only sites may show fallback cards. URLs are sent to the app's own function and the destination only when metadata is requested; do not use previews for sensitive paths. Rate limiting is best-effort per warm function instance, not a distributed abuse guarantee. Vercel Hobby quotas apply.
- Grid size syncs in the owner-only `users/{uid}/settings/preferences` document. Theme (System, Light or Dark) is browser-local; metadata preference is account/browser-local. Default tags are suggestions, not automatically assigned to every bookmark. Create collections directly from the library toolbar, or rename/delete in Settings. Collection deletion preserves bookmarks as Unfiled.
- Legacy screenshot data is neither loaded nor created. Existing records remain owner-only; no Firestore rules or indexes change for metadata. Existing bookmarks are not bulk rewritten.

## Deployment checklist (free only)

1. In [Firebase Console](https://console.firebase.google.com/), create a **new dedicated Firebase project**. Keep the **Spark** plan and do not link billing. Analytics is optional and not used. Register a web app. Do not reuse an unrelated production project.
2. Create Cloud Firestore in **Standard** mode (choose the region deliberately; location is permanent), in production/locked mode. Deploy `firestore.rules` before using the app. In the console, select Firestore > Rules, replace with the checked-in file, and publish. Alternatively, run `npx firebase login` then `npx firebase deploy --only firestore:rules,firestore:indexes --project YOUR_PROJECT_ID`. Confirm the correct target project before deploying. Never switch to test-mode rules.
3. Authentication > Sign-in method: enable **Google**, configure support email, then enable **GitHub**. Create a new GitHub OAuth app via [GitHub Developer Settings](https://github.com/settings/developers), set the homepage to your eventual Vercel URL, and use Firebase's exact callback URL (typically `https://YOUR_PROJECT_ID.firebaseapp.com/__/auth/handler`). Put the OAuth client ID and client secret **only in Firebase Authentication provider settings**, not Vercel frontend variables, source code, or chat. See [Firebase GitHub sign-in](https://firebase.google.com/docs/auth/web/github-auth) and [Google sign-in](https://firebase.google.com/docs/auth/web/google-signin).
4. Copy `.env.example` to `.env.local`. Fill only the Firebase Web App public configuration values from Firebase Project settings. Never put an admin service account, GitHub OAuth secret, personal link export, or Vercel access token in a `VITE_` variable. `VITE_USE_EMULATORS` must be false for production. Client Firebase config is visible in the built app by design; rules are the security boundary.
5. With Node 22 installed, run `npm ci`, `npm test`, `npm run test:html`, `npm run build`, and `npm run test:rules` (Java 21 recommended). The committed `package-lock.json` pins the resolved dependency tree. See `docs/TESTING.md`.
6. Import this GitHub repository into a **Vercel Hobby** personal project. Framework Vite, install command `npm ci`, build command `npm run build`, output `dist` (already in `vercel.json`). Copy the four required and optional sender ID `VITE_FIREBASE_*` config values to Vercel Project Settings > Environment Variables for production. Vercel builds the static SPA and two small Node functions (metadata and remembered Vercel sync). Set a random 32-byte base64url key named `VAULT_VERCEL_COOKIE_KEY` as a server-only Secret for production; use a different key for preview if enabling that environment. Never prefix it with `VITE_`, commit it, or expose it to the browser. Set the existing `VITE_FIREBASE_PROJECT_ID` in the function environment; no Admin SDK key, paid storage, or extra product is required. Verify the project is Hobby, not a paid team. Review Hobby terms and quotas; it is for personal/non-commercial use.
7. In Firebase Authentication > Settings > Authorized domains add your exact Vercel production hostname, and `localhost` if manually testing production auth locally. Avoid granting broad preview access; add a specific preview hostname only if needed. Make sure the GitHub OAuth callback is the one shown by Firebase, not the Vercel domain. Redeploy after environment changes.
8. Follow the two-account smoke test in `docs/TESTING.md` before broad promotion. The current deployment has passed live Google/GitHub login, synthetic CRUD, and two-tab sync checks; remaining checks are documented there.

## Local development (no cloud account or costs)

```sh
npm ci
npm run emulators       # terminal 1, Java 21 recommended
VITE_USE_EMULATORS=true npm run dev # terminal 2
```

Use the emulator's mock OAuth popup to create test accounts. Emulator use is gated by Vite development mode; the build cannot use demo services. Tests target `demo-bookmark-vault`, not real customer data. Plain Vite dev does not run the metadata endpoint; use Vercel dev with a configured real Firebase project for an authorized metadata smoke test, or rely on the mocked server tests. A build without Firebase config renders a setup-required screen rather than fake data.

## Vercel project import

In Import > Vercel, paste an access token created in Vercel for the smallest applicable scope, enter a team ID if necessary, check the authorization box, then Fetch projects. Review the returned production links and click Import separately. The browser sends the token only to `https://api.vercel.com/v9/projects` in a bearer header, clears the field immediately, and never persists it. A project's known production alias or deployment URL is used; projects without one are skipped. Browser CORS or provider restrictions may block direct requests; the local script below is the supported fallback.

```sh
# In a private terminal, load a temporary VERCEL_TOKEN in the shell's environment
# without writing it to shell history or project files. VERCEL_TEAM_ID is optional.
npm run import:vercel -- --authorize
unset VERCEL_TOKEN VERCEL_TEAM_ID
```

The script writes `vercel-projects.json` with exclusive-create and private file permissions; it's gitignored. Review and import it from the app, then delete it securely when no longer needed. Revoke the temporary token after import. The output contains links, not the credential. This one-time importer remains available; Smart Sync separately supports explicitly authorized browser-local remembered connections. See [Vercel project API](https://vercel.com/docs/rest-api/reference/endpoints/projects/retrieve-a-list-of-projects).

## Smart Sync

Open Settings > Smart Sync. Enter a GitHub username and enable sync. Public owned, non-fork, non-archived repository homepages are included; Markdown README links and public starred repositories are optional. No GitHub token or private-repository scope is requested. Up to three pages of repositories/stars and the 30 most recently updated eligible READMEs are scanned, with a maximum of 500 links per source per run. Rate limits can prevent a scan; retry later.

For Vercel, authorize a narrowly scoped access token in Settings > Smart Sync. Vault sends the token once by HTTPS to its same-origin `/api/vercel-sync` function, verifies it against Vercel, and stores only AES-256-GCM authenticated ciphertext in a host-only, Secure, HttpOnly, SameSite=Strict cookie. The cookie expires after 90 days, does not renew automatically, and is bound to the Firebase project and UID. The server-side encryption key lives only in Vercel's Secret environment variable `VAULT_VERCEL_COOKIE_KEY`; provider tokens are not written to a database, localStorage, IndexedDB, URLs, logs or exports. Every status, connect, sync and disconnect request must pass same-origin and Firebase ID-token verification. The sync endpoint only reads Vercel projects at a fixed API host and returns bounded production bookmark fields. Cookies are never sent to provider or saved websites.

The connection survives page reload, closing/reopening the browser, and signing out and back into the same Vault account on the same hostname/browser. Another UID cannot read or use it. Connect separately on another browser/device; clearing cookies, expiry, token revocation or changing the encryption key requires reconnecting. Disconnect removes this account's cookie in this browser, not the token in Vercel; revoke the token in Vercel settings if no longer needed or if the device is lost. Disconnect before signing out on shared devices. The cookie is not a substitute for XSS protection: a malicious same-origin script with the user's active Vault session could still invoke permitted sync actions, but cannot directly read the provider token. No cross-device credential synchronization or new paid service.

GitHub settings are UID-scoped and stored locally in this browser, not synced across devices. An enabled source checks on library open, reconnect/return when due, and approximately hourly while the page is visible. Sync now triggers an immediate check. Existing normalized exact URLs are skipped, including manually added links; imported links are grouped under GitHub or Vercel, with source tags. Concurrent Smart Sync runs use deterministic document IDs, server reads and create-only transactions; unrelated manually added links are untouched. Existing bookmarks are never updated or deleted. Deleting an imported link may allow it to return on the next scan if the source still publishes it. Only public HTTPS links without query parameters/fragments or embedded credentials are eligible. Metadata follows the existing preview preference and safety rules.

This free-tier release intentionally has no closed-browser/background execution, no GitHub private repository discovery, and no new Firestore rules or paid services. Continuous off-device sync would require a separate provider authorization and secure token/job backend.

## Architecture and privacy

```text
React UI (static Vercel) -> Firebase Auth (Google / GitHub)
                       -> Firestore client SDK, owner-only rules
                       -> authenticated Vercel metadata function -> public site
                       -> browser IndexedDB (UID-scoped preview cache)
                       -> authenticated Vercel sync function -> Vercel projects API
                       -> encrypted browser cookie (remembered connection)
                       -> optional one-time direct Vercel import
users/{uid}/bookmarks/{id}
users/{uid}/collections/{id}
users/{uid}/settings/preferences
```

No global public bookmark collection or admin SDK. Only the server-side cookie encryption key is required for remembered Vercel sync. Firestore rules deny all other paths, reject anonymous/cross-account reads and writes, enforce allowed fields and timestamps. Tag count and element sizes are bounded; the client validates links independently to prevent executable schemes or embedded credentials. Eligible public URLs can be requested by the app-owned metadata function in automatic mode (default); settings can disable this or require manual requests. No tracking services or external preview provider. External links open in a separate tab without a referrer. Snapshots use memory-only cache, unsubscribed when accounts change. Auth persists using Firebase's normal browser session storage mechanisms. Disconnect remembered Vercel authorization before signing out on shared devices. Exports contain personal data; save carefully. Data is private between users, not end-to-end encrypted against project administrators or Firebase. There is no sharing endpoint.

Bookmarks have server timestamps and explicit collection IDs. Deleting a collection does not delete links; any dangling collection ID displays as Unfiled. Import skips URL duplicates against the current synced library (not a cross-device uniqueness constraint). Batches capped at 400 operations, with partial-progress reporting. Concurrent edits to the same document are last-write-wins; favorite changes update only the favorite field. No offline mutation UI, avoiding accidental pending changes; an existing write may remain pending during a connection loss until Firebase reconnects.

## Free-tier design and limits

One live listener per user's bookmark collection and one for collections. One small additional listener syncs the grid preference. Rich metadata consumes bounded Vercel Hobby function requests and bandwidth only on cache misses or explicit refresh; it does not consume Firestore image storage. The endpoint is authenticated with best-effort per-instance rate limits. Monitor shared Hobby quota and disable metadata if necessary. Filters and search operate on loaded data and do not issue additional queries. No server jobs; Smart Sync only runs in the signed-in, open browser. Spark currently allows 50,000 reads and 20,000 writes/day across the project; one device's initial load can read every bookmark. A public app can exhaust shared quotas, so monitor usage, start small, and consider Firebase App Check for Firestore before wider promotion. See [Firebase pricing](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans) and [Firestore quotas](https://firebase.google.com/docs/firestore/quotas). If free limits are exhausted, operations can fail instead of automatically charging on Spark. Vercel Hobby quotas/personal use terms also apply. Avoid enabling Blaze, paid integrations, or larger paid runners.

## Code map

- `src/styles.css`: all visual styling/theme tokens, responsive card grid, accessibility focus states.
- `src/components`: presentation, editor/import dialogs, dashboard layout, rich previews and settings.
- `src/lib/model.js`, `transfer.js`: pure validation, filtering, import/export.
- `src/lib/preview.js`, `settings.js`: safe preview eligibility, cover colours and local theme/layout preferences.
- `api/metadata.js`, `server/`, `src/lib/metadata*.js`: authenticated public-only metadata fetch, browser cache and validation.
- `api/vercel-sync.js`, `server/vercel-cookie.js`, `src/lib/vercel-session-client.js`: authenticated remembered authorization and fixed-host production link discovery.
- `src/lib/store.js`, `firebase.js`: Firebase access and authentication, keep behavior and ownership model unchanged.
- `firestore.rules` and `tests`: release gates. No personal data or credentials should ever be committed. See `docs/DESIGN_HANDOFF.md`.

## Future Android app

Keep the web app as the only UI source. An Android APK can later use a thin trusted web wrapper with the live Vercel origin, after verifying Google/GitHub OAuth in an external browser and navigation safety. No APK or wrapper is part of this release.
