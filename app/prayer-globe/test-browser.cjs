const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const browserTest = require('../scripts/browser-test.cjs');
const { globeDirectory } = require('../scripts/build-graphiti.cjs');
const { DEVOTIONAL } = require('./data.cjs');
const { featureAt, invert } = require('./globe.js');
const { features } = require('./world-110m.json');

const repo = path.resolve(__dirname, '../..');
const root = process.env.CHURCHTREE_TEST_ROOT
  ? path.resolve(repo, process.env.CHURCHTREE_TEST_ROOT)
  : path.join(repo, 'dist');
const shots = path.join(repo, '.tmp/browser-check');
fs.mkdirSync(shots, { recursive: true });
const places = JSON.parse(fs.readFileSync(path.join(__dirname, 'places.json'), 'utf8'));
const profiles = JSON.parse(fs.readFileSync(path.join(repo, '.tmp/content/prayer-globe.json'), 'utf8')).batches.flatMap(
  (batch) => batch.profiles,
);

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
  assert.equal(await page.locator('html').getAttribute('data-globe-renderer'), 'graphiti');
  assert.equal(await page.locator('.graphiti-globe > #globe-canvas').count(), 1);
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

  await page.evaluate(() => window.prayerGlobeView.setView({ lambda: 8, phi: 10, scale: 3 }));
  const centre = async () => {
    const { x, y, width, height } = await canvas.boundingBox();
    return { x: x + width / 2, y: y + height / 2 };
  };
  const nigeria = await centre();
  await page.mouse.move(nigeria.x, nigeria.y);
  assert.equal(await page.locator('#globe-tooltip').textContent(), 'Nigeria');
  await page.mouse.click(nigeria.x, nigeria.y);
  await page.waitForURL(/#nigeria$/);
  assert(await page.locator('#nigeria-title').evaluate((el) => el === document.activeElement));

  // Turn Nigeria toward the viewer, then click its city marker on the canvas.
  await page.evaluate(() => window.prayerGlobeView.setView({ lambda: 3.31, phi: 6.568, scale: 3 }));
  const lagos = await centre();
  await page.mouse.move(lagos.x, lagos.y - 11);
  assert.equal(await page.locator('#globe-tooltip').textContent(), 'Lagos');
  await page.mouse.click(lagos.x, lagos.y - 11);
  await page.waitForURL(/#lagos$/);
  assert.match(await visibleText(page), /Largest city of Nigeria/i);
  const kept = await viewOf(page);
  await page.getByRole('link', { name: 'Nigeria', exact: true }).first().click();
  await page.waitForURL(/#nigeria$/);
  assert.match(await visibleText(page), /Country · population rank 6/i);
  await page.goBack();
  await page.waitForURL(/#lagos$/);
  assert.match(await visibleText(page), /Largest city of Nigeria/i);

  const sourceMarker = page.locator('#lagos .focus-list .source-note-link').first();
  const sourceId = (await sourceMarker.getAttribute('href')).slice(1);
  const sourceDetails = page.locator(`#lagos .source-list a[id="${sourceId}"]`);
  assert.equal(await sourceDetails.count(), 1);
  const sourceTitle = await sourceDetails.innerText();
  assert(sourceTitle.trim());
  assert(
    await page
      .locator('#lagos .focus-list .cite')
      .first()
      .getByRole('link', { name: sourceTitle, exact: true })
      .isVisible(),
  );
  await sourceMarker.click();
  await page.waitForURL(new RegExp('#' + sourceId + '$'));
  assert(await sourceDetails.isVisible(), 'A trailing prayer citation opens its source details');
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

  // Mode switching keeps the place and the deep-linked globe view.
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
  assert.equal(await page.locator('#lagos .christian-research:visible').count(), 0);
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
  const city = places.cities.find(({ id }) => id === 'ho-chi-minh-city');
  await waitView(page, (v, city) => Math.abs(v.lambda - city.longitude) < 0.001 && v.phi === city.latitude, city);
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
  const spin = page.getByRole('button', { name: 'Automatic rotation' });
  assert.equal(await spin.getAttribute('aria-pressed'), 'false', 'Reduced motion does not spin');
  assert(await spin.isDisabled(), 'The auto-rotation control reflects the reduced motion setting');
  assert.match(await spin.getAttribute('aria-description'), /reduced motion/);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.waitForFunction(() => !document.getElementById('spin-toggle').disabled);
  assert.equal(await spin.getAttribute('aria-pressed'), 'false', 'Relaxing reduced motion does not auto-resume');
  await page.emulateMedia({ reducedMotion: 'reduce' });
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
  await page.evaluate(() => window.prayerGlobeView.setView({ lambda: 3.31, phi: 6.568, scale: 3 }));
  await page.keyboard.press('Enter');
  await page.waitForURL(/#lagos$/);
  assert(await page.locator('#lagos-title').evaluate((el) => el === document.activeElement));
  await page.getByRole('button', { name: 'Close briefing and show all places' }).press('Enter');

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
  await page.evaluate((profiles) => {
    for (const profile of profiles) {
      const id = profile.placeId;
      document.querySelector(`#place-list [data-place-link="${id}"]`).click();
      const article = document.getElementById(id);
      if (!article.classList.contains('is-selected') || getComputedStyle(article).display === 'none')
        throw new Error(id + ' did not open its visible briefing');
      const text = article.innerText;
      const focuses = article.querySelectorAll('.focus-list > li');
      if (focuses.length !== profile.items.length) throw new Error(id + ' omits prayer priorities');
      for (const [index, item] of profile.items.entries()) {
        const focus = focuses[index];
        if (focus.firstChild?.nodeType !== Node.TEXT_NODE || focus.firstChild.textContent !== item.prayerFocus)
          throw new Error(item.id + ' does not lead with its prayer priority');
        if (focus.querySelectorAll('.source-note-link').length !== item.sources.length)
          throw new Error(item.id + ' omits trailing prayer citations');
        if (!focus.querySelector(`.cite a[href="#${item.id}"]`))
          throw new Error(item.id + ' omits its trailing context link');
      }
      for (const item of profile.items.filter((row) => row.category === 'church')) {
        for (const field of ['title', 'summary', 'prayerFocus'])
          if (!text.includes(item[field])) throw new Error(`${id} does not display ${item.id} ${field}`);
        const element = document.getElementById(item.id);
        if (item.scope === 'country-context' && !element.querySelector('h4').innerText.includes('Country context'))
          throw new Error(item.id + ' omits its national scope');
        if (element.querySelectorAll('.cite a').length !== item.sources.length)
          throw new Error(item.id + ' omits a source citation');
      }
      if (
        profile.christianResearch &&
        (!text.includes('Church context checked') || !text.includes(profile.christianResearch.note))
      )
        throw new Error(id + ' omits its Christian-only research scope');
    }
    document.getElementById('close-briefing').click();
  }, profiles);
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
  if (portrait) {
    await page.getByRole('button', { name: 'Zoom out' }).tap();
    await waitView(page, (v) => v.scale < 4);
    const canvas = page.locator('#globe-canvas');
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const session = await context.newCDPSession(page);
    const touch = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
    const fingers = (offset) => [
      { x: x - offset, y, id: 1 },
      { x: x + offset, y, id: 2 },
    ];
    await touch('touchStart', fingers(25));
    await touch('touchMove', fingers(40));
    await touch('touchMove', fingers(55));
    await touch('touchEnd', []);
    await waitView(page, (v) => v.scale === 4);
    assert.match(page.url(), /#tokyo$/, 'Pinch zooms without opening another place');
    await session.detach();
  }
  await page.getByRole('button', { name: 'Christian prayer' }).tap();
  await page.locator('body[data-mode="prayer"]').waitFor();
  assert.match(await visibleText(page), /Prayer focuses/);
  assert.match(await visibleText(page), /Country context/);
  await page.screenshot({ path: path.join(shots, `prayer-globe-${size.width}x${size.height}.png`), fullPage: false });
  assert.deepEqual(errors, []);
  await context.close();
}

async function mobilePointerPicking(browser, base) {
  const errors = [];
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  const page = await open(context, `${base}/prayer-globe/?mode=overview#tokyo`, errors);
  const canvas = page.locator('#globe-canvas');
  const target = async () => {
    await canvas.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await canvas.boundingBox();
    return { x: x + width / 2, y: y + height / 2 };
  };
  const { x: tapX, y: tapY } = await target();
  await page.touchscreen.tap(tapX + 11, tapY);
  assert.match(page.url(), /#tokyo$/, 'Tapping just off the marker still picks the city');
  await page.locator('#tokyo-title:focus').waitFor();

  const { x, y } = await target();
  const historyLength = await page.evaluate(() => history.length);
  const session = await context.newCDPSession(page);
  const touch = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
  await touch('touchStart', [{ x: x - 35, y, id: 1 }]);
  await page.mouse.move(x + 11, y);
  await page.mouse.down();
  await touch('touchMove', [{ x: x - 65, y, id: 1 }]);
  await page.mouse.up();
  await touch('touchEnd', []);
  await waitView(page, (v) => v.scale === 4);
  assert.equal(
    await page.evaluate(() => history.length),
    historyLength,
    'Touch and mouse together do not open a place',
  );
  assert.deepEqual(errors, []);
  await session.detach();
  await context.close();
}

async function noScript(browser, base) {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const url = base + '/prayer-globe/?mode=overview#casablanca';
  await page.goto(url);
  const notice = page.locator('noscript p');
  assert(await notice.isVisible());
  assert.match(await notice.innerText(), /JavaScript is required to load the globe, its place list, and briefings/);
  assert.equal(page.url(), url);
  assert(await page.locator('#globe').isHidden());
  assert.equal(await page.locator('article.profile').count(), 0);
  await page.getByRole('link', { name: 'Main Branch home' }).first().click();
  assert.equal(page.url(), `${base}/`);
  await context.close();
}

async function itemLinks(browser, base) {
  const errors = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const added = await open(context, base + '/prayer-globe/?mode=overview#abidjan', errors);
  assert.equal(await added.locator('article.profile').count(), 160);
  assert.match(await added.locator('#abidjan .profile-links').innerText(), /Flagged as a capital in UN city data/);
  assert.match(
    await added.locator('#abidjan').innerText(),
    /lists Yamoussoukro as the capital|Yamoussoukro is the national capital/,
  );
  await added.close();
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

async function delayedMobileLinks(browser, base) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  for (const [suffix, target] of [
    ['?mode=overview#tokyo', '#tokyo h2'],
    ['#country_context_lagos_nigeria-christian-pew', '#country_context_lagos_nigeria-christian-pew'],
  ]) {
    let release;
    const ready = new Promise((resolve) => (release = resolve));
    await page.route(
      '**/api/v1/*/prayer-globe',
      async (route) => {
        await ready;
        await route.continue();
      },
      { times: 1 },
    );
    try {
      await page.goto(base + '/prayer-globe/' + suffix);
      assert.equal(await page.locator('article.profile').count(), 0);
    } finally {
      release();
    }
    await page.waitForFunction((selector) => {
      const element = document.querySelector(selector);
      if (!element) return false;
      const { top, bottom, height } = element.getBoundingClientRect();
      return height > 0 && top < innerHeight && bottom > 0;
    }, target);
    assert.equal(page.url(), base + '/prayer-globe/' + suffix);
  }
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
  await offline.route(/\/api\/v1\/[^/]+\/prayer-globe$/, (route) => route.fulfill({ status: 503 }), { times: 1 });
  const retry = await offline.newPage();
  await retry.goto(base + '/prayer-globe/?mode=overview#lagos');
  await retry.getByText('Unable to load the globe and briefings.').waitFor();
  assert.equal(await retry.locator('article.profile').count(), 0);
  await retry.getByRole('button', { name: 'Retry' }).click();
  await retry.locator('#lagos .source-note-link').first().waitFor();
  assert.equal(await retry.locator('body').getAttribute('data-mode'), 'overview');
  assert(await retry.locator('#lagos-focus').isHidden());
  await offline.close();
}

async function rollback(browser, base) {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  let requests = 0;
  await context.route(/\/shared\/graphiti\/prayer-globe\/[a-f0-9]{40}\/adapter\.js(?:\?|$)/, (route) => {
    requests++;
    return route.continue();
  });
  await context.route(`**/${globeDirectory}/globe-browser.js`, (route) => {
    return route.abort();
  });
  const page = await context.newPage();
  await page.goto(base + '/prayer-globe/?mode=overview#lagos');
  await page.locator('html[data-globe-renderer="legacy"][data-globe-data="service"]').waitFor();
  await page.locator('#lagos.is-selected h2').waitFor();
  assert.equal(requests, 1, 'The legacy renderer takes over when the Graphiti module cannot load');

  await page.goto(base + '/prayer-globe/?renderer=legacy&mode=overview#lagos');
  await page.locator('html[data-globe-renderer="legacy"][data-globe-data="service"]').waitFor();
  await page.locator('#lagos.is-selected h2').waitFor();
  const legacyCanvas = page.locator('.globe-viewport > #globe-canvas');
  await legacyCanvas.press('Enter');
  assert(await page.locator('#lagos-title').evaluate((el) => el === document.activeElement));
  assert.equal(requests, 1, 'The explicit rollback does not fetch Graphiti');
  await context.close();
}

async function home(browser, base) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(base + '/');
  const card = page.locator('.toy[data-id="prayer-globe"]');
  const link = card.locator('a.toy-trigger');
  assert.equal(await link.getAttribute('href'), 'prayer-globe/');
  assert.equal(await card.locator('.globe-art').count(), 1);
  await link.press('Enter');
  await page.waitForURL(/\/prayer-globe\/$/);
  await context.close();
}

function nearBoundary(feature, [lon, lat]) {
  // Graphiti follows great-circle edges; legacy interpolates longitude and latitude.
  const longitudeScale = Math.cos((lat * Math.PI) / 180);
  return feature.polygons.some((polygon) =>
    polygon.some((ring) =>
      ring.some(([ax, ay], i) => {
        const [bx, by] = ring[(i + 1) % ring.length];
        const dx = (bx - ax) * longitudeScale;
        const dy = by - ay;
        if (dx === 0 && dy === 0) return false;
        const x = (lon - ax) * longitudeScale;
        const y = lat - ay;
        const fraction = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy)));
        return Math.hypot(x - fraction * dx, y - fraction * dy) <= 1;
      }),
    ),
  );
}

async function geometrySweep() {
  const asset = (name) => pathToFileURL(path.join(root, globeDirectory, name)).href;
  const { globeFeatures } = await import(asset('adapter.js'));
  const { globeAreaContains, projectGlobePolygon } = await import(asset('globe.js'));
  const areas = globeFeatures(features, []);
  const byId = new Map(features.map((feature) => [feature.id, feature]));
  const cap = Math.PI / 3;
  assert(
    areas.every(
      ({ geometry }) =>
        !globeAreaContains(projectGlobePolygon(geometry, { longitude: -65, latitude: 15 }), { x: 0, y: 0 }),
    ),
    'Sudan must not claim Atlantic water',
  );

  const longitudes = Array.from({ length: 12 }, (_, i) => -155 + i * 30);
  for (let phi = -75; phi <= 75; phi += 30) {
    const views = phi === 15 ? [...longitudes, -70, -60, 120, 125, 130] : longitudes;
    for (const lambda of views) {
      const view = { lambda, phi };
      const projected = areas.map(({ featureId, geometry }) => ({
        featureId,
        paths: projectGlobePolygon(geometry, { longitude: lambda, latitude: phi }),
      }));
      const totals = new Map();
      for (const { featureId, paths } of projected) {
        let area = totals.get(featureId) ?? 0;
        for (const ring of paths) {
          const twiceArea = ring.reduce((sum, { x, y }, i) => {
            const next = ring[(i + 1) % ring.length];
            return sum + x * next.y - next.x * y;
          }, 0);
          area += Math.abs(twiceArea) / 2;
        }
        totals.set(featureId, area);
      }
      for (const [id, area] of totals) assert(area <= cap, `${id} covers ${area} at ${lambda}, ${phi} (cap ${cap})`);

      for (let j = -4; j <= 4; j++) {
        for (let i = -4; i <= 4; i++) {
          const x = i / 5;
          const y = j / 5;
          if (x * x + y * y >= 1) continue;
          const lonLat = invert(x, y, view);
          const legacy = featureAt(features, ...lonLat);
          const graphiti = projected.findLast(({ paths }) => globeAreaContains(paths, { x, y }))?.featureId;
          if (legacy?.id === graphiti) continue;
          const differing = [legacy, byId.get(graphiti)].filter(Boolean);
          assert(
            differing.every((feature) => nearBoundary(feature, lonLat)),
            `At view ${lambda}, ${phi}, point ${x}, ${y} (${lonLat}): Graphiti ${graphiti ?? 'ocean'}, legacy ${legacy?.id ?? 'ocean'}`,
          );
        }
      }
    }
  }
}

browserTest(root, async ({ browser, base }) => {
  const started = performance.now();
  await Promise.all([
    desktop(browser, base),
    keyboardAndList(browser, base),
    mobile(browser, base, { width: 390, height: 844 }),
    mobile(browser, base, { width: 844, height: 390 }),
    noScript(browser, base),
    itemLinks(browser, base),
    delayedMobileLinks(browser, base),
    dataSource(browser, base),
    rollback(browser, base),
    home(browser, base),
  ]);
  await mobilePointerPicking(browser, base);
  await geometrySweep();
  console.log(`Prayer globe browser checks passed in ${((performance.now() - started) / 1000).toFixed(1)}s.`);
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
