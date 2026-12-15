const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
const browserTest = require('./browser-test.cjs');
const { timelineIdle, resizeGraph } = require('./browser-state.cjs');
const repoRoot = path.resolve(__dirname, '../..');
const root = path.resolve(repoRoot, process.env.CHURCHTREE_TEST_ROOT || 'dist');
const output = path.join(repoRoot, '.tmp', 'browser-check');
fs.mkdirSync(output, { recursive: true });
async function openFilters(page) {
  const button = page.getByRole('button', { name: 'Filters', exact: true });
  if ((await button.getAttribute('aria-expanded')) === 'false') await button.click();
}
async function setView(page, value) {
  await openFilters(page);
  await page.locator('#layout').selectOption(value === 'lineage' ? 'lineage' : 'timeline');
  if (value === 'lineage') await page.locator('#graph svg[data-renderer]').waitFor();
  if (value !== 'lineage')
    await page.getByRole('button', { name: value === 'horizontal' ? 'Horizontal' : 'Vertical', exact: true }).click();
}
async function assertTimelineDetailsPreserveView(page) {
  const node = page.locator('#graph .node[data-id="episcopal-church"]');
  await node.scrollIntoViewIfNeeded();
  const snapshot = () =>
    page.evaluate(() => {
      const { domain, scale } = CHURCHTREE_TIMELINE.snapshot();
      return { domain, scale };
    });
  const before = await snapshot();
  await node.click();
  assert.match(await page.locator('#details h2').innerText(), /Episcopal Church/);
  assert.equal(await page.locator('#branch').inputValue(), '');
  assert.deepEqual(await snapshot(), before);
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
  await page.locator('#graph .time-node').first().waitFor();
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
    const node = page.locator('#graph [data-id="coverage-fixture-3"]');
    await node.waitFor();
    const fill = await node
      .locator('rect')
      .first()
      .evaluate((rect) => getComputedStyle(rect).fill);
    assert(fill && fill !== 'none', `${view} styles a new family's node`);
    const snapshot = () =>
      page.evaluate(() => {
        const { domain, scale } = CHURCHTREE_TIMELINE.snapshot();
        return { domain, scale };
      });
    const before = await snapshot();
    await node.click();
    assert.equal(await page.locator('#details h2').textContent(), 'Grace Church 03');
    assert.equal(await page.locator('#branch').inputValue(), 'Brethren');
    assert.deepEqual(await snapshot(), before);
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
      await page.locator('#graph .node').first().waitFor();
      assert.match(await page.locator('.legend').textContent(), /Bold border: recorded as active today/);
      assert(await page.locator('.legend-active').isVisible());
      for (const theme of ['parchment', 'ink']) {
        await page.evaluate((value) => (document.documentElement.dataset.theme = value), theme);
        for (const view of ['timeline', 'horizontal']) {
          await setView(page, view);
          await page.locator('#branch').selectOption('Status fixtures');
          const filters = page.getByRole('button', { name: 'Filters', exact: true });
          if ((await filters.getAttribute('aria-expanded')) === 'true') await filters.click();
          await page.evaluate(() => CHURCHTREE_TIMELINE.reset());
          const activeWidth = await page
            .locator('#graph [data-id="status-active"] rect')
            .evaluate((el) => parseFloat(getComputedStyle(el).strokeWidth));
          const unknownWidth = await page
            .locator('#graph [data-id="status-unknown"] rect')
            .evaluate((el) => parseFloat(getComputedStyle(el).strokeWidth));
          assert(activeWidth >= 3 && activeWidth > unknownWidth, 'Unselected active entries have a heavier border');
          const group = page.locator('#graph .aggregate[data-members*="status-group-1"]');
          await page.evaluate(() => CHURCHTREE_TIMELINE.reveal('status-group-1'));
          await group.waitFor();
          assert(
            !(await group.evaluate((el) => el.classList.contains('active'))),
            'Even all-active clusters are not bodies',
          );
          assert(!/active today/.test(await group.getAttribute('aria-label')));
          if (viewport.width !== 1440 || theme !== 'parchment' || view !== 'timeline') {
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            assert((await page.locator('#graph').boundingBox()).height >= 160);
            continue;
          }
          for (const fixture of fixtures.slice(0, 5)) {
            await page.evaluate((id) => CHURCHTREE_TIMELINE.reveal(id), fixture.id);
            const node = page.locator(`#graph .node[data-id="${fixture.id}"]`);
            await node.waitFor();
            const active = fixture.current_status === 'active';
            assert.equal(
              await node.evaluate((el) => el.classList.contains('active')),
              active,
              `${viewport.width}/${theme}/${view}/${fixture.id}`,
            );
            assert.equal(/active today/.test(await node.getAttribute('aria-label')), active);
          }
          await page.evaluate(() => CHURCHTREE_TIMELINE.reveal('status-active'));
          const node = page.locator('#graph .node[data-id="status-active"]');
          await node.scrollIntoViewIfNeeded();
          const strokeWidth = () => node.locator('rect').evaluate((el) => parseFloat(getComputedStyle(el).strokeWidth));
          const selectedWidth = await strokeWidth();
          assert(selectedWidth >= 4, 'Active emphasis survives selection');
          await node.focus();
          await page.keyboard.press('Tab');
          await page.keyboard.press('Shift+Tab');
          assert(await node.evaluate((el) => el === document.activeElement));
          assert((await strokeWidth()) > selectedWidth, 'Keyboard focus is distinct from active/selected emphasis');
          const before = await page.evaluate(() => {
            const { domain, scale } = CHURCHTREE_TIMELINE.snapshot();
            return { domain, scale, branch: document.getElementById('branch').value };
          });
          await page.screenshot({ path: path.join(output, `review-active-${viewport.width}-${theme}-${view}.png`) });
          await page.keyboard.press('Enter');
          assert.equal(await page.locator('#details h2').textContent(), 'Status active');
          if (mobile) {
            await page.getByRole('dialog', { name: 'Historical details' }).waitFor();
            await page.keyboard.press('Escape');
            await page.getByRole('dialog', { name: 'Historical details' }).waitFor({ state: 'hidden' });
          }
          assert.deepEqual(
            await page.evaluate(() => {
              const { domain, scale } = CHURCHTREE_TIMELINE.snapshot();
              return { domain, scale, branch: document.getElementById('branch').value };
            }),
            before,
          );
          assert(await node.evaluate((el) => el.classList.contains('active')));
          assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          assert((await page.locator('#graph').boundingBox()).height >= 160);
        }
      }
      await setView(page, 'lineage');
      assert.equal(await page.locator('#graph .node.active').count(), 3);
      assert.match(await page.locator('#graph [data-id="status-active"]').getAttribute('aria-label'), /active today/);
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
    await page.locator('#graph .time-node').first().waitFor();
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
      await page.locator('#graph .node').first().waitFor();
      const graphIds = await page
        .locator('#graph .node')
        .evaluateAll((items) =>
          items.flatMap((item) => [
            item.getAttribute('data-id'),
            ...(item.getAttribute('data-members')?.split(',') ?? item.__data__?.members ?? []),
          ]),
        );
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
      await page.locator('#graph .node.selected').first().waitFor();
      const selected = await page.locator('#graph .node.selected').first().getAttribute('data-members');
      assert(selected?.split(',').includes('church-of-god-anderson'), view);
    }
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

browserTest(
  root,
  async ({ browser, server }) => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/church-history/`);
    await page.locator('#graph svg[aria-label^="Proportional timeline"]').waitFor();
    assert.equal(await page.locator('#layout').inputValue(), 'timeline');
    assert.equal(await page.locator('#branch').inputValue(), '');
    assert.equal(await page.locator('#orientation-vertical').getAttribute('aria-pressed'), 'true');
    const catholic = page.locator('#graph [data-id="catholic-church"]');
    const catholicDate = await catholic.locator('.date').textContent();
    assert(catholicDate.trim(), 'Timeline node has a date label');
    assert.equal(await page.locator('#graph .context, #graph .horizontal-origin').count(), 0);
    assert(
      await page
        .locator('#graph path.link')
        .evaluateAll((links) =>
          links.every(({ __data__: edge }) => ![edge.a.id, edge.b.id].includes('catholic-church')),
        ),
    );
    await page.screenshot({ path: path.join(output, 'review-default-timeline.png') });
    await catholic.focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#details h2').textContent(), 'Roman Catholic Church');
    const defaultDomain = await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot().domain);
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await page.waitForFunction(() => CHURCHTREE_TIMELINE.snapshot().scale >= 1.7);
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
    const initial = await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot());
    assert(initial.clusters.some((c) => c.count > 1));
    assert(initial.clusters.every((c) => c.title && !/^\d+ (records|entries)$/.test(c.title)));
    assert(initial.clusters.some((c) => c.title === 'Baptist and Separatist beginnings'));
    const clusterLabels = await page.locator('.time-node.aggregate .time-label').allTextContents();
    assert(clusterLabels.every((title) => /Baptist/.test(title)));
    const timeline = await page.locator('#graph svg').elementHandle();
    const box = await page.locator('#graph').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.7);
    await page.mouse.wheel(0, -2000);
    await page.waitForFunction((scale) => CHURCHTREE_TIMELINE.snapshot().scale > scale, initial.scale);
    await timelineIdle(page);
    assert(await timeline.evaluate((svg) => svg.isConnected), 'Switching views does not redraw during the first zoom');
    await timeline.dispose();
    const zoomed = await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot());
    assert(zoomed.scale > initial.scale);
    assert(zoomed.clusters.length > initial.clusters.length, 'Zoom must disclose additional nodes');
    await noOverlap(page);
    await page.mouse.wheel(0, 2000);
    await page.waitForFunction((scale) => CHURCHTREE_TIMELINE.snapshot().scale < scale, zoomed.scale);
    await timelineIdle(page);
    const collapsed = await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot());
    assert(collapsed.clusters.length < zoomed.clusters.length, 'Zoom out must collapse nearby records');
    await page.screenshot({ path: path.join(output, 'review-timeline.png') });
    await setView(page, 'horizontal');
    await timelineIdle(page);
    const horizontalInitial = await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot());
    assert(
      await page.locator('#graph').evaluate((el) => el.scrollWidth <= el.clientWidth + 2),
      'Horizontal overview should fit the complete date range',
    );
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    assert(await page.locator('#graph').evaluate((el) => el.scrollWidth > el.clientWidth));
    const horizontalBox = await page.locator('#graph').boundingBox();
    await page.mouse.move(horizontalBox.x + horizontalBox.width * 0.65, horizontalBox.y + horizontalBox.height * 0.6);
    const beforeScroll = await page.locator('#graph').evaluate((el) => el.scrollLeft);
    await page.keyboard.down('Shift');
    await page.mouse.wheel(0, 300);
    await page.keyboard.up('Shift');
    await page.waitForFunction((left) => document.getElementById('graph').scrollLeft > left, beforeScroll);
    assert((await page.locator('#graph').evaluate((el) => el.scrollLeft)) > beforeScroll);
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    const horizontalZoomed = await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot());
    assert(horizontalZoomed.clusters.length > horizontalInitial.clusters.length);
    await noOverlap(page);
    assert(
      (await page.locator('.horizontal-node .date').allTextContents()).every(
        (label) => !/(entries|records)/.test(label),
      ),
    );
    await page.screenshot({ path: path.join(output, 'review-horizontal.png') });
    await openFilters(page);
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    assert.equal((await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot())).scale, 1);
    await page.screenshot({ path: path.join(output, 'review-horizontal-initial.png') });
    await openFilters(page);
    await page.locator('#branch').selectOption('');
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    assert(await page.locator('#graph').evaluate((el) => el.scrollWidth > el.clientWidth));
    const dragNode = page.locator('#graph .horizontal-node[data-id]').first();
    await dragNode.scrollIntoViewIfNeeded();
    const dragNodeBox = await dragNode.boundingBox();
    const beforeDrag = await page.locator('#graph').evaluate((el) => el.scrollLeft);
    const detailsBeforeDrag = await page.locator('#details h2').textContent();
    await page.mouse.move(dragNodeBox.x + dragNodeBox.width / 2, dragNodeBox.y + dragNodeBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(dragNodeBox.x + dragNodeBox.width / 2 - 60, dragNodeBox.y + dragNodeBox.height / 2, {
      steps: 6,
    });
    await page.mouse.up();
    await page.waitForFunction((left) => document.getElementById('graph').scrollLeft > left + 40, beforeDrag);
    const draggedNodeId = await dragNode.getAttribute('data-id');
    const draggedNodeName = await page.evaluate(
      (id) => CHURCHTREE_DATA.nodes.find((node) => node.id === id).name,
      draggedNodeId,
    );
    assert.equal(
      await page.locator('#details h2').textContent(),
      detailsBeforeDrag,
      'Dragging a node pans without activating it',
    );
    await dragNode.click();
    assert.equal(
      await page.locator('#details h2').textContent(),
      draggedNodeName,
      'A regular node click still activates it',
    );
    const dragGraphBox = await page.locator('#graph').boundingBox();
    const nodeBeforeOutsideDrag = await dragNode.boundingBox();
    const detailsBeforeOutsideDrag = await page.locator('#details h2').textContent();
    await page.mouse.move(
      nodeBeforeOutsideDrag.x + nodeBeforeOutsideDrag.width / 2,
      nodeBeforeOutsideDrag.y + nodeBeforeOutsideDrag.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      dragGraphBox.x + dragGraphBox.width + 10,
      nodeBeforeOutsideDrag.y + nodeBeforeOutsideDrag.height / 2,
      { steps: 8 },
    );
    await page.mouse.up();
    assert.equal(
      await page.locator('#details h2').textContent(),
      detailsBeforeOutsideDrag,
      'Dragging off the graph does not activate a node',
    );
    const nodeAfterOutsideDrag = await dragNode.boundingBox();
    await page.mouse.click(
      nodeAfterOutsideDrag.x + nodeAfterOutsideDrag.width / 2,
      nodeAfterOutsideDrag.y + nodeAfterOutsideDrag.height / 2,
    );
    assert.equal(
      await page.locator('#details h2').textContent(),
      draggedNodeName,
      'A click after a drag ending elsewhere still activates its node',
    );
    const edgeClick = await page.locator('#graph path.link').evaluateAll((paths) => {
      const graph = document.getElementById('graph').getBoundingClientRect();
      for (const path of paths) {
        const length = path.getTotalLength(),
          matrix = path.getScreenCTM();
        for (const fraction of [0.25, 0.5, 0.75]) {
          const point = path.ownerSVGElement.createSVGPoint(),
            local = path.getPointAtLength(length * fraction);
          point.x = local.x;
          point.y = local.y;
          const screen = point.matrixTransform(matrix);
          if (
            screen.x >= graph.left &&
            screen.x <= graph.right &&
            screen.y >= graph.top &&
            screen.y <= graph.bottom &&
            document.elementFromPoint(screen.x, screen.y) === path
          )
            return {
              x: screen.x,
              y: screen.y,
              title:
                path.__data__.edges.length === 1
                  ? path.__data__.edges[0].name || 'Historical relationship'
                  : 'Historical connections',
            };
        }
      }
      return null;
    });
    assert(edgeClick, 'A visible horizontal relationship can be clicked');
    await page.mouse.click(edgeClick.x, edgeClick.y);
    await page.waitForFunction(
      (title) => document.querySelector('#details h2')?.textContent === title,
      edgeClick.title,
    );
    await noOverlap(page);
    await page.locator('#graph').evaluate((el) => (el.scrollTop = 350));
    await page.waitForFunction(
      () =>
        document.querySelector('.horizontal-axis').getBoundingClientRect().y <
        document.getElementById('graph').getBoundingClientRect().y + 50,
    );
    const axisBox = await page.locator('.horizontal-axis').boundingBox();
    const graphBox = await page.locator('#graph').boundingBox();
    assert(axisBox.y < graphBox.y + 50, 'Dates must remain visible while scrolling through traditions');
    await page.screenshot({ path: path.join(output, 'review-horizontal-all.png') });
    await setView(page, 'timeline');
    await page.getByRole('button', { name: 'Search church history' }).click();
    await page.locator('#search').fill('OPC');
    await page.getByRole('button', { name: /^OPC ·/ }).click();
    await page.locator('.time-node.selected').first().waitFor();
    await timelineIdle(page);
    const revealDomain = await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot().domain);
    const selectedYear = await page.evaluate(() => CHURCHTREE_DATA.nodes.find((node) => node.id === 'opc').start_year);
    assert(
      revealDomain[0] < selectedYear && revealDomain[1] > selectedYear,
      'Search must bring the selected date into view',
    );
    assert(await page.locator('.time-node.selected').count());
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
    const verticalBox = await page.locator('#graph').boundingBox();
    await page.mouse.move(verticalBox.x + verticalBox.width * 0.65, verticalBox.y + verticalBox.height * 0.6);
    await page.mouse.wheel(0, -300);
    await page.waitForFunction((span) => {
      const d = CHURCHTREE_TIMELINE.snapshot().domain;
      return d[1] - d[0] < span * 0.99;
    }, verticalBefore);
    await timelineIdle(page);
    await openFilters(page);
    await page.locator('#branch').selectOption('');
    await noOverlap(page);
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
    await openFilters(page);
    assert.equal(await catholic.count(), 0);
    assert.equal(Math.round(await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot().domain[0])), 1550);
    await page.locator('#branch').selectOption('Catholic');
    assert.equal(await catholic.locator('.date').textContent(), catholicDate);
    await catholic.click();
    assert.equal(await page.locator('#details h2').textContent(), 'Roman Catholic Church');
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
    assert.deepEqual(errors, []);
    const url = `http://127.0.0.1:${server.address().port}/church-history/`;
    await assertCoverageDiscovery(browser, url, false);
    await assertCoverageDiscovery(browser, url, true);
    await assertExpandedCatalog(browser, url);
    await assertActiveStatus(browser, url);
    console.log(
      JSON.stringify({
        passed: true,
        families: families.length,
        clustered: initial.clusters.length,
        zoomed: zoomed.clusters.length,
        collapsed: collapsed.clusters.length,
        browserErrors: errors,
      }),
    );
  },
  { headless: !process.env.HEADED, rendererFallback: true },
).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
