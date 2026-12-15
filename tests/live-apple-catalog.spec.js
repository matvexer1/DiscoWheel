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
      error: document.getElementById('error-text')?.textContent || ''
    };
  });

  console.log('LIVE_APPLE_MZLFF_RESULT=' + JSON.stringify(result));

  expect(result.storefront).toBe('DE');
  expect(result.foundArtist, result.error || 'Exact Apple artist profile was not found.').toBe(true);
  expect(result.imported, result.error || 'The Apple importer returned false.').toBe(true);
  expect(result.importedCount, JSON.stringify(result)).toBeGreaterThan(8);
  expect(result.releaseCount, JSON.stringify(result)).toBeGreaterThan(1);
  expect(pageErrors).toEqual([]);
});
