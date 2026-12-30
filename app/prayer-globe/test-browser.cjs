const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { pathToFileURL } = require('node:url');
const browserTest = require('../scripts/browser-test.cjs');
const { graphitiDirectory } = require('../scripts/build-graphiti.cjs');
const { DEVOTIONAL } = require('./data.cjs');
const { armTapTrace, startNativeTapTrace, traceTapFailure } = require('./tap-trace.cjs');
const { features } = require('./world-110m.json');

const repo = path.resolve(__dirname, '../..');
const root = process.env.CHURCHTREE_TEST_ROOT
  ? path.resolve(repo, process.env.CHURCHTREE_TEST_ROOT)
  : path.join(repo, 'dist');
const shots = path.join(repo, '.tmp/browser-check');
const traces = path.join(repo, '.tmp/quarantine-traces');
fs.mkdirSync(shots, { recursive: true });
const { places, batches } = JSON.parse(fs.readFileSync(path.join(repo, '.tmp/content/prayer-globe.json'), 'utf8'));
const profiles = batches.flatMap((batch) => batch.profiles);

const viewOf = (page) => page.evaluate(() => window.prayerGlobeView.getView());
const waitView = (page, predicate, expected) =>
  page.waitForFunction(
    ({ source, expected }) =>
      new Function('v', 'expected', 'return (' + source + ')(v, expected)')(window.prayerGlobeView.getView(), expected),
    { source: predicate.toString(), expected },
  );
const visibleText = (page) => page.locator('article.profile.is-selected').innerText();

async function fixedViewport(page) {
  assert(
    await page.evaluate(() => {
      const { scrollHeight, scrollWidth } = document.documentElement;
      const stage = document.getElementById('globe').getBoundingClientRect();
      return scrollHeight <= innerHeight && scrollWidth <= innerWidth && scrollY === 0 && stage.bottom <= innerHeight;
    }),
    'The entire globe fits and the document does not scroll',
  );
}

async function open(context, url, errors) {
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.goto(url);
  await page.waitForFunction(() => window.prayerGlobeView);
  assert.equal(await page.locator('html').getAttribute('data-globe-renderer'), 'graphiti');
  assert.equal(await page.locator('.graphiti-globe > #globe-canvas').count(), 1);
  assert(await page.locator('#globe-loading').isHidden(), 'The placeholder is replaced after the globe mounts');
  return page;
}

async function desktop(browser, base) {
  const errors = [];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await open(context, base + '/prayer-globe/', errors);
  await fixedViewport(page);
  assert.equal(await page.locator('#profiles > *').count(), 0, 'Directory load mounts no briefings');
  const spin = page.getByRole('button', { name: 'Automatic rotation' });
  assert.equal(await spin.getAttribute('aria-pressed'), 'true', 'Globe spins when motion is allowed');
  const before = (await viewOf(page)).longitude;
  await waitView(page, (v, before) => v.longitude !== before, before);
  assert.notEqual((await viewOf(page)).longitude, before, 'Rotation advances');
  await spin.click();
  assert.equal(await spin.getAttribute('aria-pressed'), 'false');
  const paused = (await viewOf(page)).longitude;
  await page.waitForTimeout(300);
  assert.equal((await viewOf(page)).longitude, paused, 'Pause stops rotation');

  await page.getByRole('button', { name: 'Zoom in' }).click();
  await waitView(page, (v) => v.zoom > 1.4);
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await waitView(page, (v) => v.zoom === 1);
  const canvas = page.locator('#globe-canvas');
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -400);
  await waitView(page, (v) => v.zoom > 1.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 40, { steps: 6 });
  await page.mouse.up();
  assert.notEqual((await viewOf(page)).longitude, paused, 'Drag rotates the globe');

  await page.evaluate(() => window.prayerGlobeView.setView({ longitude: 8, latitude: 10, zoom: 3 }));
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
  await page.evaluate(() => window.prayerGlobeView.setView({ longitude: 3.31, latitude: 6.568, zoom: 3 }));
  const lagos = await centre();
  await page.mouse.move(lagos.x, lagos.y - 11);
  assert.equal(await page.locator('#globe-tooltip').textContent(), 'Lagos');
  await page.mouse.click(lagos.x, lagos.y - 11);
  await page.waitForURL(/#lagos$/);
  assert.match(await visibleText(page), /Largest city of Nigeria/i);
  const kept = await viewOf(page);
  const info = page.getByRole('button', { name: 'Info', exact: true });
  const about = page.getByRole('dialog', { name: 'Sources and methods' });
  assert(await about.isHidden());
  const selectedURL = page.url();
  await info.press('Enter');
  await about.waitFor();
  assert(await about.getByRole('link', { name: 'World Urbanization Prospects 2025' }).isVisible());
  assert(
    await about.getByRole('button', { name: 'Close', exact: true }).evaluate((el) => el === document.activeElement),
  );
  await page.keyboard.press('Escape');
  await about.waitFor({ state: 'hidden' });
  assert(await info.evaluate((el) => el === document.activeElement));
  assert.equal(page.url(), selectedURL);
  assert.deepEqual(await viewOf(page), kept);
  await fixedViewport(page);
  await info.press('Enter');
  await about.getByText('Spiritual statistics: definitions and coverage', { exact: true }).press('Enter');
  await about.locator('.coverage').getByRole('link', { name: 'Nigeria', exact: true }).press('Enter');
  await page.waitForURL(/#nigeria$/);
  await about.waitFor({ state: 'hidden' });
  await page.locator('#nigeria-title:focus').waitFor();
  await info.press('Enter');
  await page.keyboard.press('Escape');
  await about.waitFor({ state: 'hidden' });
  assert(await info.evaluate((el) => el === document.activeElement));
  await fixedViewport(page);
  assert.match(await visibleText(page), /Country · population rank 6/i);
  const nigeriaCentre = places.countries.find(({ id }) => id === 'nigeria').centre;
  await waitView(
    page,
    (v, [longitude, latitude]) => Math.abs(v.longitude - longitude) < 0.001 && v.latitude === latitude,
    nigeriaCentre,
  );
  await page.goBack();
  await page.waitForURL(/#lagos$/);
  assert.match(await visibleText(page), /Largest city of Nigeria/i);

  const sourceMarker = page.locator('#lagos .focus-list .source-note-link').first();
  const sourceId = (await sourceMarker.getAttribute('href')).slice(1);
  const sourceDetails = page.locator(`#lagos .source-list a[id="${sourceId}"]`);
  assert.equal(await sourceDetails.count(), 1);
  const sourceTitle = await sourceDetails.innerText();
  assert(sourceTitle.trim());
  assert.match(await sourceMarker.getAttribute('aria-label'), /^Source \d+: \S/);
  assert.match(await sourceMarker.innerText(), /^\[\d+\]$/);
  await sourceMarker.click();
  await page.waitForURL(new RegExp('#' + sourceId + '$'));
  assert(await sourceDetails.isVisible(), 'A trailing prayer citation opens its source details');
  const researchDetails = page.locator('#lagos .profile-research');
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
    .locator('article.is-selected .profile-section:not(.prayer-only) .citation-marker')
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
  assert.equal(await page.locator('#lagos .profile-dates:visible').count(), 1);
  assert.match(
    await page.locator('#lagos .profile-dates').innerText(),
    /^Updated \d{1,2} \w{3} \d{4}( · review due)?$/,
  );
  assert.doesNotMatch(overviewText, /Church context checked|Researched |Last reviewed|Research date:/);
  assert.doesNotMatch(overviewText, DEVOTIONAL, 'World overview has no devotional text');
  assert.doesNotMatch(overviewText, /Christians and church life|Prayer focuses/);
  assert.equal(await page.locator('#lagos .christian-research:visible').count(), 0);
  assert.match(overviewText, /Place context[\s\S]*Key concerns[\s\S]*Research notes and sources/);
  assert.deepEqual(
    await page
      .locator('article.is-selected .profile-section:not(.prayer-only) .citation-marker')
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
  assert(kept.zoom >= 3);

  // Search by alias, then open with Enter.
  await page.getByRole('button', { name: 'All places', exact: true }).click();
  const search = page.getByRole('searchbox', { name: 'Search countries and cities' });
  assert(await search.evaluate((el) => el === document.activeElement));
  await search.fill('България');
  await search.press('Enter');
  await page.waitForURL(/#bulgaria$/);
  assert.match(await visibleText(page), /Country · population rank 110/i);
  await page.locator('#bulgaria a[data-place-link="sofia"]').click();
  await page.waitForURL(/#sofia$/);
  assert.match(await visibleText(page), /Boyana Church preserves frescoes from 1259/);
  assert(await page.locator('#sofia-caritas-outreach').isVisible());
  await overview.click();
  await page.waitForURL(/\?mode=overview#sofia$/);
  assert(await page.locator('#sofia-boyana-frescoes').isVisible());
  assert(await page.locator('#sofia-caritas-outreach').isHidden());
  await page.getByRole('button', { name: 'Christian prayer' }).click();
  await page.getByRole('button', { name: 'All places', exact: true }).click();

  await search.fill('saigon');
  assert.match(await page.locator('#search-status').innerText(), /1 place matches/);
  await search.press('Enter');
  await page.waitForURL(/#ho-chi-minh-city$/);
  assert(await page.locator('#ho-chi-minh-city-title').evaluate((el) => el === document.activeElement));
  const city = places.cities.find(({ id }) => id === 'ho-chi-minh-city');
  await waitView(
    page,
    (v, city) => Math.abs(v.longitude - city.longitude) < 0.001 && v.latitude === city.latitude,
    city,
  );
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
  await waitView(page, (v) => v.longitude > 40 && v.zoom > 1);
  const moved = await viewOf(page);
  assert(moved.longitude > start.longitude && moved.zoom > start.zoom, 'Arrow and plus keys rotate and zoom');
  assert(await page.locator('#globe-canvas').evaluate((el) => getComputedStyle(el).outlineStyle !== 'none'));
  await page.evaluate(() => window.prayerGlobeView.setView({ longitude: 3.31, latitude: 6.568, zoom: 3 }));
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
      const updates = article.querySelectorAll('.profile-dates');
      if (updates.length !== 1 || !/^Updated \d{1,2} \w{3} \d{4}( · review due)?$/.test(updates[0].innerText))
        throw new Error(id + ' does not show one Updated note');
      if (/Church context checked|Researched |Last reviewed|Research date:/.test(article.textContent))
        throw new Error(id + ' still contains a legacy date stamp');
      const focuses = article.querySelectorAll('.focus-list > li');
      if (focuses.length !== profile.items.length) throw new Error(id + ' omits prayer priorities');
      for (const [index, item] of profile.items.entries()) {
        const focus = focuses[index];
        if (
          focus.firstChild?.nodeType !== Node.TEXT_NODE ||
          focus.firstChild.textContent.trimEnd() !== item.prayerFocus
        )
          throw new Error(item.id + ' does not lead with its prayer priority');
        if (
          focus.querySelectorAll('.source-note-link').length !== new Set(item.sources.map((ref) => ref.sourceId)).size
        )
          throw new Error(item.id + ' omits trailing prayer citations');
        if (!focus.querySelector(`.focus-context[href="#${item.id}"]`))
          throw new Error(item.id + ' omits its trailing context link');
      }
      for (const item of profile.items.filter((row) => row.category === 'church')) {
        for (const field of ['title', 'summary', 'prayerFocus'])
          if (!text.includes(item[field])) throw new Error(`${id} does not display ${item.id} ${field}`);
        const element = document.getElementById(item.id);
        if (item.scope === 'country-context' && !element.querySelector('h4').innerText.includes('Country context'))
          throw new Error(item.id + ' omits its national scope');
        if (
          element.querySelectorAll('p > .citation-marker').length !==
          new Set(item.sources.map((ref) => ref.sourceId)).size
        )
          throw new Error(item.id + ' omits a source citation');
      }
      if (profile.christianResearch && !text.includes(profile.christianResearch.note))
        throw new Error(id + ' omits its Christian-only research scope');
    }
  }, profiles);
  const details = page.locator('article.profile').first().locator('details').first();
  assert(await details.count());
  await page.locator('#close-briefing').click();
  assert.equal(await page.locator('#profiles > *').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
}

async function mobile(browser, base, size, saveNativeTrace) {
  const errors = [];
  const context = await browser.newContext({ viewport: size, hasTouch: true, isMobile: true });
  await armTapTrace(context, saveNativeTrace ? size : undefined);
  const deepLink = base + '/prayer-globe/?mode=overview#tokyo';
  const portrait = size.height > size.width;
  const page = await open(context, portrait ? base + '/prayer-globe/' : deepLink, errors);
  await fixedViewport(page);
  if (portrait) {
    await page.locator('#place-list li').last().scrollIntoViewIfNeeded();
    assert(await page.locator('#briefing').evaluate((panel) => panel.scrollTop > 0));
    await fixedViewport(page);
    const info = page.getByRole('button', { name: 'Info', exact: true });
    await info.tap();
    const about = page.getByRole('dialog', { name: 'Sources and methods' });
    await about.locator('#globe-methods summary').first().tap();
    await about.locator('#globe-methods tbody tr').last().scrollIntoViewIfNeeded();
    assert(await about.evaluate((dialog) => dialog.scrollTop > 0));
    await about.getByRole('button', { name: 'Close', exact: true }).tap();
    await about.waitFor({ state: 'hidden' });
    assert(await info.evaluate((el) => el === document.activeElement));
    await fixedViewport(page);
    await page.goto(deepLink);
    await page.waitForFunction(() => window.prayerGlobeView);
  }
  await fixedViewport(page);
  assert(await page.locator('#tokyo').isVisible());
  if (portrait && size.width <= 820) {
    const sheetToggle = page.locator('#briefing-sheet-toggle');
    assert(await sheetToggle.isVisible(), 'The mobile briefing sheet has a visible size control');
    assert.equal(await sheetToggle.getAttribute('aria-expanded'), 'true');
    const stage = await page.locator('#globe').boundingBox();
    const expandedHeight = (await page.locator('#briefing').boundingBox()).height;
    assert(expandedHeight > stage.height * 0.75, 'The selected briefing opens with expanded reading space');
    await sheetToggle.tap();
    assert.equal(await sheetToggle.getAttribute('aria-expanded'), 'false');
    const compactHeight = (await page.locator('#briefing').boundingBox()).height;
    assert(compactHeight < expandedHeight * 0.6, 'The sheet can collapse to show more of the globe');
    await sheetToggle.tap();
    assert.equal(await sheetToggle.getAttribute('aria-expanded'), 'true');
  }
  for (const name of ['Zoom in', 'Zoom out', 'Automatic rotation', 'Reset view', 'All places']) {
    const target = await page.getByRole('button', { name, exact: true }).boundingBox();
    assert(target.width >= 32 && target.height >= 32, name + ' is an easy touch target');
  }
  assert.equal(await page.getByRole('button', { name: 'World overview' }).getAttribute('aria-pressed'), 'true');
  const stage = await page.locator('#globe').boundingBox();
  assert(stage.height >= 200, 'Globe keeps usable space');
  await page.getByRole('button', { name: 'Zoom in' }).tap();
  await waitView(page, (v) => v.zoom > 3);
  // A synthetic pinch can start a Chromium fling that consumes the next tap.
  const id = 'prayer-globe-mobile-mode';
  const button = 'Christian prayer';
  await traceTapFailure(
    { page, id, viewport: size, button, directory: traces, errors, saveNativeTrace },
    async (mark) => {
      await page.getByRole('button', { name: button }).tap();
      mark('tapped');
      await page.locator('body[data-mode="prayer"]').waitFor();
      mark('prayer mode');
      assert.match(await visibleText(page), /Prayer focuses/);
      assert.match(await visibleText(page), /Country context/);
      await page.screenshot({
        path: path.join(shots, `prayer-globe-${size.width}x${size.height}.png`),
        fullPage: false,
      });
    },
  );
  if (portrait && size.width <= 820) {
    const sheetToggle = page.locator('#briefing-sheet-toggle');
    await sheetToggle.tap();
    assert.equal(await sheetToggle.getAttribute('aria-expanded'), 'false');
  }
  if (portrait) {
    await page.getByRole('button', { name: 'Zoom out' }).tap();
    await waitView(page, (v) => v.zoom < 4);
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
    await waitView(page, (v) => v.zoom === 4);
    assert.match(page.url(), /#tokyo$/, 'Pinch zooms without opening another place');
    await session.detach();
  }
  if (!portrait) {
    await page.setViewportSize({ width: 320, height: 256 });
    await fixedViewport(page);
    const obstructed = await page.locator('#globe').evaluate((stage) => {
      const bounds = stage.getBoundingClientRect();
      const credit = stage.querySelector('.globe-credit').getBoundingClientRect();
      return [...stage.querySelectorAll('.globe-controls > button')]
        .filter((button) => {
          const { bottom, left, right, top, width, height } = button.getBoundingClientRect();
          return (
            top < bounds.top ||
            bottom > bounds.bottom ||
            left < bounds.left ||
            right > bounds.right ||
            (left < credit.right && right > credit.left && top < credit.bottom && bottom > credit.top) ||
            !button.contains(document.elementFromPoint(left + width / 2, top + height / 2))
          );
        })
        .map((button) => button.getAttribute('aria-label'));
    });
    assert.deepEqual(obstructed, [], 'All globe controls remain visible and reachable at 320x256');
    assert(
      await page.locator('.globe-controls').evaluate((controls) => {
        const { left, bottom } = controls.getBoundingClientRect();
        return document.elementFromPoint(left + 4, bottom - 12)?.id === 'globe-canvas';
      }),
      'The empty area beside the wrapped controls still reaches the globe',
    );
    await page.getByRole('button', { name: 'All places', exact: true }).tap();
    assert(await page.locator('#directory').isVisible());
    assert.equal(new URL(page.url()).hash, '');
    await fixedViewport(page);
  }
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
  const sheetToggle = page.locator('#briefing-sheet-toggle');
  await sheetToggle.tap();
  assert.equal(await sheetToggle.getAttribute('aria-expanded'), 'false');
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
  await waitView(page, (v) => v.zoom === 4);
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
  assert(await page.locator('#globe').isVisible());
  assert(await page.locator('#globe-loading').isVisible());
  assert.equal(await page.locator('article.profile').count(), 0);
  await page.getByRole('link', { name: 'Info', exact: true }).click();
  assert.equal(new URL(page.url()).hash, '#about');
  assert(await page.getByRole('link', { name: 'World Urbanization Prospects 2025' }).isVisible());
  await page.getByRole('link', { name: 'Main Branch home' }).first().click();
  assert.equal(page.url(), `${base}/`);
  await context.close();
}

async function itemLinks(browser, base) {
  const errors = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const added = await open(context, base + '/prayer-globe/?mode=overview#abidjan', errors);
  assert.equal(await added.locator('#profiles > *').count(), 1, 'A direct link mounts only its briefing');
  const city = places.cities.find(({ id }) => id === 'abidjan');
  const country = places.countries.find(({ id }) => id === city.countryId);
  const countryLink = added.locator('#abidjan .profile-links').getByRole('link', { name: country.name, exact: true });
  assert.equal(await countryLink.getAttribute('href'), `#${country.id}`);
  assert.equal(
    await countryLink.evaluate((link) => Boolean(link.nextSibling?.textContent.trim())),
    city.capital,
    'The city link shows the UN capital note when it is flagged',
  );
  const contextSummary = await added.locator('#abidjan-context-summary').textContent();
  assert.match(contextSummary, /\u00a0(?:\[\d+\])+$/, 'The context summary ends with its citation markers');
  assert.equal(
    contextSummary.replace(/\u00a0(?:\[\d+\])+$/, ''),
    profiles.find(({ placeId }) => placeId === city.id).context.summary,
  );
  await added.close();
  const page = await open(context, base + '/prayer-globe/#nigeria-society-1', errors);
  assert.match(await visibleText(page), /population rank 6/i, 'An item link opens its briefing');
  assert(await page.locator('#nigeria-society-1').isVisible());
  await page.locator('#nigeria .profile-links a').click();
  await page.waitForURL(/#lagos$/);
  assert.equal(await page.locator('#profiles > *').count(), 1, 'Switching places replaces the briefing');
  await page.goBack();
  await page.waitForURL(/#nigeria-society-1$/);
  assert.match(await visibleText(page), /population rank 6/i, 'Back to an item link restores its briefing');
  const measure = profiles.find(({ placeId }) => placeId === 'nigeria').measures[0];
  const measureFragment = `country_context_lagos_${measure.id}`;
  const linked = await open(context, `${base}/prayer-globe/#${measureFragment}`, errors);
  assert.equal(await linked.locator('#profiles > *').count(), 1);
  assert(await linked.locator(`#lagos .country-context-measures[open] [id="${measureFragment}"]`).isVisible());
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
  const context = await browser.newContext({
    viewport: { width: 1227, height: 870 },
    deviceScaleFactor: 1.5,
  });
  let releaseData;
  const dataReady = new Promise((resolve) => (releaseData = resolve));
  await context.route(
    '**/api/v1/*/prayer-globe',
    async (route) => {
      await dataReady;
      await route.continue();
    },
    { times: 1 },
  );
  let releaseModule;
  const ready = new Promise((resolve) => (releaseModule = resolve));
  await context.route(`**/${graphitiDirectory}/globe-browser.js`, async (route) => {
    await Promise.all([delay(6000), ready]);
    await route.continue();
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  try {
    await page.goto(base + '/prayer-globe/#lagos', { waitUntil: 'domcontentloaded' });
    const initialStage = await page.locator('#globe').boundingBox();
    assert(initialStage && initialStage.width > 0 && initialStage.height > 0, 'The placeholder reserves globe space');
    assert(await page.locator('#globe-loading').isVisible(), 'The globe placeholder appears before data loads');
    assert(await page.locator('#globe-toolbar').isHidden(), 'The unloaded controls are not visible');
    const placeholderSphere = await page.locator('.globe-loading-sphere').boundingBox();
    assert(
      placeholderSphere && placeholderSphere.width >= Math.min(initialStage.width, initialStage.height) * 0.75,
      'The placeholder sphere is large enough to match the globe scale',
    );
    releaseData();
    await page.locator('html[data-globe-data="service"]').waitFor();
    await page.locator('#lagos.is-selected h2').waitFor();
    assert(await page.locator('#globe-loading').isVisible(), 'The placeholder remains during renderer loading');
    assert.deepEqual(
      await page.locator('#globe').boundingBox(),
      initialStage,
      'Loading the data and directory does not move or resize the globe',
    );
    for (const viewport of [
      { width: 1440, height: 900, label: '1440x900' },
      { width: 1227, height: 870, label: '1227x870-1.5x' },
      { width: 390, height: 844, label: '390x844-1.5x' },
    ]) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.screenshot({ path: path.join(shots, `prayer-globe-loading-${viewport.label}.png`) });
    }
    const search = page.getByRole('searchbox', { name: 'Search countries and cities' });
    await search.fill('saigon');
    await page.locator('#place-list [data-place-link="ho-chi-minh-city"]').click();
    await page.locator('#ho-chi-minh-city-title:focus').waitFor();
    assert(await page.locator('#globe-loading').isVisible());
  } finally {
    releaseData();
    releaseModule();
  }
  await page.locator('html[data-globe-renderer="graphiti"]').waitFor();
  assert(await page.locator('.graphiti-globe > #globe-canvas').isVisible());
  assert(await page.locator('#ho-chi-minh-city-title:focus').count());
  const city = places.cities.find(({ id }) => id === 'ho-chi-minh-city');
  await waitView(
    page,
    (v, city) => Math.abs(v.longitude - city.longitude) < 0.001 && v.latitude === city.latitude,
    city,
  );
  await page.setViewportSize({ width: 1227, height: 870 });
  await delay(100);
  await page.screenshot({ path: path.join(shots, 'prayer-globe-1227x870.png') });
  assert.deepEqual(errors, []);
  await context.close();
}

async function contentRecovery(browser, base, status) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const expired = status === 409;
  const url = base + '/prayer-globe/?mode=overview#lagos';
  const expiredPath = '/api/v1/test-expired/prayer-globe';
  const contentRequests = [];
  let documentRequests = 0;
  try {
    if (expired) {
      await context.route(
        ({ pathname }) => pathname.endsWith('/shared/backend-config.js'),
        (route) =>
          route.fulfill({
            contentType: 'text/javascript',
            body: `window.MAIN_BRANCH_CONTENT = { origin: ${JSON.stringify(base)}, release: 'test-expired' };`,
          }),
        { times: 1 },
      );
    }
    await context.route('**/api/v1/*/prayer-globe', (route) => {
      const { pathname } = new URL(route.request().url());
      contentRequests.push(pathname);
      if (pathname === expiredPath || (!expired && contentRequests.length === 1)) return route.fulfill({ status });
      return route.continue();
    });
    const page = await context.newPage();
    page.on('request', (request) => {
      if (request.isNavigationRequest() && request.resourceType() === 'document') documentRequests++;
    });
    await page.goto(url);
    const message = expired
      ? 'This version is no longer available. Reload the page.'
      : 'Unable to load the globe and briefings.';
    const notice = page.locator('#globe-load-status').filter({ hasText: message });
    await notice.waitFor();
    assert((await notice.boundingBox()).height > 1, 'The failure message is visible, not clipped to a live region');
    assert(await page.locator('#globe-loading').isVisible(), 'Recovery keeps the globe placeholder visible');
    assert.equal(await page.locator('article.profile').count(), 0);
    assert.equal(documentRequests, 1, 'The error does not reload the document automatically');
    assert.equal(contentRequests.length, 1, 'The error does not fetch again automatically');
    const action = page.getByRole('button', { name: expired ? 'Reload page' : 'Retry' });
    assert.equal(await page.getByRole('button', { name: expired ? 'Retry' : 'Reload page' }).count(), 0);
    await action.press('Enter');
    await page.locator('#lagos.is-selected h2').waitFor();
    assert.equal(documentRequests, expired ? 2 : 1);
    assert.equal(contentRequests.length, 2);
    if (expired) {
      assert.equal(contentRequests[0], expiredPath);
      assert.notEqual(contentRequests[1], expiredPath);
    } else {
      assert.equal(contentRequests[0], contentRequests[1]);
    }
    assert.equal(page.url(), url);
    assert.equal(await page.locator('body').getAttribute('data-mode'), 'overview');
    assert(await action.isHidden());
  } finally {
    await context.close();
  }
}

async function rendererFailure(browser, base, mobile) {
  const context = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'reduce',
  });
  if (mobile) {
    await context.route(
      ({ pathname }) => pathname.endsWith(`/${graphitiDirectory}/adapter.js`),
      (route) =>
        route.fulfill({
          contentType: 'text/javascript',
          body: 'export function createGraphitiGlobe() { throw new Error("Test mount failure"); }',
        }),
    );
  } else {
    await context.route(`**/${graphitiDirectory}/globe-browser.js`, (route) => route.abort());
  }
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base + '/prayer-globe/?mode=overview#lagos');
  await page.locator('html[data-globe-data="service"]').waitFor();
  await page
    .getByRole('alert')
    .filter({ hasText: /interactive globe is unavailable.+search or the place list/ })
    .waitFor();
  assert(await page.locator('#globe').isVisible());
  assert(await page.locator('#globe-loading').isVisible(), 'A renderer error leaves the placeholder in place');
  assert.equal(await page.locator('canvas').count(), 0);
  assert.equal(await page.locator('html').getAttribute('data-globe-renderer'), null);
  await page.locator('#lagos.is-selected h2').waitFor();
  assert(await page.locator('#lagos-focus').isHidden());

  await page.getByRole('button', { name: 'Close briefing and show all places' }).click();
  const directory = page.getByRole('navigation', { name: 'All places' });
  await directory.locator('[data-place-link="lagos"]:focus').waitFor();
  const search = page.getByRole('searchbox', { name: 'Search countries and cities' });
  await search.fill('saigon');
  assert.equal(await directory.getByRole('link').count(), 1);
  await search.press('Enter');
  await page.locator('#ho-chi-minh-city-title:focus').waitFor();
  await page.waitForURL(/\?mode=overview#ho-chi-minh-city$/);
  await page.getByRole('button', { name: 'Christian prayer' }).click();
  assert(await page.locator('#ho-chi-minh-city-focus').isVisible());
  await page.waitForURL(/\/prayer-globe\/#ho-chi-minh-city$/);
  await page.goBack();
  await page.locator('#directory').waitFor();
  await directory.getByRole('link').click();
  await page.locator('#ho-chi-minh-city-title:focus').waitFor();
  assert.deepEqual(errors, []);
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

async function geometrySweep() {
  const asset = (name) => pathToFileURL(path.join(root, graphitiDirectory, name)).href;
  const { globeFeatures } = await import(asset('adapter.js'));
  const { globeAreaContains, projectGlobePolygon } = await import(asset('globe.js'));
  const areas = globeFeatures(features, []);
  const cap = Math.PI / 3;
  assert(
    areas.every(
      ({ geometry }) =>
        !globeAreaContains(projectGlobePolygon(geometry, { longitude: -65, latitude: 15 }), { x: 0, y: 0 }),
    ),
    'Sudan must not claim Atlantic water',
  );

  const longitudes = Array.from({ length: 12 }, (_, i) => -155 + i * 30);
  for (let latitude = -75; latitude <= 75; latitude += 30) {
    const views = latitude === 15 ? [...longitudes, -70, -60, 120, 125, 130] : longitudes;
    for (const longitude of views) {
      const totals = new Map();
      for (const { featureId, geometry } of areas) {
        let area = totals.get(featureId) ?? 0;
        for (const ring of projectGlobePolygon(geometry, { longitude, latitude })) {
          const twiceArea = ring.reduce((sum, { x, y }, i) => {
            const next = ring[(i + 1) % ring.length];
            return sum + x * next.y - next.x * y;
          }, 0);
          area += Math.abs(twiceArea) / 2;
        }
        totals.set(featureId, area);
      }
      for (const [id, area] of totals)
        assert(area <= cap, `${id} covers ${area} at ${longitude}, ${latitude} (cap ${cap})`);
    }
  }
}

browserTest(root, async ({ browser, base }) => {
  let saveNativeTrace;
  if (process.env.CHURCHTREE_TEST_QUARANTINE === 'report' && process.env.CHURCHTREE_TRACE_NATIVE_TAP === '1') {
    try {
      saveNativeTrace = await startNativeTapTrace(browser, traces);
    } catch (error) {
      console.error('Unable to start Prayer Globe native gesture trace:', error);
    }
  }
  const started = performance.now();
  await Promise.all([
    desktop(browser, base),
    keyboardAndList(browser, base),
    mobile(browser, base, { width: 390, height: 844 }, saveNativeTrace),
    mobile(browser, base, { width: 844, height: 390 }, saveNativeTrace),
    noScript(browser, base),
    itemLinks(browser, base),
    delayedMobileLinks(browser, base),
    dataSource(browser, base),
    contentRecovery(browser, base, 409),
    contentRecovery(browser, base, 503),
    rendererFailure(browser, base, false),
    rendererFailure(browser, base, true),
    home(browser, base),
  ]);
  await mobilePointerPicking(browser, base);
  await geometrySweep();
  console.log(`Prayer globe browser checks passed in ${((performance.now() - started) / 1000).toFixed(1)}s.`);
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
