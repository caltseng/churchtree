const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browserTest = require('../scripts/browser-test.cjs');

const domain = (page) => page.evaluate(() => window.CHURCHTREE_TIMELINE.snapshot().domain);
const frame = (page) =>
  page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

async function point(page, card, skip = 0) {
  const result = await page.locator('.gt-viewport').evaluate(
    (plot, [card, skip]) => {
      const box = plot.getBoundingClientRect();
      const seen = new Set();
      for (let y = box.top + 60; y < box.bottom - 10; y += 8) {
        for (let x = box.left + 20; x < box.right - 10; x += 8) {
          const hit = document.elementFromPoint(x, y);
          if (!plot.contains(hit) || !hit.closest('.gt-surface')) continue;
          const control = hit.closest('button.gt-node-label:not(.gt-hit)');
          const id = control && JSON.parse(control.dataset.gtAction)[1];
          if (
            card
              ? id && !seen.has(id) && window.CHURCHTREE_DATA.edges.some((e) => e.from_id === id || e.to_id === id)
              : !hit.closest('button, a, .gt-lane-title')
          ) {
            if (card && seen.add(id).size <= skip) continue;
            return { x, y, dy: y < box.top + box.height / 2 ? 120 : -120 };
          }
        }
      }
    },
    [card, skip],
  );
  assert.ok(result, `visible ${card ? 'card' : 'background'} required`);
  return result;
}

async function zoom(page, type) {
  const before = await domain(page);
  await page.evaluate((type) => {
    window.zoomFrame = new Promise((resolve) => {
      const timeout = setTimeout(() => resolve(null), 2000);
      document.addEventListener(
        type,
        (event) => {
          const observer = new MutationObserver(() => {
            observer.disconnect();
            requestAnimationFrame(() => {
              clearTimeout(timeout);
              window.zoomPaint = performance.now();
              resolve(window.zoomPaint - event.timeStamp);
            });
          });
          observer.observe(document.querySelector('.gt-axis'), { childList: true });
        },
        { once: true, capture: true },
      );
    });
  }, type);
  if (type === 'click') await page.locator('#zoom-in').click();
  else {
    const { x, y } = await point(page, false);
    await page.mouse.move(x, y);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -40);
    await page.keyboard.up('Control');
  }
  const elapsed = await page.evaluate(() => window.zoomFrame);
  assert.notEqual(elapsed, null, `${type} did not update the axis`);
  const after = await domain(page);
  assert.ok(after[1] - after[0] < before[1] - before[0], `${type} must zoom in`);
  await frame(page);
  const task = await page.evaluate((elapsed) => {
    const end = window.zoomPaint;
    return window.longestTask(end - elapsed, end);
  }, elapsed);
  return { elapsed, task };
}

// direction overrides the drag sign so a second drag can leave the extent edge a glide reached.
async function drag(page, touch, card, direction) {
  const before = await domain(page);
  const preview = page.locator('.gt-preview');
  let target = await point(page, card);
  if (!touch) await page.mouse.move(target.x, target.y);
  // Graphiti previews only cards with relationships plotted in the current view.
  for (let skip = 1; !touch && card && !(await previewed(preview)); skip++) {
    target = await point(page, card, skip);
    await page.mouse.move(target.x, target.y);
  }
  const { x, y } = target;
  const dy = direction ? Math.sign(direction) * Math.abs(target.dy) : target.dy;
  const plot = page.locator('.gt-surface > svg');
  const top = (await plot.boundingBox()).y;
  const send = (type, offset = 0) =>
    touch.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + offset }],
    });
  const start = await page.evaluate(() => performance.now());
  if (touch) await send('touchStart');
  else await page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    if (touch) await send('touchMove', (dy * i) / 12);
    else await page.mouse.move(x, y + (dy * i) / 12);
  }
  // As in Graphiti Scenario N, release commits layout separately from active panning.
  await frame(page);
  const displacement = (await plot.boundingBox()).y - top;
  assert.ok(displacement * Math.sign(dy) > 5, `${card ? 'card' : 'background'} drag must move the plot before release`);
  const end = await page.evaluate(() => performance.now());
  if (touch) await send('touchEnd');
  else await page.mouse.up();
  // Graphiti glide (M8) carries the pan after release and commits the domain once it settles.
  assert.notEqual((await settle(page, before))[0], before[0], `${card ? 'card' : 'background'} must pan time`);
  if (!touch && card) assert(await preview.isHidden(), 'dragging from a hovered card dismisses its preview');
  return { task: await page.evaluate(([start, end]) => window.longestTask(start, end), [start, end]), dy };
}

const previewed = (preview) =>
  preview.waitFor({ state: 'visible', timeout: 1000 }).then(
    () => true,
    () => false,
  );

// Waits up to 3 s for the domain to leave `before` and then hold still for 300 ms.
async function settle(page, before) {
  let last = before;
  let stillSince = null;
  for (const deadline = Date.now() + 3000; Date.now() < deadline; ) {
    await frame(page);
    const current = await domain(page);
    const moved = current[0] !== before[0];
    if (moved && current[0] === last[0] && current[1] === last[1]) {
      stillSince ??= Date.now();
      if (Date.now() - stillSince >= 300) return current;
    } else stillSince = null;
    last = current;
  }
  return last;
}

async function chartGeometry(page) {
  return page.locator('#graph').evaluate((graph) => {
    const plot = graph.querySelector('.gt-viewport');
    const picker = graph.querySelector('.gt-lane-picker:not([hidden])');
    // The lane picker is a single row of controls that may scroll on its own; it is not a chart axis.
    // Content in closed disclosures, such as the playback steps list, is not rendered.
    const axes = [graph, ...graph.querySelectorAll('*')].flatMap((el) => {
      if (el === picker || !el.checkVisibility()) return [];
      const style = getComputedStyle(el);
      return [
        ...(style.overflowX.match(/auto|scroll/) && el.scrollWidth > el.clientWidth ? [[el.className, 'X']] : []),
        ...(style.overflowY.match(/auto|scroll/) && el.scrollHeight > el.clientHeight ? [[el.className, 'Y']] : []),
      ];
    });
    const bounds = (selector) => [...plot.querySelectorAll(selector)].map((el) => el.getBoundingClientRect());
    const cards = bounds('.gt-node-label, .gt-group-label');
    const overlap = bounds('.gt-lane-title').some((a) =>
      cards.some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom),
    );
    return {
      axes,
      pickerRows: picker
        ? (() => {
            const items = [...picker.children].filter((el) => el.offsetParent);
            const bottom = Math.min(...items.map((el) => el.offsetTop + el.offsetHeight));
            return items.some((el) => el.offsetTop >= bottom) ? 2 : 1;
          })()
        : 0,
      outer: [graph.scrollLeft, graph.scrollTop, scrollX, scrollY],
      position: [plot.getBoundingClientRect().x, plot.getBoundingClientRect().y, plot.scrollLeft, plot.scrollTop],
      classic: plot.offsetHeight - plot.clientHeight > 2,
      overlap,
    };
  });
}

async function checkSelection(page, mobile, viewport) {
  const geometry = await chartGeometry(page);
  assert.deepEqual(geometry.axes, [['gt-viewport', 'X']], `only lanes overflow: ${JSON.stringify(geometry)}`);
  assert.deepEqual(geometry.outer, [0, 0, 0, 0], '#graph and the page do not scroll');
  assert(geometry.classic, 'the lane scrollbar is visible under classic Chromium scrollbars');
  assert(!geometry.overlap, 'lane titles do not cover cards');
  assert.equal(await page.locator('#graph .gt-dated-relationships').getAttribute('open'), null);
  const dialog = page.locator('#mobile-details');
  for (const [kind, detail] of [
    ['group', '#group-members button'],
    ['node', '#ancestry'],
    ['edge', 'h3:text-is("Evidence")'],
  ]) {
    if (kind === 'edge') {
      const filters = page.getByRole('button', { name: 'Filters', exact: true });
      await filters.click();
      const start = page.getByRole('spinbutton', { name: 'Timeline start year' });
      if (!(await start.isVisible())) await page.getByRole('button', { name: 'Date range', exact: true }).click();
      await start.fill('1810');
      await page.getByRole('spinbutton', { name: 'Timeline end year' }).fill('1860');
      await page.getByRole('button', { name: 'Apply', exact: true }).click();
      if ((await filters.getAttribute('aria-expanded')) === 'true') await filters.click();
      await frame(page);
    }
    const plot = page.locator('.gt-viewport');
    const findHit = () =>
      plot.evaluate((plot, kind) => {
        const box = plot.getBoundingClientRect();
        for (let y = box.top + 4; y < box.top + plot.clientHeight; y += 4) {
          for (let x = box.left + 4; x < box.left + plot.clientWidth; x += 4) {
            const mark = document.elementFromPoint(x, y)?.closest(`button[data-gt-action^='["${kind}",']`);
            if (mark && plot.contains(mark)) return { x, y };
          }
        }
      }, kind);
    let hit = await findHit();
    if (!hit) {
      const max = await plot.evaluate((el) => el.scrollWidth - el.clientWidth);
      for (let offset = 120; !hit && offset < max + 120; offset += 120) {
        await plot.evaluate((el, offset) => {
          el.scrollLeft = offset;
        }, offset);
        await frame(page);
        hit = await findHit();
      }
    }
    assert(hit, `${viewport.width}: visible ${kind} mark`);
    const before = await chartGeometry(page);
    assert.deepEqual(before.axes, geometry.axes, 'only the lane plot scrolls before selection, including when zoomed');
    if (mobile) assert(before.pickerRows <= 1, `${viewport.width}: lane choices stay on one row`);
    assert(!before.overlap, 'lane titles leave cards visible when zoomed');
    const range = await domain(page);
    if (mobile) await page.touchscreen.tap(hit.x, hit.y);
    else await page.mouse.click(hit.x, hit.y);
    await page.locator(`#details ${detail}`).first().waitFor({ timeout: 5000 });
    await frame(page);
    const after = await chartGeometry(page);
    assert.deepEqual(after.position, before.position, `${kind} selection does not move the chart`);
    assert.deepEqual(after.outer, [0, 0, 0, 0], `${kind} selection does not scroll the page`);
    if (kind !== 'group') assert.deepEqual(after.axes, before.axes, `${kind} selection adds no scrollbar`);
    assert.deepEqual(await domain(page), range, `${kind} selection keeps the date range`);
    assert.equal(
      await page.locator('#graph .gt-inspector').count(),
      0,
      'only the Church History sidebar renders details',
    );
    if (kind === 'edge' && process.env.CALENDAR_SCREENSHOTS)
      await page.screenshot({
        path: path.join(process.env.CALENDAR_SCREENSHOTS, `after-selection-${viewport.width}.png`),
      });
    if (mobile) await dialog.getByRole('button', { name: 'Back to graph' }).tap();
  }
}

async function check(browser, base, viewport, mobile) {
  const page = await browser.newPage({ viewport, hasTouch: mobile, deviceScaleFactor: 1.5 });
  try {
    await page.addInitScript(() => {
      const tasks = [];
      new PerformanceObserver((list) => tasks.push(...list.getEntries())).observe({ type: 'longtask' });
      window.longestTask = (start, end) =>
        Math.max(
          0,
          ...tasks.filter((t) => t.startTime < end && t.startTime + t.duration > start).map((t) => t.duration),
        );
    });
    await page.goto(`${base}/church-history/`);
    await page.locator('.gt-axis .gt-date').first().waitFor();
    await frame(page);
    const rendered = await page.evaluate(() => performance.now());
    assert.equal(await page.locator('.gt-axis').count(), 1, `${viewport.width}: one calendar axis`);
    assert.equal(await page.locator('.gt-surface > svg').count(), 1);
    assert.equal(await page.locator('.gt-panel').count(), 0);
    if (process.env.CALENDAR_SCREENSHOTS)
      await page.screenshot({ path: path.join(process.env.CALENDAR_SCREENSHOTS, `${viewport.width}.png`) });
    const click = await zoom(page, 'click');
    const wheel = await zoom(page, 'wheel');
    const touch = mobile && (await page.context().newCDPSession(page));
    const background = await drag(page, touch, false);
    const card = await drag(page, touch, true, -background.dy);
    const initial = await page.evaluate((end) => window.longestTask(0, end), rendered);
    console.log({ viewport, initial, click, wheel, background, card });
    assert.ok(initial <= 300, 'initial task exceeds 300 ms');
    assert.ok(Math.max(click.elapsed, wheel.elapsed) <= 100, 'zoom exceeds 100 ms');
    assert.equal(
      Math.max(click.task, wheel.task, background.task, card.task),
      0,
      'pan and zoom must not produce long tasks',
    );
    await page.goto(`${base}/church-history/`);
    await page.locator('.gt-axis .gt-date').first().waitFor();
    await frame(page);
    await checkSelection(page, mobile, viewport);
  } finally {
    await page.close();
  }
}

const launch = { ignoreDefaultArgs: ['--hide-scrollbars'] };
async function run({ browser, base }) {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [1280, 720],
    [1920, 1080],
    [1227, 870],
  ])
    await check(browser, base, { width, height }, width < 1100);
}

async function main() {
  const base = process.env.CALENDAR_LIVE_BASE;
  if (!base) return browserTest(path.resolve(__dirname, '../../dist'), run, launch);
  const browser = await chromium.launch(launch);
  try {
    await run({ browser, base });
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
