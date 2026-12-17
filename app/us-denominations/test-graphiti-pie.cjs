const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const browserTest = require('../scripts/browser-test.cjs');
const { graphitiAsset } = browserTest;

const root = path.resolve(__dirname, '../../dist');
const output = path.resolve(__dirname, '../../.tmp/browser-check');
fs.mkdirSync(output, { recursive: true });

async function assertSlicePreservesScroll(page, touch) {
  const slice = page.locator('.gp-slice[data-gp-id="christian"]');
  await slice.waitFor();
  const heading = page.locator('#group-heading');
  await heading.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().bottom + 36));
  const point = await slice.evaluate((el) => {
    const bounds = el.getBoundingClientRect();
    for (let y = Math.max(8, bounds.top + 8); y < Math.min(innerHeight, bounds.bottom) - 8; y += 8)
      for (let x = bounds.left + 8; x < bounds.right - 8; x += 8)
        if (document.elementFromPoint(x, y) === el) return { x, y };
    return null;
  });
  assert(point, 'The Christian slice remains clickable with the heading above the viewport');
  const before = await page.evaluate(() => scrollY);
  if (touch) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
  await page.getByRole('button', { name: 'Up one level' }).waitFor();
  const after = await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve(scrollY))));
  assert.equal(after, before, 'Drilling into a pie slice does not scroll to the heading');
  assert.equal(new URL(page.url()).searchParams.get('group'), 'christian');
  assert(await heading.evaluate((el) => el === document.activeElement), 'The new heading still receives focus');
}

async function assertResponsivePies(browser, base) {
  for (const size of [
    { width: 1440, height: 900 },
    { width: 320, height: 640 },
    { width: 640, height: 360 },
  ]) {
    const page = await browser.newPage({
      viewport: size,
      reducedMotion: 'reduce',
      isMobile: size.width < 1100,
      hasTouch: true,
    });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${base}/us-denominations/`);
    await page.locator('.graphiti-pie').waitFor();
    assert.equal(await page.locator('.pie-figure').count(), 0);
    await page.screenshot({ path: path.join(output, `graphiti-affiliations-${size.width}.png`), fullPage: true });
    for (const lens of ['families', 'traditions']) {
      const panels = await page.evaluate((lens) => US_AFFILIATION_DATA.lenses[lens].panels, lens);
      for (const panel of panels) {
        await page.goto(`${base}/us-denominations/?view=${lens}&group=${panel.parentId}`);
        await page.locator('.graphiti-pie').waitFor();
        const rows = await page
          .locator('.gp-catalogue .gp-row-action')
          .evaluateAll((buttons) => buttons.map((button) => button.dataset.gpId));
        assert.deepEqual(rows, panel.children, 'Both affiliation lenses preserve every published child');
        const numerical = await page.evaluate(
          (children) => children.filter((id) => US_AFFILIATION_DATA.records[id].barValue > 0),
          panel.children,
        );
        assert.equal(
          await page.locator('.gp-slice').count(),
          numerical.length,
          'Thresholds and missing estimates have no slices',
        );
        assert(
          await page.locator('.gp-slice').evaluateAll((slices) =>
            slices.every((slice) => {
              const swatch = document.querySelector(
                `.estimate-row[data-record="${CSS.escape(slice.dataset.gpId)}"] .swatch`,
              );
              return swatch && getComputedStyle(swatch).backgroundColor === getComputedStyle(slice).fill;
            }),
          ),
          'The source key matches Graphiti slice colors',
        );
        assert(await page.locator('#interactive-view .citation-marker').count());
        assert(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          'Affiliation pie fits viewport',
        );
      }
    }
    await page.goto(`${base}/us-denominations/`);
    assert(await page.locator('.gp-catalogue').isHidden(), 'Host source rows replace the duplicate Graphiti catalogue');
    if (size.width === 1440) {
      // Every category stays keyboard-identifiable: a host row outside the callouts highlights only its own wedge,
      // even when the palette repeats its color.
      const widest = await page.evaluate(() =>
        US_AFFILIATION_DATA.lenses.families.panels.reduce((a, b) => (b.children.length > a.children.length ? b : a)),
      );
      await page.goto(`${base}/us-denominations/?view=families&group=${widest.parentId}`);
      await page.locator('.graphiti-pie .gp-slice').first().waitFor();
      const target = await page.evaluate(() => {
        const slices = [...document.querySelectorAll('.gp-slice')];
        const called = new Set(
          [...document.querySelectorAll('.gp-left button, .gp-right button')].map((b) => b.dataset.gpId),
        );
        const shared = (slice) =>
          slices.some((other) => other !== slice && other.getAttribute('fill') === slice.getAttribute('fill'));
        return slices.find((slice) => !called.has(slice.dataset.gpId) && shared(slice))?.dataset.gpId;
      });
      assert(target, 'The widest families panel has a repeated-color category outside the callouts');
      await page.locator(`.estimate-row[data-record="${target}"] a`).first().focus();
      assert.deepEqual(
        await page.locator('.gp-slice.is-active').evaluateAll((slices) => slices.map((slice) => slice.dataset.gpId)),
        [target],
        'Focusing a host row highlights only its own wedge',
      );
      assert(
        await page
          .locator('.gp-slice:not(.is-active)')
          .first()
          .evaluate((slice) => Number(getComputedStyle(slice).opacity) < 1),
        'Other wedges recede so same-colored wedges stay distinguishable',
      );
      await page.screenshot({ path: path.join(output, 'graphiti-affiliations-row-focus.png') });
      await page.emulateMedia({ forcedColors: 'active' });
      assert(
        await page.locator('.gp-slice.is-active').evaluate((slice) => {
          const style = getComputedStyle(slice);
          return style.stroke !== 'none' && Number.parseFloat(style.strokeWidth) >= 3;
        }),
        'Forced colors retain the focused wedge outline',
      );
      await page.emulateMedia({ forcedColors: 'none' });
      await page.goto(`${base}/us-denominations/`);
    }
    await assertSlicePreservesScroll(page, size.width < 1100);
    await page.goto(`${base}/us-denominations/`);
    await page
      .locator('.gp-left button[data-gp-id="christian"], .gp-right button[data-gp-id="christian"]')
      .press('Enter');
    const group = new URL(page.url()).searchParams.get('group');
    assert.notEqual(group, 'us-adults', 'Keyboard pie activation uses the host URL');
    const up = page.getByRole('button', { name: 'Up one level' });
    await up.waitFor();
    const svg = page.locator('.gp-chart > svg');
    await svg.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await svg.boundingBox();
    assert(
      await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.classList.contains('gp-slice'), {
        x: x + width * 0.72,
        y: y + height * 0.72,
      }),
      'The circular Up target does not cover a wedge',
    );
    const hole = await up.boundingBox();
    await page.mouse.click(hole.x + hole.width * 0.9, hole.y + hole.height / 2);
    assert.equal(new URL(page.url()).searchParams.get('group'), 'us-adults', 'The outer part of the hole navigates up');
    await page.goBack();
    assert.equal(new URL(page.url()).searchParams.get('group'), group, 'History restores the drilled chart after Up');
    await page.locator('#back').click();
    assert.equal(new URL(page.url()).searchParams.get('group'), 'us-adults');
    await page.goBack();
    assert.equal(new URL(page.url()).searchParams.get('group'), group, 'History restores the drilled chart');
    await page.locator('#list-toggle').click();
    assert.equal(
      await page.locator('.graphiti-pie').count(),
      0,
      'List mode retains the source rows, not another chart',
    );
    assert(await page.locator('#interactive-view .estimate-row').count());
    assert.deepEqual(errors, [], 'Default surfaces have no uncaught browser errors');
    await page.close();
  }
}

async function assertPieRecoveryAndLazyMount(browser, base) {
  const stalled = await browser.newPage();
  const pieStyles = graphitiAsset('pie-browser.css');
  await stalled.route(pieStyles, () => {});
  await Promise.all([
    stalled.locator('#interactive-view:not([hidden]) .graphiti-bars').waitFor({ timeout: 2000 }),
    stalled.goto(`${base}/us-denominations/?view=attendance`, { waitUntil: 'domcontentloaded', timeout: 2000 }),
  ]);
  await Promise.all([
    stalled.getByRole('alert').filter({ hasText: 'The affiliation chart could not load' }).waitFor({ timeout: 6000 }),
    stalled.selectOption('#affiliation-view', 'families', { timeout: 6000 }),
  ]);
  assert.equal(await stalled.locator('#interactive-view [aria-busy="true"], #interactive-view svg').count(), 0);
  assert(await stalled.locator('#interactive-view .estimate-row').first().isVisible());
  await stalled.unroute(pieStyles);
  await stalled.getByRole('button', { name: 'Retry', exact: true }).click();
  await stalled.locator('.gp-slice').first().waitFor();
  await stalled.close();

  const missingModule = await browser.newPage();
  await missingModule.route(graphitiAsset('affiliation-pie.js'), () => {});
  await missingModule.goto(`${base}/us-denominations/?group=invalid`, { waitUntil: 'domcontentloaded' });
  await missingModule.getByRole('alert').filter({ hasText: 'The affiliation chart could not load' }).waitFor();
  assert.equal(await missingModule.locator('#interactive-view svg, #interactive-view .graphiti-pie').count(), 0);
  assert(await missingModule.locator('#interactive-view .estimate-row').first().isVisible());
  assert(await missingModule.getByRole('button', { name: 'Retry', exact: true }).isVisible());
  assert.equal(
    await missingModule.locator('#route-status').textContent(),
    'Invalid or incompatible link corrected to a supported view.',
    'An asset failure must not replace the corrected-link message',
  );
  await missingModule.close();

  const delayed = await browser.newPage();
  let releaseStyles;
  const styleRequest = new Promise((resolve) => {
    delayed.route(graphitiAsset('pie-browser.css'), (route) => {
      releaseStyles = () => route.continue();
      resolve();
    });
  });
  await delayed.goto(`${base}/us-denominations/`, { waitUntil: 'domcontentloaded' });
  await styleRequest;
  assert.equal(
    await delayed.locator('#interactive-view svg').count(),
    0,
    'A pending stylesheet does not mount a different pie',
  );
  const row = delayed.locator('.estimate-row[data-record="christian"] a').first();
  await row.focus();
  await releaseStyles();
  await delayed.locator('.gp-slice.is-active[data-gp-id="christian"]').waitFor();
  assert(await row.evaluate((anchor) => anchor === document.activeElement), 'Lazy mounting retains row focus');
  await delayed.locator('#list-toggle').focus();
  assert.equal(await delayed.locator('.gp-slice.is-active').count(), 0, 'Leaving the row clears wedge emphasis');
  await delayed.close();
}

async function testGraphitiPie({ browser, base }) {
  await assertResponsivePies(browser, base);
  await assertPieRecoveryAndLazyMount(browser, base);
  console.log('Graphiti affiliation pies: data, evidence, keyboard, history, responsive layout and load errors passed');
}

browserTest(root, testGraphitiPie, {
  args: ['--disable-features=SyntheticPointerActions', '--enable-unsafe-swiftshader'],
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
