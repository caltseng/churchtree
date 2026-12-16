const assert = require('node:assert/strict');
const path = require('node:path');
const browserTest = require('../scripts/browser-test.cjs');

const domain = (page) => page.evaluate(() => window.CHURCHTREE_TIMELINE.snapshot().domain);
const frame = (page) =>
  page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

async function point(page, card) {
  const result = await page.locator('.gt-viewport').evaluate((plot, card) => {
    const box = plot.getBoundingClientRect();
    for (let y = box.top + 60; y < box.bottom - 10; y += 8) {
      for (let x = box.left + 20; x < box.right - 10; x += 8) {
        const hit = document.elementFromPoint(x, y);
        if (!plot.contains(hit) || !hit.closest('.gt-surface')) continue;
        if (card ? hit.closest('button.gt-node-label:not(.gt-hit)') : !hit.closest('button, a, .gt-lane-title')) {
          return { x, y, dy: y < box.top + box.height / 2 ? 120 : -120 };
        }
      }
    }
  }, card);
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
              resolve(performance.now() - event.timeStamp);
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
  return elapsed;
}

async function drag(page, touch, card) {
  const before = await domain(page);
  const { x, y, dy } = await point(page, card);
  const plot = page.locator('.gt-surface > svg');
  const top = (await plot.boundingBox()).y;
  const send = (type, offset = 0) =>
    touch.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + offset }],
    });
  if (!touch) await page.mouse.move(x, y);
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
  await frame(page);
  assert.notEqual((await domain(page))[0], before[0], `${card ? 'card' : 'background'} must pan time`);
  return page.evaluate(([start, end]) => window.longestTask(start, end), [start, end]);
}

async function check(browser, base, viewport, mobile) {
  const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile });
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
    const card = await drag(page, touch, true);
    const initial = await page.evaluate((end) => window.longestTask(0, end), rendered);
    console.log({ viewport, initial, click, wheel, background, card });
    assert.ok(initial <= 300, 'initial task exceeds 300 ms');
    assert.ok(Math.max(click, wheel) <= 100, 'zoom exceeds 100 ms');
    assert.ok(Math.max(background, card) <= 50, 'active drag task exceeds 50 ms');
  } finally {
    await page.close();
  }
}

browserTest(path.resolve(__dirname, '../../dist'), async ({ browser, base }) => {
  await check(browser, base, { width: 1440, height: 900 }, false);
  await check(browser, base, { width: 390, height: 844 }, true);
});
