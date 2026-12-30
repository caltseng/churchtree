const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
const browserTest = require('../scripts/browser-test.cjs');
const { timelineIdle, resizeGraph, timelineNode, openCatalogue, domainSpan } = require('../scripts/browser-state.cjs');
const repoRoot = path.resolve(__dirname, '../..');
const root = path.resolve(repoRoot, process.env.CHURCHTREE_TEST_ROOT || 'dist');
const output = path.join(repoRoot, '.tmp', 'browser-check');
const scenario = process.argv[2] || 'all';
if (!['all', 'interactive', 'fixtures'].includes(scenario)) throw new Error(`Unknown Explorer scenario: ${scenario}`);
fs.mkdirSync(output, { recursive: true });
async function openFilters(page) {
  const button = page.getByRole('button', { name: 'Filters', exact: true });
  if ((await button.getAttribute('aria-expanded')) === 'false') await button.click();
}
async function closeFilters(page) {
  const button = page.getByRole('button', { name: 'Filters', exact: true });
  if ((await button.getAttribute('aria-expanded')) === 'true') await button.click();
}
async function setView(page, value) {
  await openFilters(page);
  await page.getByRole('button', { name: value === 'horizontal' ? 'Horizontal' : 'Vertical', exact: true }).click();
  const orientation = value === 'horizontal' ? 'horizontal' : 'vertical';
  await page.locator(`#graph .graphiti-timeline[data-orientation="${orientation}"]`).waitFor();
}
const domain = (page) => page.evaluate(() => CHURCHTREE_TIMELINE.snapshot().domain);

async function assertTimelineDetailsPreserveView(page) {
  await openCatalogue(page);
  const before = await domain(page);
  await timelineNode(page, 'episcopal-church').click();
  assert.match(await page.locator('#details h2').innerText(), /Episcopal Church/);
  assert.equal(await page.locator('#branch').inputValue(), '');
  // Graphiti reveals an activated entry's card at its recorded date; details must not reset the zoom.
  const after = await domain(page);
  const span = before[1] - before[0];
  assert(Math.abs(after[1] - after[0] - span) < span / 1000, `Opening details keeps the zoom: ${before} -> ${after}`);
  const start = await page.evaluate(() => CHURCHTREE_DATA.nodes.find((n) => n.id === 'episcopal-church').start_year);
  assert(after[0] <= start && start <= after[1], 'The selected record stays in view');
}
async function assertExpandedCatalog(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  const families = ['Oriental Orthodox', 'Anabaptist', 'Pietist', 'Brethren', 'Evangelical'];
  const fixtures = Array.from({ length: 16 }, (_, i) => ({
    id: `coverage-fixture-${i}`,
    name: `Grace Church ${String(i).padStart(2, '0')}`,
    short_label: 'Grace',
    aliases: ['Shared Name', 'Grace Church 15'],
    tradition_family: families[i % families.length],
    start_year: 1840 + i,
    current_status: 'active',
  }));
  fixtures.at(-1).aliases.push('Grace’s Fellowship');
  await page.route(
    (url) => url.pathname.endsWith('/data/data.js'),
    async (route) => {
      const data = fs.readFileSync(path.join(root, 'data', 'data.js'), 'utf8');
      await route.fulfill({
        contentType: 'application/javascript',
        body: data + `\nwindow.CHURCHTREE_DATA.nodes.push(...${JSON.stringify(fixtures)});`,
      });
    },
  );
  await page.route(
    (url) => /\/api\/v1\/[^/]+\/(?:search|nodes\/coverage-fixture-\d+)$/.test(url.pathname),
    async (route) => {
      const requestURL = new URL(route.request().url());
      if (requestURL.pathname.endsWith('/search')) {
        const { query } = route.request().postDataJSON();
        let matches = [];
        if (query === 'shared name') matches = fixtures.map((node) => ({ id: node.id, rank: 1 }));
        else if (query === 'graces fellowship') matches = [{ id: fixtures.at(-1).id, rank: 1 }];
        else if (query === 'grace church 15') matches = [{ id: fixtures.at(-1).id, rank: 0 }];
        await route.fulfill({ json: matches });
      } else {
        const id = requestURL.pathname.split('/').at(-1);
        const record = fixtures.find((node) => node.id === id);
        await route.fulfill({ json: { record, citations: [], sources: [] } });
      }
    },
  );
  await page.goto(url);
  await timelineIdle(page);
  const search = page.locator('#search');
  const results = page.locator('#results');
  await page.getByRole('button', { name: 'Search church history' }).click();
  await search.fill('Grace Church 15');
  assert.match(await results.locator('button').first().textContent(), /Grace Church 15 · 1855–now/);
  await search.fill('GRACES   Fellowship');
  assert.match(await results.locator('button').first().textContent(), /Grace Church 15/);
  await search.fill('Shared Name');
  await search.press('Enter');
  assert(
    await results
      .locator('button')
      .first()
      .evaluate((button) => button === document.activeElement),
  );
  assert.equal(await page.locator('#search-status').textContent(), 'Showing 12 of 16 matches');
  await page.screenshot({ path: path.join(output, 'review-search-similar-names.png') });
  const more = page.getByRole('button', { name: 'Show more results' });
  await more.focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#search-status').textContent(), '16 matches');
  assert.match(await page.evaluate(() => document.activeElement.textContent), /Grace Church 12/);
  await results.getByRole('button', { name: /Grace Church 15/ }).click();
  // The loading placeholder already has the selected name; Trace ancestry appears only with the loaded record.
  await page.locator('#details').getByRole('button', { name: 'Trace ancestry', exact: true }).waitFor();
  assert.equal(await page.locator('#details h2').textContent(), 'Grace Church 15');
  assert.match(await page.locator('#details .badge').textContent(), /1855–now/);
  await openFilters(page);
  for (const family of families)
    assert(await page.locator('#branch option').filter({ hasText: family }).count(), family);
  for (const view of ['timeline', 'horizontal']) {
    await setView(page, view);
    await page.locator('#branch').selectOption('Brethren');
    await openCatalogue(page);
    const before = await domain(page);
    await timelineNode(page, 'coverage-fixture-3').click();
    assert.equal(await page.locator('#details h2').textContent(), 'Grace Church 03');
    assert.equal(await page.locator('#branch').inputValue(), 'Brethren');
    assert.deepEqual(await domain(page), before);
  }
  await page.close();
}
async function assertActiveStatus(browser, url) {
  const fixtures = ['active', 'merged', 'dissolved', 'unknown', undefined].map((status, i) => ({
    id: `status-${status || 'missing'}`,
    name: `Status ${status || 'missing'}`,
    tradition_family: 'Status fixtures',
    start_year: 100 + i * 600,
    ...(status ? { current_status: status } : {}),
  }));
  fixtures.push(
    ...[1, 2].map((i) => ({
      id: `status-group-${i}`,
      name: `Active grouped ${i}`,
      tradition_family: 'Status fixtures',
      start_year: 3700,
      current_status: 'active',
    })),
  );
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 320, height: 640 },
    { width: 844, height: 390 },
  ]) {
    const mobile = viewport.width < 1100;
    const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    try {
      await page.route(
        (url) => url.pathname.endsWith('/data/data.js'),
        (route) =>
          route.fulfill({
            contentType: 'application/javascript',
            body:
              fs.readFileSync(path.join(root, 'data', 'data.js'), 'utf8') +
              `\nwindow.CHURCHTREE_DATA.nodes.push(...${JSON.stringify(fixtures)});
                    window.CHURCHTREE_DATA.edges.push({id:'status-group-link',from_id:'status-group-1',to_id:'status-group-2',type:'continuation',year:3700});`,
          }),
      );
      await page.route(
        (url) => /\/api\/v1\/[^/]+\/nodes\/status-/.test(url.pathname),
        async (route) => {
          const id = new URL(route.request().url()).pathname.split('/').at(-1);
          await route.fulfill({
            json: { record: fixtures.find((node) => node.id === id), citations: [], sources: [] },
          });
        },
      );
      await page.goto(url);
      await timelineIdle(page);
      await openFilters(page);
      await page.locator('#branch').selectOption('Status fixtures');
      await closeFilters(page);
      await timelineIdle(page);
      await openCatalogue(page);
      const shown = await timelineNode(page).evaluateAll((items) =>
        items.map((item) => JSON.parse(item.dataset.gtAction)[1]),
      );
      assert.deepEqual(shown.sort(), fixtures.map(({ id }) => id).sort(), 'Every status fixture stays reachable');
      for (const theme of ['parchment', 'ink']) {
        await page.evaluate((value) => (document.documentElement.dataset.theme = value), theme);
        await openCatalogue(page);
        await timelineNode(page, 'status-active').press('Enter');
        await page.locator('#details h2', { hasText: 'Status active' }).waitFor();
        if (mobile) await page.getByRole('button', { name: 'Back to graph' }).click();
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  }
}
async function assertCoverageDiscovery(browser, url, mobile) {
  const page = await browser.newPage(
    mobile
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
      : { viewport: { width: 1440, height: 1000 } },
  );
  try {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(url);
    await timelineIdle(page);
    const hidden = ['church-of-jesus-christ-of-latter-day-saints', 'jehovahs-witnesses'];
    const retained = require('../../history/denominations/sets/us-coverage-restoration/nodes.json').filter((node) =>
      hidden.includes(node.id),
    );
    assert.deepEqual(retained.map((node) => node.id).sort(), hidden);
    assert(
      await page.evaluate((ids) => CHURCHTREE_DATA.nodes.every((node) => !ids.includes(node.id)), hidden),
      'Excluded records must not be sent in the graph',
    );
    const search = page.getByRole('button', { name: 'Search church history', exact: true });
    const results = page.locator('#results');
    for (const view of ['timeline', 'horizontal']) {
      await setView(page, view);
      await closeFilters(page);
      await openCatalogue(page);
      const graphIds = await timelineNode(page).evaluateAll((items) =>
        items.map((item) => JSON.parse(item.dataset.gtAction)[1]),
      );
      assert(graphIds.length, `${view} exposes its permitted records`);
      await page.getByRole('button', { name: 'Close key and lists' }).click();
      for (const { id, tradition_family } of retained) {
        assert.equal(await page.locator('#branch option').filter({ hasText: tradition_family }).count(), 0, view);
        assert(!graphIds.includes(id), `${view} exposed ${id}`);
      }
    }
    await setView(page, 'timeline');
    const filters = page.getByRole('button', { name: 'Filters', exact: true });
    if ((await filters.getAttribute('aria-expanded')) === 'true') await filters.click();
    await search.click();
    for (const { name, aliases } of retained) {
      for (const query of [name, ...aliases]) {
        await page.locator('#search').fill(query);
        await page.waitForFunction(() => {
          const status = document.querySelector('#search-status').textContent;
          return status && status !== 'Searching…';
        });
        const status = await page.locator('#search-status').textContent();
        const displayed = await results.locator('button').allTextContents();
        assert(
          displayed.length
            ? /^(?:[1-9]\d* match(?:es)?|Showing [1-9]\d* of [1-9]\d* matches)$/.test(status)
            : status === 'No matching entries.',
          `Searching for "${query}" did not complete successfully: ${JSON.stringify(status)}`,
        );
        for (const record of retained) {
          assert(
            !displayed.some((result) => result.split(' · ').includes(record.name)),
            `Searching for "${query}" exposed ${record.id}`,
          );
        }
      }
    }
    for (const view of ['timeline', 'horizontal']) {
      if ((await search.getAttribute('aria-expanded')) === 'true') await search.click();
      await setView(page, view);
      if ((await filters.getAttribute('aria-expanded')) === 'true') await filters.click();
      await search.click();
      await page.locator('#search').fill('Church of God');
      await results.getByRole('button', { name: /Church of God.*Anderson/ }).waitFor();
      const names = await results.locator('button').allTextContents();
      assert(
        names.some((name) => name.includes('Anderson')),
        names.join('\n'),
      );
      assert(
        names.some((name) => name.includes('Cleveland')),
        names.join('\n'),
      );
      assert(
        names.some((name) => name.includes('of Prophecy')),
        names.join('\n'),
      );
      const result = results.getByRole('button', { name: /Church of God.*Anderson/ });
      if (mobile) await result.tap();
      else await result.click();
      assert.equal(await page.locator('#details h2').innerText(), 'Church of God (Anderson, Indiana)');
      if (mobile) {
        const dialog = page.getByRole('dialog', { name: 'Historical details' });
        await dialog.waitFor();
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
      }
      const year = await page.evaluate(
        () => CHURCHTREE_DATA.nodes.find((node) => node.id === 'church-of-god-anderson').start_year,
      );
      const [from, to] = await domain(page);
      assert(from <= year && year <= to, `${view} reveals the selected date`);
    }
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

async function assertFixtures(browser, url) {
  await assertCoverageDiscovery(browser, url, false);
  await assertCoverageDiscovery(browser, url, true);
  await assertExpandedCatalog(browser, url);
  await assertActiveStatus(browser, url);
}

async function assertDefaultExplorer(page) {
  await page.locator('#graph .graphiti-timeline[data-orientation="vertical"]').waitFor();
  assert.equal(await page.locator('#branch').inputValue(), '');
  assert.equal(await page.locator('#orientation-vertical').getAttribute('aria-pressed'), 'true');
  const catholic = timelineNode(page, 'catholic-church');
  await page.screenshot({ path: path.join(output, 'review-default-timeline.png') });
  await openCatalogue(page);
  await catholic.press('Enter');
  assert.equal(await page.locator('#details h2').textContent(), 'Roman Catholic Church');
  const defaultDomain = await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot().domain);
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  assert(domainSpan(await domain(page)) < domainSpan(defaultDomain));
  await assertTimelineDetailsPreserveView(page);
  await openFilters(page);
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  assert.deepEqual(await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot().domain), defaultDomain);
  await page.locator('#orientation-horizontal').click();
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await assertTimelineDetailsPreserveView(page);
  await page.reload();
  await timelineIdle(page);
  await page.route(
    (url) => /\/api\/v1\/[^/]+\/nodes\/pca$/.test(url.pathname),
    async (route) => {
      const upstream = await route.fetch();
      const result = await upstream.json();
      result.record.key_figures = [
        {
          name: 'Person fixture',
          role: 'Role fixture',
          summary: 'Biographical context fixture',
          url: 'https://example.com/person',
          citations: [],
        },
      ];
      result.record.further_reading = [
        { title: 'Article fixture', snippet: 'Article context fixture', url: 'https://example.com/article' },
      ];
      result.record.key_documents = [
        {
          title: 'Document fixture',
          year: 1973,
          significance: 'Document context fixture',
          url: 'https://example.com/document',
          citations: [],
        },
      ];
      await route.fulfill({ response: upstream, json: result });
    },
  );
  assert(!(await page.locator('#search').isVisible()), 'Desktop search starts collapsed');
  await page.getByRole('button', { name: 'Search church history' }).click();
  await page.locator('#search').fill('PCA');
  await page.getByRole('button', { name: /^PCA ·/ }).click();
  await page.locator('#ancestry').waitFor();
  assert.match(await page.locator('#details').innerText(), /Why it formed/);
  assert(await page.locator('#details .badge').innerText());
  await openCatalogue(page);
  await timelineNode(page, 'pcus').click();
  await page.locator('#details h2', { hasText: 'Presbyterian Church in the United States' }).waitFor();
  assert(await page.locator('#details .badge').innerText());
  await timelineNode(page, 'pca').click();
  await page.getByRole('button', { name: 'Close key and lists' }).click();
  await page.getByRole('link', { name: 'Person fixture', exact: true }).waitFor();
  assert(await page.locator('#details a').count());
  assert(await page.getByRole('link', { name: 'Person fixture', exact: true }).count());
  assert.match(await page.locator('#details').innerText(), /Biographical context fixture/);
  assert.match(await page.locator('#details').innerText(), /Article context fixture/);
  assert.match(await page.locator('#details').innerText(), /Document context fixture/);
  await page.getByRole('button', { name: 'Trace ancestry' }).click();
  const clear = page.getByRole('button', { name: 'Clear PCA ancestry' });
  await clear.waitFor();
  assert.equal(new URL(page.url()).searchParams.get('ancestry'), 'pca');
  assert.equal(await page.locator('#graph svg[data-renderer]').count(), 0, 'Ancestry stays in the Graphiti calendar');
  await page.screenshot({ path: path.join(output, 'review-ancestry.png') });
  await clear.click();
  await clear.waitFor({ state: 'hidden' });
}

async function assertTimelineAndLayout(page) {
  const catholic = timelineNode(page, 'catholic-church');
  const families = await page
    .locator('#branch option')
    .evaluateAll((options) => options.map((o) => o.value).filter(Boolean));
  await openFilters(page);
  await page.locator('#branch').selectOption('Baptist');
  await setView(page, 'timeline');
  const initial = await domain(page);
  const plot = page.locator('#graph .gt-viewport');
  const box = await plot.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.5);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -300);
  await page.keyboard.up('Control');
  await page.waitForFunction((span) => {
    const [start, end] = CHURCHTREE_TIMELINE.snapshot().domain;
    return end - start < span;
  }, domainSpan(initial));
  const zoomed = await domain(page);
  await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
  assert(domainSpan(await domain(page)) > domainSpan(zoomed));
  await page.screenshot({ path: path.join(output, 'review-timeline.png') });
  await setView(page, 'horizontal');
  const horizontalInitial = await domain(page);
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  assert(domainSpan(await domain(page)) < domainSpan(horizontalInitial));
  await openCatalogue(page);
  const edge = page.locator('#graph .gt-lists-index button[data-gt-action=\'["edge","triennial-to-sbc-1845"]\']');
  await edge.press('Enter');
  await page.locator('#details h3', { hasText: 'Evidence' }).waitFor();
  const [start, end] = await domain(page);
  assert(start <= 1845 && end >= 1845, 'The list brings the relationship date into view');
  await page.screenshot({ path: path.join(output, 'review-horizontal.png') });
  await page.getByRole('button', { name: 'Close key and lists' }).click();
  await openFilters(page);
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  assert.deepEqual(await domain(page), initial);
  await page.screenshot({ path: path.join(output, 'review-horizontal-initial.png') });
  await setView(page, 'timeline');
  await page.getByRole('button', { name: 'Search church history' }).click();
  await page.locator('#search').fill('OPC');
  await page.getByRole('button', { name: /^OPC ·/ }).click();
  await timelineIdle(page);
  const revealDomain = await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot().domain);
  const selectedYear = await page.evaluate(() => CHURCHTREE_DATA.nodes.find((node) => node.id === 'opc').start_year);
  assert(
    revealDomain[0] < selectedYear && revealDomain[1] > selectedYear,
    'Search must bring the selected date into view',
  );
  await openCatalogue(page);
  assert.equal(await timelineNode(page, 'opc').getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: 'Close key and lists' }).click();
  await openFilters(page);
  await page.getByRole('button', { name: 'Date range', exact: true }).click();
  await page.locator('#year-from').fill('2000');
  await page.locator('#year-to').fill('1800');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  assert.match(await page.locator('#period-error').innerText(), /start earlier/);
  await page.locator('#year-from').fill('1800');
  await page.locator('#year-to').fill('2000');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  assert.equal(await page.locator('#period-error').innerText(), '');
  const verticalBefore = await page.evaluate(() => {
    const d = CHURCHTREE_TIMELINE.snapshot().domain;
    return d[1] - d[0];
  });
  const verticalBox = await plot.boundingBox();
  await page.mouse.move(verticalBox.x + verticalBox.width * 0.65, verticalBox.y + verticalBox.height * 0.6);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -300);
  await page.keyboard.up('Control');
  await page.waitForFunction((span) => {
    const d = CHURCHTREE_TIMELINE.snapshot().domain;
    return d[1] - d[0] < span * 0.99;
  }, verticalBefore);
  await timelineIdle(page);
  await openFilters(page);
  await page.locator('#branch').selectOption('');
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await resizeGraph(page, { width: 1280, height: 800 });
  assert(await page.evaluate(() => document.body.scrollHeight <= innerHeight));
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const before = await page.locator('#details').evaluate((el) => el.clientWidth);
  await page.locator('#splitter').focus();
  await page.keyboard.press('ArrowLeft');
  assert((await page.locator('#details').evaluate((el) => el.clientWidth)) > before);
  await page.screenshot({ path: path.join(output, 'review-desktop.png') });
  await setView(page, 'horizontal');
  await page.locator('#branch').selectOption('Presbyterian');
  await closeFilters(page);
  assert.equal(
    await page.locator('#orientation-horizontal').getAttribute('aria-pressed'),
    'true',
    'Changing branch should preserve the timeline orientation',
  );
  await openCatalogue(page);
  assert.equal(await catholic.count(), 0);
  await page.getByRole('button', { name: 'Close key and lists' }).click();
  assert.equal(await page.locator('#branch').inputValue(), 'Presbyterian');
  assert.equal(Math.round((await domain(page))[0]), 1560);
  await openFilters(page);
  await page.locator('#branch').selectOption('Catholic');
  await closeFilters(page);
  await openCatalogue(page);
  await catholic.click();
  assert.equal(await page.locator('#details h2').textContent(), 'Roman Catholic Church');
  await page.getByRole('button', { name: 'Close key and lists' }).click();
  assert(await page.getByRole('button', { name: 'Zoom in', exact: true }).isEnabled());
  for (const width of [1100, 1440]) {
    await resizeGraph(page, { width, height: 800 });
    assert(await page.locator('#splitter').isVisible(), 'Desktop split view must remain available');
    assert(await page.locator('#mobile-open-details').isVisible());
    assert.equal(await page.locator('#details').evaluate((el) => el.parentElement.tagName), 'MAIN');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  const info = page.getByRole('button', { name: 'Details', exact: true });
  await info.click();
  assert(!(await page.locator('#details').isVisible()));
  await info.click();
  assert(await page.locator('#details').isVisible());
  return families.length;
}

browserTest(
  root,
  async ({ browser, base }) => {
    const url = `${base}/church-history/`;
    if (scenario === 'fixtures') {
      await assertFixtures(browser, url);
      console.log('Explorer coverage discovery, expanded catalogue and active status: passed');
      return;
    }
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(url);
    await assertDefaultExplorer(page);
    const families = await assertTimelineAndLayout(page);
    assert.deepEqual(errors, []);
    await page.close();
    if (scenario === 'all') await assertFixtures(browser, url);
    console.log(
      JSON.stringify({
        passed: true,
        families,
        browserErrors: errors,
      }),
    );
  },
  { headless: !process.env.HEADED },
).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
