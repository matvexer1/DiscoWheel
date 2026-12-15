const { test, expect } = require('@playwright/test');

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


async function inspectMobileLayout(page) {
  return page.evaluate(() => {
    const button = document.querySelector('#hub-spin-btn');
    const modal = document.querySelector('#duel-modal');
    const rect = element => {
      if (!element) return null;
      const r = element.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) };
    };
    const ancestors = [];
    for (let element = button; element && ancestors.length < 9; element = element.parentElement) {
      const style = getComputedStyle(element);
      ancestors.push({
        tag: element.tagName,
        id: element.id,
        className: typeof element.className === 'string' ? element.className.slice(0, 100) : '',
        rect: rect(element),
        scrollHeight: element.scrollHeight,
        position: style.position,
        overflowY: style.overflowY,
        transform: style.transform
      });
    }
    const hugeNodes = [...document.body.querySelectorAll('*')]
      .map(element => ({ element, r: element.getBoundingClientRect() }))
      .filter(({element, r}) => r.height > 10000 || Math.abs(r.top) > 100000 || Math.abs(r.bottom) > 100000)
      .sort((a, b) => b.r.height - a.r.height)
      .slice(0, 12)
      .map(({element, r}) => ({
        tag: element.tagName,
        id: element.id,
        className: typeof element.className === 'string' ? element.className.slice(0, 100) : '',
        top: Math.round(r.top),
        height: Math.round(r.height),
        scrollHeight: element.scrollHeight
      }));
    return {
      scrollY: Math.round(window.scrollY),
      pageYOffset: Math.round(window.pageYOffset),
      innerHeight: window.innerHeight,
      documentHeight: document.documentElement.scrollHeight,
      bodyHeight: document.body.scrollHeight,
      htmlOverflowY: getComputedStyle(document.documentElement).overflowY,
      bodyOverflowY: getComputedStyle(document.body).overflowY,
      button: rect(button),
      modal: { className: modal?.className, display: modal ? getComputedStyle(modal).display : null, rect: rect(modal) },
      ancestors,
      hugeNodes
    };
  });
}

async function preparePage(page) {
  await page.addInitScript(() => {
    try { localStorage.clear(); } catch (_) {}
  });

  // Keep the suite deterministic and independent of third-party uptime.
  await page.route('https://cdn.tailwindcss.com/**', route => route.abort());
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());
  await page.route('https://itunes.apple.com/**', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({ results: [] })
  }));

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

  console.log('DUEL_BEFORE_OPEN', JSON.stringify(await inspectMobileLayout(page)));
  await page.locator('#hub-spin-btn').click();
  await expect(page.locator('#duel-modal')).toBeVisible({ timeout: 7_000 });
  console.log('DUEL_OPEN', JSON.stringify(await inspectMobileLayout(page)));

  await page.locator('#duel-play-a').click();
  await expect(page.locator('#duel-play-label-a')).not.toContainText('Загрузка');
  await expect(page.locator('#duel-youtube-a')).toBeVisible();

  await page.locator('#close-duel-modal').click();
  await expect(page.locator('#duel-modal')).toBeHidden();
  console.log('DUEL_CLOSED', JSON.stringify(await inspectMobileLayout(page)));

  const spinButton = page.locator('#hub-spin-btn');
  await spinButton.evaluate(element => element.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }));
  console.log('DUEL_AFTER_SCROLL_INTO_VIEW', JSON.stringify(await inspectMobileLayout(page)));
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
