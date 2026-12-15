let cachedSpotifyToken = null;
let spotifyTokenExpiresAt = 0;
let tokenRequestInFlight = null;
let cachedTidalToken = null;
let tidalTokenExpiresAt = 0;
let tidalTokenRequestInFlight = null;

// Apple Search API is shared by all visitors. Cache identical searches and
// serialize requests within this Worker isolate to avoid burst traffic.
const appleSearchCache = new Map();
const appleSearchInFlight = new Map();
let appleRequestQueue = Promise.resolve();
let appleLastRequestAt = 0;

function queueAppleRequest(task) {
  const next = appleRequestQueue.then(async () => {
    const waitMs = Math.max(0, 3100 - (Date.now() - appleLastRequestAt));
    if (waitMs) await new Promise(resolve => setTimeout(resolve, waitMs));
    appleLastRequestAt = Date.now();
    return task();
  });
  appleRequestQueue = next.catch(() => {});
  return next;
}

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

async function getTidalToken(env) {
  if (cachedTidalToken && Date.now() < tidalTokenExpiresAt) return cachedTidalToken;
  if (tidalTokenRequestInFlight) return tidalTokenRequestInFlight;

  tidalTokenRequestInFlight = (async () => {
    const credentials = btoa(`${env.TIDAL_CLIENT_ID}:${env.TIDAL_CLIENT_SECRET}`);
    const response = await fetch("https://auth.tidal.com/v1/oauth2/token", {
      method: "POST",
      headers: {
        "Authorization": `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: "grant_type=client_credentials"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.access_token) {
      throw new Error(data.error_description || data.error || `TIDAL token request failed (${response.status})`);
    }
    cachedTidalToken = data.access_token;
    tidalTokenExpiresAt = Date.now() + Math.max(60, Number(data.expires_in || 86400) - 90) * 1000;
    return cachedTidalToken;
  })();

  try {
    return await tidalTokenRequestInFlight;
  } finally {
    tidalTokenRequestInFlight = null;
  }
}

function tidalDurationToMs(value) {
  const match = /^PT(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?$/i.exec(String(value || ""));
  if (!match) return 0;
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  return Math.round((hours * 3600 + minutes * 60 + seconds) * 1000);
}

async function tidalSearch(request, env) {
  const incoming = new URL(request.url);
  const query = (incoming.searchParams.get("q") || "").trim();
  const country = (incoming.searchParams.get("country") || "US").toUpperCase();

  if (!query || query.length > 256) {
    return json({ error: "A search query is required (max 256 characters)." }, 400);
  }
  if (!/^[A-Z]{2}$/.test(country)) {
    return json({ error: "A valid two-letter country code is required." }, 400);
  }
  if (!env.TIDAL_CLIENT_ID || !env.TIDAL_CLIENT_SECRET) {
    return json({ error: "TIDAL server credentials are not configured." }, 503);
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    let token;
    try {
      token = await getTidalToken(env);
    } catch (error) {
      return json({ error: error.message || "Could not authenticate with TIDAL." }, 502);
    }

    const target = new URL("https://openapi.tidal.com/v2/searchResults");
    target.searchParams.set("filter[query]", query);
    target.searchParams.set("countryCode", country);
    target.searchParams.set("include", "tracks.artists");

    const upstream = await fetch(target.toString(), {
      headers: {
        "Accept": "application/vnd.api+json",
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/vnd.api+json"
      },
      cf: { cacheEverything: true, cacheTtl: 300 }
    });

    if (upstream.status === 401 && attempt === 0) {
      cachedTidalToken = null;
      tidalTokenExpiresAt = 0;
      continue;
    }

    const rawBody = await upstream.text();
    if (!upstream.ok) {
      let detail = "";
      try {
        const errorData = JSON.parse(rawBody);
        detail = errorData.errors?.[0]?.detail || errorData.errors?.[0]?.code || "";
      } catch (_) {}
      const status = upstream.status === 429 ? 503 : 502;
      return json({
        error: `TIDAL returned HTTP ${upstream.status}.${detail ? " " + detail : ""}`
      }, status);
    }

    let data;
    try {
      data = JSON.parse(rawBody);
    } catch {
      return json({ error: "TIDAL returned an invalid response." }, 502);
    }
    if (!data || !Array.isArray(data.data) || !Array.isArray(data.included || [])) {
      return json({ error: "TIDAL returned an unexpected catalog response." }, 502);
    }

    const included = data.included || [];
    const artistsById = new Map(
      included
        .filter(item => item && item.type === "artists" && item.id)
        .map(item => [String(item.id), String(item.attributes?.name || "")])
    );
    const tracks = included
      .filter(item => item && item.type === "tracks" && item.attributes)
      .map(item => {
        const artistLinks = item.relationships?.artists?.data || [];
        const artists = artistLinks
          .map(link => artistsById.get(String(link.id)) || "")
          .filter(Boolean)
          .map(name => ({ name }));
        return {
          name: String(item.attributes.title || ""),
          artists,
          duration_ms: tidalDurationToMs(item.attributes.duration),
          accessType: String(item.attributes.accessType || "")
        };
      })
      .filter(track => track.name && track.artists.length);

    return json({ tracks }, 200, { "Cache-Control": "public, max-age=120" });
  }

  return json({ error: "TIDAL authorization expired. Please retry." }, 502);
}

async function geniusSearch(request) {
  const incoming = new URL(request.url);
  const rawPath = incoming.searchParams.get("path") || "";

  let target;
  try {
    target = new URL(rawPath.replace(/^\/+/, ""), "https://genius.com/api/");
  } catch {
    return json({ error: "Invalid Genius search path." }, 400);
  }

  // Allow only the exact Genius API routes used by DiscoWheel:
  // search, an artist's songs, and an album's tracks. This is not an open proxy.
  const isSearch = /^\/api\/search\/(multi|artist|album|song)$/.test(target.pathname);
  const isArtistSongs = /^\/api\/artists\/\d+\/songs$/.test(target.pathname);
  const isAlbumTracks = /^\/api\/albums\/\d+\/tracks$/.test(target.pathname);

  if (target.origin !== "https://genius.com" || !(isSearch || isArtistSongs || isAlbumTracks)) {
    return json({ error: "This Genius API endpoint is not allowed." }, 400);
  }

  if (isSearch) {
    const query = (target.searchParams.get("q") || "").trim();
    if (!query || query.length > 200) {
      return json({ error: "A search query is required (max 200 characters)." }, 400);
    }
    target.searchParams.set("q", query);
  } else if (isArtistSongs) {
    const allowedParams = new Set(["sort", "per_page", "page"]);
    for (const key of target.searchParams.keys()) {
      if (!allowedParams.has(key)) return json({ error: "Unsupported artist songs parameter." }, 400);
    }
    const sort = target.searchParams.get("sort") || "popularity";
    const perPage = Number(target.searchParams.get("per_page") || 50);
    const page = Number(target.searchParams.get("page") || 1);
    if (sort !== "popularity" || !Number.isInteger(perPage) || perPage < 1 || perPage > 50 ||
        !Number.isInteger(page) || page < 1 || page > 20) {
      return json({ error: "Invalid artist songs pagination." }, 400);
    }
    target.search = new URLSearchParams({ sort, per_page: String(perPage), page: String(page) }).toString();
  } else if (target.search) {
    return json({ error: "Album tracks does not accept query parameters." }, 400);
  }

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


async function itunesSearch(request) {
  const incoming = new URL(request.url);
  const query = (incoming.searchParams.get("q") || "").trim();
  const country = (incoming.searchParams.get("country") || "US").toUpperCase();
  const attribute = incoming.searchParams.get("attribute") || "";

  if (!query || query.length > 300) {
    return json({ error: "A search query is required (max 300 characters)." }, 400);
  }
  if (!/^[A-Z]{2}$/.test(country)) {
    return json({ error: "A valid two-letter storefront country is required." }, 400);
  }
  if (attribute && !["artistTerm", "albumTerm", "songTerm"].includes(attribute)) {
    return json({ error: "Unsupported iTunes search attribute." }, 400);
  }

  const cacheKey = [country, attribute, query.toLowerCase().replace(/\\s+/g, " ").trim()].join("|");
  const cached = appleSearchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return json(cached.data, 200, { "Cache-Control": "public, max-age=300", "X-Apple-Cache": "HIT" });
  }
  if (cached) appleSearchCache.delete(cacheKey);

  if (appleSearchInFlight.has(cacheKey)) {
    try {
      const data = await appleSearchInFlight.get(cacheKey);
      return json(data, 200, { "Cache-Control": "public, max-age=300", "X-Apple-Cache": "COALESCED" });
    } catch (error) {
      return json({ error: error?.message || "Apple catalog request failed." }, 502);
    }
  }

  const target = new URL("https://itunes.apple.com/search");
  target.searchParams.set("term", query);
  target.searchParams.set("country", country);
  target.searchParams.set("media", "music");
  target.searchParams.set("entity", "song");
  target.searchParams.set("limit", "200");
  if (attribute) target.searchParams.set("attribute", attribute);

  const requestPromise = queueAppleRequest(async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const upstream = await fetch(target.toString(), {
        headers: { "Accept": "application/json" },
        cf: { cacheEverything: true, cacheTtl: 600 }
      });

      if (upstream.status === 429 && attempt === 0) {
        const retryAfter = Number(upstream.headers.get("Retry-After") || 0);
        const waitMs = retryAfter > 0 ? Math.min(retryAfter * 1000, 8000) : 5000;
        if (retryAfter > 8) {
          throw new Error("Apple catalog is rate-limited (HTTP 429). Please retry later.");
        }
        await new Promise(resolve => setTimeout(resolve, waitMs));
        continue;
      }

      if (!upstream.ok) {
        throw new Error("Apple catalog returned HTTP " + upstream.status + ".");
      }
      const data = await upstream.json().catch(() => null);
      if (!data || !Array.isArray(data.results)) {
        throw new Error("Apple catalog returned an invalid response.");
      }
      return data;
    }
    throw new Error("Apple catalog is rate-limited (HTTP 429). Please retry later.");
  });

  appleSearchInFlight.set(cacheKey, requestPromise);
  try {
    const data = await requestPromise;
    appleSearchCache.set(cacheKey, { data, expiresAt: Date.now() + 10 * 60 * 1000 });
    if (appleSearchCache.size > 500) {
      const oldestKey = appleSearchCache.keys().next().value;
      if (oldestKey) appleSearchCache.delete(oldestKey);
    }
    return json(data, 200, { "Cache-Control": "public, max-age=300", "X-Apple-Cache": "MISS" });
  } catch (error) {
    return json({ error: error?.message || "Apple catalog request failed." }, 502);
  } finally {
    appleSearchInFlight.delete(cacheKey);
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

    if (url.pathname === "/api/itunes/search") {
      if (request.method !== "GET") return json({ error: "Method not allowed." }, 405, { Allow: "GET" });
      return itunesSearch(request);
    }

    if (url.pathname === "/api/tidal/status") {
      const clientIdConfigured = Boolean(env.TIDAL_CLIENT_ID && String(env.TIDAL_CLIENT_ID).trim());
      const clientSecretConfigured = Boolean(env.TIDAL_CLIENT_SECRET && String(env.TIDAL_CLIENT_SECRET).trim());
      return json({
        available: clientIdConfigured && clientSecretConfigured,
        clientIdConfigured,
        clientSecretConfigured
      });
    }

    if (url.pathname === "/api/tidal/search") {
      if (request.method !== "GET") return json({ error: "Method not allowed." }, 405, { Allow: "GET" });
      return tidalSearch(request, env);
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
