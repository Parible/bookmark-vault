# Bookmark Vault

A lightweight, public-source bookmark manager with private, real-time synced libraries. Built with React, Vite, Firebase Authentication and Cloud Firestore.

**Live app:** [Bookmark Vault](https://bookmark-vault-jet.vercel.app/)

## Features

- Google and GitHub sign-in; connect a second provider from the account menu to keep the same library.
- Visual Gallery bookmark cards with colour covers and optional live website previews. The details view includes a full-sized live preview, note, collection and tags. Compact, comfortable, large and list layouts, plus a dedicated settings page.
- Create/edit/delete with a few seconds to undo, favorite toggle, full-text client-side search, tags, collection create/rename/delete, unfiled view, sorting and incremental card rendering.
- Import browser bookmarks (Netscape HTML) or JSON with a preview, validation and duplicate URL detection. Export complete libraries in either format. Nested folders become named collection paths. JSON and our HTML preserve tags, favorite status and notes; other browsers may ignore custom HTML attributes.
- Optional, explicitly authorized Vercel project import. Render, GitHub, Railway and other sites use ordinary URL entry. No scraping, no background provider access, no token stored in Firestore or browser storage.

## Live website previews and preferences

- Choose **Live preview** on a card or in the details view to load the actual website in a restricted iframe. Nothing is downloaded as a screenshot or stored in Firestore. The card always offers an independent Open site action; if a site refuses embedding, close the frame or open the site directly.
- Settings > Live website previews offers On demand (default), Automatic (explicit opt-in on this browser, at most three eligible visible cards), and Off. Automatic preview skips links with query strings/fragments, pauses in settings, dialogs and hidden tabs, and is disabled in list view. Preview pages can see your IP and browser details. They receive no app referrer and are sandboxed without same-origin, form, popup or top-navigation permission; credentialless is requested when supported. Some sites cannot render in a restricted frame. This does not bypass site policies or guarantee that a page is anonymous. Public HTTPS domain names on the default port are eligible; HTTP, local-style names, IP literals and this app's own origin are excluded. There is no proxy, screenshot service, server workload, or storage cost for previews.
- Grid size (compact, comfortable, large or list) syncs in the owner-only `users/{uid}/settings/preferences` document. Preview consent is intentionally local to each account/browser, not synced to another device. Before rules are published, bookmark functionality still works, but grid changes cannot sync.
- Legacy screenshot data is neither loaded nor created by the app. Existing legacy records, if any, are retained; only owners may read or delete them. Screenshots, external embeds and personal settings are not included in bookmark exports. Run the latest rules tests before publishing `firestore.rules`; no new indexes are required.

## Deployment checklist (free only)

1. In [Firebase Console](https://console.firebase.google.com/), create a **new dedicated Firebase project**. Keep the **Spark** plan and do not link billing. Analytics is optional and not used. Register a web app. Do not reuse an unrelated production project.
2. Create Cloud Firestore in **Standard** mode (choose the region deliberately; location is permanent), in production/locked mode. Deploy `firestore.rules` before using the app. In the console, select Firestore > Rules, replace with the checked-in file, and publish. Alternatively, run `npx firebase login` then `npx firebase deploy --only firestore:rules,firestore:indexes --project YOUR_PROJECT_ID`. Confirm the correct target project before deploying. Never switch to test-mode rules.
3. Authentication > Sign-in method: enable **Google**, configure support email, then enable **GitHub**. Create a new GitHub OAuth app via [GitHub Developer Settings](https://github.com/settings/developers), set the homepage to your eventual Vercel URL, and use Firebase's exact callback URL (typically `https://YOUR_PROJECT_ID.firebaseapp.com/__/auth/handler`). Put the OAuth client ID and client secret **only in Firebase Authentication provider settings**, not Vercel frontend variables, source code, or chat. See [Firebase GitHub sign-in](https://firebase.google.com/docs/auth/web/github-auth) and [Google sign-in](https://firebase.google.com/docs/auth/web/google-signin).
4. Copy `.env.example` to `.env.local`. Fill only the Firebase Web App public configuration values from Firebase Project settings. Never put an admin service account, GitHub OAuth secret, personal link export, or Vercel access token in a `VITE_` variable. `VITE_USE_EMULATORS` must be false for production. Client Firebase config is visible in the built app by design; rules are the security boundary.
5. With Node 22 installed, run `npm ci`, `npm test`, `npm run test:html`, `npm run build`, and `npm run test:rules` (Java 21 recommended). The committed `package-lock.json` pins the resolved dependency tree. See `docs/TESTING.md`.
6. Import this GitHub repository into a **Vercel Hobby** personal project. Framework Vite, install command `npm ci`, build command `npm run build`, output `dist` (already in `vercel.json`). Copy the four required and optional sender ID `VITE_FIREBASE_*` config values to Vercel Project Settings > Environment Variables for production. This is a static SPA; no Vercel Functions, storage, or paid product required. Verify the project is Hobby, not a paid team. Review Hobby terms and quotas; it is for personal/non-commercial use.
7. In Firebase Authentication > Settings > Authorized domains add your exact Vercel production hostname, and `localhost` if manually testing production auth locally. Avoid granting broad preview access; add a specific preview hostname only if needed. Make sure the GitHub OAuth callback is the one shown by Firebase, not the Vercel domain. Redeploy after environment changes.
8. Follow the two-account smoke test in `docs/TESTING.md` before broad promotion. The current deployment has passed live Google/GitHub login, synthetic CRUD, and two-tab sync checks; remaining checks are documented there.

## Local development (no cloud account or costs)

```sh
npm ci
npm run emulators       # terminal 1, Java 21 recommended
VITE_USE_EMULATORS=true npm run dev # terminal 2
```

Use the emulator's mock OAuth popup to create test accounts. Emulator use is gated by Vite development mode; the build cannot use demo services. Tests target `demo-bookmark-vault`, not real customer data. A build without Firebase config renders a setup-required screen rather than fake data.

## Vercel project import

In Import > Vercel, paste an access token created in Vercel for the smallest applicable scope, enter a team ID if necessary, check the authorization box, then Fetch projects. Review the returned production links and click Import separately. The browser sends the token only to `https://api.vercel.com/v9/projects` in a bearer header, clears the field immediately, and never persists it. A project's known production alias or deployment URL is used; projects without one are skipped. Browser CORS or provider restrictions may block direct requests; the local script below is the supported fallback.

```sh
# In a private terminal, load a temporary VERCEL_TOKEN in the shell's environment
# without writing it to shell history or project files. VERCEL_TEAM_ID is optional.
npm run import:vercel -- --authorize
unset VERCEL_TOKEN VERCEL_TEAM_ID
```

The script writes `vercel-projects.json` with exclusive-create and private file permissions; it's gitignored. Review and import it from the app, then delete it securely when no longer needed. Revoke the temporary token after import. The output contains links, not the credential. There is no automatic sync with Vercel. See [Vercel project API](https://vercel.com/docs/rest-api/reference/endpoints/projects/retrieve-a-list-of-projects).

## Architecture and privacy

```text
React UI (static Vercel) -> Firebase Auth (Google / GitHub)
                       -> Firestore client SDK, owner-only rules
                       -> optional direct Vercel API, explicit token + consent
users/{uid}/bookmarks/{id}
users/{uid}/collections/{id}
users/{uid}/settings/preferences
```

No global public bookmark collection and no admin SDK or backend secrets. Firestore rules deny all other paths, reject anonymous/cross-account reads and writes, enforce allowed fields and timestamps. Tag count and element sizes are bounded; the client validates links independently to prevent executable schemes or embedded credentials. New bookmark URLs are not contacted by default; only explicit live preview actions or the device-local opt-in automatic mode contact eligible sites. No image/metadata tracking services. External links open in a separate tab without a referrer. Snapshots use memory-only cache, unsubscribed when accounts change. Auth persists using Firebase's normal browser session storage mechanisms. Sign out on shared devices. Exports contain personal data; save carefully. Data is private between users, not end-to-end encrypted against project administrators or Firebase. There is no sharing endpoint.

Bookmarks have server timestamps and explicit collection IDs. Deleting a collection does not delete links; any dangling collection ID displays as Unfiled. Import skips URL duplicates against the current synced library (not a cross-device uniqueness constraint). Batches capped at 400 operations, with partial-progress reporting. Concurrent edits to the same document are last-write-wins; favorite changes update only the favorite field. No offline mutation UI, avoiding accidental pending changes; an existing write may remain pending during a connection loss until Firebase reconnects.

## Free-tier design and limits

One live listener per user's bookmark collection and one for collections. One small additional listener syncs the grid preference. Live frames load directly in the browser; they do not consume Firestore image storage or Vercel compute. Filters and search operate on loaded data and do not issue additional queries. No server jobs. Spark currently allows 50,000 reads and 20,000 writes/day across the project; one device's initial load can read every bookmark. A public app can exhaust shared quotas, so monitor usage, start small, and consider Firebase App Check for Firestore before wider promotion. See [Firebase pricing](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans) and [Firestore quotas](https://firebase.google.com/docs/firestore/quotas). If free limits are exhausted, operations can fail instead of automatically charging on Spark. Vercel Hobby quotas/personal use terms also apply. Avoid enabling Blaze, paid integrations, or larger paid runners.

## Code map

- `src/styles.css`: all visual styling/theme tokens, responsive card grid, accessibility focus states.
- `src/components`: presentation, editor/import dialogs, dashboard layout, live previews and settings.
- `src/lib/model.js`, `transfer.js`: pure validation, filtering, import/export.
- `src/lib/preview.js`, `settings.js`: safe preview eligibility, cover colours, bounded automatic preview selection and layout preferences.
- `src/lib/store.js`, `firebase.js`: Firebase access and authentication, keep behavior and ownership model unchanged.
- `firestore.rules` and `tests`: release gates. No personal data or credentials should ever be committed. See `docs/DESIGN_HANDOFF.md`.

## Future Android app

Keep the web app as the only UI source. An Android APK can later use a thin trusted web wrapper with the live Vercel origin, after verifying Google/GitHub OAuth in an external browser and navigation safety. No APK or wrapper is part of this release.
