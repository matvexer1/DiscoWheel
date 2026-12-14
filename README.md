# DiscoWheel

Static web app for building a music wheel from Genius search results.

## Run locally

Open `index.html` in a modern browser. Some browser integrations may behave differently when opened as a local file; hosting over HTTPS is recommended.

## Deploy with Cloudflare Pages

1. In Cloudflare, open **Workers & Pages** and create a **Pages** project.
2. Choose **Connect to Git** and select this repository: `matvexer1/DiscoWheel`.
3. Select the `main` production branch.
4. Choose **None** as the framework preset.
5. Leave the build command empty.
6. Set the build output directory to `/` (repository root).
7. Deploy.

The site entry point is the root `index.html`.

## Notes

- The quiz mode and one-click artist starter suggestions have been removed.
- Existing saved data that selected quiz mode is normalized to the standard wheel mode.
- Genius search uses the app's existing browser-side request/proxy fallback. Availability of third-party proxy services is outside this repository's control.
- Spotify integration requires the user's own Spotify Developer Client ID configured in the app. Do not commit client secrets or access tokens.
