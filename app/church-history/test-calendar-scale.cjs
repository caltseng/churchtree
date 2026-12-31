const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browserTest = require('../scripts/browser-test.cjs');
const { assertCalendarToolbar } = require('../scripts/browser-state.cjs');
const { eras: authoredEras } = require('../../history/denominations/presentation.json');
const { missingMovingCards } = require('./pan-coverage.cjs');

const domain = (page) => page.evaluate(() => window.CHURCHTREE_TIMELINE.snapshot().domain);
const frame = (page) =>
  page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const laneSpacing = (page) =>
  page.locator('.gt-viewport .gt-lane-title[data-gt-lane-focus]').evaluateAll(([first, second]) => {
    return second.getBoundingClientRect().left - first.getBoundingClientRect().left;
  });

async function point(page, card, skip = 0) {
  const result = await page.locator('.gt-viewport').evaluate(
    (plot, [card, skip]) => {
      const box = plot.getBoundingClientRect();
      const seen = new Set();
      for (let y = box.top + 60; y < box.bottom - 10; y += 8) {
        for (let x = box.left + 20; x < box.right - 10; x += 8) {
          const hit = document.elementFromPoint(x, y);
          if (!plot.contains(hit) || !hit.closest('.gt-surface')) continue;
          const control = hit.closest('button:is(.gt-node-label, .gt-group-label):not(.gt-hit)');
          const action = control?.dataset.gtAction;
          const [kind, id] = action ? JSON.parse(action) : [];
          const members = kind === 'group' ? id : [id];
          if (
            card
              ? action &&
                !seen.has(action) &&
                window.CHURCHTREE_DATA.edges.some((e) => members.includes(e.from_id) || members.includes(e.to_id))
              : !hit.closest('button, a, .gt-lane-title')
          ) {
            if (card && seen.add(action).size <= skip) continue;
            // Keep the grab inside the card: an edge pixel can sit under the preview that hovering opens.
            const py = card ? Math.min(Math.max(y, control.getBoundingClientRect().top + 6), box.bottom - 10) : y;
            return { x, y: py, dy: py < box.top + box.height / 2 ? 120 : -120 };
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
          const axis = document.querySelector('.gt-named-ticks:not([hidden])') || document.querySelector('.gt-axis');
          observer.observe(axis, { childList: true });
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
  for (const deadline = Date.now() + 3000; Date.now() < deadline;) {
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
    const axes = [graph, ...graph.querySelectorAll('*')].flatMap((el) => {
      if (!el.checkVisibility()) return [];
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
  assert(await page.getByRole('dialog', { name: 'Key and lists' }).isHidden());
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
            const target = document.elementFromPoint(x, y);
            // A touch on a lifespan rail opens its preview instead of selecting the mark.
            if (target?.closest('.gt-lifespan-name')) continue;
            const mark = target?.closest(`button[data-gt-action^='["${kind}",']`);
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

async function assertTrueDateOverview(page) {
  await waitForChartPaint(page);
  const result = await page.locator('#graph').evaluate((graph) => {
    const nodes = new Map(window.CHURCHTREE_DATA.nodes.map((node) => [node.id, node]));
    const viewport = graph.querySelector('.gt-viewport').getBoundingClientRect();
    const axis = graph.querySelector('.gt-axis');
    const ticks = [...axis.querySelectorAll('.gt-date')].flatMap((tick) =>
      /^\d{4}$/.test(tick.textContent.trim())
        ? [{ year: Number(tick.textContent), y: axis.getBoundingClientRect().top + parseFloat(tick.style.top) }]
        : [],
    );
    if (ticks.length < 2) throw new Error('Overview requires two dated ticks to measure true positions');
    const day = (year) => Date.UTC(year, 0, 1);
    const position = (year) =>
      ticks[0].y +
      ((day(year) - day(ticks[0].year)) * (ticks[1].y - ticks[0].y)) / (day(ticks[1].year) - day(ticks[0].year));
    const cards = [...graph.querySelectorAll('button:is(.gt-node-label, .gt-group-label):not(.gt-hit)')].flatMap(
      (card) => {
        const [kind, payload] = JSON.parse(card.dataset.gtAction);
        const members = kind === 'group' ? payload : [payload];
        const box = card.getBoundingClientRect();
        if (
          box.right <= viewport.left ||
          box.left >= viewport.right ||
          box.bottom <= viewport.top ||
          box.top >= viewport.bottom ||
          !card.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })
        )
          return [];
        const start = Math.min(...members.map((id) => nodes.get(id).start_year));
        return [{ title: card.textContent, members, start, error: box.top - position(start) }];
      },
    );
    return {
      displaced: cards.filter(({ error }) => Math.abs(error) > 1),
      americanBaptist: cards.filter(({ members }) => members.includes('american-baptist-churches-usa')),
    };
  });
  assert.deepEqual(result.displaced, [], 'Every visible overview card starts at its recorded date');
  assert.ok(
    result.americanBaptist.some(({ start }) => start === 1907),
    `Default overview must show American Baptist or a genuinely 1907-starting cluster: ${JSON.stringify(result.americanBaptist)}`,
  );
}

async function check(browser, base, viewport, mobile) {
  const page = await browser.newPage({
    viewport,
    hasTouch: mobile,
    deviceScaleFactor: [1440, 390].includes(viewport.width) ? 1 : 1.5,
  });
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
    await page.goto(`${base}/church-history/?calendar=classic`);
    await page.locator('.gt-axis .gt-date').first().waitFor();
    await frame(page);
    const rendered = await page.evaluate(() => performance.now());
    if ([1440, 1227, 390].includes(viewport.width)) await assertTrueDateOverview(page);
    assert.equal(await page.locator('.gt-axis').count(), 1, `${viewport.width}: one calendar axis`);
    assert.equal(await page.locator('.gt-surface > svg').count(), 1);
    assert.equal(await page.locator('.gt-panel').count(), 0);
    assert.equal(await page.locator('.gt-lane-picker').count(), 0);
    assert.deepEqual(
      await page
        .locator('.gt-calendar > :visible')
        .evaluateAll((children) => children.map(({ classList }) => classList[0])),
      ['gt-header', 'gt-frame'],
      'the calendar has only its header and plot',
    );
    assert(await page.locator('#canvas > .legend').isHidden(), 'the host legend is not a timeline footer');
    if (process.env.CALENDAR_SCREENSHOTS) {
      await waitForChartPaint(page);
      await page.screenshot({ path: path.join(process.env.CALENDAR_SCREENSHOTS, `${viewport.width}.png`) });
    }
    const fitLaneSpacing = await laneSpacing(page);
    const click = await zoom(page, 'click');
    assert.ok((await laneSpacing(page)) > fitLaneSpacing, `${viewport.width}: zoom must widen the tradition lanes`);
    const wheel = await zoom(page, 'wheel');
    const touch = mobile && (await page.context().newCDPSession(page));
    // On narrow touch viewports, a background glide can carry every eligible card out of view.
    const first = await drag(page, touch, mobile);
    const second = await drag(page, touch, !mobile, -first.dy);
    const [card, background] = mobile ? [first, second] : [second, first];
    const initial = await page.evaluate((end) => window.longestTask(0, end), rendered);
    console.log({ viewport, initial, click, wheel, background, card });
    assert.ok(initial <= 300, 'initial task exceeds 300 ms');
    assert.ok(Math.max(click.elapsed, wheel.elapsed) <= 100, 'zoom exceeds 100 ms');
    assert.equal(
      Math.max(click.task, wheel.task, background.task, card.task),
      0,
      'pan and zoom must not produce long tasks',
    );
    await page.goto(`${base}/church-history/?calendar=classic`);
    await page.locator('.gt-axis .gt-date').first().waitFor();
    await frame(page);
    await checkSelection(page, mobile, viewport);
    if ([1440, 1227, 390].includes(viewport.width)) {
      await page.goto(`${base}/church-history/?calendar=classic`);
      await page.locator('.gt-axis .gt-date').first().waitFor();
      await checkContinuousPan(page, touch);
    }
  } finally {
    await page.close();
  }
}

async function scanNamed(plot, untilTrack = '') {
  return plot.evaluate(async (viewport, untilTrack) => {
    const vertical = viewport.dataset.orientation === 'vertical';
    const scroll = vertical ? 'scrollLeft' : 'scrollTop';
    const size = vertical ? 'clientWidth' : 'clientHeight';
    const limit = (vertical ? viewport.scrollWidth : viewport.scrollHeight) - viewport[size];
    const origin = vertical ? 'left' : 'top';
    const end = vertical ? 'right' : 'bottom';
    const headers = {};
    const wires = {};
    const rails = {};
    const eras = new Map();
    const captions = new Map();
    const invalid = new Set();
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const offsets = [0];
    const sampled = new Set(offsets);
    const addOffset = (position) => {
      const offset = Math.max(0, Math.min(limit, Math.round(position)));
      if (sampled.has(offset)) return;
      sampled.add(offset);
      offsets.push(offset);
    };
    for (let offset = viewport[size] / 2; offset < limit; offset += viewport[size] / 2) addOffset(offset);
    addOffset(limit);
    for (const offset of offsets) {
      viewport[scroll] = offset;
      await frame();
      const viewBox = viewport.getBoundingClientRect();
      const axisEnd = viewport.closest('.gt-frame').querySelector('.gt-axis').getBoundingClientRect()[end];
      const buttons = [...viewport.querySelectorAll('button.gt-named-header')];
      const measured = buttons
        .map((button) => ({ button, box: button.getBoundingClientRect() }))
        .sort((a, b) => a.box[origin] - b.box[origin]);
      for (const [index, { button, box }] of measured.entries()) {
        // A viewport-sized track may never be fully visible at fixed scroll increments.
        if (viewport.dataset.gtReveal === 'overview') addOffset(Number.parseFloat(button.style[origin]));
        const name = button.querySelector('strong');
        const key = button.dataset.gtTrack;
        const nameBox = name.getBoundingClientRect();
        headers[key] = {
          name: name.textContent,
          dates: button.dataset.gtDates,
          note: button.querySelector('.gt-named-note')?.textContent,
        };
        if (
          name.scrollWidth > name.clientWidth + 1 ||
          nameBox.top < box.top - 1 ||
          nameBox.bottom > box.bottom + 1 ||
          (index && box[origin] < measured[index - 1].box[end] - 1)
        )
          invalid.add(key);
      }
      for (const band of viewport.querySelectorAll('.gt-named-band[data-gt-era]'))
        eras.set(band.dataset.gtEra, band.querySelector('title').textContent);
      for (const caption of viewport.querySelectorAll('.gt-named-caption[data-gt-era]')) {
        const lines = [...caption.querySelectorAll('.gt-named-era')];
        if (
          lines.length &&
          lines.every((line) => {
            const bounds = line.getBoundingClientRect();
            return (
              bounds.width > 0 &&
              bounds.height > 0 &&
              bounds[origin] >= Math.max(viewBox[origin], axisEnd) - 1 &&
              bounds[end] <= viewBox[end] + 1 &&
              bounds.left >= viewBox.left - 1 &&
              bounds.right <= viewBox.right + 1 &&
              bounds.top >= viewBox.top - 1 &&
              bounds.bottom <= viewBox.bottom + 1 &&
              getComputedStyle(line).visibility === 'visible'
            );
          })
        )
          captions.set(caption.dataset.gtEra, lines.map((line) => line.textContent).join(' '));
      }
      for (const rail of viewport.querySelectorAll('[data-gt-lineage-bar]'))
        rails[rail.dataset.gtLineageBar] = Number(rail.getAttribute(vertical ? 'y1' : 'x1'));
      for (const wire of viewport.querySelectorAll('.gt-named-wire')) {
        const from = wire.getPointAtLength(0);
        const to = wire.getPointAtLength(wire.getTotalLength());
        wires[wire.dataset.gtLineageEdge] = {
          date: Number(wire.dataset.gtLineageDate),
          tentative: wire.classList.contains('gt-named-influence'),
          from: vertical ? from.x : from.y,
          to: vertical ? to.x : to.y,
          at: vertical ? to.y : to.x,
        };
      }
      const found = measured.some(
        ({ button, box }) =>
          button.dataset.gtTrack === untilTrack && box[origin] >= axisEnd - 2 && box[end] <= viewBox[end] + 1,
      );
      if (found) break;
    }
    if (!untilTrack) {
      viewport[scroll] = 0;
      await frame();
    }
    return { headers, wires, eras: [...eras], captions: Object.fromEntries(captions), rails, invalid: [...invalid] };
  }, untilTrack);
}

async function dragNamed(page, plot, orientation, touch) {
  const before = await domain(page);
  const { x, y, width, height } = await plot.boundingBox();
  const vertical = orientation === 'vertical';
  const startX = x + width * (vertical ? 0.5 : 0.8);
  const startY = y + height * (vertical ? 0.76 : 0.5);
  const [dx, dy] = vertical ? [0, -height * 0.14] : [-width * 0.14, 0];
  const send = (type, fraction) =>
    touch.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: startX + dx * fraction, y: startY + dy * fraction }],
    });
  if (!touch) await page.mouse.move(startX, startY);
  const start = await page.evaluate(() => performance.now());
  if (touch) await send('touchStart', 0);
  else await page.mouse.down();
  for (let i = 1; i <= 10; i++) {
    if (touch) await send('touchMove', i / 10);
    else await page.mouse.move(startX + (dx * i) / 10, startY + (dy * i) / 10);
    await frame(page);
  }
  if (touch) await send('touchEnd');
  else await page.mouse.up();
  await frame(page);
  assert.notEqual((await domain(page))[0], before[0], 'Dragging the named plot pans time');
  return page.evaluate((start) => window.longestTask(start, performance.now()), start);
}

async function checkNamedCalendar(browser, base, viewport, orientation) {
  const phone = Math.min(viewport.width, viewport.height) < 500;
  const page = await browser.newPage({
    viewport,
    hasTouch: phone,
    isMobile: phone,
    deviceScaleFactor: viewport.width === 1227 ? 1.5 : 1,
  });
  const plot = page.locator('.gt-viewport[data-gt-named-lineage]');
  const track = (key) => plot.locator(`[data-gt-track="${key}"]`);
  const level = (value) => page.locator(`.gt-viewport[data-gt-reveal="${value}"]`).waitFor();
  const touch = phone ? await page.context().newCDPSession(page) : null;
  const elca = 'evangelical-lutheran-church-in-america';
  const lcmc = 'lutheran-congregations-in-mission-for-christ';
  const dispute = 'had a full communion dispute that helped spur the formation of';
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
    await level('overview');
    await frame(page);
    assert.ok(
      await page.evaluate(() => window.longestTask(0, performance.now()) <= 300),
      'named startup exceeds 300 ms',
    );
    if (orientation === 'horizontal') {
      await page.locator('#orientation-horizontal').evaluate((button) => button.click());
      await page.locator('.gt-viewport[data-orientation="horizontal"][data-gt-named-lineage]').waitFor();
    }
    assert.equal(await plot.getAttribute('data-orientation'), orientation);
    assert.equal(await page.locator('.gt-axis[data-gt-named-axis]').count(), 1);
    assert(await page.locator('.gt-playback-toggle').isHidden(), 'Playback belongs to Classic calendar');
    const screenshot = (view) =>
      process.env.CALENDAR_SCREENSHOTS &&
      page.screenshot({
        path: path.join(process.env.CALENDAR_SCREENSHOTS, `${view}-${orientation}-${viewport.width}.png`),
      });
    const overview = await scanNamed(plot);
    await screenshot('overview');
    assert.equal(Object.keys(overview.headers).length, 16, 'Fit shows all 16 traditions');
    assert.ok(
      Object.keys(overview.headers).every((key) => key.startsWith('lane:')),
      'Fit never mounts a church track',
    );
    const eraNames = overview.eras.map(([id, title]) => [id, title.replace(/ \([^()]+?\)$/, '')]);
    // Fit passes all authored eras in source order; Graphiti keys them by that index.
    assert.deepEqual(
      Object.fromEntries(eraNames),
      Object.fromEntries(authoredEras.map(({ title }, index) => [`era:${index}`, title])),
      `Fit renders every authored era with its full title at ${viewport.width}x${viewport.height} (${orientation})`,
    );
    assert.ok(
      eraNames.some(([, name]) => name === 'Synod mergers and realignment'),
      'Fit uses the sourced era names',
    );
    assert.deepEqual(
      eraNames.filter(([id, name]) => overview.captions[id] !== name).map(([, name]) => name),
      [],
      `Fit shows complete era names outside tooltips at ${viewport.width}x${viewport.height} (${orientation})`,
    );
    assert.ok(
      Object.values(overview.captions).every((caption) => !/\u2026|\.{3}/.test(caption)),
      'Era captions have no ellipses',
    );
    assert.equal(overview.headers['lane:Anglican'].dates, '1534\u2013now');
    assert.deepEqual(overview.invalid, [], 'Fit lane names remain readable');
    for (const lane of ['Lutheran', 'Baptist', 'Methodist']) {
      const label = `lane:${lane}`;
      await scanNamed(plot, label);
      await track(label).click();
      await level('eras');
      if (lane === 'Lutheran' && orientation === 'vertical' && [1440, 390].includes(viewport.width)) {
        const key = page.getByRole('button', { name: 'Key and lists' });
        const openSources = page.getByRole('button', { name: 'Era sources', exact: true });
        const activate = (control) => (phone ? control.tap() : control.press('Enter'));
        await activate(key);
        if (!phone) {
          const list = page.locator('.gt-lists-index');
          const influence = list.locator('button[data-gt-list-key="uscr-elca-lcmc-2001"]');
          assert((await influence.textContent()).includes(dispute), 'The list keeps the sourced influence statement');
          const merger = list.locator('button[data-gt-list-key="alc-to-elca-1987"]');
          assert.match(await merger.textContent(), /merged into Evangelical Lutheran Church in America/);
        }
        await activate(openSources);
        const evidence = page.getByRole('dialog', { name: 'Lutheran era sources' });
        const era = evidence.locator('p').filter({ hasText: 'Synod mergers and realignment' });
        const link = era.getByRole('link', { name: /^Source 1:/ });
        const href = await link.getAttribute('href');
        await activate(link);
        const source = evidence.locator(href);
        assert(await source.isVisible(), 'The named era marker opens its cited evidence');
        assert(await source.evaluate((node) => node === document.activeElement), 'Evidence receives keyboard focus');
        await activate(evidence.getByRole('button', { name: 'Back to chart' }));
        assert(await key.evaluate((node) => node === document.activeElement), 'Closing evidence restores chart focus');
        await level('eras');
      }
      const eras = await scanNamed(plot);
      assert.ok(
        Object.keys(eras.headers).every((key) => key.startsWith('era:')),
        `${lane} opens eras before churches`,
      );
      const [era] = Object.entries(eras.headers).at(-1);
      await scanNamed(plot, era);
      await track(era).click();
      await level('churches');
      if (lane === 'Lutheran') {
        await page.waitForFunction(() => {
          const name = document.querySelector('[data-gt-lineage-node="american-lutheran-church"]');
          const plot = name?.closest('.gt-viewport');
          if (!plot) return false;
          const box = plot.getBoundingClientRect();
          const rect = name.getBoundingClientRect();
          const axis = plot.closest('.gt-frame').querySelector('.gt-axis').getBoundingClientRect();
          return plot.dataset.orientation === 'vertical'
            ? rect.left >= axis.right - 2 && rect.right <= box.right + 1
            : rect.top >= axis.bottom - 2 && rect.bottom <= box.bottom + 1;
        });
      }
      const story = await scanNamed(plot);
      assert.ok(Object.keys(story.headers).length > 1);
      assert.ok(Object.keys(story.headers).every((key) => key.startsWith('node:')));
      assert.ok(
        Object.values(story.headers).every(({ dates }) => dates),
        `${lane}: churches have date labels`,
      );
      assert.deepEqual(story.invalid, [], `${lane}: no truncated or overlapping church names`);
      const { axes, outer } = await chartGeometry(page);
      assert(
        axes.length <= 1 &&
          axes.every(([name, axis]) => name === 'gt-viewport' && axis === (orientation === 'vertical' ? 'X' : 'Y')),
        `${lane}: only the cross-axis plot scrolls`,
      );
      assert.deepEqual(outer, [0, 0, 0, 0], `${lane}: wrapper and document stay fixed`);

      const node = lane === 'Lutheran' ? `node:${elca}` : Object.keys(story.headers).at(-1);
      await scanNamed(plot, node);
      if (lane === 'Lutheran') {
        // Relationship context lives on the connectors, list and details, not in heading subtitles.
        assert.equal(story.headers[node].note, undefined, 'ELCA heading has no relationship subtitle');
        assert.equal(story.headers[`node:${lcmc}`].note, undefined, 'LCMC heading has no relationship subtitle');
        const [start, end] = await domain(page);
        assert.ok(end - start <= 46, 'The opened 1960-2001 era fills the time axis');
        assert.match(story.headers[node].dates, /^1988/);
        const merges = ['alc-to-elca-1987', 'lca-to-elca-1987', 'aelc-to-elca-1987'].map((id) => story.wires[id]);
        const day = (year) => Date.UTC(year, 0, 1) / 86400000;
        assert.equal(new Set(merges.map((wire) => wire.from)).size, 3, 'Three distinct predecessors');
        assert.equal(new Set(merges.map((wire) => wire.to)).size, 1, 'All three precede the same ELCA track');
        for (const wire of merges) {
          assert.equal(wire.date, day(1988));
          assert.equal(wire.tentative, false);
          assert.ok(Math.abs(wire.at - story.rails[elca]) < 0.5, 'Merger meets the ELCA start at its true position');
        }
        const departure = story.wires['uscr-elca-lcmc-2001'];
        assert.equal(departure.date, day(2001));
        assert.equal(departure.from, merges[0].to, 'The 2001 relationship leaves the ELCA track');
        assert(departure.tentative, 'The 2001 sources describe influence, not a structural split');
        assert.ok(Math.abs(departure.at - story.rails[lcmc]) < 0.5, 'Departure meets LCMC at its recorded start');
        await screenshot('lutheran-era');
      }
      await track(node).hover();
      assert(await track(node).evaluate((button) => button.matches('.gt-named-active:not(.gt-named-dim)')));
      if (lane === 'Lutheran') {
        assert.ok(
          await plot.locator('.gt-named-wire[data-gt-lineage-edge="uscr-elca-lcmc-2001"]:not(.gt-named-dim)').count(),
          'ELCA hover highlights its outgoing lineage',
        );
        if (!phone)
          assert.ok(await plot.locator('.gt-named-header.gt-named-dim').count(), 'Unrelated tracks are dimmed');
      }
      if (phone) await track(node).tap();
      else await track(node).click();
      await page.locator('#details').getByRole('heading', { name: story.headers[node].name, exact: true }).waitFor();
      await page.locator('#details #ancestry').waitFor();
      assert.equal(
        await page.locator('.gt-preview:visible').count(),
        0,
        'Selection uses host details, not a plot popover',
      );
      if (phone) await page.getByRole('button', { name: 'Back to graph' }).click();
      else await page.getByRole('button', { name: 'Close details', exact: true }).click();
      await frame(page);
      const click = await zoom(page, 'click');
      const panTask = await dragNamed(page, plot, orientation, touch);
      assert.ok(click.elapsed <= 100, `${lane}: zoom input to frame was ${click.elapsed} ms`);
      assert.equal(Math.max(click.task, panTask), 0, `${lane}: no 50 ms tasks during pan or zoom`);
      await page.locator('.gt-lane-focus-chip').click();
      await level('overview');
    }
    if (viewport.width === 1440 && orientation === 'vertical') {
      await page.goto(`${base}/church-history/?presentation=relationships`);
      await page.getByLabel('Find an entry').selectOption(elca);
      const phrase = page.locator('.gt-relationship-graph').getByText(dispute, { exact: true });
      await phrase.waitFor();
      await page.getByRole('button', { name: 'Show calendar timeline' }).click();
      await page.getByRole('button', { name: 'Explore relationships' }).click();
      await phrase.waitFor();
    }
    console.log(
      `Named Church History: ${viewport.width}x${viewport.height}, ${orientation}, Lutheran/Baptist/Methodist passed`,
    );
  } finally {
    await page.close();
  }
}

// A focused lane hides other traditions' eras, events and list rows, not just their cards.
// Only events whose linked records all sit in the lane belong to it; cross-tradition and unlinked ones don't.
async function assertLaneScoped(page, lane) {
  const scope = await page.evaluate((lane) => {
    const { nodes, presentation } = window.CHURCHTREE_DATA;
    const inLane = new Set(nodes.filter((n) => (n.tradition_family || 'Other') === lane).map((n) => n.id));
    const shown = (element) => element.checkVisibility() && element.getBoundingClientRect().width > 0;
    const periods = presentation.periods.filter(({ sourceNodeId }) => inLane.has(sourceNodeId));
    const laneEvents = new Set(
      presentation.events
        .filter(({ nodeIds }) => nodeIds.length && nodeIds.every((id) => inLane.has(id)))
        .map(({ id }) => id),
    );
    return {
      bands: [...document.querySelectorAll('#graph .gt-period-band')].filter(shown).length,
      labels: [...document.querySelectorAll('#graph .gt-period-label')].filter(shown).map((e) => e.textContent.trim()),
      periods: periods.map(({ label }) => label),
      // Laid-out event marks, including ones the label pass declutters away.
      events: [...document.querySelectorAll('#graph [data-gt-action^=\'["event"\']')]
        .map((e) => JSON.parse(e.dataset.gtAction)[1])
        .filter((id) => !laneEvents.has(id)),
    };
  }, lane);
  assert.ok(scope.bands <= scope.periods.length, `${lane} focus shades other lanes' eras: ${JSON.stringify(scope)}`);
  for (const label of scope.labels) assert.ok(scope.periods.includes(label), `${lane} focus labels ${label}`);
  assert.deepEqual([...new Set(scope.events)], [], `${lane} focus shows cross-tradition or other lanes' events`);
  await page.locator('.gt-lists-toggle').click();
  const lists = page.getByRole('dialog', { name: 'Key and lists' });
  await lists.waitFor();
  const outside = await lists.evaluate((dialog, lane) => {
    const { nodes, edges, presentation } = window.CHURCHTREE_DATA;
    const laneOf = new Map(nodes.map((n) => [n.id, n.tradition_family || 'Other']));
    const edgeById = new Map(edges.map((e) => [e.id, e]));
    const eventById = new Map(presentation.events.map((e) => [e.id, e]));
    return [
      ...dialog.querySelectorAll('.gt-lists-index li > button[data-gt-action], .gt-lists-index li [data-gt-action]'),
    ]
      .map((button) => JSON.parse(button.dataset.gtAction))
      .filter(([kind, id]) => {
        if (kind === 'node') return laneOf.get(id) !== lane;
        if (kind === 'event') {
          const nodeIds = eventById.get(id)?.nodeIds ?? [];
          return !nodeIds.length || nodeIds.some((node) => laneOf.get(node) !== lane);
        }
        if (kind !== 'edge') return false;
        const edge = edgeById.get(id);
        return edge && laneOf.get(edge.from_id) !== lane && laneOf.get(edge.to_id) !== lane;
      })
      .map(([kind, id]) => `${kind}:${id}`);
  }, lane);
  assert.deepEqual([...new Set(outside)], [], `${lane} focus lists other lanes`);
  await page.keyboard.press('Escape');
  await lists.waitFor({ state: 'hidden' });
}

async function checkLaneShare(browser, base, viewport) {
  const mobile = viewport.width === 390;
  const page = await browser.newPage({
    viewport,
    deviceScaleFactor: viewport.width === 1227 ? 1.5 : 1,
    hasTouch: mobile,
    reducedMotion: 'reduce',
  });
  try {
    await page.goto(`${base}/church-history/?calendar=classic`);
    const baptist = page.getByRole('button', { name: 'Show only Baptist', exact: true });
    const chip = page.getByRole('button', { name: 'Showing Baptist only. Show all lanes', exact: true });
    await baptist.waitFor();
    const { position, outer } = await chartGeometry(page);
    async function checkPosition() {
      const current = await chartGeometry(page);
      assert.deepEqual(current.position, position);
      assert.deepEqual(current.outer, outer);
    }
    const lists = page.getByRole('dialog', { name: 'Key and lists' });
    await page.locator('.gt-lists-toggle').click();
    await lists.waitFor();
    await checkPosition();
    await page.keyboard.press('Escape');
    await lists.waitFor({ state: 'hidden' });
    await checkPosition();
    if (mobile) await baptist.tap();
    else await baptist.click();
    await chip.waitFor();
    const lanes = page.locator('#graph .gt-lane-title:visible');
    await lanes.nth(1).waitFor({ state: 'hidden' });
    assert.deepEqual(await lanes.allTextContents(), ['Baptist']);
    await assertLaneScoped(page, 'Baptist');
    await assertCalendarToolbar(page);
    await page.getByRole('button', { name: 'Share timeline' }).click();
    const link = await page.getByRole('textbox', { name: 'Timeline link' }).inputValue();
    assert.equal(new URL(link).searchParams.get('lane'), 'Baptist');
    await page.getByRole('button', { name: 'Done' }).click();
    if (mobile) await chip.tap();
    else await chip.click();
    await chip.waitFor({ state: 'hidden' });
    assert.equal(new URL(page.url()).searchParams.has('lane'), false);
    await lanes.nth(1).waitFor();
    await page.goto(link);
    await chip.waitFor();
    await baptist.waitFor();
    assert.deepEqual(await lanes.allTextContents(), ['Baptist']);
    await chip.focus();
    await page.keyboard.press('Escape');
    await chip.waitFor({ state: 'hidden' });
    await lanes.nth(1).waitFor();
    assert.equal(new URL(page.url()).searchParams.has('lane'), false);
    await page.goto(`${base}/church-history/?calendar=classic&lane=not-a-lane`);
    await baptist.waitFor();
    assert.equal(new URL(page.url()).searchParams.has('lane'), false);
    // Horizontal labels context eras, so check lane scoping there as well.
    await page.goto(`${base}/church-history/?calendar=classic&lane=Baptist`);
    await chip.waitFor();
    await page.evaluate(() => document.getElementById('orientation-horizontal').click());
    await page.locator('#orientation-horizontal[aria-pressed="true"]').waitFor({ state: 'attached' });
    await chip.waitFor();
    assert.deepEqual(await lanes.allTextContents(), ['Baptist']);
    await assertLaneScoped(page, 'Baptist');
    // Events draw at the months level. A Pentecostal and Baptist founding is cross-tradition
    // context, so Baptist focus hides it until the chip restores every lane.
    const cogic = page.locator('#graph .gt-event-label[data-gt-action=\'["event","event-cogic-1897"]\']');
    await showYears(page, 1896, 1898);
    await page.locator('#graph .graphiti-timeline[data-level="months"]').waitFor();
    await chip.waitFor();
    await assertLaneScoped(page, 'Baptist');
    assert.equal(await cogic.count(), 0, 'Baptist focus hides the cross-tradition 1897 event');
    if (mobile) await chip.tap();
    else await chip.click();
    await chip.waitFor({ state: 'hidden' });
    await cogic.waitFor();
  } finally {
    await page.close();
  }
}

async function showYears(page, from, to) {
  const filters = page.getByRole('button', { name: 'Filters', exact: true });
  if ((await filters.getAttribute('aria-expanded')) === 'false') await filters.click();
  const start = page.getByRole('spinbutton', { name: 'Timeline start year' });
  if (!(await start.isVisible())) await page.getByRole('button', { name: 'Date range', exact: true }).click();
  await start.fill(String(from));
  await page.getByRole('spinbutton', { name: 'Timeline end year' }).fill(String(to));
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  if ((await filters.getAttribute('aria-expanded')) === 'true') await filters.click();
}

function waitForChartPaint(page) {
  return page.waitForFunction(() => {
    const graph = document.querySelector('#graph');
    return (
      !graph.querySelector('[data-graphiti-entrance-pending]') &&
      !graph.getAnimations({ subtree: true }).some(({ playState }) => playState === 'running')
    );
  });
}

async function checkContinuousPan(page, touch) {
  for (const [level, from, to] of [
    ['overview', 1925, 2015],
    ['decades', 1951, 1989],
    ['years', 1964, 1976],
  ]) {
    async function setRange() {
      const filters = page.getByRole('button', { name: 'Filters', exact: true });
      await filters.click();
      const start = page.getByRole('spinbutton', { name: 'Timeline start year' });
      if (!(await start.isVisible())) await page.getByRole('button', { name: 'Date range', exact: true }).click();
      await start.fill(String(from));
      await page.getByRole('spinbutton', { name: 'Timeline end year' }).fill(String(to));
      await page.getByRole('button', { name: 'Apply', exact: true }).click();
      if ((await filters.getAttribute('aria-expanded')) === 'true') await filters.click();
      await page.locator(`.gt-calendar-mount[data-level="${level}"] .gt-date`).first().waitFor();
      await waitForChartPaint(page);
      await frame(page);
    }
    await setRange();
    const plot = page.locator('.gt-viewport');
    const { x, y } = await plot.evaluate((viewport) => {
      const box = viewport.getBoundingClientRect();
      for (let y = box.top + 60; y + 600 < box.bottom; y += 6)
        for (let x = box.left + 20; x < box.right - 20; x += 6) {
          const hit = document.elementFromPoint(x, y);
          if (hit?.closest('.gt-surface') && !hit.closest('button, a')) return { x, y };
        }
      throw new Error('No background hit point for a 600px drag');
    });
    const sendTouch = (type, offset = 0) =>
      touch.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + offset }],
      });
    async function pan() {
      if (touch) await sendTouch('touchStart');
      else {
        await page.mouse.move(x, y);
        await page.mouse.down();
      }
      for (let offset = 20; offset <= 600; offset += 20) {
        if (touch) await sendTouch('touchMove', offset);
        else await page.mouse.move(x, y + offset);
        await page.evaluate(() => new Promise(requestAnimationFrame));
      }
      await frame(page);
      if (touch) await sendTouch('touchEnd');
      else await page.mouse.up();
      await frame(page);
      await page.waitForFunction(() => !document.querySelector('.gt-surface.is-gliding'));
      await frame(page);
    }
    const before = await domain(page);
    const taskStart = await page.evaluate(() => performance.now());
    await pan();
    const task = await page.evaluate((start) => window.longestTask(start, performance.now()), taskStart);
    assert.notEqual((await domain(page))[0], before[0], `${level}: the 600px drag did not pan time`);
    assert.equal(task, 0, `${level}: the 600px drag produced a ${task}ms long task`);
    await setRange();
    const anchors = await page.evaluate(() => {
      const viewport = document.querySelector('.gt-viewport');
      const range = document.querySelector('.gt-range');
      const surface = viewport.querySelector('.gt-surface');
      const box = viewport.getBoundingClientRect();
      const selector = ':is(.gt-labels, .gt-tile-labels) :is(.gt-node-label, .gt-group-label):not(.gt-hit)';
      const nodes = new Map(window.CHURCHTREE_DATA.nodes.map((node) => [node.id, node]));
      const isDrawn = (card) => {
        const rect = card.getBoundingClientRect();
        return (
          rect.bottom > box.top &&
          rect.top < box.bottom &&
          rect.right > box.left &&
          rect.left < box.right &&
          card.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })
        );
      };
      // Time runs down the plot, so each card's lane column is fixed while panning. Record which
      // cards fall in the visible columns from the populated, stationary layout, and their true starts.
      const anchors = Array.from(viewport.querySelectorAll(selector)).flatMap((card) => {
        const rect = card.getBoundingClientRect();
        if (!card.dataset.gtAction || !(rect.right > box.left && rect.left < box.right)) return [];
        const [kind, payload] = JSON.parse(card.dataset.gtAction);
        const years = (kind === 'group' ? payload : [payload]).map((id) => nodes.get(id)?.start_year);
        if (!years.every(Number.isInteger)) return [];
        // The painted range counts UTC days; setUTCFullYear keeps years before 100 literal.
        const start = new Date(0);
        start.setUTCFullYear(Math.min(...years), 0, 1);
        return [{ key: card.dataset.gtAction, at: start.getTime() / 86400000 }];
      });
      const frames = [];
      let request;
      const sample = (time) => {
        const cards = viewport.querySelectorAll(selector);
        frames.push({
          time,
          moving: surface.matches('.is-panning, .is-gliding'),
          start: Number(range.dataset.gtStart),
          domain: [Number(range.dataset.gtStart), Number(range.dataset.gtEnd)],
          shown: Array.from(cards).flatMap((card) => (isDrawn(card) ? [card.dataset.gtAction] : [])),
          label: range.textContent,
          all: Array.from(cards, (card) => card.dataset.gtAction || card.textContent).sort(),
          drawn: Array.from(cards).some(isDrawn),
          cards: Array.from(cards).flatMap((card) => {
            const rect = card.getBoundingClientRect();
            if (!(rect.bottom > box.top && rect.top < box.bottom && rect.right > box.left && rect.left < box.right))
              return [];
            const visible = card.checkVisibility({
              opacityProperty: true,
              visibilityProperty: true,
              contentVisibilityAuto: true,
            });
            return [{ key: `${card.textContent}@${Math.round(rect.left)}`, top: rect.top, visible }];
          }),
          height: box.height,
        });
        request = requestAnimationFrame(sample);
      };
      request = requestAnimationFrame(sample);
      window.endPanCapture = () => {
        cancelAnimationFrame(request);
        return frames;
      };
      return anchors;
    });
    await pan();
    const frames = await page.evaluate(() => window.endPanCapture());
    const moving = frames.filter((frame) => frame.moving);
    assert.ok(moving.length >= 30, `${level}: sampled only ${moving.length} moving frames`);
    const blank = frames.filter(({ drawn }) => !drawn);
    assert.ok(
      frames.some(({ drawn }) => drawn),
      `${level}: no frame drew a card`,
    );
    // Cards sit at their true starts and never dock (owner: "I want the timeline to be true"),
    // so a frame can lack a card only when no card's true position intersects the view. Labels
    // stay mounted off screen, so the set of cards must not change while panning.
    const keys = ({ all }) => all.join('|');
    assert.ok(
      frames.every((frame) => keys(frame) === keys(frames[0])),
      `${level}: cards appeared or disappeared while panning: ${JSON.stringify(blank.slice(0, 2))}`,
    );
    const hidden = moving.flatMap(({ label, cards }) =>
      cards.filter(({ visible }) => !visible).map(({ key }) => `${label}: ${key}`),
    );
    assert.deepEqual(hidden.slice(0, 5), [], `${level}: cards in view failed to draw`);
    // Every card whose true start the moving range covers must be drawn; only true gaps may be blank.
    assert.ok(anchors.length, `${level}: no cards in the visible lanes to check`);
    const missing = missingMovingCards(moving, anchors);
    assert.deepEqual(missing.slice(0, 5), [], `${level}: cards in the moving range were not drawn`);
    // A card at its true date moves with time; one that holds still while the range moves is docked.
    const docked = moving.slice(1).flatMap((frame, index) => {
      const previous = moving[index];
      const [from, to] = (frame.label.match(/\d{3,4}/g) || []).map(Number);
      const shift = (Math.abs(frame.start - previous.start) * frame.height) / ((to - from) * 365.25);
      if (shift < 2) return [];
      return frame.cards
        .filter(({ key, top }) => previous.cards.some((card) => card.key === key && Math.abs(card.top - top) < 0.5))
        .map(({ key }) => `${frame.label}: ${key}`);
    });
    assert.deepEqual(docked.slice(0, 5), [], `${level}: cards docked while panning`);
    assert.ok(
      moving.every(({ start, label }) => Number.isFinite(start) && label.trim()),
      `${level}: missing range`,
    );
    assert.ok(new Set(moving.map(({ label }) => label)).size > 1, `${level}: range froze while panning`);
    const settled = frames[frames.indexOf(moving.at(-1)) + 1];
    assert.ok(settled && settled.time - moving.at(-1).time <= 100, `${level}: layout did not settle on time`);
    // Per-frame geometry reads can force layout. Keep the input timing gate on the unsampled drags.
    const sampledTask = await page.evaluate(
      ([start, end]) => window.longestTask(start, end),
      [moving[0].time, moving.at(-1).time],
    );
    console.log({ level, distance: 600, frames: frames.length, moving: moving.length, task, sampledTask });
  }
}

const launch = { ignoreDefaultArgs: ['--hide-scrollbars'] };
async function run({ browser, base }) {
  for (const [width, height] of [
    [1440, 900],
    [1227, 870],
    [390, 844],
    [844, 390],
  ])
    for (const orientation of ['horizontal', 'vertical'])
      await checkNamedCalendar(browser, base, { width, height }, orientation);
  for (const [width, height] of [
    [1440, 900],
    [1227, 870],
    [390, 844],
  ])
    await checkLaneShare(browser, base, { width, height });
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
