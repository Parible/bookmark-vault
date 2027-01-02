# Bookmark Vault

A visual bookmark manager for saving, organizing and finding your links. Your library stays private and syncs across your signed-in devices.

**[Open Bookmark Vault](https://bookmark-vault-jet.vercel.app/)**

## Features

- Save links with website previews, favicons, titles and descriptions.
- Organize bookmarks with collections, tags, favorites and search.
- Customize the library with grid and list layouts, and light or dark themes.
- Import and export bookmarks in browser-compatible HTML or JSON format.
- Sign in with Google or GitHub; link both accounts to use the same library.
- Automatically discover links from GitHub and Vercel with Smart Sync.
- Select and delete multiple bookmarks, or unsync a source and remove its imports.

## Smart Sync

Go to **Settings → Smart Sync** to connect a source.

| Source | Setup | What it imports |
| --- | --- | --- |
| GitHub | Enter your GitHub username and select **Enable and sync**. | Public repository homepages, with optional README links and starred repositories. No token required. |
| Vercel | Create an [access token](https://vercel.com/account/tokens), paste it into Vault, enter a team ID if needed, check the authorization box, and select **Connect and sync**. | One production URL per project. Preview deployments are excluded. |

New links are organized into source collections. Existing URLs are skipped without changing your saved bookmark details. You can sync manually or let Vault check when opened and periodically while visible. Sync does not run when the browser is closed.

Use **Select** in the library to delete individual or multiple bookmarks, including all results in the current filter. In **Settings → Smart Sync**, unsync GitHub, Vercel, or all sources and optionally remove their imported bookmarks. This does not delete manual bookmarks, collections, or upstream repository content. Removed links are excluded from future Smart Sync imports on that browser; **Allow again** clears those exclusions. Bookmark deletions are account-wide, but connections and exclusions are browser-specific, so unsync any other connected browsers as well.

Vercel authorization is remembered on the same browser for up to 90 days. If the token expires, is revoked, or browser cookies are cleared, reconnect. Smart Sync is optional and independent of your sign-in method.

## Privacy

- Bookmarks and collections are private to your account.
- Website previews use public metadata, not embedded pages. Preview fetching can be disabled and its browser cache cleared in Settings.
- Vercel credentials are remembered in an encrypted, HttpOnly cookie, not in the bookmark database or JavaScript-readable storage. Disconnect on shared devices.
- You can export your library at any time.

## Run locally

Built with React, Vite, Firebase Authentication, Cloud Firestore and Vercel Functions.

Requires Node.js 22 and Java 21 for the Firebase emulators.

```sh
npm ci
npm run emulators
```

In a second terminal:

```sh
VITE_USE_EMULATORS=true npm run dev
```

The emulator uses test accounts and a local database. The hosted metadata and remembered Vercel connection require a properly configured deployment.

## Deploy your own instance

1. Create a dedicated Firebase project, register a web app, and enable Firestore and Google/GitHub authentication. For GitHub, configure an OAuth app using Firebase's authentication callback URL.
2. Deploy the included `firestore.rules` and `firestore.indexes.json` to that project. Do not use open test-mode rules.
3. Import the repository into Vercel and configure the public Firebase web settings from [`.env.example`](.env.example) as environment variables. Set `VITE_USE_EMULATORS=false`.
4. For remembered Vercel Smart Sync, create a random 32-byte base64url `VAULT_VERCEL_COOKIE_KEY` as a server-only environment secret. Never expose it in a `VITE_` variable.
5. Add your deployed hostname to Firebase Authentication's authorized domains and deploy.

Use a dedicated project and review Firebase and Vercel plan limits before making the app public. Never commit credentials or personal bookmark exports.

## Development

```sh
npm test
npm run test:html
npm run test:rules
npm run build
```

See the [testing guide](docs/TESTING.md) for verification and [interface notes](docs/DESIGN_HANDOFF.md) for design and security considerations.
