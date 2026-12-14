# DiscoWheel

DiscoWheel is a browser-based music discography wheel.

## Run locally

The site uses a Cloudflare Worker API for Spotify catalog checks. For full functionality, run it through the Cloudflare Worker deployment rather than opening the HTML file directly.

## Deploy with Cloudflare Workers Builds

This repository is configured for a Cloudflare Worker with static assets:

- Git repository: `matvexer1/DiscoWheel`
- Production branch: `main`
- Root directory: `/`
- Build command: leave empty
- Deploy command: `npx wrangler deploy`

The Worker entry point is `worker.js`. Static site files are served from `public/` and configured in `wrangler.jsonc`.

## Spotify setup

The site uses Spotify's Client Credentials flow on the server for public catalog search. Visitors do not need to connect their personal Spotify accounts.

After the Worker deployment is active, add these values in the Worker's runtime **Settings → Variables and Secrets** section:

- `SPOTIFY_CLIENT_ID` — the Spotify app Client ID (plain text variable is sufficient).
- `SPOTIFY_CLIENT_SECRET` — the Spotify app Client Secret (store as a secret).

Do not put the Client Secret in this repository, in the browser code, or in build logs. Do not add it to the Build configuration variables shown in the Builds settings.

The Spotify integration only searches public catalog metadata. It does not access a visitor's private Spotify account, playlists, or library.

## Notes

- The quiz mode and one-click artist starter suggestions have been removed.
- Genius search uses the app's existing browser-side request/proxy fallback. Availability of third-party proxy services is outside this repository's control.
