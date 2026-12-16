const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const browserTest = require('../scripts/browser-test.cjs');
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
    if (viewport.width === 1440) {
      await page.setViewportSize({ width: 1200, height: 275 });
      const zoom = page.locator('#zoom-in');
      assert(
        await zoom.evaluate((button) => {
          const box = button.getBoundingClientRect();
          return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === button;
        }),
        'The lineage zoom button remains reachable in short desktop windows',
      );
    }
    assert.deepEqual(errors, [], 'Default lineage has no uncaught errors');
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
  console.log('Graphiti lineage: desktop/phone/landscape, evidence, keyboard, screenshots and load errors passed');
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
