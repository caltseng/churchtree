const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const browserTest = require('./browser-test.cjs');
const { graphitiAsset } = browserTest;

const root = path.resolve(__dirname, '../../dist');
const output = path.resolve(__dirname, '../../.tmp/browser-check');
fs.mkdirSync(output, { recursive: true });

async function filters(page) {
  const button = page.getByRole('button', { name: 'Filters', exact: true });
  if ((await button.getAttribute('aria-expanded')) === 'false') await button.click();
}
async function lineage(page) {
  await filters(page);
  await page.selectOption('#layout', 'lineage');
  await page.locator('[data-renderer="graphiti-lineage"]').waitFor();
}
async function bars(page, records, kind) {
  const chart = page.locator('#interactive-view .graphiti-bars');
  await chart.waitFor();
  assert.equal(await page.locator('#interactive-view .bar-track').count(), 0, 'No native bars on the default path');
  assert.deepEqual(await chart.locator('.gb-axis span').allTextContents(), ['0%', '100%']);
  assert.equal(await chart.locator('caption').count(), 1);
  assert.equal(await chart.locator('tbody th[scope="row"]').count(), records.length);
  for (const record of records) {
    const row = chart.locator(`[data-${kind}="${record.id}"]`);
    assert.equal(await row.locator('.gb-display').textContent(), record.valueText);
    const source = row.locator('.row-source');
    assert.equal(await source.count(), 1);
    assert(await source.locator('a').count(), 'Every row retains its direct citation');
    if (record.barValue === null) {
      assert.equal(await row.locator('.gb-track').count(), 0, 'Unplotted estimates are not zero-length bars');
      assert.match(await row.textContent(), /threshold|withheld|suppressed|unavailable|no numeric bar/i);
    } else {
      const ratio = await row
        .locator('.gb-track')
        .evaluate((track) => track.firstElementChild.getBoundingClientRect().width / track.clientWidth);
      assert(Math.abs(ratio - record.barValue / 100) < 0.015, 'Each bar uses the fixed 0-100% denominator');
      assert.equal(await row.locator('.gb-track').getAttribute('aria-hidden'), 'true');
    }
  }
}

browserTest(root, async ({ browser, base }) => {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 360, height: 740 },
    { width: 740, height: 360 },
  ]) {
    const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${base}/church-history/`);
    await page.locator('#graph .graphiti-timeline').waitFor();
    await lineage(page);
    assert.equal(await page.locator('[data-renderer="fallback-lineage"]').count(), 0);
    const overview = page.locator('[data-id="family:Presbyterian"]');
    assert.equal(await overview.getAttribute('role'), 'button');
    await overview.press('Enter');
    await page.locator('#graph .graphiti-timeline').waitFor();
    await lineage(page);
    await page.locator('#graph:not([aria-busy="true"]) .node[data-id="pca"]').waitFor();
    await page.locator('#graph .node[data-id="pca"]').focus();
    await page.waitForFunction(
      (state) => {
        const snapshot = JSON.stringify(CHURCHTREE_GRAPH.snapshot());
        state.idleFrames = state.snapshot === snapshot ? state.idleFrames + 1 : 0;
        state.snapshot = snapshot;
        return state.idleFrames >= 2;
      },
      { snapshot: null, idleFrames: 0 },
      { timeout: 5000 },
    );
    const camera = () => page.evaluate(() => CHURCHTREE_GRAPH.snapshot());
    const before = await camera();
    await page.locator('#graph .node[data-id="pca"]').press('Enter');
    await page.locator('#details h2', { hasText: 'Presbyterian Church in America' }).waitFor();
    assert.deepEqual(await camera(), before, 'Reading evidence preserves the lineage viewport');
    if (viewport.width < 1100) await page.getByRole('button', { name: 'Back to graph' }).click();
    await filters(page);
    await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
    await page.locator('#graph .aggregate').first().waitFor();
    const context = page.locator('#graph .link[stroke-dasharray]');
    assert(await context.count(), 'Collapsed ancestry remains dashed');
    await context.first().press('Space');
    await page.locator('#details h2', { hasText: 'recorded connection' }).waitFor();
    if (viewport.width < 1100) await page.getByRole('button', { name: 'Back to graph' }).click();
    assert.match(await page.locator('#scope-note').textContent(), /not elapsed time/);
    await page.screenshot({ path: path.join(output, `graphiti-lineage-${viewport.width}.png`) });

    await page.goto(`${base}/us-denominations/?view=attendance`);
    const attendance = await page.evaluate(() => US_AFFILIATION_DATA.attendance.records);
    await bars(page, attendance, 'attendance');
    await page.locator('#interactive-view .row-source summary').first().press('Enter');
    assert(await page.locator('#interactive-view .row-source[open] a').first().isVisible());
    await page.screenshot({ path: path.join(output, `graphiti-attendance-${viewport.width}.png`), fullPage: true });
    await page.click('#list-toggle');
    assert.equal(await page.locator('#interactive-view .gb-track, #interactive-view .bar-track').count(), 0);
    assert.equal(await page.locator('#interactive-view tbody tr').count(), attendance.length);
    assert.equal(await page.locator('#interactive-view .row-source[open]').count(), 1);
    const populations = await page.evaluate(() => US_AFFILIATION_DATA.demographics.populations);
    for (const population of populations) {
      await page.goto(
        `${base}/us-denominations/?view=demographics&dimension=${population.dimension}&population=${population.id}`,
      );
      await bars(page, population.records, 'demographic');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No page-wide overflow');
    }
    await page.screenshot({ path: path.join(output, `graphiti-demographics-${viewport.width}.png`), fullPage: true });
    assert.deepEqual(errors, [], 'Default lineage and comparison charts have no uncaught errors');
    await page.close();
  }

  for (const [asset, label] of [
    ['https://d3js.org/**', 'D3'],
    [graphitiAsset('lineage.js'), 'Graphiti lineage module'],
  ]) {
    const unavailable = await browser.newPage();
    await unavailable.route(asset, (route) => route.abort());
    await unavailable.goto(`${base}/church-history/`);
    await unavailable.locator('#graph .graphiti-timeline').waitFor();
    await unavailable.getByRole('button', { name: 'Search church history' }).click();
    await unavailable.locator('#search').fill('PCA');
    await unavailable.getByRole('button', { name: /^PCA ·/ }).waitFor();
    await filters(unavailable);
    await unavailable.selectOption('#branch', 'Presbyterian');
    await unavailable.selectOption('#layout', 'lineage');
    await unavailable.getByRole('alert').filter({ hasText: 'The lineage could not load or render' }).waitFor();
    assert.equal(await unavailable.locator('#graph svg').count(), 0);
    await unavailable.unroute(asset);
    await unavailable.getByRole('button', { name: 'Retry', exact: true }).click();
    await unavailable.locator('#graph [data-renderer="graphiti-lineage"]').waitFor();
    assert.equal(await unavailable.locator('#layout').inputValue(), 'lineage', `${label}: Retry keeps lineage`);
    assert.equal(await unavailable.locator('#branch').inputValue(), 'Presbyterian', `${label}: Retry keeps scope`);
    await unavailable.close();
  }

  for (const asset of ['affiliation-bars.js', 'loader.js']) {
    const unavailable = await browser.newPage();
    await unavailable.route(graphitiAsset(asset), (route) => route.abort());
    await unavailable.goto(`${base}/us-denominations/?view=attendance`);
    await unavailable.getByRole('alert').filter({ hasText: 'The comparison chart could not load or render' }).waitFor();
    assert.equal(
      await unavailable.locator('#interactive-view .graphiti-bars, #interactive-view .bar-track').count(),
      0,
    );
    assert(await unavailable.locator('#interactive-view tbody tr').first().isVisible());
    assert(await unavailable.getByRole('button', { name: 'Retry', exact: true }).isVisible());
    await unavailable.close();
  }

  const unplotted = await browser.newPage();
  await unplotted.route('**/us-denominations/public-data.js*', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body:
        fs.readFileSync(path.join(root, 'us-denominations/public-data.js'), 'utf8') +
        `
        const fixture = US_AFFILIATION_DATA.demographics.populations[0].records;
        Object.assign(fixture[0], { barValue: null, valueText: '<1%', status: 'threshold' });
        Object.assign(fixture[1], { barValue: null, valueText: 'Withheld', status: 'suppressed', reason: 'Small sample; withheld.' });
        Object.assign(fixture[2], { barValue: 0, valueText: '0%', status: 'numeric' });`,
    }),
  );
  await unplotted.goto(`${base}/us-denominations/?view=demographics`);
  const fixture = await unplotted.evaluate(() => US_AFFILIATION_DATA.demographics.populations[0].records);
  await bars(unplotted, fixture, 'demographic');
  await unplotted.emulateMedia({ forcedColors: 'active' });
  assert(await unplotted.locator('.gb-fill').evaluate((fill) => getComputedStyle(fill).forcedColorAdjust === 'none'));
  await unplotted.close();

  const staticPage = await browser.newPage({ javaScriptEnabled: false });
  await staticPage.goto(`${base}/us-denominations/`);
  assert(await staticPage.locator('#static-attendance table').isVisible());
  assert.equal(await staticPage.locator('#static-attendance .bar-track').count(), 0);
  await staticPage.close();
  console.log(
    'Graphiti lineage and quantitative comparisons: desktop/phone/landscape, evidence, keyboard, fixed scale, unplotted rows, screenshots and load errors passed',
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
