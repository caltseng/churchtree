const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const browserTest = require('../scripts/browser-test.cjs');
const createServer = require('../scripts/test-server.cjs');
const { DEVOTIONAL } = require('./data.cjs');

const repo = path.resolve(__dirname, '../..');
const root = process.env.CHURCHTREE_TEST_ROOT
  ? path.resolve(repo, process.env.CHURCHTREE_TEST_ROOT)
  : path.join(repo, 'dist');
const shots = path.join(repo, '.tmp/browser-check');
fs.mkdirSync(shots, { recursive: true });
const places = JSON.parse(fs.readFileSync(path.join(__dirname, 'places.json'), 'utf8'));

const viewOf = (page) => page.evaluate(() => window.prayerGlobeView.getView());
const waitView = (page, predicate, expected) =>
  page.waitForFunction(
    ({ source, expected }) =>
      new Function('v', 'expected', 'return (' + source + ')(v, expected)')(window.prayerGlobeView.getView(), expected),
    { source: predicate.toString(), expected },
  );
const visibleText = (page) => page.locator('article.profile.is-selected').innerText();

async function open(context, url, errors) {
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.goto(url);
  await page.waitForFunction(() => window.prayerGlobeView);
  return page;
}

async function desktop(browser, base) {
  const errors = [];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await open(context, base + '/prayer-globe/', errors);
  const spin = page.getByRole('button', { name: 'Automatic rotation' });
  assert.equal(await spin.getAttribute('aria-pressed'), 'true', 'Globe spins when motion is allowed');
  const before = (await viewOf(page)).lambda;
  await waitView(page, (v, before) => v.lambda !== before, before);
  assert.notEqual((await viewOf(page)).lambda, before, 'Rotation advances');
  await spin.click();
  assert.equal(await spin.getAttribute('aria-pressed'), 'false');
  const paused = (await viewOf(page)).lambda;
  await page.waitForTimeout(300);
  assert.equal((await viewOf(page)).lambda, paused, 'Pause stops rotation');

  await page.getByRole('button', { name: 'Zoom in' }).click();
  await waitView(page, (v) => v.scale > 1.4);
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await waitView(page, (v) => v.scale === 1);
  const canvas = page.locator('#globe-canvas');
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -400);
  await waitView(page, (v) => v.scale > 1.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 40, { steps: 6 });
  await page.mouse.up();
  assert.notEqual((await viewOf(page)).lambda, paused, 'Drag rotates the globe');

  // Turn Nigeria toward the viewer, then click its city marker on the canvas.
  await page.evaluate(() => window.prayerGlobeView.setView({ lambda: 3.3, phi: 6.6, scale: 3 }));
  await waitView(page, (v) => v.scale === 3 && Math.abs(v.lambda - 3.3) < 0.01);
  const lagos = await page.evaluate(() => window.prayerGlobeView.screenPoint(3.31, 6.568));
  await page.mouse.click(lagos.x, lagos.y);
  await page.waitForURL(/#lagos$/);
  assert.match(await visibleText(page), /Largest city of Nigeria/i);
  const kept = await viewOf(page);
  await page.getByRole('link', { name: 'Nigeria', exact: true }).first().click();
  await page.waitForURL(/#nigeria$/);
  assert.match(await visibleText(page), /Country · population rank 6/i);
  await page.goBack();
  await page.waitForURL(/#lagos$/);
  assert.match(await visibleText(page), /Largest city of Nigeria/i);

  const sourceMarker = page.locator('#lagos .cite a').first();
  const sourceId = (await sourceMarker.getAttribute('href')).slice(1);
  const sourceDetails = page.locator(`#lagos .source-list a[id="${sourceId}"]`);
  assert.equal(await sourceDetails.count(), 1);
  const sourceTitle = await sourceDetails.innerText();
  assert(sourceTitle.trim());
  assert(await page.locator('#lagos .cite').first().getByRole('link', { name: sourceTitle, exact: true }).isVisible());
  await sourceMarker.click();
  await page.waitForURL(new RegExp('#' + sourceId + '$'));
  assert(await sourceDetails.isVisible(), 'A claim citation opens its source details');
  const researchDetails = page.locator('#lagos .profile-research');
  if (!(await researchDetails.evaluate((details) => details.open)))
    if (!(await researchDetails.evaluate((details) => details.open)))
      await researchDetails.locator(':scope > summary').click();
  assert(await researchDetails.locator('.source-locators a[href^="#"]').count(), 'Source locators link back to claims');
  const claimId = (await researchDetails.locator('.source-locators a[href^="#"]').first().getAttribute('href')).slice(
    1,
  );
  await researchDetails.locator(`.source-locators a[href="#${claimId}"]`).click();
  await page.waitForURL(new RegExp('#' + claimId + '$'));
  assert(await page.locator(`#${claimId}`).evaluate((el) => el === document.activeElement));
  await page.goto(base + '/prayer-globe/#lagos');
  await page.waitForFunction(() => window.prayerGlobeView);

  await page.getByRole('button', { name: 'Close briefing and show all places' }).click();
  assert(await page.locator('#directory').isVisible());
  assert.equal(new URL(page.url()).hash, '');
  await page.goBack();
  await page.waitForURL(/#lagos$/);

  // Mode switching keeps the place and the globe view once any fly-to animation has settled.
  await page.waitForFunction(() => !window.prayerGlobeView.isAnimating());
  const viewBefore = await viewOf(page);
  const sourcesBefore = await page
    .locator('article.is-selected .profile-section:not(.prayer-only) .cite a')
    .evaluateAll((a) => a.map((x) => x.getAttribute('href')));
  const overview = page.getByRole('button', { name: 'World overview' });
  await overview.click();
  assert.equal(await overview.getAttribute('aria-pressed'), 'true');
  assert.match(page.url(), /\?mode=overview#lagos$/);
  assert.deepEqual(await viewOf(page), viewBefore);
  await researchDetails.locator(':scope > summary').click();
  assert.equal(
    await researchDetails.locator('.prayer-only:visible').count(),
    0,
    'World overview hides church-statistic notes, locators, and sources',
  );
  const prayerOnlySourceTitles = await researchDetails
    .locator('.source-locators > li.prayer-only > strong')
    .allTextContents();
  assert(prayerOnlySourceTitles.length > 0, 'The test profile has prayer-only sources');
  const overviewResearchText = await researchDetails.innerText();
  for (const title of prayerOnlySourceTitles)
    assert(!overviewResearchText.includes(title.trim()), 'World overview hides prayer-only source titles');
  const overviewText = await visibleText(page);
  assert.doesNotMatch(overviewText, DEVOTIONAL, 'World overview has no devotional text');
  assert.doesNotMatch(overviewText, /Christians and church life|Prayer focuses/);
  assert.match(overviewText, /Place context[\s\S]*Key concerns[\s\S]*Research notes and sources/);
  assert.deepEqual(
    await page
      .locator('article.is-selected .profile-section:not(.prayer-only) .cite a')
      .evaluateAll((a) => a.map((x) => x.getAttribute('href'))),
    sourcesBefore,
    'Shared citations agree across modes',
  );
  assert.match(await page.locator('h1').innerText(), /World globe/);
  await page.screenshot({ path: path.join(shots, 'prayer-globe-overview-1440.png') });
  await page.getByRole('button', { name: 'Christian prayer' }).click();
  assert.match(await visibleText(page), /Christians and church life[\s\S]*Prayer focuses/);
  if (!(await researchDetails.evaluate((details) => details.open)))
    await researchDetails.locator(':scope > summary').click();
  assert(
    (await researchDetails.locator('.prayer-only:visible').count()) > 0,
    'Prayer mode restores its research notes',
  );
  const prayerResearchText = await researchDetails.innerText();
  assert(
    prayerOnlySourceTitles.some((title) => prayerResearchText.includes(title.trim())),
    'Prayer mode restores prayer-only source titles',
  );
  assert.deepEqual(await viewOf(page), viewBefore);
  assert(kept.scale >= 3);

  // Search by alias, then open with Enter.
  await page.getByRole('button', { name: 'All places', exact: true }).click();
  const search = page.getByRole('searchbox', { name: 'Search countries and cities' });
  assert(await search.evaluate((el) => el === document.activeElement));
  await search.fill('saigon');
  assert.match(await page.locator('#search-status').innerText(), /1 place matches/);
  await search.press('Enter');
  await page.waitForURL(/#ho-chi-minh-city$/);
  assert(await page.locator('#ho-chi-minh-city-title').evaluate((el) => el === document.activeElement));
  const freshness = await page
    .locator('.freshness[data-state]')
    .evaluateAll((nodes) => nodes.map((n) => n.dataset.state));
  assert(freshness.every((state) => ['recent', 'background', 'undated'].includes(state)));
  await page.screenshot({ path: path.join(shots, 'prayer-globe-1440.png') });
  assert.deepEqual(errors, []);
  await context.close();
}

async function keyboardAndList(browser, base) {
  const errors = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  const page = await open(context, base + '/prayer-globe/', errors);
  assert.equal(
    await page.getByRole('button', { name: 'Automatic rotation' }).getAttribute('aria-pressed'),
    'false',
    'Reduced motion does not spin',
  );
  const start = await viewOf(page);
  await page.waitForTimeout(300);
  assert.deepEqual(await viewOf(page), start);
  await page.locator('#globe-canvas').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('+');
  await waitView(page, (v) => v.lambda > 40 && v.scale > 1);
  const moved = await viewOf(page);
  assert(moved.lambda > start.lambda && moved.scale > start.scale, 'Arrow and plus keys rotate and zoom');
  assert(await page.locator('#globe-canvas').evaluate((el) => getComputedStyle(el).outlineStyle !== 'none'));
  const links = page.locator('#place-list [data-place-link]');
  const listedIds = await links.evaluateAll((elements) => elements.map((el) => el.dataset.placeLink));
  const expectedIds = places.countries.flatMap((country) => [country.id, country.cityId]);
  assert.deepEqual(listedIds.sort(), expectedIds.sort(), 'The directory lists every country and city profile');
  for (const country of places.countries) {
    await page.locator(`#place-list [data-place-link="${country.cityId}"]`).focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(new RegExp('#' + country.cityId + '$'));
    assert(await page.locator(`#${country.cityId}-title`).evaluate((el) => el === document.activeElement));
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Shift+Tab');
    await page.getByRole('button', { name: 'Close briefing and show all places' }).press('Enter');
    assert(
      await page
        .locator(`#place-list [data-place-link="${country.cityId}"]`)
        .evaluate((el) => el === document.activeElement),
    );
  }
  const details = page.locator('article.profile').first().locator('details').first();
  assert(await details.count());
  assert.deepEqual(errors, []);
  await context.close();
}

async function mobile(browser, base, size) {
  const errors = [];
  const context = await browser.newContext({ viewport: size, hasTouch: true, isMobile: true });
  const deepLink = base + '/prayer-globe/?mode=overview#tokyo';
  const portrait = size.height > size.width;
  const page = await open(context, portrait ? base + '/prayer-globe/' : deepLink, errors);
  if (portrait) {
    const before = (await viewOf(page)).lambda;
    await waitView(page, (v, before) => v.lambda !== before, before);
    await page.evaluate(() => document.getElementById('directory').scrollIntoView());
    await page.waitForFunction(() => document.getElementById('globe').getBoundingClientRect().bottom < 0);
    const [paused, later] = await page.evaluate(async () => {
      const { getView } = window.prayerGlobeView;
      const nextFrame = () => new Promise(requestAnimationFrame);
      await nextFrame();
      await nextFrame();
      const before = getView();
      for (let i = 0; i < 8; i++) await nextFrame();
      return [before, getView()];
    });
    assert.deepEqual(later, paused, 'Globe stops rotating while the stage is offscreen');
    assert.equal(await page.getByRole('button', { name: 'Automatic rotation' }).getAttribute('aria-pressed'), 'true');
    await page.evaluate(() => window.scrollTo(0, 0));
    await waitView(page, (v, paused) => v.lambda !== paused.lambda, paused);
    await page.goto(deepLink);
    await page.waitForFunction(() => window.prayerGlobeView);
  }
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No horizontal overflow');
  assert(await page.locator('#tokyo').isVisible());
  for (const name of ['Zoom in', 'Zoom out', 'Automatic rotation', 'Reset view', 'All places']) {
    const target = await page.getByRole('button', { name, exact: true }).boundingBox();
    assert(target.width >= 44 && target.height >= 44, name + ' is an easy touch target');
  }
  assert.equal(await page.getByRole('button', { name: 'World overview' }).getAttribute('aria-pressed'), 'true');
  const stage = await page.locator('#globe').boundingBox();
  assert(stage.height >= 200, 'Globe keeps usable space');
  await page.getByRole('button', { name: 'Zoom in' }).tap();
  await waitView(page, (v) => v.scale > 3);
  await page.getByRole('button', { name: 'Christian prayer' }).tap();
  assert.match(await visibleText(page), /Prayer focuses/);
  assert.match(await visibleText(page), /Country context/);
  await page.screenshot({ path: path.join(shots, `prayer-globe-${size.width}x${size.height}.png`), fullPage: false });
  assert.deepEqual(errors, []);
  await context.close();
}

async function noScript(browser, base) {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(base + '/prayer-globe/#cairo');
  assert.equal(
    await page.locator('article.profile:visible').count(),
    places.countries.length + places.cities.length,
    'Every briefing is readable without JavaScript',
  );
  assert(await page.locator('#globe').isHidden());
  assert(await page.locator('#cairo .cite a').count());
  const marker = page.locator('#cairo .source-note-link').first();
  const sourceId = (await marker.getAttribute('href')).slice(1);
  await marker.click();
  await page.waitForURL(new RegExp('#' + sourceId + '$'));
  const source = page.locator(`#${sourceId}`);
  assert(await source.isVisible(), 'No-JS citations navigate to the bottom source details');
  assert.match(await source.getAttribute('href'), /^https?:\/\//);
  const researchDetails = page.locator('#cairo .profile-research');
  await researchDetails.locator(':scope > summary').click();
  const claimId = (await researchDetails.locator('.source-locators a[href^="#"]').first().getAttribute('href')).slice(
    1,
  );
  await researchDetails.locator(`.source-locators a[href="#${claimId}"]`).click();
  await page.waitForURL(new RegExp('#' + claimId + '$'));
  const cityLink = base + '/prayer-globe/?ref=bookmark%20test&mode=overview#cairo';
  const response = await page.goto(cityLink);
  assert.equal(response.status(), 200);
  assert.equal(page.url(), cityLink);
  assert.equal(await page.locator('body').getAttribute('data-mode'), 'overview');
  assert(await page.locator('#cairo-focus').isHidden());
  assert(await page.locator('#cairo .source-note-link').first().isVisible());
  const claimLink = base + '/prayer-globe/?mode=overview#nigeria-society-1';
  await page.goto(claimLink);
  assert.equal(page.url(), claimLink);
  await page.waitForFunction(() => {
    const target = document.querySelector('#nigeria-society-1:target');
    if (!target) return false;
    const { top, bottom } = target.getBoundingClientRect();
    return top < innerHeight && bottom > 0;
  });
  await page.getByRole('link', { name: 'Christian prayer', exact: true }).click();
  assert.equal(await page.locator('body').getAttribute('data-mode'), 'prayer');
  assert(await page.locator('#cairo-focus').isVisible());
  await context.close();
}

async function pagesDelivery(browser, base) {
  const entry = fs.readFileSync(path.join(root, 'prayer-globe/index.html'), 'utf8');
  const production = entry.match(/id="globe-entry-link" href="(https:\/\/[^/]+)\/prayer-globe\/"/)?.[1];
  if (!production) return; // Local builds retain a full copy for static previews.

  const site = createServer(root);
  await new Promise((resolve, reject) => {
    site.once('error', reject);
    site.listen(0, '127.0.0.1', resolve);
  });
  const entryURL = `http://127.0.0.1:${site.address().port}/prayer-globe/`;
  const script = await browser.newContext();
  const plain = await browser.newContext({ javaScriptEnabled: false });
  try {
    for (const context of [script, plain]) {
      await context.route(
        (url) => url.href.startsWith(entryURL),
        async (route) => {
          const response = await route.fetch();
          await route.fulfill({ response, body: (await response.text()).replaceAll(production, base) });
        },
      );
    }
    const enhanced = await script.newPage();
    const documentOrigins = [];
    enhanced.on('response', (response) => {
      if (response.request().resourceType() === 'document') documentOrigins.push(new URL(response.url()).origin);
    });
    await enhanced.goto(entryURL + '?ref=bookmark&mode=overview#nigeria-society-1');
    await enhanced.waitForURL(base + '/prayer-globe/?ref=bookmark&mode=overview#nigeria-society-1');
    await enhanced.locator('#nigeria-society-1').waitFor();
    await enhanced.waitForFunction(() => document.documentElement.dataset.globeData === 'service');
    assert.deepEqual(documentOrigins, [new URL(entryURL).origin, base]);

    const reader = await plain.newPage();
    await reader.goto(entryURL + '?mode=overview#tokyo');
    assert.equal(await reader.locator('article.profile').count(), 0, 'Pages contains no briefings');
    assert.equal(await reader.getByRole('link', { name: 'Skip to briefing links' }).count(), 0);
    const place = reader.locator('#tokyo');
    const overview = place.getByRole('link', { name: 'World overview' });
    assert.equal(await overview.getAttribute('href'), base + '/prayer-globe/?mode=overview#tokyo');
    await place.getByRole('link', { name: 'Christian prayer' }).focus();
    await reader.keyboard.press('Tab');
    assert.equal(await overview.evaluate((link) => document.activeElement === link), true);
    assert.equal(new URL(reader.url()).hash, '#tokyo');
    await overview.press('Enter');
    await reader.waitForURL(base + '/prayer-globe/?mode=overview#tokyo');
    assert(await reader.locator('#tokyo .source-note-link').first().isVisible());
    assert(await reader.locator('#tokyo-focus').isHidden());

    await plain.route(base + '/prayer-globe/**', (route) =>
      route.fulfill({ status: 503, body: 'Content service unavailable.' }),
    );
    await reader.goto(entryURL + '#nigeria');
    const unavailable = reader.waitForResponse(
      (response) => response.url().startsWith(base) && response.status() === 503,
    );
    await reader.locator('#nigeria').getByRole('link', { name: 'Christian prayer' }).click();
    await unavailable;
    await reader.getByText('Content service unavailable.').waitFor();
    assert.equal(await reader.locator('article.profile').count(), 0, 'A Go outage does not serve a stale Pages copy');
  } finally {
    await Promise.all([script.close(), plain.close()]);
    await new Promise((resolve, reject) => site.close((error) => (error ? reject(error) : resolve())));
  }
}

async function itemLinks(browser, base) {
  const errors = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await open(context, base + '/prayer-globe/#nigeria-society-1', errors);
  assert.match(await visibleText(page), /population rank 6/i, 'An item link opens its briefing');
  assert(await page.locator('#nigeria-society-1').isVisible());
  await page.locator('#nigeria .profile-links a').click();
  await page.waitForURL(/#lagos$/);
  await page.goBack();
  await page.waitForURL(/#nigeria-society-1$/);
  assert.match(await visibleText(page), /population rank 6/i, 'Back to an item link restores its briefing');
  assert.deepEqual(errors, []);
  await context.close();
}

async function dataSource(browser, base) {
  const errors = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await open(context, base + '/prayer-globe/#lagos', errors);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.globeData), 'service');
  assert.deepEqual(errors, []);
  await context.close();

  const offline = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await offline.route(/\/api\/v1\/[^/]+\/prayer-globe$/, (route) => route.abort());
  const fallback = await open(offline, base + '/prayer-globe/#lagos', []);
  assert.equal(
    await fallback.evaluate(() => document.documentElement.dataset.globeData),
    'bundled',
    'The globe falls back to bundled data when the content service is unreachable',
  );
  assert.match(await visibleText(fallback), /Lagos/);
  await offline.route('**/prayer-globe/public-data.js', (route) => route.abort());
  await fallback.reload();
  await fallback.getByText('The interactive globe is unavailable.', { exact: false }).waitFor();
  assert(await fallback.locator('#lagos .source-note-link').first().isVisible());
  await offline.close();
}

async function home(browser, base) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(base + '/');
  const card = page.locator('.toy[data-id="prayer-globe"]');
  await card.locator('.toy-trigger').focus();
  assert.equal(await card.locator('.toy-action').getAttribute('href'), 'prayer-globe/');
  assert.equal(await card.locator('.globe-art').count(), 1);
  await card.locator('.toy-action').click();
  await page.waitForURL(/\/prayer-globe\/$/);
  await context.close();
}

browserTest(root, async ({ browser, base }) => {
  const started = performance.now();
  await Promise.all([
    desktop(browser, base),
    keyboardAndList(browser, base),
    mobile(browser, base, { width: 390, height: 844 }),
    mobile(browser, base, { width: 844, height: 390 }),
    noScript(browser, base),
    pagesDelivery(browser, base),
    itemLinks(browser, base),
    dataSource(browser, base),
    home(browser, base),
  ]);
  console.log(`Prayer globe browser checks passed in ${((performance.now() - started) / 1000).toFixed(1)}s.`);
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
