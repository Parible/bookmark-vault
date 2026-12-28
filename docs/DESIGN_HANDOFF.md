# Interface notes

The interface follows the approved Gallery design: a grid of white cards with soft shadows, where the site preview carries the colour. Tokens and all styling live in `src/styles.css`. The typeface is Geist, bundled with the app so no font service is contacted.

When changing it, preserve semantic labels, dialog focus handling, empty, loading, offline and error states, keyboard access, and import consent and preview. Keep per-user paths and ownership rules, safe URL handling and input validation. Never request thumbnails or icons from bookmarked sites or third parties. Do not introduce paid dependencies, credentials, analytics or personal links. The pictures on the sign-in page are invented sample sites; never bundle real user bookmarks. Run the full release verification checklist after visual changes.
