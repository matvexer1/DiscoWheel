let cachedSpotifyToken = null;
let spotifyTokenExpiresAt = 0;
let tokenRequestInFlight = null;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }
  });
}

async function getSpotifyToken(env) {
  if (cachedSpotifyToken && Date.now() < spotifyTokenExpiresAt) return cachedSpotifyToken;
  if (tokenRequestInFlight) return tokenRequestInFlight;

  tokenRequestInFlight = (async () => {
    const credentials = btoa(`${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`);
    const response = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        "Authorization": `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: "grant_type=client_credentials"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.access_token) {
      throw new Error(data.error_description || data.error || `Spotify token request failed (${response.status})`);
    }
    cachedSpotifyToken = data.access_token;
    spotifyTokenExpiresAt = Date.now() + Math.max(60, Number(data.expires_in || 3600) - 90) * 1000;
    return cachedSpotifyToken;
  })();

  try {
    return await tokenRequestInFlight;
  } finally {
    tokenRequestInFlight = null;
  }
}

async function geniusSearch(request) {
  const incoming = new URL(request.url);
  const rawPath = incoming.searchParams.get("path") || "";

  let target;
  try {
    target = new URL(rawPath.replace(/^\\/+/, ""), "https://genius.com/api/");
  } catch {
    return json({ error: "Invalid Genius search path." }, 400);
  }

  // This public proxy is deliberately limited to Genius search endpoints.
  if (
    target.origin !== "https://genius.com" ||
    !/^\/api\/search\/(multi|artist|album|song)$/.test(target.pathname)
  ) {
    return json({ error: "Only Genius search endpoints are allowed." }, 400);
  }

  const query = (target.searchParams.get("q") || "").trim();
  if (!query || query.length > 200) {
    return json({ error: "A search query is required (max 200 characters)." }, 400);
  }
  target.searchParams.set("q", query);

  try {
    const upstream = await fetch(target.toString(), {
      headers: {
        "Accept": "application/json, text/plain, */*",
        "Referer": "https://genius.com/"
      },
      cf: { cacheEverything: true, cacheTtl: 60 }
    });

    const body = await upstream.text();
    if (!upstream.ok) {
      return json({ error: `Genius returned HTTP ${upstream.status}.` }, 502);
    }

    let data;
    try {
      data = JSON.parse(body);
    } catch {
      return json({ error: "Genius returned an invalid response." }, 502);
    }

    if (!data || !data.response) {
      return json({ error: "Genius returned an unexpected response." }, 502);
    }

    return json(data, 200, { "Cache-Control": "public, max-age=60" });
  } catch (error) {
    return json({ error: error?.message || "Genius request failed." }, 502);
  }
}

async function spotifySearch(request, env) {
  if (!env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET) {
    return json({ error: "Spotify server credentials are not configured." }, 503);
  }

  const incoming = new URL(request.url);
  const query = (incoming.searchParams.get("q") || "").trim();
  if (!query || query.length > 300) return json({ error: "A search query is required (max 300 characters)." }, 400);

  for (let attempt = 0; attempt < 2; attempt++) {
    let token;
    try {
      token = await getSpotifyToken(env);
    } catch (error) {
      return json({ error: error.message || "Could not authenticate with Spotify." }, 502);
    }

    const params = new URLSearchParams({ q: query, type: "track", limit: "10" });
    const upstream = await fetch(`https://api.spotify.com/v1/search?${params}`, {
      headers: { "Authorization": `Bearer ${token}` }
    });

    if (upstream.status === 401 && attempt === 0) {
      cachedSpotifyToken = null;
      spotifyTokenExpiresAt = 0;
      continue;
    }

    const body = await upstream.text();
    const headers = { "Content-Type": upstream.headers.get("Content-Type") || "application/json", "Cache-Control": "no-store" };
    const retryAfter = upstream.headers.get("Retry-After");
    if (retryAfter) headers["Retry-After"] = retryAfter;
    return new Response(body, { status: upstream.status, headers });
  }

  return json({ error: "Spotify authorization expired. Please retry." }, 502);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/genius/search") {
      if (request.method !== "GET") return json({ error: "Method not allowed." }, 405, { Allow: "GET" });
      return geniusSearch(request);
    }

    if (url.pathname === "/api/spotify/status") {
      const clientIdConfigured = Boolean(env.SPOTIFY_CLIENT_ID && String(env.SPOTIFY_CLIENT_ID).trim());
      const clientSecretConfigured = Boolean(env.SPOTIFY_CLIENT_SECRET && String(env.SPOTIFY_CLIENT_SECRET).trim());
      const spotifyBindings = Object.keys(env).filter(key => key.toUpperCase().includes("SPOTIFY"));
      return json({
        available: clientIdConfigured && clientSecretConfigured,
        clientIdConfigured,
        clientSecretConfigured,
        spotifyBindingNames: spotifyBindings
      });
    }

    if (url.pathname === "/api/spotify/search") {
      if (request.method !== "GET") return json({ error: "Method not allowed." }, 405, { Allow: "GET" });
      return spotifySearch(request, env);
    }

    return env.ASSETS.fetch(request);
  }
};
