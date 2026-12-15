const { test, expect } = require('@playwright/test');

test('LIVE: import mzlff release catalogue directly from Apple Music', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'Desktop Chrome', 'Run the live catalog check once per workflow.');

  test.setTimeout(120_000);

  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  // Mirror a Russian-language Android device located in Germany. The storefront
  // should be selected from the device timezone, not the language's country code.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'language', { configurable: true, get: () => 'ru-RU' });
    Object.defineProperty(navigator, 'languages', { configurable: true, get: () => ['ru-RU'] });

    const originalResolvedOptions = Intl.DateTimeFormat.prototype.resolvedOptions;
    Intl.DateTimeFormat.prototype.resolvedOptions = function () {
      return { ...originalResolvedOptions.call(this), timeZone: 'Europe/Berlin' };
    };

    try { localStorage.clear(); } catch (_) {}
  });

  await page.route('https://cdn.tailwindcss.com/**', route => route.abort());
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());

  await page.goto('/');
  await expect(page.locator('#slots-slider')).toBeVisible();

  // The deterministic suite uses mocked Apple responses. Remove that one route
  // so this test sends real JSONP requests to Apple's public catalog.
  await page.unroute('https://itunes.apple.com/search?**');

  const result = await page.evaluate(async () => {
    const storefront = getAppleStorefronts()[0];
    const artistSearchUrl = new URL('https://itunes.apple.com/search');
    artistSearchUrl.searchParams.set('term', 'mzlff');
    artistSearchUrl.searchParams.set('country', storefront);
    artistSearchUrl.searchParams.set('media', 'music');
    artistSearchUrl.searchParams.set('entity', 'musicArtist');
    artistSearchUrl.searchParams.set('limit', '10');

    const artistSearch = await requestAppleCatalogJsonp(artistSearchUrl, 25_000);
    const artist = (artistSearch.results || []).find(item =>
      item && item.artistId && normalizeCatalogText(item.artistName) === normalizeCatalogText('mzlff')
    );

    if (!artist) {
      return {
        storefront,
        foundArtist: false,
        appleSearchCount: artistSearch.resultCount || 0,
        importedCount: 0,
        error: 'Apple Music did not return an exact mzlff artist profile in this storefront.'
      };
    }

    const imported = await addArtistDiscographyByAppleId(artist.artistId, artist.artistName, true);
    const state = JSON.parse(localStorage.getItem('discowheel_state_v4') || '{}');
    const block = (state.blocks || []).find(item =>
      item.type === 'artist' &&
      String(item.sourceId) === 'apple-' + String(artist.artistId)
    );
    const tracks = block && Array.isArray(block.tracks) ? block.tracks : [];

    return {
      storefront,
      foundArtist: true,
      artistId: artist.artistId,
      artistName: artist.artistName,
      imported,
      importedCount: tracks.length,
      releaseCount: new Set(tracks.map(track => track.albumTitle).filter(Boolean)).size,
      samples: tracks.slice(0, 12).map(track => track.displayTitle),
      errorVisible: !document.getElementById('error-banner')?.classList.contains('hidden'),
      errorText: !document.getElementById('error-banner')?.classList.contains('hidden') ? document.getElementById('error-text')?.textContent || '' : ''
    };
  });

  console.log('LIVE_APPLE_MZLFF_RESULT=' + JSON.stringify(result));

  expect(result.storefront).toBe('DE');
  expect(result.foundArtist, result.error || 'Exact Apple artist profile was not found.').toBe(true);
  expect(result.imported, result.error || 'The Apple importer returned false.').toBe(true);
  expect(result.importedCount, JSON.stringify(result)).toBeGreaterThan(8);
  expect(result.releaseCount, JSON.stringify(result)).toBeGreaterThan(1);
  expect(result.errorVisible, JSON.stringify(result)).toBe(false);
  expect(pageErrors).toEqual([]);
});


test('LIVE: import mzlff through the Genius artist result and result button', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'Desktop Chrome', 'Run the live UI catalog check once per workflow.');
  test.setTimeout(120_000);

  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'language', { configurable: true, get: () => 'ru-RU' });
    Object.defineProperty(navigator, 'languages', { configurable: true, get: () => ['ru-RU'] });
    const original = Intl.DateTimeFormat.prototype.resolvedOptions;
    Intl.DateTimeFormat.prototype.resolvedOptions = function () {
      return { ...original.call(this), timeZone: 'Europe/Berlin' };
    };
    try { localStorage.clear(); } catch (_) {}
  });

  await page.route('https://cdn.tailwindcss.com/**', route => route.abort());
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());
  await page.goto('/');
  await expect(page.locator('#slots-slider')).toBeVisible();

  // Simulate the same Genius artist result visible to the user. Apple calls
  // below are real; the Genius songs endpoint intentionally has only three
  // records so the test catches the old "three tracks become a discography" bug.
  await page.route('**/api/genius/search?*', route => {
    const url = new URL(route.request().url());
    const requestPath = url.searchParams.get('path') || '';
    if (requestPath.startsWith('/search/artist')) {
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ response: { sections: [{ hits: [{ result: {
          id: 1437812470, name: 'mzlff', image_url: '', is_verified: true
        } }]}] } })
      });
    }
    if (requestPath.startsWith('/search/multi')) {
      return route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ response: { sections: [] } })
      });
    }
    if (requestPath.startsWith('/artists/1437812470/songs')) {
      const songs = ['Only Genius Entry One', 'Only Genius Entry Two', 'Only Genius Entry Three'].map((title, index) => ({
        id: index + 1, title, title_with_featured: title,
        primary_artist: { id: 1437812470, name: 'mzlff' },
        artist_names: 'mzlff', url: 'https://genius.com/test-' + (index + 1) + '-lyrics'
      }));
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
  await page.unroute('https://itunes.apple.com/search?**');

  await page.locator('#tab-artist').click();
  await page.locator('#search-input').fill('mzlff');
  await page.locator('#search-btn').click();
  await expect(page.locator('#search-results-list')).toContainText('mzlff', { timeout: 30000 });
  await page.locator('.add-search-item-btn').first().click();

  await page.waitForFunction(() => {
    const state = JSON.parse(localStorage.getItem('discowheel_state_v4') || '{}');
    const block = (state.blocks || []).find(item => item.type === 'artist' && /mzlff/i.test(item.name || ''));
    return block && block.tracks && block.tracks.length > 8;
  }, null, { timeout: 90000 });

  const result = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('discowheel_state_v4') || '{}');
    const block = (state.blocks || []).find(item => item.type === 'artist' && /mzlff/i.test(item.name || ''));
    return {
      artistName: block?.name || '',
      importedCount: block?.tracks?.length || 0,
      releaseCount: new Set((block?.tracks || []).map(track => track.albumTitle).filter(Boolean)).size,
      errorVisible: !document.getElementById('error-banner')?.classList.contains('hidden'),
      errorText: !document.getElementById('error-banner')?.classList.contains('hidden')
        ? document.getElementById('error-text')?.textContent || '' : ''
    };
  });

  console.log('LIVE_MZLFF_GENUINE_UI_IMPORT_RESULT=' + JSON.stringify(result));
  expect(result.importedCount, JSON.stringify(result)).toBeGreaterThan(8);
  expect(result.releaseCount, JSON.stringify(result)).toBeGreaterThan(1);
  expect(result.errorVisible, JSON.stringify(result)).toBe(false);
  expect(pageErrors).toEqual([]);
});
