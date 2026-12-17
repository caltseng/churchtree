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
  const layout = page.locator('#layout');
  const option = value === 'lineage' ? 'lineage' : 'timeline';
  if ((await layout.inputValue()) !== option) await layout.selectOption(option);
  if (value === 'lineage') await page.locator('#graph svg[data-renderer]').waitFor();
  if (value !== 'lineage') {
    await page.getByRole('button', { name: value === 'horizontal' ? 'Horizontal' : 'Vertical', exact: true }).click();
    const orientation = value === 'horizontal' ? 'horizontal' : 'vertical';
    await page.locator(`#graph .graphiti-timeline[data-orientation="${orientation}"]`).waitFor();
  }
}
const domain = (page) => page.evaluate(() => CHURCHTREE_TIMELINE.snapshot().domain);

async function assertTimelineDetailsPreserveView(page) {
  await openCatalogue(page);
  const before = await domain(page);
  await timelineNode(page, 'episcopal-church').click();
  assert.match(await page.locator('#details h2').innerText(), /Episcopal Church/);
  assert.equal(await page.locator('#branch').inputValue(), '');
  assert.deepEqual(await domain(page), before);
}
async function noOverlap(page, selector = '.node') {
  const boxes = await page.locator(selector).evaluateAll((items) =>
    items.map((item) => ({
      ...item.getBoundingClientRect().toJSON(),
      record: item.getAttribute('data-members') || item.getAttribute('data-id'),
    })),
  );
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i],
        b = boxes[j];
      assert(
        !(a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top),
        `Overlapping nodes ${JSON.stringify(a)}, ${JSON.stringify(b)}`,
      );
    }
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
  assert.match(await results.locator('button').first().textContent(), /Grace Church 15/);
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
  assert.equal(await page.locator('#details h2').textContent(), 'Grace Church 15');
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
  await openFilters(page);
  await page.locator('#branch').selectOption('');
  await setView(page, 'lineage');
  await page.locator('[data-id="family:Oriental Orthodox"]').waitFor();
  await noOverlap(page, '#graph .node rect');
  await page.screenshot({ path: path.join(output, 'review-lineage-new-families.png') });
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
      await setView(page, 'lineage');
      assert.match(await page.locator('.legend').textContent(), /Bold border: recorded as active today/);
      assert(await page.locator('.legend-active').isVisible());
      const activeNode = page.locator('#graph .node[data-id="status-active"]');
      await activeNode.waitFor();
      assert.equal(await page.locator('#graph .node.active').count(), 3);
      for (const theme of ['parchment', 'ink']) {
        await page.evaluate((value) => (document.documentElement.dataset.theme = value), theme);
        for (const fixture of fixtures.slice(0, 5)) {
          const node = page.locator(`#graph .node[data-id="${fixture.id}"]`);
          assert.equal(/active today/.test(await node.getAttribute('aria-label')), fixture.current_status === 'active');
        }
        await activeNode.press('Enter');
        assert.equal(await page.locator('#details h2').textContent(), 'Status active');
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
    for (const view of ['timeline', 'horizontal', 'lineage']) {
      await setView(page, view);
      if (view !== 'lineage') {
        await closeFilters(page);
        await openCatalogue(page);
      }
      const graphIds =
        view === 'lineage'
          ? await page.locator('#graph .node').evaluateAll((items) => items.map((item) => item.dataset.id))
          : await timelineNode(page).evaluateAll((items) => items.map((item) => JSON.parse(item.dataset.gtAction)[1]));
      assert(graphIds.length, `${view} exposes its permitted records`);
      if (view !== 'lineage') await page.getByRole('button', { name: 'Close key and lists' }).click();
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
        const displayed = await results.locator('button').allTextContents();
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
  assert.equal(await page.locator('#layout').inputValue(), 'timeline');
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
  assert.equal(await page.locator('#layout').inputValue(), 'timeline');
  await page.locator('#orientation-horizontal').click();
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await assertTimelineDetailsPreserveView(page);
  await page.reload();
  await setView(page, 'lineage');
  await page.locator('[data-id="family:Presbyterian"]').waitFor();
  const overviewBox = await page.locator('#graph').boundingBox();
  await page.mouse.move(overviewBox.x + overviewBox.width / 2, overviewBox.y + overviewBox.height / 2);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -200);
  await page.keyboard.up('Control');
  await page.waitForFunction(() => CHURCHTREE_GRAPH.snapshot().scale > 1.5);
  assert(
    (await page.evaluate(() => CHURCHTREE_GRAPH.snapshot().scale)) > 1.5,
    'Desktop Ctrl+wheel zooms spatial overview',
  );
  const spatialBefore = await page.evaluate(() => CHURCHTREE_GRAPH.snapshot());
  const dragPoint = await page.locator('#graph').evaluate((el) => {
    const r = el.getBoundingClientRect();
    for (let y = r.top + 8; y < r.bottom - 20; y += 20)
      for (let x = r.left + 80; x < r.right - 20; x += 20) {
        const hit = document.elementFromPoint(x, y);
        if (el.contains(hit) && !hit.closest('.node,.link')) return { x, y };
      }
    throw Error('No background point');
  });
  await page.mouse.move(dragPoint.x, dragPoint.y);
  await page.mouse.down();
  await page.mouse.move(dragPoint.x - 60, dragPoint.y, { steps: 6 });
  await page.mouse.up();
  assert(
    (await page.evaluate(() => CHURCHTREE_GRAPH.snapshot().left)) > spatialBefore.left + 40,
    'Desktop background drag pans overview ' +
      JSON.stringify({ spatialBefore, after: await page.evaluate(() => CHURCHTREE_GRAPH.snapshot()) }),
  );
  await page.locator('#graph').focus();
  await page.keyboard.press('-');
  assert(
    (await page.evaluate(() => CHURCHTREE_GRAPH.snapshot().scale)) < spatialBefore.scale,
    'Keyboard minus zooms the spatial graph',
  );
  await page.keyboard.press('0');
  assert(
    Math.abs((await page.evaluate(() => CHURCHTREE_GRAPH.snapshot().scale)) - 1) < 1e-9,
    'Keyboard zero resets spatial zoom',
  );
  await page.reload();
  await setView(page, 'lineage');
  await page.locator('[data-id="family:Presbyterian"]').waitFor();
  await noOverlap(page);
  await page.screenshot({ path: path.join(output, 'review-overview.png') });
  await page.getByRole('button', { name: 'Presbyterian', exact: true }).click();
  assert.equal(
    await page.locator('#layout').inputValue(),
    'timeline',
    'Overview drill-in should open the detailed timeline',
  );
  await page.screenshot({ path: path.join(output, 'review-branch-timeline.png') });
  await setView(page, 'lineage');
  const branchPositions = await page
    .locator('.node:not(.context)')
    .evaluateAll((ns) => ns.map((n) => n.getAttribute('transform')));
  assert(new Set(branchPositions.map((t) => t.split(',')[0])).size > 1, 'Branches must not form a single column');
  await page.screenshot({ path: path.join(output, 'review-branch-lineage.png') });
  await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
  const grouped = await page.locator('.node').count();
  assert(await page.locator('.context').count());
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  assert((await page.locator('.node').count()) > grouped);
  await noOverlap(page);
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
  await page.locator('[data-id="pcus"]').click();
  assert(await page.locator('#details .badge').innerText());
  await page.locator('[data-id="pca"]').click();
  await page.getByRole('link', { name: 'Person fixture', exact: true }).waitFor();
  assert(await page.locator('#details a').count());
  assert(await page.getByRole('link', { name: 'Person fixture', exact: true }).count());
  assert.match(await page.locator('#details').innerText(), /Biographical context fixture/);
  assert.match(await page.locator('#details').innerText(), /Article context fixture/);
  assert.match(await page.locator('#details').innerText(), /Document context fixture/);
  await page.getByRole('button', { name: 'Trace ancestry' }).click();
  assert(await page.locator('.context').count());
  await noOverlap(page);
}

async function assertTimelineAndLayout(page) {
  const catholic = timelineNode(page, 'catholic-church');
  const families = await page
    .locator('#branch option')
    .evaluateAll((options) => options.map((o) => o.value).filter(Boolean));
  for (const family of families) {
    await openFilters(page);
    await page.locator('#branch').selectOption(family);
    await setView(page, 'lineage');
    await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
    await noOverlap(page);
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await noOverlap(page);
  }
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
  await setView(page, 'lineage');
  await openFilters(page);
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await resizeGraph(page, { width: 1280, height: 800 });
  assert(await page.evaluate(() => document.body.scrollHeight <= innerHeight));
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const before = await page.locator('#details').evaluate((el) => el.clientWidth);
  await page.locator('#splitter').focus();
  await page.keyboard.press('ArrowLeft');
  assert((await page.locator('#details').evaluate((el) => el.clientWidth)) > before);
  // Graphiti assigns each ordered card its own column; the overview pans inside the graph pane.
  assert(
    await page.evaluate(() => {
      const graph = document.getElementById('graph');
      return (
        graph.getBoundingClientRect().right <= innerWidth &&
        graph.scrollWidth > graph.clientWidth &&
        getComputedStyle(graph).overflowX !== 'visible'
      );
    }),
  );
  await page.screenshot({ path: path.join(output, 'review-desktop.png') });
  await setView(page, 'horizontal');
  await setView(page, 'lineage');
  await openFilters(page);
  await page.locator('#branch').selectOption('');
  await page.getByRole('button', { name: 'Presbyterian', exact: true }).click();
  assert.equal(
    await page.locator('#orientation-horizontal').getAttribute('aria-pressed'),
    'true',
    'Drill-in should preserve the last timeline orientation',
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
