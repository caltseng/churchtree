const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const browserTest = require('../scripts/browser-test.cjs');
const { graphitiAsset } = browserTest;

const root = path.resolve(__dirname, '../../dist');
const output = path.resolve(__dirname, '../../.tmp/browser-check');
fs.mkdirSync(output, { recursive: true });

async function bars(page, records, kind) {
  const chart = page.locator('#interactive-view .graphiti-bars');
  await chart.waitFor();
  assert.equal(await page.locator('#interactive-view .bar-track').count(), 0, 'No native bars on the default path');
  assert.deepEqual(await chart.locator('.gb-axis span').allTextContents(), ['0%', '100%']);
  assert.equal(await chart.locator('caption').count(), 1);
  assert.equal(await chart.locator('thead th').count(), 2, 'The chart leaves no empty source column');
  assert.equal(await chart.locator('tbody th[scope="row"]').count(), records.length);
  assert.equal(await chart.locator('tbody details').count(), 0);
  for (const record of records) {
    const row = chart.locator(`[data-${kind}="${record.id}"]`);
    assert.equal(await row.locator('.gb-display').textContent(), record.valueText);
    assert.equal(await row.locator('td').count(), 1);
    if (record.barValue === null) {
      assert.equal(await row.locator('.gb-track').count(), 0, 'Unplotted estimates are not zero-length bars');
      assert.match(
        await row.locator('.gb-value').textContent(),
        /threshold|withheld|suppressed|unavailable|no numeric bar/i,
      );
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
    await page.goto(`${base}/us-denominations/?view=attendance`);
    const attendance = await page.evaluate(() => US_AFFILIATION_DATA.attendance.records);
    await bars(page, attendance, 'attendance');
    await page.locator('#interactive-view .info-detail summary').press('Enter');
    assert(await page.locator('#interactive-view .info-detail[open] a').first().isVisible());
    await page.screenshot({ path: path.join(output, `graphiti-attendance-${viewport.width}.png`), fullPage: true });
    await page.click('#list-toggle');
    assert.equal(await page.locator('#interactive-view .gb-track, #interactive-view .bar-track').count(), 0);
    assert.equal(await page.locator('#interactive-view tbody tr').count(), attendance.length);
    assert.equal(await page.locator('#interactive-view .info-detail[open]').count(), 1);
    const populations = await page.evaluate(() => US_AFFILIATION_DATA.demographics.populations);
    for (const population of populations) {
      await page.goto(
        `${base}/us-denominations/?view=demographics&dimension=${population.dimension}&population=${population.id}`,
      );
      await bars(page, population.records, 'demographic');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No page-wide overflow');
    }
    await page.screenshot({ path: path.join(output, `graphiti-demographics-${viewport.width}.png`), fullPage: true });
    assert.deepEqual(errors, [], 'Default comparison charts have no uncaught errors');
    await page.close();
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
    assert(await unavailable.locator('#interactive-view .citation-marker').first().isVisible());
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
    'Graphiti quantitative comparisons: desktop/phone/landscape, evidence, keyboard, fixed scale, unplotted rows, screenshots and load errors passed',
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
