const assert = require('node:assert/strict'),
  fs = require('fs'),
  path = require('path');
const browserTest = require('../scripts/browser-test.cjs');
const { frame, timelineIdle } = require('../scripts/browser-state.cjs');
const repo = path.resolve(__dirname, '../..'),
  root = path.resolve(repo, process.env.CHURCHTREE_TEST_ROOT || 'dist'),
  output = path.join(repo, '.tmp/browser-check');
fs.mkdirSync(output, { recursive: true });
// The all-branches overview is the shared Graphiti calendar; Trace ancestry drills down within it.
async function selectOverview(page) {
  await page.locator('#graph .graphiti-timeline[data-orientation="vertical"]').waitFor();
  await timelineIdle(page);
}
browserTest(root, async ({ browser, server }) => {
  const context = await browser.newContext({ isMobile: true, hasTouch: true });
  for (const size of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 844, height: 390 },
  ]) {
    const page = await context.newPage();
    await page.setViewportSize(size);
    await page.goto(process.env.OVERVIEW_TEST_URL || `http://127.0.0.1:${server.address().port}/church-history/`);
    await selectOverview(page);
    const header = page.locator('.explorer-header');
    const controls = header.getByRole('button');
    assert.equal(await controls.count(), 4, 'Search, Filters, Details and Site menu share the header');
    const boxes = await Promise.all((await controls.all()).map((button) => button.boundingBox()));
    assert(
      boxes.every((box) => Math.abs(box.y - boxes[0].y) < 3 && box.width >= 32 && box.height >= 32),
      'Header actions fit on one row as compact controls',
    );
    const touchTargets = await controls.evaluateAll((buttons) =>
      buttons.map((button) => {
        const after = getComputedStyle(button, '::after');
        // The ::after hit area is positioned from the padding box.
        return [button.clientWidth - 2 * parseFloat(after.left), button.clientHeight - 2 * parseFloat(after.top)];
      }),
    );
    assert(
      touchTargets.every(([width, height]) => width >= 44 && height >= 44),
      'Header actions have 44 px touch targets',
    );
    const brand = await header.locator('.page-name').boundingBox();
    assert(brand.x + brand.width + 4 <= boxes[0].x, 'Page name leaves space before the header actions');
    assert(
      await page.locator('.graph-status').evaluate((el) => el.offsetHeight <= 1),
      'Overview title takes no space above graph',
    );
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: path.join(output, 'review-overview-header-' + size.width + '.png') });
    if (process.env.OVERVIEW_TEST_URL) {
      await page.close();
      continue;
    }
    await page.getByRole('button', { name: 'Search church history', exact: true }).tap();
    await page.locator('#search').fill('OPC');
    const close = page.getByRole('button', { name: 'Close search', exact: true });
    assert(await close.isVisible());
    if (size.width === 390) {
      await close.focus();
      await page.keyboard.press('Enter');
    } else await close.tap();
    assert(!(await page.locator('#search-form').isVisible()));
    assert.equal(await page.locator('#search').inputValue(), 'OPC');
    assert(await page.locator('#mobile-search-toggle').evaluate((el) => el === document.activeElement));
    await page.getByRole('button', { name: 'Search church history', exact: true }).tap();
    await page.getByRole('button', { name: /^OPC ·/ }).waitFor({ state: 'visible' });
    await page.getByRole('button', { name: /^OPC ·/ }).tap();
    await page.getByRole('dialog', { name: 'Historical details' }).waitFor();
    await page.getByRole('button', { name: 'Trace ancestry', exact: true }).tap();
    const chip = page.locator('#clear-focus');
    await chip.waitFor();
    assert.match(await chip.getAttribute('aria-label'), /^Clear .+ ancestry$/);
    const chipBox = await chip.evaluate((button) => {
      const box = button.getBoundingClientRect();
      return {
        toolbar: Boolean(button.closest('.calendar-toolbar')),
        width: box.width,
        height: box.height,
        hit: button.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)),
        right: box.right,
        viewport: innerWidth,
      };
    });
    // Like the timeline zoom and pan buttons, the chip needs a compact, unobstructed target.
    assert(
      chipBox.toolbar &&
        chipBox.width >= 32 &&
        chipBox.height >= 32 &&
        chipBox.hit &&
        chipBox.right <= chipBox.viewport,
      'The ancestry drill-down chip is a compact, unobstructed target in the chart toolbar ' + JSON.stringify(chipBox),
    );
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: path.join(output, 'review-overview-ancestry-' + size.width + '.png') });
    await chip.tap();
    await chip.waitFor({ state: 'hidden' });
    assert.equal(new URL(page.url()).searchParams.get('ancestry'), null, 'The chip returns to the full timeline');
    if (size.width === 390) {
      const client = await context.newCDPSession(page);
      const a = [
          { id: 0, x: 100, y: 25 },
          { id: 1, x: 150, y: 25 },
        ],
        b = [
          { id: 0, x: 60, y: 25 },
          { id: 1, x: 190, y: 25 },
        ];
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: a });
      for (let i = 1; i <= 12; i++) {
        await client.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: a.map((p, j) => ({ id: j, x: p.x + ((b[j].x - p.x) * i) / 12, y: p.y })),
        });
        await frame(page);
      }
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await frame(page);
      assert((await page.evaluate(() => visualViewport.scale)) > 1, 'Browser pinch remains available outside graph');
    }
    await page.close();
    console.log(`Overview header, search and ancestry drill-down ${size.width}: passed`);
  }
  await context.close();
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
