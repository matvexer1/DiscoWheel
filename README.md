# DiscoWheel

DiscoWheel is a browser-based music discography wheel.

## Run locally

The site uses Cloudflare Worker APIs to verify Genius imports against Apple/iTunes and, when configured, Spotify and TIDAL catalogs. For full functionality, run it through the Cloudflare Worker deployment rather than opening the HTML file directly. Apple/iTunes Search is queried once per artist or album import where possible to respect its approximate 20-requests-per-minute limit.

## Deploy with Cloudflare Workers Builds

This repository is configured for a Cloudflare Worker with static assets:

- Git repository: `matvexer1/DiscoWheel`
- Production branch: `main`
- Root directory: `/`
- Build command: leave empty
- Deploy command: `npx wrangler deploy`

The Worker entry point is `worker.js`. Static site files are served from `public/` and configured in `wrangler.jsonc`.

## Music catalog verification

Genius imports are checked against Apple's catalog and, when configured, Spotify and TIDAL's public catalogs. A track is kept only when an exact normalized title and primary-artist match is found with a duration of at least 60 seconds. TIDAL results marked as non-public are rejected. Tracks labeled as snippets, unreleased, leaks, demos, previews, or rough mixes are rejected. Unconfirmed tracks are removed from the import.

Apple/iTunes Search is available without visitor sign-in and uses the browser's locale to choose a single storefront per import. For artist imports, the app first resolves the exact Apple artist profile and then uses Apple's ID-based lookup to obtain catalog songs, rather than relying only on a relevance-ranked text search. This helps avoid importing just the small subset returned by a normal search. Album and single-track imports continue to use text search. Requests use Apple's documented JSONP interface directly from each visitor's browser instead of routing every visitor through one shared Worker IP. Results are cached in the browser for 10 minutes to reduce repeated calls and respect Apple's published approximate limit of 20 calls per minute.

Spotify and TIDAL are optional. When configured, the site uses each provider's server-side Client Credentials flow for public catalog search. Visitors do not need to connect their personal accounts.

To enable Spotify, add these values in the Worker's runtime **Settings → Variables and Secrets** section:

- \`SPOTIFY_CLIENT_ID\` — the Spotify app Client ID (plain text variable is sufficient).
- \`SPOTIFY_CLIENT_SECRET\` — the Spotify app Client Secret (store as a secret).

Do not put the Client Secret in this repository, in the browser code, or in build logs. Do not add it to the Build configuration variables shown in the Builds settings.

To enable TIDAL, add these values in the Worker's runtime **Settings → Variables and Secrets** section:

- `TIDAL_CLIENT_ID` — the TIDAL app Client ID.
- `TIDAL_CLIENT_SECRET` — the TIDAL app Client Secret (store as a secret).

TIDAL search uses OAuth Client Credentials. The TIDAL application also needs catalog-search access (at least the THIRD_PARTY access tier). The status endpoint only confirms that credentials are present; a real search is needed to verify that TIDAL has granted the required API access. Do not put the TIDAL Client Secret in this repository, in browser code, or in build logs.

SoundCloud is intentionally not used as a verification source because user uploads can include demos, snippets, leaks, and unofficial versions.
## Wheel management

- Multiple artist, album and single-track blocks can be mixed on one wheel. Each block has its own weight.
- Import filters can exclude remixes, live versions, instrumentals, skits and interludes, and limit results to a release-year range. They affect new imports only.
- Up to 20 named wheel snapshots can be stored in the current browser on the current device. Browser storage is not synced between devices.
- Use the JSON export/import controls to move a full wheel, including tracks and settings, between devices. Imported JSON is validated before it replaces the current wheel.
- Tournament standings can be exported as a PNG image from the standings window.

## Language and installation

- The interface is in Russian by default. The `RU`/`EN` button in the header switches to English; the choice is remembered in the browser. `?lang=en` or `?lang=ru` forces a language. Translations live in `public/i18n.js` and are applied to the rendered page at runtime, so a new Russian UI string needs a matching entry there to appear in English.
- DiscoWheel is installable as a PWA (`public/manifest.webmanifest`, `public/sw.js`). The service worker only caches the app shell and never touches `/api/*`.

Spotify and Apple Music playlist export is not included yet; the current JSON transfer works independently of music-service accounts.

## Notes

- The quiz mode is available again: it uses short Apple Music previews, a shuffled deck of active wheel tracks, three progressive hints, scoring, and answer autocomplete limited to active tracks in the current wheel. Tracks without an available Apple preview are skipped. One-click artist starter suggestions remain removed.
- Genius search uses the app's existing browser-side request/proxy fallback. Availability of third-party proxy services is outside this repository's control.
