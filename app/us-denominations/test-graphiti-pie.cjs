const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const browserTest = require('../scripts/browser-test.cjs');
const { graphitiAsset } = browserTest;

const root = path.resolve(__dirname, '../../dist');
const output = path.resolve(__dirname, '../../.tmp/browser-check');
fs.mkdirSync(output, { recursive: true });

async function assertSlicePreservesPosition(page, touch) {
  const { width, height } = page.viewportSize();
  const slice = page.locator('.gp-slice[data-gp-id="christian"]');
  await slice.waitFor();
  const heading = page.locator('#group-heading');
  await heading.evaluate((el) => {
    const panel = el.closest('main');
    panel.scrollBy({
      top: el.getBoundingClientRect().bottom - panel.getBoundingClientRect().top + 36,
      behavior: 'instant',
    });
  });
  if (width === 1440) {
    assert(await page.locator('main').evaluate((panel) => panel.scrollTop > 0), 'The chart pane can scroll');
  }
  const point = await slice.evaluate((el) => {
    const bounds = el.getBoundingClientRect();
    for (let y = Math.max(8, bounds.top + 8); y < Math.min(innerHeight, bounds.bottom) - 8; y += 8)
      for (let x = bounds.left + 8; x < bounds.right - 8; x += 8)
        if (document.elementFromPoint(x, y) === el) return { x, y };
    return null;
  });
  assert(point, 'The Christian slice remains clickable after scrolling the pane');
  const plot = page.locator('.gp-chart > svg');
  const top = () => plot.evaluate((el) => el.getBoundingClientRect().top);
  const before = await top();
  await page.screenshot({ path: path.join(output, `pie-position-${width}x${height}-before.png`) });
  if (touch) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
  await page.getByRole('button', { name: 'Up one level' }).waitFor();
  const after = await top();
  await page.screenshot({ path: path.join(output, `pie-position-${width}x${height}-after.png`) });
  assert.equal(await page.evaluate(() => scrollY), 0, 'Drilling into a pie slice does not scroll the document');
  assert.equal(new URL(page.url()).searchParams.get('group'), 'christian');
  assert(await heading.evaluate((el) => el === document.activeElement), 'The new heading still receives focus');
  return Math.abs(after - before);
}

async function assertResponsivePies(browser, base) {
  const movements = [];
  for (const size of [
    { width: 1440, height: 900 },
    { width: 1227, height: 870, dpr: 1.5 },
    { width: 320, height: 640 },
    { width: 640, height: 360 },
  ]) {
    const page = await browser.newPage({
      viewport: { width: size.width, height: size.height },
      deviceScaleFactor: size.dpr,
      reducedMotion: 'reduce',
      isMobile: size.width < 1100,
      hasTouch: true,
    });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${base}/us-denominations/`);
    await page.locator('.graphiti-pie').waitFor();
    assert(
      await page.locator('#interactive-view .gp-chart').evaluate((chart) => {
        const { scrollHeight, scrollWidth } = document.documentElement;
        const { bottom } = chart.getBoundingClientRect();
        return scrollHeight <= innerHeight && scrollWidth <= innerWidth && scrollY === 0 && bottom <= innerHeight;
      }),
      `The pie is visible without document scrolling at ${size.width}x${size.height}`,
    );
    assert(await page.locator('#methodology').isHidden());
    assert.equal(await page.locator('.pie-figure').count(), 0);
    const rootLabels = await page.locator('.gp-plot').evaluate((plot) => {
      const { records } = window.US_AFFILIATION_DATA;
      const normalize = (label) => label.replace(/\s+/g, '');
      const labels = [...plot.querySelectorAll('.gp-names text')];
      const names = labels.map((label) => normalize(label.textContent));
      const numbers = names.filter((name) => /^\d+$/.test(name));
      const callouts = [...plot.querySelectorAll('.gp-callouts button')];
      const called = new Set(callouts.map((button) => button.dataset.gpId));
      return {
        christianInline: names.includes(normalize(records.christian.label)),
        missing: [...plot.querySelectorAll('.gp-slice')]
          .map((slice) => slice.dataset.gpId)
          .filter((id) => !called.has(id) && !names.includes(normalize(records[id].label))),
        numbers: numbers.length,
        numbersMatch: numbers.every((number) =>
          callouts.some((button) => button.textContent.startsWith(`${number}. `)),
        ),
      };
    });
    assert.deepEqual(rootLabels.missing, [], `Every root wedge is named or has a callout at ${size.width}px`);
    if (size.height > 500) assert(rootLabels.christianInline, `Christian is labeled in its wedge at ${size.width}px`);
    if (size.width === 320) assert(rootLabels.numbers > 0, 'Phone pies show numbers for wedges with room for them');
    assert(rootLabels.numbersMatch, 'Numbers inside wedges match a visible callout');
    await page.screenshot({ path: path.join(output, `graphiti-affiliations-${size.width}.png`), fullPage: true });
    await page.locator('.info-detail > summary').click();
    const methodsLink = page.locator('#interactive-view a[href="#methodology"]');
    await methodsLink.click();
    const methods = page.getByRole('dialog', { name: 'Sources and methodology' });
    await methods.getByRole('button', { name: 'Close', exact: true }).click();
    await methods.waitFor({ state: 'hidden' });
    assert(await methodsLink.evaluate((el) => el === document.activeElement));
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
        const labeled = new Set(
          [...document.querySelectorAll('.gp-left button, .gp-right button')].map((b) => b.dataset.gpId),
        );
        const inline = new Set(
          [...document.querySelectorAll('.gp-names text')].map((label) => label.textContent.replace(/\s+/g, '')),
        );
        const hasLabel = (slice) =>
          labeled.has(slice.dataset.gpId) ||
          inline.has(US_AFFILIATION_DATA.records[slice.dataset.gpId].label.replace(/\s+/g, ''));
        const shared = (slice) =>
          slices.some((other) => other !== slice && other.getAttribute('fill') === slice.getAttribute('fill'));
        return slices.find((slice) => !hasLabel(slice) && shared(slice))?.dataset.gpId;
      });
      assert(target, 'The widest families panel has a repeated-color category without a direct label');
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

      const callouts = page.locator('#interactive-view .gp-callouts button');
      const desktopCallouts = await callouts.evaluateAll((buttons) => buttons.map((button) => button.dataset.gpId));
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('.gp-plot[data-compact="true"]').waitFor();
      const compactOnly = await callouts.evaluateAll(
        (buttons, desktop) => buttons.find((button) => !desktop.includes(button.dataset.gpId))?.dataset.gpId,
        desktopCallouts,
      );
      assert(compactOnly, 'The dense chart has a compact callout that would normally disappear on desktop');
      await callouts.and(page.locator(`[data-gp-id="${compactOnly}"]`)).focus();
      await page.setViewportSize(size);
      await page.locator('.gp-plot[data-compact="false"]').waitFor();
      const focusedCategory = await page.evaluate(() => {
        const focus = document.activeElement;
        if (!focus.getClientRects().length) return null;
        return focus.dataset.gpId ?? focus.closest('.estimate-row')?.dataset.record;
      });
      assert.equal(focusedCategory, compactOnly, 'Resizing preserves focus on the same category without the catalogue');

      await page.goto(`${base}/us-denominations/`);
      await page.setViewportSize({ width: size.width, height: 650 });
    }
    movements.push({
      width: size.width,
      pixels: await assertSlicePreservesPosition(page, size.width < 1100),
    });
    if (size.width === 1440) await page.setViewportSize(size);
    await page.goto(`${base}/us-denominations/`);
    await page.locator('#interactive-view .estimate-row a[data-group="christian"]').press('Enter');
    const group = new URL(page.url()).searchParams.get('group');
    assert.equal(group, 'christian', 'The keyboard equivalent for the named wedge uses the host URL');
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
    await up.click({ position: { x: hole.width * 0.9, y: hole.height / 2 } });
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
  assert(
    movements.every(({ pixels }) => pixels <= 1),
    `Slice drill must keep the plot still: ${JSON.stringify(movements)}`,
  );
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

async function assertContinuousDrill(browser, base) {
  for (const { width, height, dpr = 1, reducedMotion } of [
    { width: 1440, height: 900, reducedMotion: 'no-preference' },
    { width: 1227, height: 870, dpr: 1.5, reducedMotion: 'no-preference' },
    { width: 390, height: 844, reducedMotion: 'reduce' },
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr, reducedMotion });
    await page.goto(`${base}/us-denominations/`);
    const pie = page.locator('.graphiti-pie');
    const svg = await pie.locator('.gp-chart > svg').elementHandle();
    const motion = pie.locator('.gp-drill-motion');
    const heading = page.locator('#group-heading');
    async function move(control, id, animate) {
      const moving = await control.evaluate((element) => {
        element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        return Boolean(document.querySelector('.gp-drill-motion circle'));
      });
      assert.equal(moving, animate && reducedMotion !== 'reduce', `Expected drill motion for ${id}`);
      assert(await svg.evaluate((el) => el.isConnected), 'The original pie stays mounted');
      assert.equal(new URL(page.url()).searchParams.get('group'), id);
      assert.equal(await heading.textContent(), await page.evaluate((id) => US_AFFILIATION_DATA.records[id].label, id));
      await motion.waitFor({ state: 'detached' });
      const parent = pie.getByRole('button', { name: 'Up one level' });
      if (id !== 'us-adults') assert.equal((await parent.textContent()).trim(), '', 'The parent control is icon-only');
    }
    for (const id of ['christian', 'protestant', 'baptist', 'sbc'])
      await move(pie.locator(`.gp-slice[data-gp-id="${id}"]`), id, id !== 'sbc');
    for (let repeat = 0; repeat < 3; repeat++) {
      await pie
        .locator('.gp-slice[data-gp-id="sbc"]')
        .evaluate((slice) => slice.dispatchEvent(new MouseEvent('click', { bubbles: true })));
      assert.equal(new URL(page.url()).searchParams.get('group'), 'sbc', 'Activating the selected leaf again keeps it');
      assert.equal(await pie.locator('.gp-slice.is-selected[data-gp-id="sbc"]').count(), 1);
    }

    await page.mouse.move(0, 0);
    assert(await pie.locator('.gp-slice.is-selected[data-gp-id="sbc"]').isVisible());
    assert.equal(await pie.locator('.gp-slice.is-selected').count(), 1);
    assert(await page.locator('.affiliation-summary .credit').isVisible());
    assert.equal(
      await page
        .locator('.breadcrumbs')
        .getByText(await heading.textContent(), { exact: true })
        .count(),
      0,
    );
    for (const theme of ['parchment', 'slate', 'ink']) {
      const surfaces = await page.evaluate((theme) => {
        document.documentElement.dataset.theme = theme;
        const selectors = ['.affiliation-panel', '.affiliation-summary', '.graphiti-pie'];
        return selectors.map((selector) => {
          let el = document.querySelector(selector);
          while (getComputedStyle(el).backgroundColor === 'rgba(0, 0, 0, 0)') el = el.parentElement;
          return getComputedStyle(el).backgroundColor;
        });
      }, theme);
      assert.equal(new Set(surfaces).size, 1, `Title, summary and pie share one ${theme} surface`);
    }
    for (const id of ['baptist', 'protestant', 'christian', 'us-adults'])
      await move(pie.getByRole('button', { name: 'Up one level' }), id, id !== 'baptist');
    await page.goto(`${base}/us-denominations/?view=families&group=sbc`);
    await pie.locator('.gp-slice.is-selected[data-gp-id="sbc"]').waitFor();
    const parent = pie.getByRole('button', { name: 'Up one level' });
    await parent.press('Escape');
    assert.equal(new URL(page.url()).searchParams.get('group'), 'baptist');
    assert.equal(await pie.locator('.gp-slice.is-selected').count(), 0);
    assert(
      await parent.evaluate((button) => {
        const { top, bottom } = button.getBoundingClientRect();
        return button === document.activeElement && top >= 0 && bottom <= innerHeight;
      }),
      'Dismissing a leaf keeps visible keyboard focus in the pie',
    );
    await page.keyboard.press('Escape');
    assert.equal(new URL(page.url()).searchParams.get('group'), 'protestant');
    await page.goBack();
    await page.goBack();
    await pie.locator('.gp-slice.is-selected[data-gp-id="sbc"]').waitFor();
    await page.setViewportSize({ width, height: Math.min(height, 650) });
    const scrolled = await parent.evaluate((button) => {
      button.focus({ preventScroll: true });
      const panel = button.closest('main');
      const top = panel.getBoundingClientRect().top;
      panel.scrollBy({ top: button.getBoundingClientRect().top - top - 8, behavior: 'instant' });
      return {
        top: button.getBoundingClientRect().top - top,
        plotTop: document.querySelector('.gp-chart > svg').getBoundingClientRect().top,
        focused: button === document.activeElement,
      };
    });
    assert(
      scrolled.focused && scrolled.top >= 0,
      `The focused center control starts inside the ${width}px pane: ${JSON.stringify(scrolled)}`,
    );
    await page.keyboard.press('Escape');
    assert.equal(new URL(page.url()).searchParams.get('group'), 'baptist');
    const plotTop = await pie.locator('.gp-chart > svg').evaluate((el) => el.getBoundingClientRect().top);
    assert(
      Math.abs(plotTop - scrolled.plotTop) <= 1,
      `Closing a leaf keeps the plot in place at ${width}px: ${scrolled.plotTop} -> ${plotTop}`,
    );
    assert(
      await parent.evaluate((button) => {
        const { top, bottom } = button.getBoundingClientRect();
        return (
          button === document.activeElement &&
          top >= button.closest('main').getBoundingClientRect().top &&
          bottom <= innerHeight
        );
      }),
      'Dismissing the leaf keeps the same control visible after the content above it shrinks',
    );
    if (width < 1100) {
      await page.goBack();
      await pie.locator('.gp-slice.is-selected[data-gp-id="sbc"]').waitFor();
      await page.setViewportSize({ width, height: 500 });
      assert(
        await parent.evaluate((button) => {
          button.focus({ preventScroll: true });
          const panel = button.closest('main');
          panel.scrollTo({ top: panel.scrollHeight, behavior: 'instant' });
          return (
            button === document.activeElement &&
            button.getBoundingClientRect().bottom < panel.getBoundingClientRect().top
          );
        }),
        'The retained keyboard control starts offscreen after manual scrolling',
      );
      await page.keyboard.press('Escape');
      assert.equal(new URL(page.url()).searchParams.get('group'), 'baptist');
      assert(
        await parent.evaluate((button) => {
          const { top, bottom } = button.getBoundingClientRect();
          const bounds = button.closest('main').getBoundingClientRect();
          return button === document.activeElement && top >= bounds.top && bottom <= bounds.bottom;
        }),
        'Dismissing a leaf with Escape reveals the retained keyboard focus if it was offscreen',
      );
    }
    await page.close();
  }
}

async function testGraphitiPie({ browser, base }) {
  await assertResponsivePies(browser, base);
  await assertContinuousDrill(browser, base);
  await assertPieRecoveryAndLazyMount(browser, base);
  console.log('Graphiti affiliation pies: data, evidence, keyboard, history, responsive layout and load errors passed');
}

browserTest(root, testGraphitiPie, {
  args: ['--disable-features=SyntheticPointerActions', '--enable-unsafe-swiftshader'],
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
