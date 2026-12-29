const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const browserTest = require('../scripts/browser-test.cjs');
const { eras } = require('../../history/denominations/presentation.json');

const output = process.env.CALENDAR_SCREENSHOTS || path.resolve(__dirname, '../../.tmp/browser-check');
fs.mkdirSync(output, { recursive: true });
const source = 'national-baptist-convention-usa';
const baptistEra = `era:${eras.findIndex(({ title }) => title === 'National conventions and new fellowships')}`;
const connections = [
  ['nbcusa-to-nbca-1915', 'National Baptist Convention of America'],
  ['nbcusa-to-pnbc-1961', 'Progressive National Baptists'],
];
const frame = (page) =>
  page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const domain = (page) => page.evaluate(() => window.CHURCHTREE_TIMELINE.snapshot().domain);

async function scrollTrack(plot, id, inset = 0) {
  await plot.evaluate(
    async (plot, [id, inset]) => {
      const vertical = plot.dataset.orientation === 'vertical';
      const axis = vertical ? 'scrollLeft' : 'scrollTop';
      const size = vertical ? 'clientWidth' : 'clientHeight';
      const extent = vertical ? 'scrollWidth' : 'scrollHeight';
      const position = vertical ? 'offsetLeft' : 'offsetTop';
      const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      for (let offset = 0; offset <= plot[extent]; offset += plot[size] / 2) {
        plot[axis] = offset;
        await frame();
        const target = plot.querySelector(`[data-gt-track="${id}"]`);
        if (!target) continue;
        plot[axis] = target[position] - inset;
        await frame();
        return;
      }
      throw new Error(`Missing timeline track: ${id}`);
    },
    [id, inset],
  );
}

async function setRange(page, years = [1900, 1984]) {
  const filters = page.getByRole('button', { name: 'Filters', exact: true });
  if ((await filters.getAttribute('aria-expanded')) === 'false') await filters.click();
  const start = page.getByRole('spinbutton', { name: 'Timeline start year' });
  if (!(await start.isVisible())) await page.getByRole('button', { name: 'Date range', exact: true }).click();
  await start.fill(String(years[0]));
  await page.getByRole('spinbutton', { name: 'Timeline end year' }).fill(String(years[1]));
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await filters.click();
  await frame(page);
  const range = await domain(page);
  assert(range.every((year, i) => Math.abs(year - years[i]) < 0.00001));
}

async function assertCaptions(plot, { selected = false } = {}) {
  for (const [id, destination] of connections) {
    const connection = plot.locator(`.gt-named-connection[data-gt-connection="${id}"]`);
    const caption = connection.locator('.gt-named-wire-caption');
    await caption.waitFor({ state: 'visible' });
    const measurement = await caption.evaluate((caption) => {
      const plot = caption.closest('.gt-viewport');
      const box = plot.getBoundingClientRect();
      const axis = plot.closest('.gt-frame').querySelector('.gt-axis').getBoundingClientRect();
      const vertical = plot.dataset.orientation === 'vertical';
      const text = [...caption.querySelectorAll('text')];
      const otherCaptions = [...plot.querySelectorAll('.gt-named-wire-caption')].filter((other) => other !== caption);
      const overlaps = (a, b) =>
        Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
        Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
      return {
        text: text.map((line) => line.textContent).join(' '),
        readable: text.every((line) => {
          const rect = line.getBoundingClientRect();
          const style = getComputedStyle(line);
          return (
            rect.width > 0 &&
            rect.height > 0 &&
            rect.left >= Math.max(box.left, vertical ? axis.right : box.left) - 1 &&
            rect.right <= box.left + plot.clientWidth + 1 &&
            rect.top >= Math.max(box.top, vertical ? box.top : axis.bottom) - 1 &&
            rect.bottom <= box.top + plot.clientHeight + 1 &&
            style.visibility === 'visible' &&
            style.display !== 'none'
          );
        }),
        occluded: otherCaptions
          .filter((other) =>
            [...other.querySelectorAll('rect, text')].some((mark) =>
              text.some((line) => overlaps(line.getBoundingClientRect(), mark.getBoundingClientRect())),
            ),
          )
          .map((other) => other.closest('[data-gt-connection]').dataset.gtConnection),
        dim: caption.closest('.gt-named-connection').classList.contains('gt-named-dim'),
      };
    });
    assert.match(measurement.text, /split|Separation from NBCUSA/i, `${id}: visible sourced relationship`);
    assert(measurement.text.includes(destination), `${id}: visible destination even when its track is offscreen`);
    assert(!/\u2026|\.{3}/.test(measurement.text), `${id}: meaningful context is not ellipsized`);
    assert(measurement.readable, `${id}: complete painted text stays inside the usable plot`);
    assert.deepEqual(measurement.occluded, [], `${id}: other connector captions do not cover the visible wording`);
    if (selected) assert(!measurement.dim, `${id}: incident label retains selected contrast`);
  }
}

async function revealChurches(plot) {
  if ((await plot.getAttribute('data-gt-reveal')) === 'overview') {
    await scrollTrack(plot, 'lane:Baptist');
    await plot.locator('[data-gt-track="lane:Baptist"]').click();
  }
  if ((await plot.getAttribute('data-gt-reveal')) === 'eras') {
    await scrollTrack(plot, baptistEra);
    await plot.locator(`[data-gt-track="${baptistEra}"]`).click();
  }
}

async function assertScrollFrames(plot, width) {
  const frames = await plot.evaluate(
    async (plot, ids) => {
      const scroll = plot.scrollLeft;
      const frames = [];
      for (let i = 0; i < 8; i++) {
        plot.scrollLeft = scroll + i * 5;
        await new Promise(requestAnimationFrame);
        const box = plot.getBoundingClientRect();
        frames.push({
          scroll: plot.scrollLeft,
          top: box.top,
          height: plot.clientHeight,
          domain: window.CHURCHTREE_TIMELINE.snapshot().domain,
          visible: ids.map((id) => {
            const caption = plot.querySelector(`[data-gt-connection="${id}"] .gt-named-wire-caption`);
            return (
              !!caption &&
              [...caption.querySelectorAll('text')].every((line) => {
                const rect = line.getBoundingClientRect();
                return (
                  rect.width > 0 &&
                  rect.left >= box.left &&
                  rect.right <= box.right &&
                  rect.top >= box.top &&
                  rect.bottom <= box.bottom
                );
              })
            );
          }),
        });
      }
      plot.scrollLeft = scroll;
      return frames;
    },
    connections.map(([id]) => id),
  );
  assert(
    frames.every(({ visible }) => visible.every(Boolean)),
    'Both relationships stay painted in every scroll frame',
  );
  assert(new Set(frames.map(({ scroll }) => scroll)).size > 1, 'Frame capture includes actual cross-axis scrolling');
  assert(
    frames.every(({ top, height }) => top === frames[0].top && height === frames[0].height),
    'Caption updates do not consume additional vertical space',
  );
  assert(
    frames.every(({ domain }) => JSON.stringify(domain) === JSON.stringify(frames[0].domain)),
    'Cross-axis scrolling preserves the time window',
  );
  fs.writeFileSync(path.join(output, `lineage-scroll-frames-${width}.json`), JSON.stringify(frames, null, 2));
}

async function checkConnections(browser, base, size) {
  const phone = Math.min(size.width, size.height) < 500;
  const page = await browser.newPage({
    viewport: size,
    deviceScaleFactor: size.width === 1227 ? 1.5 : 1,
    isMobile: phone,
    hasTouch: phone,
  });
  try {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${base}/church-history/${phone ? '?lane=Baptist' : ''}`);
    const plot = page.locator('.gt-viewport[data-gt-named-lineage]');
    await plot.waitFor();
    await setRange(page);
    for (const orientation of ['vertical', 'horizontal']) {
      if (orientation === 'horizontal') {
        await page.locator('#orientation-horizontal').evaluate((button) => button.click());
        await frame(page);
      }
      await revealChurches(plot);
      await scrollTrack(plot, `node:${source}`, orientation === 'vertical' && !phone ? 160 : 0);
      assert.equal(
        await plot.locator('.gt-named-header .gt-named-note').count(),
        0,
        'Lane headings omit lineage notes',
      );
      await assertCaptions(plot);
      if (!phone && orientation === 'vertical') {
        const before = await domain(page);
        const scroll = await plot.evaluate((plot) => plot.scrollLeft);
        await plot.locator(`[data-gt-lineage-node="${source}"]`).press('Enter');
        await page.locator('#details h2').filter({ hasText: 'National Baptist Convention, USA' }).waitFor();
        await frame(page);
        assert.deepEqual(await domain(page), before, 'Inspecting NBCUSA preserves the requested dates');
        assert.equal(
          await plot.evaluate((plot) => plot.scrollLeft),
          scroll,
          'Inspecting NBCUSA preserves cross-scroll',
        );
        await assertCaptions(plot, { selected: true });
        const offscreen = await plot.locator('[data-gt-lineage-edge="nbcusa-to-pnbc-1961"]').evaluate((wire) => {
          const end = wire.getPointAtLength(wire.getTotalLength()).matrixTransform(wire.getScreenCTM());
          return end.x > wire.closest('.gt-viewport').getBoundingClientRect().right;
        });
        assert(offscreen, 'The acceptance reproduction keeps the 1961 destination offscreen');
        await assertScrollFrames(plot, size.width);
        await frame(page);
      }
      await page.mouse.move(0, 0);
      await page.screenshot({ path: path.join(output, `lineage-edges-${orientation}-${size.width}.png`) });
      if (orientation === 'vertical' && size.width === 1440) {
        await setRange(page, [1880, 2000]);
        await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
        await scrollTrack(plot, `node:${source}`, 160);
        await plot.locator(`[data-gt-lineage-node="${source}"]`).press('Enter');
        await frame(page);
        await assertCaptions(plot, { selected: true });
        await page.setViewportSize({ width: 900, height: 900 });
        await frame(page);
        await scrollTrack(plot, `node:${source}`, 300);
        await assertCaptions(plot, { selected: true });
        assert(
          await plot.locator('[data-gt-lineage-edge="nbcusa-to-pnbc-1961"]').evaluate((wire) => {
            const midpoint = wire.getPointAtLength(wire.getTotalLength() / 2).matrixTransform(wire.getScreenCTM());
            return midpoint.x > wire.closest('.gt-viewport').getBoundingClientRect().right;
          }),
          'The 1961 label remains readable with its geometric midpoint offscreen',
        );
        await page.setViewportSize(size);
        await frame(page);
        await setRange(page);
        await scrollTrack(plot, `node:${source}`, 160);
        // Keep the relationship identifiable after scrolling its source out of view.
        await plot.evaluate((plot) => {
          plot.scrollLeft += plot.clientWidth;
        });
        await frame(page);
        const wire = plot.locator('[data-gt-lineage-edge="nbcusa-to-pnbc-1961"]');
        const spans = await wire.evaluate((wire) => {
          const box = wire.closest('.gt-viewport').getBoundingClientRect();
          const start = wire.getPointAtLength(0).matrixTransform(wire.getScreenCTM());
          const end = wire.getPointAtLength(wire.getTotalLength()).matrixTransform(wire.getScreenCTM());
          return start.x < box.left && end.x > box.left;
        });
        assert(spans, 'The offscreen-source case still contains part of the 1961 connector');
        const caption = plot.locator('[data-gt-connection="nbcusa-to-pnbc-1961"] .gt-named-wire-caption');
        const text = (await caption.locator('text').allTextContents()).join(' ');
        assert.match(text, /Progressive National Baptists/);
        assert.match(text, /National Baptist Convention, USA|NBCUSA/, 'Offscreen source retains its context');
      }
    }
    assert.deepEqual(errors, [], 'Lineage interactions do not raise browser errors');
  } finally {
    await page.close();
  }
}

async function checkTrunk(browser, base, { width, height }, orientation) {
  const phone = width < 500;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: phone, isMobile: phone });
  const plot = page.locator('.gt-viewport[data-gt-named-lineage]');
  try {
    const overview = async () => {
      await page.goto(`${base}/church-history/`);
      await plot.waitFor();
      if (orientation === 'horizontal') {
        await page.locator('#orientation-horizontal').evaluate((button) => button.click());
        await frame(page);
      }
      await scrollTrack(plot, 'lane:Baptist');
    };
    await overview();
    const body = plot.locator('.gt-named-band').filter({
      has: page.locator('title', { hasText: 'English Separatist beginnings' }),
    });
    await page.screenshot({ path: path.join(output, `lineage-trunk-${orientation}-${width}.png`) });
    const box = await body.boundingBox();
    const x = box.x + (orientation === 'vertical' ? box.width / 2 : 3);
    const y = box.y + (orientation === 'vertical' ? 3 : box.height / 2);
    if (phone) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await page.locator('.gt-viewport[data-gt-reveal="eras"]').waitFor();
    assert.equal(new URL(page.url()).searchParams.get('lane'), 'Baptist', 'Trunk-body activation drills into Baptist');
    assert(await page.locator('.gt-lane-focus-chip').isVisible(), 'A visible way back remains');
    await page.screenshot({ path: path.join(output, `lineage-trunk-open-${orientation}-${width}.png`) });
    const era = `era:${eras.findIndex(({ title }) => title === 'English Separatist beginnings')}`;
    await scrollTrack(plot, era);
    const segment = await body.boundingBox();
    const segmentX = segment.x + (orientation === 'vertical' ? segment.width / 2 : 3);
    const segmentY = segment.y + (orientation === 'vertical' ? 3 : segment.height / 2);
    if (phone) await page.touchscreen.tap(segmentX, segmentY);
    else await page.mouse.click(segmentX, segmentY);
    await page.locator('.gt-viewport[data-gt-reveal="churches"]').waitFor();
    assert.equal(new URL(page.url()).searchParams.get('lane'), 'Baptist', 'Era-body activation retains branch focus');
    await overview();
    const header = plot.locator('[data-gt-track="lane:Baptist"]');
    await header.focus();
    assert.notEqual(await header.evaluate((button) => getComputedStyle(button).outlineStyle), 'none');
    await header.press('Enter');
    await page.locator('.gt-viewport[data-gt-reveal="eras"]').waitFor();
    assert.equal(new URL(page.url()).searchParams.get('lane'), 'Baptist', 'Keyboard equivalent drills into Baptist');
  } finally {
    await page.close();
  }
}

browserTest(
  path.resolve(__dirname, '../../dist'),
  async ({ browser, base }) => {
    for (const size of [
      { width: 1440, height: 900 },
      { width: 1227, height: 870 },
      { width: 390, height: 844 },
      { width: 844, height: 390 },
    ]) {
      await checkConnections(browser, base, size);
    }
    for (const orientation of ['vertical', 'horizontal']) {
      await checkTrunk(browser, base, { width: 1440, height: 900 }, orientation);
      await checkTrunk(browser, base, { width: 390, height: 844 }, orientation);
    }
    console.log('Named lineage: Baptist connector captions and trunk-body/keyboard/touch drill-down passed.');
  },
  { ignoreDefaultArgs: ['--hide-scrollbars'] },
).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
