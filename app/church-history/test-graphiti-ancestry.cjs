const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const browserTest = require('../scripts/browser-test.cjs');
const { timelineIdle, timelineNode, openTimelineLists, domainSpan } = require('../scripts/browser-state.cjs');

const root = path.resolve(__dirname, '../../dist');
const output = path.resolve(__dirname, '../../.tmp/browser-check');
fs.mkdirSync(output, { recursive: true });

const catalogueIds = async (page) => {
  await openTimelineLists(page);
  const ids = await timelineNode(page).evaluateAll((items) =>
    items.map((item) => JSON.parse(item.dataset.gtAction)[1]),
  );
  await page.getByRole('button', { name: 'Close key and lists' }).click();
  return ids.sort();
};
const domain = (page) => page.evaluate(() => CHURCHTREE_TIMELINE.snapshot().domain);
const pcaAncestors = [
  'catholic-church',
  'church-of-scotland',
  'pca',
  'pcus',
  'pcusa-1789',
  'presbyterian-migrations-america',
  'presbyterian-polity-founding-context',
  'scottish-reformation',
];
async function openProfile(page, query, result) {
  await page.getByRole('button', { name: 'Search church history' }).click();
  await page.locator('#search').fill(query);
  await page.locator('#results').getByRole('button', { name: result }).click();
  await page.getByRole('button', { name: 'Trace ancestry' }).waitFor();
}

browserTest(root, async ({ browser, base }) => {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    const touch = viewport.width < 1100;
    const page = await browser.newPage({ viewport, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
    const errors = [];
    const legacy = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => {
      if (/d3js\.org|\/lineage\.js$/.test(request.url())) legacy.push(request.url());
    });
    await page.goto(`${base}/church-history/`);
    await timelineIdle(page);
    const all = await catalogueIds(page);
    await openProfile(page, 'PCA', /^PCA ·/);
    await timelineIdle(page);
    const previousDomain = await domain(page);
    await page.getByRole('button', { name: 'Trace ancestry' }).click();
    const clear = page.getByRole('button', { name: 'Clear PCA ancestry' });
    await clear.waitFor();
    await timelineIdle(page);
    assert.equal(new URL(page.url()).searchParams.get('ancestry'), 'pca', 'The drill-down is shareable');
    assert.equal(await page.locator('#graph svg[data-renderer]').count(), 0, 'No separate lineage renderer');
    await page.locator('#graph .graphiti-timeline .gt-calendar').waitFor();
    assert.deepEqual(await catalogueIds(page), pcaAncestors, 'The calendar excludes Genevan influence');
    assert.match(await page.locator('#scope-title').getAttribute('aria-label'), /ancestry · proportional timeline/);
    assert(
      await clear.evaluate((button) => button.closest('.calendar-toolbar') !== null),
      'The way back sits in the chart toolbar',
    );
    const before = await domain(page);
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    assert(domainSpan(await domain(page)) < domainSpan(before), 'Calendar zoom works in the drill-down');
    await page.screenshot({ path: path.join(output, `graphiti-ancestry-${viewport.width}x${viewport.height}.png`) });

    await openTimelineLists(page);
    await timelineNode(page, 'pcus').click();
    await page.locator('#details h2', { hasText: 'Presbyterian Church in the United States' }).waitFor();
    if (touch) await page.getByRole('button', { name: 'Back to graph' }).click();
    else await page.getByRole('button', { name: 'Close key and lists' }).click();
    assert.equal(new URL(page.url()).searchParams.get('ancestry'), 'pca', 'Reading details keeps the drill-down');

    await page.reload();
    await clear.waitFor();
    await timelineIdle(page);
    assert.deepEqual(await catalogueIds(page), pcaAncestors, 'The shared URL restores the drill-down');

    await clear.click();
    await clear.waitFor({ state: 'hidden' });
    await timelineIdle(page);
    assert.equal(new URL(page.url()).searchParams.get('ancestry'), null);
    assert.deepEqual(await domain(page), previousDomain, 'Clearing a reloaded trace restores the previous range');
    const cleared = await catalogueIds(page);
    assert(
      cleared.every((id) => all.includes(id)),
      'Clearing returns to the full catalogue',
    );
    assert(
      cleared.some((id) => !pcaAncestors.includes(id)),
      'Clearing shows bodies outside the traced ancestry',
    );
    if (!touch) {
      await openProfile(page, 'Foursquare', /^Foursquare · Foursquare Church ·/);
      const qualifier = 'Unverified relationship · Claim undated; 1923 dates the target’s beginning';
      await page
        .locator('#relationships')
        .getByRole('button', { name: new RegExp(qualifier) })
        .click();
      await page.locator('#details .badge', { hasText: qualifier }).waitFor();
      await openProfile(page, 'Foursquare', /^Foursquare · Foursquare Church ·/);
      await page.getByRole('button', { name: 'Trace ancestry' }).click();
      await timelineIdle(page);
      assert.equal(new URL(page.url()).searchParams.get('ancestry'), 'foursquare-church');
      assert.deepEqual(await catalogueIds(page), ['foursquare-church'], 'The undated hypothesis adds no ancestor');

      await page.goto(`${base}/church-history/?ancestry=foursquare-church`);
      await timelineIdle(page);
      assert.deepEqual(await catalogueIds(page), ['foursquare-church'], 'A direct link also excludes the hypothesis');

      await openProfile(page, 'Church of Scotland', /^CoS · Church of Scotland ·/);
      await page
        .locator('#relationships')
        .getByRole('button', { name: /Influence \(not institutional succession\)/ })
        .waitFor();
      await openProfile(page, 'Disciples of Christ', /^Disciples · Christian Church \(Disciples of Christ\) ·/);
      await page
        .locator('#relationships')
        .getByRole('button', { name: /Split · 1926–1971/ })
        .click();
      await page.locator('#details .badge', { hasText: 'Split · 1926–1971' }).waitFor();

      await page.goto(`${base}/church-history/?ancestry=pcusa`);
      await timelineIdle(page);
      const mergerAncestry = await catalogueIds(page);
      assert(mergerAncestry.includes('pcus'), 'The 1983 merger retains the southern predecessor');
      assert(mergerAncestry.includes('upcusa'), 'The 1983 merger retains the northern predecessor');
    }
    assert.deepEqual(legacy, [], 'No D3 or compact-lineage asset is requested');
    assert.deepEqual(errors, []);
    await page.close();
    console.log(`Graphiti ancestry drill-down ${viewport.width}x${viewport.height}: passed`);
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
