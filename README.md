# DiscoWheel

DiscoWheel is a browser-based music discography wheel.

## Run locally

The site uses Cloudflare Worker APIs to verify Genius imports against the Spotify and Apple/iTunes music catalogs. For full functionality, run it through the Cloudflare Worker deployment rather than opening the HTML file directly. Apple/iTunes Search is queried once per artist or album import where possible to respect its approximate 20-requests-per-minute limit.

## Deploy with Cloudflare Workers Builds

This repository is configured for a Cloudflare Worker with static assets:

- Git repository: `matvexer1/DiscoWheel`
- Production branch: `main`
- Root directory: `/`
- Build command: leave empty
- Deploy command: `npx wrangler deploy`

The Worker entry point is `worker.js`. Static site files are served from `public/` and configured in `wrangler.jsonc`.

## Music catalog verification

Genius imports are checked against the Apple/iTunes catalog and, when configured, Spotify's public catalog. A track is kept only when an exact normalized title and primary-artist match is found with a duration of at least 60 seconds. Tracks labeled as snippets, unreleased, leaks, demos, previews, or rough mixes are rejected. Unconfirmed tracks are removed from the import.

Apple/iTunes Search is available without visitor sign-in and searches a storefront based on the browser locale (with the US storefront as a fallback). The API is queried once per artist or album import where possible and cached at the Worker edge, respecting Apple's published approximate limit of 20 calls per minute.

Spotify is optional. When configured, the site uses Spotify's Client Credentials flow on the server for public catalog search. Visitors do not need to connect their personal Spotify accounts.

To enable Spotify, add these values in the Worker's runtime **Settings → Variables and Secrets** section:

- \`SPOTIFY_CLIENT_ID\` — the Spotify app Client ID (plain text variable is sufficient).
- \`SPOTIFY_CLIENT_SECRET\` — the Spotify app Client Secret (store as a secret).

Do not put the Client Secret in this repository, in the browser code, or in build logs. Do not add it to the Build configuration variables shown in the Builds settings.

Spotify integration only searches public catalog metadata. It does not access a visitor's private Spotify account, playlists, or library. If both catalogs cannot be queried reliably, the import is cancelled rather than adding unverified tracks.
## Notes

- The quiz mode and one-click artist starter suggestions have been removed.
- Genius search uses the app's existing browser-side request/proxy fallback. Availability of third-party proxy services is outside this repository's control.
