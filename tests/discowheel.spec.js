const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');
const path = require('node:path');

async function addManualTrack(page, artist, title) {
  await page.locator('#tab-track').click();
  if (await page.locator('#manual-track-inline-form').isHidden()) {
    await page.locator('#toggle-manual-form-btn').click();
  }
  await expect(page.locator('#manual-track-inline-form')).toBeVisible();
  await page.locator('#manual-artist-input').fill(artist);
  await page.locator('#manual-title-input').fill(title);
  await page.locator('#manual-add-submit-btn').click();
  await expect(page.locator('#total-active-badge')).toContainText('трек');
}


async function preparePage(page) {
  await page.addInitScript(() => {
    try {
      // Clear once per test tab, not on every reload. Some regressions
      // intentionally reload to verify persisted state and legacy caches.
      if (!sessionStorage.getItem('__discowheel_test_initialized')) {
        localStorage.clear();
        sessionStorage.setItem('__discowheel_test_initialized', '1');
      }
    } catch (_) {}
  });

  // Keep the suite deterministic and independent of third-party uptime.
  await page.route('https://cdn.tailwindcss.com/**', route => route.abort());
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());
  await page.route('https://itunes.apple.com/search?**', route => {
    const requestUrl = new URL(route.request().url());
    const callback = requestUrl.searchParams.get('callback');
    if (!callback) return route.abort();
    return route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: callback + '(' + JSON.stringify({ results: [] }) + ');'
    });
  });

  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  // Tailwind CDN is blocked for deterministic tests; restore its essential visibility utility.
  await page.addStyleTag({ content: `
    .hidden { display: none !important; }
    html, html * { scroll-behavior: auto !important; }
    /* Tailwind is blocked in CI, so preserve the fixed modal behavior it normally provides. */
    #duel-modal:not(.hidden), #winner-modal:not(.hidden) {
      position: fixed;
      inset: 0;
      z-index: 40;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(0, 0, 0, .85);
    }
    #duel-modal-card, #winner-modal-card {
      max-height: 92vh;
      overflow-y: auto;
      background: #161a23;
    }
  ` });

  await expect(page.locator('#slots-slider')).toBeVisible();
  await expect(page.locator('#search-btn')).toBeEnabled();

  return pageErrors;
}

test('app initializes and its primary controls are interactive', async ({ page }) => {
  const pageErrors = await preparePage(page);

  await expect(page.locator('#hub-spin-btn')).toBeDisabled();
  await page.locator('#mode-duel-btn').click();
  await expect(page.locator('#duel-status-bar')).toBeVisible();
  await page.locator('#mode-normal-btn').click();
  await expect(page.locator('#duel-status-bar')).toBeHidden();

  await page.locator('#speed-turbo-btn').click();
  await expect(page.locator('#speed-desc-badge')).toContainText('1.5 сек');

  expect(pageErrors).toEqual([]);
});

test('manual track entry and slot count slider/input stay in sync', async ({ page }) => {
  const pageErrors = await preparePage(page);

  await addManualTrack(page, 'Test Artist', 'First Track');
  await addManualTrack(page, 'Test Artist', 'Second Track');
  await addManualTrack(page, 'Test Artist', 'Third Track');

  await page.locator('#slots-input').fill('2');
  await page.locator('#slots-input').dispatchEvent('change');
  await expect(page.locator('#slots-badge')).toContainText('2 из 3 треков');

  await page.locator('#slots-slider').evaluate(element => {
    element.value = '3';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('#slots-input')).toHaveValue('3');
  await expect(page.locator('#slots-badge')).toContainText('3 из 3 треков');

  expect(pageErrors).toEqual([]);
});

test('normal spin opens the result modal and its actions work', async ({ page }) => {
  const pageErrors = await preparePage(page);

  await addManualTrack(page, 'Test Artist', 'First Track');
  await addManualTrack(page, 'Test Artist', 'Second Track');
  await page.locator('#speed-turbo-btn').click();

  await expect(page.locator('#hub-spin-btn')).toBeEnabled();
  await page.locator('#hub-spin-btn').click();
  await expect(page.locator('#winner-modal')).toBeVisible({ timeout: 7_000 });

  await page.locator('#res-respin-btn').click();
  await expect(page.locator('#winner-modal')).toBeHidden();
  await expect(page.locator('#hub-spin-btn')).toBeDisabled();
  await expect(page.locator('#winner-modal')).toBeVisible({ timeout: 7_000 });

  await page.locator('#res-remove-btn').click();
  await expect(page.locator('#winner-modal')).toBeHidden();
  await expect(page.locator('#total-active-badge')).toContainText('1 трек');

  expect(pageErrors).toEqual([]);
});

test('duel preview, close and winner buttons work', async ({ page }) => {
  const pageErrors = await preparePage(page);

  await addManualTrack(page, 'Test Artist', 'First Track');
  await addManualTrack(page, 'Test Artist', 'Second Track');
  await page.locator('#mode-duel-btn').click();
  await page.locator('#speed-turbo-btn').click();
  await page.locator('#hub-spin-btn').click();
  await expect(page.locator('#duel-modal')).toBeVisible({ timeout: 7_000 });

  await page.locator('#duel-play-a').click();
  await expect(page.locator('#duel-play-label-a')).not.toContainText('Загрузка');
  await expect(page.locator('#duel-youtube-a')).toBeVisible();

  await page.locator('#close-duel-modal').click();
  await expect(page.locator('#duel-modal')).toBeHidden();

  const spinButton = page.locator('#hub-spin-btn');
  await spinButton.evaluate(element => element.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }));
  await expect(spinButton).toBeInViewport();
  await spinButton.click();
  await expect(page.locator('#duel-modal')).toBeVisible({ timeout: 7_000 });
  await page.locator('#duel-pick-a').click();

  await expect(page.locator('#duel-modal')).toBeHidden();
  await expect(page.locator('#winner-modal')).toBeVisible();
  await page.locator('#close-winner-modal').click();
  await expect(page.locator('#winner-modal')).toBeHidden();

  expect(pageErrors).toEqual([]);
});

test('Genius search displays results through the same-origin Worker endpoint', async ({ page }) => {
  const pageErrors = await preparePage(page);

  await page.route('**/api/genius/search?*', async route => {
    const requestUrl = new URL(route.request().url());
    const path = requestUrl.searchParams.get('path') || '';
    const isArtistSearch = path.startsWith('/search/artist');
    const result = {
      id: 98765,
      name: 'DiscoWheel Test Artist',
      image_url: '',
      is_verified: true
    };
    const response = {
      response: {
        sections: [{
          hits: isArtistSearch
            ? [{ result }]
            : [{ type: 'artist', result }]
        }]
      }
    };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(response)
    });
  });

  await page.locator('#search-input').fill('DiscoWheel Test Artist');
  await page.locator('#search-btn').click();

  await expect(page.locator('#search-results-wrap')).toBeVisible();
  await expect(page.locator('#search-results-list')).toContainText('DiscoWheel Test Artist');

  expect(pageErrors).toEqual([]);
});

test('Genius Worker allows artist and album track endpoints but blocks unrelated routes', async ({ request }) => {
  const artistSongs = await request.get('/api/genius/search?path=' + encodeURIComponent('/artists/123/songs?sort=popularity&per_page=50&page=1'));
  expect(artistSongs.status()).not.toBe(400);
  const albumTracks = await request.get('/api/genius/search?path=' + encodeURIComponent('/albums/456/tracks'));
  expect(albumTracks.status()).not.toBe(400);
  const unrelated = await request.get('/api/genius/search?path=' + encodeURIComponent('/users/123'));
  expect(unrelated.status()).toBe(400);
});


test('iTunes catalog Worker validates requests without allowing arbitrary URL targets', async ({ request }) => {
  const missingQuery = await request.get('/api/itunes/search');
  expect(missingQuery.status()).toBe(400);

  const invalidCountry = await request.get('/api/itunes/search?q=Test+Artist&country=ZZZ');
  expect(invalidCountry.status()).toBe(400);

  const unsupportedAttribute = await request.get('/api/itunes/search?q=Test+Artist&attribute=collection');
  expect(unsupportedAttribute.status()).toBe(400);

  const wrongMethod = await request.post('/api/itunes/search', { data: { q: 'Test Artist' } });
  expect(wrongMethod.status()).toBe(405);
});

test('TIDAL catalog Worker validates requests and reports missing credentials', async ({ request }) => {
  const status = await request.get('/api/tidal/status');
  expect(status.status()).toBe(200);
  const statusBody = await status.json();
  expect(statusBody.available).toBe(false);

  const missingQuery = await request.get('/api/tidal/search');
  expect(missingQuery.status()).toBe(400);

  const invalidCountry = await request.get('/api/tidal/search?q=Test+Artist&country=ZZZ');
  expect(invalidCountry.status()).toBe(400);

  const wrongMethod = await request.post('/api/tidal/search', { data: { q: 'Test Artist' } });
  expect(wrongMethod.status()).toBe(405);

  const missingCredentials = await request.get('/api/tidal/search?q=Test+Artist');
  expect(missingCredentials.status()).toBe(503);
});

test('artist catalog verification uses Apple ID lookup and accepts credited collaborations', async ({ page }) => {
  await page.route('**/api/spotify/status', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ available: false })
  }));
  await page.route('**/api/tidal/status', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ available: false })
  }));

  const pageErrors = await preparePage(page);

  await page.route('https://itunes.apple.com/search?**', route => {
    const requestUrl = new URL(route.request().url());
    const callback = requestUrl.searchParams.get('callback');
    const results = requestUrl.searchParams.get('entity') === 'musicArtist'
      ? [{ artistId: 54321, artistName: 'DiscoWheel Test Artist' }]
      : [];
    return route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: callback + '(' + JSON.stringify({ resultCount: results.length, results }) + ');'
    });
  });

  const appleCollectionLookupIds = [];
  await page.route('https://itunes.apple.com/lookup?**', route => {
    const requestUrl = new URL(route.request().url());
    const callback = requestUrl.searchParams.get('callback');
    const isAlbumLookup = requestUrl.searchParams.get('entity') === 'album';
    let results;
    if (isAlbumLookup) {
      results = [
        { wrapperType: 'artist', artistId: 54321, artistName: 'DiscoWheel Test Artist' },
        { wrapperType: 'collection', collectionId: 111, collectionName: 'First Album', artistName: 'DiscoWheel Test Artist', trackCount: 2 },
        { wrapperType: 'collection', collectionId: 222, collectionName: 'Second Single', artistName: 'DiscoWheel Test Artist', trackCount: 1 }
      ];
    } else {
      const ids = (requestUrl.searchParams.get('id') || '').split(',');
      appleCollectionLookupIds.push(ids.join(','));
      results = [
        ...ids.map(id => ({ wrapperType: 'collection', collectionId: Number(id), artistName: 'DiscoWheel Test Artist' })),
        { wrapperType: 'track', kind: 'song', trackId: 1, collectionId: 111, trackName: 'First Verified Song', artistName: 'DiscoWheel Test Artist', trackTimeMillis: 184000 },
        { wrapperType: 'track', kind: 'song', trackId: 2, collectionId: 111, trackName: 'Collaboration Song', artistName: 'DiscoWheel Test Artist, Guest Artist', trackTimeMillis: 192000 },
        { wrapperType: 'track', kind: 'song', trackId: 3, collectionId: 222, trackName: 'Second Verified Song', artistName: 'DiscoWheel Test Artist', trackTimeMillis: 201000 }
      ];
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: callback + '(' + JSON.stringify({ resultCount: results.length, results }) + ');'
    });
  });

  await page.route('**/api/genius/search?*', async route => {
    const requestUrl = new URL(route.request().url());
    const path = requestUrl.searchParams.get('path') || '';
    if (path.startsWith('/search/artist')) {
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ response: { sections: [{ hits: [{ result: {
          id: 98765, name: 'DiscoWheel Test Artist', image_url: '', is_verified: true
        } }]}] } })
      });
    }
    if (path.startsWith('/search/multi')) {
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ response: { sections: [] } })
      });
    }
    if (path.startsWith('/artists/98765/songs')) {
      const songs = [
        ['First Verified Song', 'DiscoWheel Test Artist'],
        ['Second Verified Song', 'DiscoWheel Test Artist'],
        ['Collaboration Song', 'DiscoWheel Test Artist, Guest Artist']
      ];
      const pageNumber = Number(new URLSearchParams(path.split('?')[1] || '').get('page') || '1');
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ response: { songs: pageNumber === 1 ? songs.map((entry, index) => ({
          id: index + 1,
          title: entry[0],
          title_with_featured: entry[0],
          primary_artist: { id: 98765, name: 'DiscoWheel Test Artist' },
          artist_names: entry[1],
          url: 'https://genius.com/test-' + (index + 1) + '-lyrics'
        })) : [] } })
      });
    }
    return route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ response: { songs: [] } })
    });
  });

  await page.locator('#search-input').fill('DiscoWheel Test Artist');
  await page.locator('#search-btn').click();
  await expect(page.locator('#search-results-list')).toContainText('DiscoWheel Test Artist');
  await page.locator('.add-search-item-btn').first().click();

  await expect(page.locator('#total-active-badge')).toContainText('3 трек', { timeout: 10000 });
  const importedTracks = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('discowheel_state_v4') || '{}');
    return (state.blocks || []).flatMap(block => block.tracks || []).map(track => track.displayTitle);
  });
  expect(importedTracks.slice().sort()).toEqual(['First Verified Song', 'Second Verified Song', 'Collaboration Song'].sort());
  expect(appleCollectionLookupIds).toContain('111,222');
  expect(pageErrors).toEqual([]);
});

test('artist catalog verification falls back to artist-term songs when Apple has no exact artist profile', async ({ page }) => {
  await page.route('**/api/spotify/status', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ available: false })
  }));
  await page.route('**/api/tidal/status', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ available: false })
  }));

  const pageErrors = await preparePage(page);

  await page.route('https://itunes.apple.com/search?**', route => {
    const url = new URL(route.request().url());
    const callback = url.searchParams.get('callback');
    const entity = url.searchParams.get('entity');
    const results = entity === 'musicArtist' ? [] : [
      { wrapperType: 'track', kind: 'song', trackId: 701, trackName: 'Artist Term Verified One', artistName: 'Catalog Fallback Artist', trackTimeMillis: 184000 },
      { wrapperType: 'track', kind: 'song', trackId: 702, trackName: 'Artist Term Verified Two', artistName: 'Catalog Fallback Artist', trackTimeMillis: 201000 }
    ];
    return route.fulfill({
      status: 200, contentType: 'application/javascript',
      body: callback + '(' + JSON.stringify({ resultCount: results.length, results }) + ');'
    });
  });

  await page.route('**/api/genius/search?*', route => {
    const url = new URL(route.request().url());
    const requestPath = url.searchParams.get('path') || '';
    if (requestPath.startsWith('/search/artist')) {
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ response: { sections: [{ hits: [{ result: {
          id: 55667, name: 'Catalog Fallback Artist', image_url: '', is_verified: true
        } }]}] } })
      });
    }
    if (requestPath.startsWith('/search/multi')) {
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ response: { sections: [] } })
      });
    }
    if (requestPath.startsWith('/artists/55667/songs')) {
      const pageNumber = Number(new URLSearchParams(requestPath.split('?')[1] || '').get('page') || '1');
      const songs = pageNumber === 1 ? [
        { id: 701, title: 'Artist Term Verified One', title_with_featured: 'Artist Term Verified One', primary_artist: { id: 55667, name: 'Catalog Fallback Artist' }, artist_names: 'Catalog Fallback Artist', url: 'https://genius.com/test-one-lyrics' },
        { id: 702, title: 'Artist Term Verified Two', title_with_featured: 'Artist Term Verified Two', primary_artist: { id: 55667, name: 'Catalog Fallback Artist' }, artist_names: 'Catalog Fallback Artist', url: 'https://genius.com/test-two-lyrics' }
      ] : [];
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ response: { songs } })
      });
    }
    return route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ response: { sections: [] } })
    });
  });

  await page.locator('#search-input').fill('Catalog Fallback Artist');
  await page.locator('#search-btn').click();
  await expect(page.locator('#search-results-list')).toContainText('Catalog Fallback Artist');
  await page.locator('.add-search-item-btn').first().click();

  await expect(page.locator('#total-active-badge')).toContainText('2 трек', { timeout: 10000 });
  await expect(page.locator('#error-banner')).toBeHidden();
  const imported = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('discowheel_state_v4') || '{}');
    return (state.blocks || []).flatMap(block => block.tracks || []).map(track => track.displayTitle);
  });
  expect(imported).toEqual(['Artist Term Verified One', 'Artist Term Verified Two']);
  expect(pageErrors).toEqual([]);
});


test('artist search falls back to transliterated Apple artist name when Genius is blocked', async ({ page }) => {
  const pageErrors = await preparePage(page);
  await page.route('https://proxy.cors.dev/**', route => route.abort());
  await page.route('https://api.cors.lol/**', route => route.abort());
  await page.route('https://api.allorigins.win/**', route => route.abort());
  await page.route('**/api/genius/search?*', route => route.fulfill({
    status: 502, contentType: 'application/json',
    body: JSON.stringify({ error: 'Genius unavailable' })
  }));

  await page.route('https://itunes.apple.com/search?**', route => {
    const url = new URL(route.request().url());
    const callback = url.searchParams.get('callback');
    const term = url.searchParams.get('term') || '';
    const entity = url.searchParams.get('entity');
    const results = entity === 'musicArtist' && term.toLowerCase() === 'slava kpss'
      ? [{ artistId: 1156448492, artistName: 'Slava KPSS' }]
      : [];
    return route.fulfill({
      status: 200, contentType: 'application/javascript',
      body: callback + '(' + JSON.stringify({ resultCount: results.length, results }) + ');'
    });
  });

  await page.locator('#search-input').fill('Слава КПСС');
  await page.locator('#search-btn').click();
  await expect(page.locator('#search-results-list')).toContainText('Slava KPSS', { timeout: 10000 });
  await expect(page.locator('#search-results-list')).toContainText('Артист из каталога Apple Music');
  expect(pageErrors).toEqual([]);
});


test('Apple artist lookup matches Cyrillic Genius names to Latin Apple artist names', async ({ page }) => {
  await page.route('**/api/spotify/status', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ available: false })
  }));
  await page.route('**/api/tidal/status', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ available: false })
  }));

  const pageErrors = await preparePage(page);

  await page.route('https://itunes.apple.com/search?**', route => {
    const url = new URL(route.request().url());
    const callback = url.searchParams.get('callback');
    const term = url.searchParams.get('term') || '';
    const entity = url.searchParams.get('entity');
    const results = entity === 'musicArtist' && term === 'Slava KPSS'
      ? [{ artistId: 1156448492, artistName: 'Slava KPSS' }]
      : [];
    return route.fulfill({
      status: 200, contentType: 'application/javascript',
      body: callback + '(' + JSON.stringify({ resultCount: results.length, results }) + ');'
    });
  });

  await page.route('https://itunes.apple.com/lookup?**', route => {
    const url = new URL(route.request().url());
    const callback = url.searchParams.get('callback');
    const isAlbumLookup = url.searchParams.get('entity') === 'album';
    const results = isAlbumLookup
      ? [
          { wrapperType: 'artist', artistId: 1156448492, artistName: 'Slava KPSS' },
          { wrapperType: 'collection', collectionId: 811, collectionName: 'Verified Test Release', artistName: 'Slava KPSS' }
        ]
      : [
          { wrapperType: 'collection', collectionId: 811, collectionName: 'Verified Test Release', artistName: 'Slava KPSS' },
          { wrapperType: 'track', kind: 'song', trackId: 812, collectionId: 811, trackName: 'Verified Slava Track', artistName: 'Slava KPSS', trackTimeMillis: 192000 }
        ];
    return route.fulfill({
      status: 200, contentType: 'application/javascript',
      body: callback + '(' + JSON.stringify({ resultCount: results.length, results }) + ');'
    });
  });

  await page.evaluate(async () => {
    await addArtistDiscographyByAppleId(null, 'Слава КПСС (Slava KPSS)', true);
  });
  await expect(page.locator('#total-active-badge')).toContainText('1 трек', { timeout: 10000 });
  const result = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('discowheel_state_v4') || '{}');
    const block = (state.blocks || []).find(item => item.type === 'artist');
    return {
      name: block && block.name,
      trackNames: block ? block.tracks.map(track => track.displayTitle) : []
    };
  });
  expect(result.name).toBe('Слава КПСС (Slava KPSS)');
  expect(result.trackNames).toEqual(['Verified Slava Track']);
  expect(pageErrors).toEqual([]);
});


test('Genius worker proxy allows pages 4 through 20 and rejects page 21', async () => {
  const workerSource = await fs.readFile(path.join(__dirname, '..', 'worker.js'), 'utf8');
  const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(workerSource).toString('base64');
  const workerModule = await import(moduleUrl);
  const originalFetch = global.fetch;
  const requestedUrls = [];

  global.fetch = async input => {
    requestedUrls.push(String(input));
    return new Response(JSON.stringify({ response: { songs: [] } }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    });
  };

  try {
    const pageFourUrl = new URL('https://discowheel.test/api/genius/search');
    pageFourUrl.searchParams.set('path', '/artists/98765/songs?sort=popularity&per_page=50&page=4');
    const pageFourResponse = await workerModule.default.fetch(new Request(pageFourUrl), {});
    expect(pageFourResponse.status).toBe(200);
    expect(requestedUrls[0]).toContain('page=4');

    const pageTwentyOneUrl = new URL('https://discowheel.test/api/genius/search');
    pageTwentyOneUrl.searchParams.set('path', '/artists/98765/songs?sort=popularity&per_page=50&page=21');
    const pageTwentyOneResponse = await workerModule.default.fetch(new Request(pageTwentyOneUrl), {});
    expect(pageTwentyOneResponse.status).toBe(400);
    expect(requestedUrls).toHaveLength(1);
  } finally {
    global.fetch = originalFetch;
  }
});


test('catalog filtering uses TIDAL fallback and rejects unlisted or snippet tracks', async ({ page }) => {
  // The app checks catalog availability during initial page load, so register this
  // mock before preparePage navigates to the site.
  await page.route('**/api/tidal/status', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ available: true, clientIdConfigured: true, clientSecretConfigured: true })
  }));

  const pageErrors = await preparePage(page);

  await page.route('**/api/spotify/status', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ available: false })
  }));

  await page.route('**/api/spotify/search?*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ tracks: { items: [] } })
  }));

  await page.route('https://itunes.apple.com/search?**', route => {
    const requestUrl = new URL(route.request().url());
    const callback = requestUrl.searchParams.get('callback');
    const results = requestUrl.searchParams.get('entity') === 'musicArtist'
      ? [{ artistId: 12345, artistName: 'DiscoWheel Test Artist' }]
      : [];
    return route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: callback + '(' + JSON.stringify({ resultCount: results.length, results }) + ');'
    });
  });
  await page.route('https://itunes.apple.com/lookup?**', route => {
    const requestUrl = new URL(route.request().url());
    const callback = requestUrl.searchParams.get('callback');
    const isAlbumLookup = requestUrl.searchParams.get('entity') === 'album';
    const results = isAlbumLookup
      ? [
          { wrapperType: 'artist', artistId: 12345, artistName: 'DiscoWheel Test Artist' },
          { wrapperType: 'collection', collectionId: 56789, collectionName: 'Test Album', artistName: 'DiscoWheel Test Artist' }
        ]
      : [{ wrapperType: 'collection', collectionId: 56789, collectionName: 'Test Album', artistName: 'DiscoWheel Test Artist' }];
    return route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: callback + '(' + JSON.stringify({ resultCount: results.length, results }) + ');'
    });
  });

  await page.route('**/api/tidal/search?*', async route => {
    const url = new URL(route.request().url());
    const query = url.searchParams.get('q') || '';
    const trackName = query.includes('Confirmed Song') ? 'Confirmed Song'
      : query.includes('Restricted Upload') ? 'Restricted Upload'
      : query.includes('Unknown Access') ? 'Unknown Access'
      : '';
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        tracks: trackName ? [{
          name: trackName,
          artists: [{ name: 'DiscoWheel Test Artist' }],
          duration_ms: 184000,
          ...(trackName === 'Restricted Upload' ? { accessType: 'UNLISTED' }
            : trackName === 'Unknown Access' ? {}
            : { accessType: 'PUBLIC' })
        }] : []
      })
    });
  });

  await page.route('**/api/genius/search?*', async route => {
    const requestUrl = new URL(route.request().url());
    const path = requestUrl.searchParams.get('path') || '';
    if (path.startsWith('/search/artist')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          response: { sections: [{ hits: [{ result: {
            id: 98765,
            name: 'DiscoWheel Test Artist',
            image_url: '',
            is_verified: true
          } }]}] }
        })
      });
      return;
    }
    if (path.startsWith('/search/multi')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ response: { sections: [] } })
      });
      return;
    }
    if (path.startsWith('/artists/98765/songs')) {
      const pageNumber = Number(new URLSearchParams(path.split('?')[1] || '').get('page') || '1');
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          response: { songs: pageNumber === 1 ? [
            {
              id: 1,
              title: 'Confirmed Song',
              title_with_featured: 'Confirmed Song',
              primary_artist: { id: 98765, name: 'DiscoWheel Test Artist' },
              artist_names: 'DiscoWheel Test Artist',
              url: 'https://genius.com/test-confirmed-song-lyrics'
            },
            {
              id: 2,
              title: 'Unlisted Song',
              title_with_featured: 'Unlisted Song',
              primary_artist: { id: 98765, name: 'DiscoWheel Test Artist' },
              artist_names: 'DiscoWheel Test Artist',
              url: 'https://genius.com/test-unlisted-song-lyrics'
            },
            {
              id: 3,
              title: 'Snippet',
              title_with_featured: 'Snippet',
              primary_artist: { id: 98765, name: 'DiscoWheel Test Artist' },
              artist_names: 'DiscoWheel Test Artist',
              url: 'https://genius.com/test-snippet-lyrics'
            },
            {
              id: 4,
              title: 'Restricted Upload',
              title_with_featured: 'Restricted Upload',
              primary_artist: { id: 98765, name: 'DiscoWheel Test Artist' },
              artist_names: 'DiscoWheel Test Artist',
              url: 'https://genius.com/test-restricted-upload-lyrics'
            },
            {
              id: 5,
              title: 'Unknown Access',
              title_with_featured: 'Unknown Access',
              primary_artist: { id: 98765, name: 'DiscoWheel Test Artist' },
              artist_names: 'DiscoWheel Test Artist',
              url: 'https://genius.com/test-unknown-access-lyrics'
            }
          ] : [] }
        })
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ response: { songs: [] } })
    });
  });

  await page.locator('#search-input').fill('DiscoWheel Test Artist');
  await page.locator('#search-btn').click();
  await expect(page.locator('#search-results-list')).toContainText('DiscoWheel Test Artist');
  await page.locator('.add-search-item-btn').first().click();

  await expect(page.locator('#total-active-badge')).toContainText('1 трек', { timeout: 10000 });
  const importedTracks = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('discowheel_state_v4') || '{}');
    return (state.blocks || []).flatMap(block => block.tracks || []).map(track => track.displayTitle);
  });
  expect(importedTracks).toEqual(['Confirmed Song']);
  expect(pageErrors).toEqual([]);
});


test('artist import aborts instead of silently omitting failed Genius pages', async ({ page }) => {
  await page.route('**/api/spotify/status', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ available: false })
  }));
  await page.route('**/api/tidal/status', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ available: false })
  }));

  const pageErrors = await preparePage(page);
  await page.route('https://proxy.cors.dev/**', route => route.abort());
  await page.route('https://api.cors.lol/**', route => route.abort());
  await page.route('https://api.allorigins.win/**', route => route.abort());

  await page.route('**/api/genius/search?*', async route => {
    const requestUrl = new URL(route.request().url());
    const path = requestUrl.searchParams.get('path') || '';
    if (path.startsWith('/search/artist')) {
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ response: { sections: [{ hits: [{ result: {
          id: 98765, name: 'DiscoWheel Test Artist', image_url: '', is_verified: true
        } }]}] } })
      });
    }
    if (path.startsWith('/search/multi')) {
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ response: { sections: [] } })
      });
    }
    if (path.startsWith('/artists/98765/songs')) {
      const pageNumber = Number(new URLSearchParams(path.split('?')[1] || '').get('page') || '1');
      if (pageNumber > 1) {
        return route.fulfill({
          status: 403, contentType: 'application/json',
          body: JSON.stringify({ error: 'Genius page unavailable' })
        });
      }
      const songs = Array.from({ length: 50 }, (_, index) => ({
        id: index + 1,
        title: 'Genius Song ' + (index + 1),
        title_with_featured: 'Genius Song ' + (index + 1),
        primary_artist: { id: 98765, name: 'DiscoWheel Test Artist' },
        artist_names: 'DiscoWheel Test Artist',
        url: 'https://genius.com/test-' + (index + 1) + '-lyrics'
      }));
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ response: { songs } })
      });
    }
    return route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ response: { songs: [] } })
    });
  });

  await page.locator('#search-input').fill('DiscoWheel Test Artist');
  await page.locator('#search-btn').click();
  await expect(page.locator('#search-results-list')).toContainText('DiscoWheel Test Artist');
  await page.locator('.add-search-item-btn').first().click();

  await expect(page.locator('#error-banner')).toBeVisible({ timeout: 10000 });
  const importedBlockCount = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('discowheel_state_v4') || '{}');
    return (state.blocks || []).length;
  });
  expect(importedBlockCount).toBe(0);
  expect(pageErrors).toEqual([]);
});


test('artist import paginates beyond three Genius pages', async ({ page }) => {
  const pageErrors = await preparePage(page);
  await page.locator('#spotify-filter-enabled').uncheck();

  await page.route('**/api/genius/search?*', async route => {
    const requestUrl = new URL(route.request().url());
    const path = requestUrl.searchParams.get('path') || '';
    if (path.startsWith('/search/artist')) {
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ response: { sections: [{ hits: [{ result: {
          id: 98765, name: 'DiscoWheel Test Artist', image_url: '', is_verified: true
        } }]}] } })
      });
    }
    if (path.startsWith('/search/multi')) {
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ response: { sections: [] } })
      });
    }
    if (path.startsWith('/artists/98765/songs')) {
      const pageNumber = Number(new URLSearchParams(path.split('?')[1] || '').get('page') || '1');
      const count = pageNumber < 4 ? 50 : pageNumber === 4 ? 1 : 0;
      const songs = Array.from({ length: count }, (_, index) => {
        const songNumber = (pageNumber - 1) * 50 + index + 1;
        return {
          id: songNumber,
          title: 'Pagination Song ' + songNumber,
          title_with_featured: 'Pagination Song ' + songNumber,
          primary_artist: { id: 98765, name: 'DiscoWheel Test Artist' },
          artist_names: 'DiscoWheel Test Artist',
          url: 'https://genius.com/pagination-song-' + songNumber + '-lyrics'
        };
      });
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ response: { songs } })
      });
    }
    return route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ response: { songs: [] } })
    });
  });

  await page.locator('#search-input').fill('DiscoWheel Test Artist');
  await page.locator('#search-btn').click();
  await expect(page.locator('#search-results-list')).toContainText('DiscoWheel Test Artist');
  await page.locator('.add-search-item-btn').first().click();

  await expect(page.locator('#total-active-badge')).toContainText('151 трек', { timeout: 10000 });
  const importedCount = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('discowheel_state_v4') || '{}');
    return (state.blocks || []).flatMap(block => block.tracks || []).length;
  });
  expect(importedCount).toBe(151);
  expect(pageErrors).toEqual([]);
});


test('artist search and import fall back to Apple Music when Genius is blocked', async ({ page }) => {
  await page.route('**/api/spotify/status', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ available: false })
  }));
  await page.route('**/api/tidal/status', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ available: false })
  }));

  const pageErrors = await preparePage(page);
  await page.route('https://proxy.cors.dev/**', route => route.abort());
  await page.route('https://api.cors.lol/**', route => route.abort());
  await page.route('https://api.allorigins.win/**', route => route.abort());

  await page.route('**/api/genius/search?*', route => route.fulfill({
    status: 403,
    contentType: 'application/json',
    body: JSON.stringify({ error: 'Genius upstream forbidden' })
  }));

  await page.route('https://itunes.apple.com/search?**', route => {
    const requestUrl = new URL(route.request().url());
    const callback = requestUrl.searchParams.get('callback');
    const results = requestUrl.searchParams.get('entity') === 'musicArtist'
      ? [{ artistId: 76543, artistName: 'DiscoWheel Test Artist' }]
      : [];
    return route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: callback + '(' + JSON.stringify({ resultCount: results.length, results }) + ');'
    });
  });

  await page.route('https://itunes.apple.com/lookup?**', route => {
    const requestUrl = new URL(route.request().url());
    const callback = requestUrl.searchParams.get('callback');
    const isAlbumLookup = requestUrl.searchParams.get('entity') === 'album';
    const results = isAlbumLookup
      ? [
          { wrapperType: 'artist', artistId: 76543, artistName: 'DiscoWheel Test Artist' },
          { wrapperType: 'collection', collectionId: 333, collectionName: 'Fallback Album', artistName: 'DiscoWheel Test Artist' }
        ]
      : [
          { wrapperType: 'collection', collectionId: 333, collectionName: 'Fallback Album', artistName: 'DiscoWheel Test Artist' },
          { wrapperType: 'track', kind: 'song', trackId: 91, collectionId: 333, trackName: 'Apple Verified One', artistName: 'DiscoWheel Test Artist', trackTimeMillis: 190000 },
          { wrapperType: 'track', kind: 'song', trackId: 92, collectionId: 333, trackName: 'Apple Verified Two', artistName: 'DiscoWheel Test Artist', trackTimeMillis: 210000 }
        ];
    return route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: callback + '(' + JSON.stringify({ resultCount: results.length, results }) + ');'
    });
  });

  await page.locator('#search-input').fill('DiscoWheel Test Artist');
  await page.locator('#search-btn').click();
  await expect(page.locator('#search-results-list')).toContainText('DiscoWheel Test Artist');
  await expect(page.locator('#search-results-list')).toContainText('Apple Music');
  await page.locator('.add-search-item-btn').first().click();

  await expect(page.locator('#total-active-badge')).toContainText('2 трек', { timeout: 10000 });
  const importedTracks = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('discowheel_state_v4') || '{}');
    return (state.blocks || []).flatMap(block => block.tracks || []).map(track => track.displayTitle);
  });
  expect(importedTracks).toEqual(['Apple Verified One', 'Apple Verified Two']);
  expect(pageErrors).toEqual([]);
});


test('import filters remove live versions and enforce a release-year range', async ({ page }) => {
  const pageErrors = await preparePage(page);
  await page.locator('#spotify-filter-enabled').uncheck();
  await page.locator('#artist-options-row details summary').click();
  await page.locator('#filter-live').check();
  await page.locator('#filter-remixes').check();
  await page.locator('#filter-instrumentals').check();
  await page.locator('#filter-skits').check();
  await page.locator('#import-year-from').fill('2020');
  await page.locator('#import-year-from').dispatchEvent('change');

  await page.route('**/api/genius/search?*', async route => {
    const url = new URL(route.request().url());
    const requestPath = url.searchParams.get('path') || '';
    if (requestPath.startsWith('/search/artist')) {
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ response: { sections: [{ hits: [{ result: {
          id: 98765, name: 'Filter Test Artist', image_url: '', is_verified: true
        } }]}] } })
      });
    }
    if (requestPath.startsWith('/search/multi')) {
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ response: { sections: [] } })
      });
    }
    if (requestPath.startsWith('/artists/98765/songs')) {
      const songs = [
        { id: 1, title: 'Allowed Track', title_with_featured: 'Allowed Track', release_date_components: { year: 2021 }, primary_artist: { id: 98765, name: 'Filter Test Artist' }, artist_names: 'Filter Test Artist', url: 'https://genius.com/allowed-track-lyrics' },
        { id: 2, title: 'Live Version', title_with_featured: 'Live Version', release_date_components: { year: 2022 }, primary_artist: { id: 98765, name: 'Filter Test Artist' }, artist_names: 'Filter Test Artist', url: 'https://genius.com/live-version-lyrics' },
        { id: 3, title: 'Old Track', title_with_featured: 'Old Track', release_date_components: { year: 2018 }, primary_artist: { id: 98765, name: 'Filter Test Artist' }, artist_names: 'Filter Test Artist', url: 'https://genius.com/old-track-lyrics' },
        { id: 4, title: 'Живое выступление', title_with_featured: 'Живое выступление', release_date_components: { year: 2021 }, primary_artist: { id: 98765, name: 'Filter Test Artist' }, artist_names: 'Filter Test Artist', url: 'https://genius.com/live-show-lyrics' },
        { id: 5, title: 'Ремикс трека', title_with_featured: 'Ремикс трека', release_date_components: { year: 2021 }, primary_artist: { id: 98765, name: 'Filter Test Artist' }, artist_names: 'Filter Test Artist', url: 'https://genius.com/remix-lyrics' },
        { id: 6, title: 'Instrumental Version', title_with_featured: 'Instrumental Version', release_date_components: { year: 2021 }, primary_artist: { id: 98765, name: 'Filter Test Artist' }, artist_names: 'Filter Test Artist', url: 'https://genius.com/instrumental-lyrics' },
        { id: 7, title: 'Intro Skit', title_with_featured: 'Intro Skit', release_date_components: { year: 2021 }, primary_artist: { id: 98765, name: 'Filter Test Artist' }, artist_names: 'Filter Test Artist', url: 'https://genius.com/intro-skit-lyrics' }
      ];
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ response: { songs: requestPath.includes('page=1') ? songs : [] } })
      });
    }
    return route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ response: { sections: [], songs: [] } })
    });
  });

  await page.locator('#search-input').fill('Filter Test Artist');
  await page.locator('#search-btn').click();
  await expect(page.locator('#search-results-list')).toContainText('Filter Test Artist');
  await page.locator('.add-search-item-btn').first().click();

  await expect(page.locator('#total-active-badge')).toContainText('1 трек', { timeout: 10000 });
  const result = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('discowheel_state_v4') || '{}');
    return {
      names: (state.blocks || []).flatMap(block => block.tracks || []).map(track => track.displayTitle),
      filters: state.importFilters
    };
  });
  expect(result.names).toEqual(['Allowed Track']);
  expect(result.filters.excludeLive).toBe(true);
  expect(result.filters.yearFrom).toBe('2020');
  expect(pageErrors).toEqual([]);
});

test('saved wheels can be reopened and JSON can be exported and imported', async ({ page }) => {
  const pageErrors = await preparePage(page);
  await addManualTrack(page, 'Saved Artist', 'Saved Track');
  await page.locator('#saved-wheel-name').fill('Моё тестовое колесо');
  await page.locator('#save-wheel-btn').click();
  await expect(page.locator('#saved-wheel-select option').nth(1)).toHaveText('Моё тестовое колесо');

  await page.locator('#clear-all-btn').click();
  await page.locator('#load-wheel-btn').click();
  await expect(page.locator('#total-active-badge')).toContainText('1 трек');

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#export-wheel-json-btn').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/discowheel-.*\.json$/);

  const importedState = {
    blocks: [{
      uid: 'json-block',
      type: 'singles',
      sourceId: null,
      name: 'JSON Import',
      color: '#ffff64',
      weight: 1,
      tracks: [{
        uid: 'json-track',
        displayTitle: 'Imported From JSON',
        cleanTitle: 'Imported From JSON',
        fullArtists: 'JSON Artist',
        albumTitle: 'JSON Album',
        releaseYear: '2024',
        enabled: true,
        excluded: false
      }]
    }],
    sliceLimit: 28,
    gameMode: 'normal',
    spinSpeed: 'normal',
    importFilters: {}
  };
  await page.locator('#wheel-json-file').setInputFiles({
    name: 'discowheel-test.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'discowheel', version: 1, state: importedState }))
  });
  await page.waitForFunction(() => {
    const state = JSON.parse(localStorage.getItem('discowheel_state_v4') || '{}');
    return (state.blocks || []).flatMap(block => block.tracks || [])
      .some(track => track.displayTitle === 'Imported From JSON');
  });
  const importedNames = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('discowheel_state_v4') || '{}');
    return (state.blocks || []).flatMap(block => block.tracks || []).map(track => track.displayTitle);
  });
  expect(importedNames).toEqual(['Imported From JSON']);
  expect(pageErrors).toEqual([]);
});

test('tournament standings can be exported as a PNG image', async ({ page }) => {
  const pageErrors = await preparePage(page);
  await addManualTrack(page, 'Tournament Artist', 'First Finalist');
  await addManualTrack(page, 'Tournament Artist', 'Second Finalist');
  await page.locator('#mode-elimination-btn').click();
  await page.locator('#open-bracket-btn').click();
  await expect(page.locator('#bracket-modal')).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#download-bracket-png').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/discowheel-tournament-.*\.png$/);
  expect(pageErrors).toEqual([]);
});

test('track editor previews are available per track and require exact title plus artist', async ({ page }) => {
  await page.addInitScript(() => {
    const pausedState = new WeakMap();
    Object.defineProperty(HTMLMediaElement.prototype, 'paused', {
      configurable: true,
      get() { return pausedState.get(this) !== false; }
    });
    HTMLMediaElement.prototype.play = function () {
      pausedState.set(this, false);
      return Promise.resolve();
    };
    HTMLMediaElement.prototype.pause = function () {
      pausedState.set(this, true);
    };
  });

  const pageErrors = await preparePage(page);
  await page.route('https://itunes.apple.com/search?**', async route => {
    const requestUrl = new URL(route.request().url());
    const callback = requestUrl.searchParams.get('callback');
    const results = [
      {
        trackName: 'Same Name Song',
        artistName: 'Wrong Artist',
        trackTimeMillis: 190000,
        previewUrl: 'https://audio-ssl.itunes.apple.com/wrong-artist-preview.m4a'
      },
      {
        trackName: 'Same Name Song',
        artistName: 'Preview Test Artist',
        trackTimeMillis: 190000,
        previewUrl: 'https://audio-ssl.itunes.apple.com/exact-preview.m4a'
      },
      {
        trackName: 'Only Wrong Match',
        artistName: 'Different Artist',
        trackTimeMillis: 190000,
        previewUrl: 'https://audio-ssl.itunes.apple.com/wrong-track-preview.m4a'
      },
      {
        trackName: 'Only Wrong Match (Live)',
        artistName: 'Preview Test Artist',
        trackTimeMillis: 190000,
        previewUrl: 'https://audio-ssl.itunes.apple.com/live-preview.m4a'
      }
    ];
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: callback + '(' + JSON.stringify({ resultCount: results.length, results }) + ');'
    });
  });

  await addManualTrack(page, 'Preview Test Artist', 'Same Name Song');
  await addManualTrack(page, 'Preview Test Artist', 'Only Wrong Match');
  await page.locator('.open-editor-btn').first().click();

  const previewButtons = page.locator('.editor-preview-btn');
  await expect(previewButtons).toHaveCount(2);

  await previewButtons.nth(0).click();
  await expect(previewButtons.nth(0)).toHaveText('Ⅱ');
  await expect(page.locator('#editor-preview-audio')).toHaveAttribute('src', /exact-preview\.m4a/);
  const stateAfterExactMatch = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('discowheel_state_v4') || '{}');
    return (state.blocks || []).flatMap(block => block.tracks || []);
  });
  expect(stateAfterExactMatch.find(track => track.displayTitle === 'Same Name Song').previewVerified).toBe(true);
  expect(stateAfterExactMatch.find(track => track.displayTitle === 'Same Name Song').previewUrl).toContain('exact-preview.m4a');

  await previewButtons.nth(0).click();
  await expect(previewButtons.nth(0)).toHaveText('▶');
  await previewButtons.nth(1).click();
  await expect(previewButtons.nth(1)).toBeDisabled();
  await expect(previewButtons.nth(1)).toHaveText('—');

  const stateAfterMismatch = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('discowheel_state_v4') || '{}');
    return (state.blocks || []).flatMap(block => block.tracks || []);
  });
  const rejectedTrack = stateAfterMismatch.find(track => track.displayTitle === 'Only Wrong Match');
  expect(rejectedTrack.previewUrl).toBe('');
  expect(rejectedTrack.previewVerified).not.toBe(true);
  expect(rejectedTrack.previewChecked).toBe(true);
  expect(pageErrors).toEqual([]);
});

test('preview search falls back from the device storefront to US and retries old negative cache', async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTimezoneOverride', { timezoneId: 'Europe/Berlin' });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'language', { configurable: true, get: () => 'ru-RU' });
    Object.defineProperty(navigator, 'languages', { configurable: true, get: () => ['ru-RU'] });
    const pausedState = new WeakMap();
    Object.defineProperty(HTMLMediaElement.prototype, 'paused', {
      configurable: true,
      get() { return pausedState.get(this) !== false; }
    });
    HTMLMediaElement.prototype.play = function () {
      pausedState.set(this, false);
      return Promise.resolve();
    };
    HTMLMediaElement.prototype.pause = function () {
      pausedState.set(this, true);
    };
  });

  const pageErrors = await preparePage(page);
  const storefronts = [];
  await page.route('https://itunes.apple.com/search?**', async route => {
    const requestUrl = new URL(route.request().url());
    const callback = requestUrl.searchParams.get('callback');
    const country = requestUrl.searchParams.get('country');
    storefronts.push(country);
    const results = country === 'US' ? [{
      trackName: 'Мы никогда не будем жить у моря',
      artistName: 'BOOKER',
      trackTimeMillis: 201000,
      previewUrl: 'https://audio-ssl.itunes.apple.com/booker-sea-preview.m4a'
    }] : [];
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: callback + '(' + JSON.stringify({ resultCount: results.length, results }) + ');'
    });
  });

  await addManualTrack(page, 'BOOKER', 'Мы никогда не будем жить у моря');
  await page.locator('.open-editor-btn').first().click();

  // Simulate an old cached "not found" result from the previous single-storefront implementation.
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('discowheel_state_v4') || '{}');
    const track = (state.blocks || []).flatMap(block => block.tracks || [])
      .find(item => item.displayTitle === 'Мы никогда не будем жить у моря');
    track.previewChecked = true;
    delete track.previewCheckedAt;
    localStorage.setItem('discowheel_state_v4', JSON.stringify(state));
  });
  await page.reload();
  await page.locator('.open-editor-btn').first().click();

  const playButton = page.locator('.editor-preview-btn').first();
  await playButton.click();
  await expect(page.locator('#editor-preview-audio')).toHaveAttribute('src', /booker-sea-preview\.m4a/);
  expect(storefronts.slice(0, 2)).toEqual(['DE', 'US']);
  expect(pageErrors).toEqual([]);
});

test('interface can be switched to English, survives a reload and switches back', async ({ page }) => {
  const pageErrors = await preparePage(page);

  await addManualTrack(page, 'Test Artist', 'First Track');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('#big-spin-label')).toContainText('КРУТИТЬ КОЛЕСО');

  await page.locator('#lang-toggle-btn').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#big-spin-label')).toContainText('SPIN THE WHEEL');
  await expect(page.locator('#total-active-badge')).toContainText('1 track');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#big-spin-label')).toContainText('SPIN THE WHEEL');
  await expect(page.locator('#total-active-badge')).toContainText('1 track');

  await page.locator('#lang-toggle-btn').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('#big-spin-label')).toContainText('КРУТИТЬ КОЛЕСО');

  expect(pageErrors).toEqual([]);
});


test('quiz mode autocomplete is restricted to active tracks in the current wheel', async ({ page }) => {
  const pageErrors = await preparePage(page);
  await addManualTrack(page, 'Test Artist', 'First Track');
  await addManualTrack(page, 'Other Artist', 'Second Song');
  await page.locator('#mode-quiz-btn').click();
  await expect(page.locator('#quiz-panel')).toBeVisible();
  await expect(page.locator('#dw-wheel-wrapper')).toBeHidden();
  await expect(page.locator('#quiz-pool-count')).toContainText('2');
  // Autocomplete belongs to an active answer round; expose that panel directly so this test
  // stays independent of Apple Music preview availability and focuses on wheel-only filtering.
  await page.locator('#quiz-round').evaluate(element => element.classList.remove('hidden'));
  await page.locator('#quiz-answer-input').fill('Fir');
  await expect(page.locator('#quiz-suggestions')).toBeVisible();
  await expect(page.locator('#quiz-suggestions')).toContainText('First Track');
  await expect(page.locator('#quiz-suggestions')).not.toContainText('Second Song');
  await page.locator('#quiz-suggestions [data-quiz-suggestion="0"]').click();
  await expect(page.locator('#quiz-answer-input')).toHaveValue('First Track');
  await expect(page.locator('#quiz-suggestions')).toBeHidden();
  await page.locator('#mode-normal-btn').click();
  await expect(page.locator('#quiz-panel')).toBeHidden();
  await expect(page.locator('#dw-wheel-wrapper')).toBeVisible();
  expect(pageErrors).toEqual([]);
});

async function addSixDistinctTracks(page) {
  const tracks = [
    ['Artist One', 'Alpha Song'],
    ['Artist Two', 'Beta Song'],
    ['Artist Three', 'Gamma Song'],
    ['Artist Four', 'Delta Song'],
    ['Artist Five', 'Epsilon Song'],
    ['Artist Six', 'Zeta Song']
  ];
  for (const [artist, title] of tracks) await addManualTrack(page, artist, title);
}

async function makeGameQuestionsDeterministic(page) {
  // The game shuffles with Math.random; stable ordering makes the first answer correct.
  await page.evaluate(() => { Math.random = () => 0; });
}

async function attachAlbumMetadata(page, metadata) {
  await page.evaluate((items) => {
    const key = 'discowheel_state_v4';
    const state = JSON.parse(localStorage.getItem(key) || '{}');
    const tracks = (state.blocks || []).flatMap((block) => block.tracks || []);
    if (tracks.length < items.length) throw new Error('Not enough saved tracks for album test.');
    items.forEach((item, index) => Object.assign(tracks[index], item));
    localStorage.setItem(key, JSON.stringify(state));
  }, metadata);
  await page.reload();
}

test('guess album keeps same-named albums from different artists separate', async ({ page }) => {
  const pageErrors = await preparePage(page);
  await addManualTrack(page, 'Artist One', 'Alpha Song');
  await addManualTrack(page, 'Artist Two', 'Beta Song');
  await addManualTrack(page, 'Artist Three', 'Gamma Song');
  await attachAlbumMetadata(page, [
    { albumTitle: 'Echo', coverUrl: 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=', releaseYear: '2010' },
    { albumTitle: 'Echo', coverUrl: 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=', releaseYear: '2011' },
    { albumTitle: 'Other Side', coverUrl: 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=', releaseYear: '2012' }
  ]);
  await makeGameQuestionsDeterministic(page);

  await page.locator('#games-open-btn').click();
  await expect(page.locator('#dwg-album')).toBeEnabled();
  await page.locator('#dwg-album').click();
  await expect(page.locator('#dwg img')).toBeVisible();

  const options = page.locator('#dwg button[value]');
  await expect(options).toHaveCount(3);
  const labels = await options.allTextContents();
  expect(labels).toContain('Artist One — Echo');
  expect(labels).toContain('Artist Two — Echo');

  for (let round = 0; round < 3; round++) {
    await page.locator('#dwg button[value]').first().click();
    await expect(page.locator('#dwg-next')).toBeVisible();
    await page.locator('#dwg-next').click();
  }

  await expect(page.locator('#dwg h3')).toContainText('Результат: 300');
  await expect(page.locator('#dwg')).toContainText('Угадано альбомов: 3/3');
  const records = await page.evaluate(() => JSON.parse(localStorage.getItem('discowheel_records') || '{}'));
  expect(records.album).toBe(300);
  expect(pageErrors).toEqual([]);
});

test('blitz is disabled unless ten unique questions are available', async ({ page }) => {
  const pageErrors = await preparePage(page);
  await addManualTrack(page, 'Only Artist One', 'Only Song One');
  await addManualTrack(page, 'Only Artist Two', 'Only Song Two');

  await page.locator('#games-open-btn').click();
  await expect(page.locator('#dwg-blitz')).toBeDisabled();
  await expect(page.locator('#dwg')).toContainText('Для блица нужны 10 уникальных вопросов');
  await expect(page.locator('#dwg-survival')).toBeEnabled();
  expect(pageErrors).toEqual([]);
});

test('blitz always runs exactly ten unique questions and stores a record', async ({ page }) => {
  const pageErrors = await preparePage(page);
  await addSixDistinctTracks(page);
  await makeGameQuestionsDeterministic(page);

  await page.locator('#games-open-btn').click();
  await expect(page.locator('#dwg-blitz')).toBeEnabled();
  await page.locator('#dwg-blitz').click();

  for (let round = 1; round <= 10; round++) {
    await expect(page.locator('#dwg h3')).toContainText(round + '/10');
    await page.locator('#dwg button[value]').first().click();
    await page.locator('#dwg-next').click();
  }

  await expect(page.locator('#dwg h3')).toContainText('Результат');
  await expect(page.locator('#dwg')).toContainText('Правильных: 10/10');
  const records = await page.evaluate(() => JSON.parse(localStorage.getItem('discowheel_records') || '{}'));
  expect(records.blitz).toBeGreaterThan(0);
  await page.locator('#dwg-close').click();
  await expect(page.locator('#dwg')).toBeHidden();
  expect(pageErrors).toEqual([]);
});

test('survival game advances on correct answers and saves the best streak', async ({ page }) => {
  const pageErrors = await preparePage(page);
  await addSixDistinctTracks(page);
  await makeGameQuestionsDeterministic(page);

  await page.locator('#games-open-btn').click();
  await expect(page.locator('#dwg-survival')).toBeEnabled();
  await page.locator('#dwg-survival').click();

  // Six distinct artists and titles provide twelve unique questions.
  for (let round = 0; round < 12; round++) {
    await page.locator('#dwg button[value]').first().click();
    await expect(page.locator('#dwg-next')).toBeVisible();
    await expect(page.locator('#dwg-next')).toHaveText('Дальше');
    await page.locator('#dwg-next').click();
  }

  await expect(page.locator('#dwg h3')).toContainText('Результат');
  await expect(page.locator('#dwg')).toContainText('Правильных: 12/12');
  const records = await page.evaluate(() => JSON.parse(localStorage.getItem('discowheel_records') || '{}'));
  expect(records.survival).toBe(12);
  expect(pageErrors).toEqual([]);
});
