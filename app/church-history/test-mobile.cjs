const assert = require('node:assert/strict'),
  fs = require('fs'),
  path = require('path');
const browserTest = require('../scripts/browser-test.cjs');
const {
  frame,
  timelineIdle,
  resizeGraph,
  openCatalogue,
  timelineNode,
  domainSpan,
  assertCalendarToolbar,
} = require('../scripts/browser-state.cjs');
const repoRoot = path.resolve(__dirname, '../..'),
  root = path.resolve(repoRoot, process.env.CHURCHTREE_TEST_ROOT || 'dist'),
  output = path.join(repoRoot, '.tmp/browser-check');
fs.mkdirSync(output, { recursive: true });

const domain = (page) => page.evaluate(() => CHURCHTREE_TIMELINE.snapshot().domain);
// Glide commits a panned domain once the release momentum settles.
async function pannedDomain(page, before) {
  await page
    .waitForFunction(
      (start) => CHURCHTREE_TIMELINE.snapshot().domain.some((v, i) => Math.abs(v - start[i]) > 0.1),
      before,
      { timeout: 3000 },
    )
    .catch(() => {});
  return domain(page);
}

async function assertTimelineControlsFit(page, size) {
  const stage = await page.locator('.graph-stage').boundingBox();
  if (size.height >= 390) {
    assert(Math.abs(stage.y + stage.height - size.height) <= 1, 'Graph frame extends to the viewport bottom');
  } else {
    assert(stage.y + stage.height > size.height, 'Short landscape scrolls instead of overlapping the controls');
  }
  await assertCalendarToolbar(page);
}

async function assertResponsiveLayouts(page, size) {
  for (const orientation of ['Vertical', 'Horizontal']) {
    await page.getByRole('button', { name: 'Filters', exact: true }).tap();
    await page.getByRole('button', { name: orientation, exact: true }).tap();
    await page.getByRole('button', { name: 'Filters', exact: true }).tap();
    await assertTimelineControlsFit(page, size);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({
      path: path.join(output, `mobile-layout-${orientation}-${size.width}x${size.height}.png`),
    });
  }
  const toggle = page.getByRole('button', { name: 'Search church history', exact: true });
  await toggle.tap();
  await page.locator('#search').fill('Church');
  if (size.width === 320 || size.height === 390) {
    await page.getByRole('button', { name: 'Show more results', exact: true }).tap();
    const added = page.locator('#results button').nth(12);
    assert(await added.evaluate((button) => button === document.activeElement));
    const hit = await added.boundingBox(),
      panel = await page.locator('#search-form').boundingBox();
    assert(hit.y >= panel.y && hit.y + hit.height <= panel.y + panel.height);
  }
  await page.locator('#search').fill('PCA');
  if (size.width === 320) await page.locator('#search-form').getByRole('button', { name: 'Find', exact: true }).tap();
  else await page.getByRole('button', { name: /^PCA ·/ }).tap();
  const dialog = page.getByRole('dialog', { name: 'Historical details' });
  await dialog.waitFor();
  assert(await page.locator('#details').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  const before = await domain(page);
  await page.getByRole('button', { name: 'Back to graph', exact: true }).tap();
  await page.getByRole('button', { name: 'Details', exact: true }).tap();
  await page.getByRole('button', { name: 'Back to graph', exact: true }).tap();
  assert.deepEqual(await domain(page), before);
}

async function assertPhoneSearch(page, size, searchToggle) {
  assert(!(await page.locator('#search-form').isVisible()), 'Search starts collapsed');
  const graphBefore = await page.locator('#graph').boundingBox();
  await page.screenshot({ path: path.join(output, `mobile-search-collapsed-${size.width}.png`) });
  if (size.width === 390 || size.width === 320 || size.height === 390) {
    const initial = await domain(page);
    await page.getByRole('button', { name: 'Zoom in', exact: true }).tap();
    assert(domainSpan(await domain(page)) < domainSpan(initial));
    await openCatalogue(page);
    await timelineNode(page, 'episcopal-church').tap();
    await page.getByRole('dialog', { name: 'Historical details' }).waitFor();
    assert.match(await page.locator('#details h2').innerText(), /Episcopal Church/);
    assert.equal(await page.locator('#branch').inputValue(), '');
    const revealed = await domain(page);
    const startYear = await page.evaluate(
      () => CHURCHTREE_DATA.nodes.find(({ id }) => id === 'episcopal-church').start_year,
    );
    assert(revealed[0] <= startYear && revealed[1] >= startYear, 'The list reveals the entry date');
    await page.getByRole('button', { name: 'Back to graph' }).tap();
    assert.deepEqual(await domain(page), revealed);
    await page.getByRole('button', { name: 'Close key and lists' }).tap();
    await page.evaluate(() => scrollTo(0, 0));
  }
  await searchToggle.tap();
  assert.equal(await searchToggle.getAttribute('aria-expanded'), 'true');
  assert(await page.locator('#search').evaluate((el) => el === document.activeElement), 'Opening search focuses input');
  assert(
    await page.locator('#search').evaluate((el) => parseFloat(getComputedStyle(el).fontSize) >= 16),
    'Input avoids iOS focus zoom',
  );
  assert.equal(
    await page
      .locator('#search-form')
      .getByRole('button', { name: 'Find', exact: true })
      .evaluate((el) => getComputedStyle(el).fontSize),
    '13px',
  );
  assert.deepEqual(await page.locator('#graph').boundingBox(), graphBefore, 'Search does not resize the timeline');
  if (size.width === 320 || size.height === 390) {
    await page.locator('#search').fill('Church');
    const more = page.getByRole('button', { name: 'Show more results', exact: true });
    await more.tap();
    const firstAdded = page.locator('#results button').nth(12);
    assert(await firstAdded.evaluate((button) => button === document.activeElement));
    const hit = await firstAdded.boundingBox(),
      panel = await page.locator('#search-form').boundingBox();
    assert(hit.y >= panel.y && hit.y + hit.height <= panel.y + panel.height, 'First added result is fully visible');
    assert(await page.locator('#search-form').evaluate((panel) => panel.scrollWidth <= panel.clientWidth));
    await page.screenshot({ path: path.join(output, `mobile-search-more-${size.width}.png`) });
  }
  await page.locator('#search').fill('OPC');
  await page.screenshot({ path: path.join(output, `mobile-search-expanded-${size.width}.png`) });
  await page.keyboard.press('Escape');
  assert(!(await page.locator('#search-form').isVisible()));
  assert(await searchToggle.evaluate((el) => el === document.activeElement), 'Escape returns toggle focus');
  await searchToggle.tap();
  assert.equal(await page.locator('#search').inputValue(), 'OPC', 'Closing preserves query');
  await page.getByRole('button', { name: /^OPC ·/ }).waitFor({ state: 'visible' });
  await searchToggle.tap();
  assert(!(await page.locator('#search-form').isVisible()));
  if (size.width === 390) {
    await searchToggle.tap();
    await resizeGraph(page, { width: 1280, height: 800 });
    assert(await page.locator('#search').isVisible());
    assert(await searchToggle.isVisible());
    await page.locator('#search').focus();
    await resizeGraph(page, size);
    assert(
      await page.locator('#search').evaluate((el) => el === document.activeElement),
      'Resizing preserves focus in the open search',
    );
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#search').inputValue(), 'OPC');
  }
  return graphBefore;
}

async function assertPinchAndPan(page, context, filters) {
  const client = await context.newCDPSession(page);
  async function startGesture(points) {
    for (let count = 1; count <= points.length; count++)
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points.slice(0, count) });
  }
  async function gesture(points, endPoints) {
    await startGesture(points);
    for (let i = 1; i <= 12; i++) {
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: points.map((p, j) => ({
          id: p.id,
          x: p.x + ((endPoints[j].x - p.x) * i) / 12,
          y: p.y + ((endPoints[j].y - p.y) * i) / 12,
        })),
      });
      await frame(page);
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await frame(page);
  }
  async function touchOrigin(orientation, branch, offsets) {
    const surface = page.locator(`#graph .gt-viewport[data-orientation="${orientation.toLowerCase()}"] .gt-surface`);
    await surface.waitFor();
    await frame(page);
    // The phone overview interleaves plotted bands with a long list of dated entries.
    const plot =
      (await surface.getAttribute('data-phone-overview')) === null
        ? surface
        : surface.locator('.gt-phone-strip').first();
    await plot.scrollIntoViewIfNeeded();
    await frame(page);
    const horizontal = orientation === 'Horizontal';
    const { origin, bounds, targets } = await plot.evaluate(
      (element, { horizontal, offsets }) => {
        const rects = [element, element.closest('.gt-viewport'), element.closest('#graph')].map((node) =>
          node.getBoundingClientRect(),
        );
        const left = Math.max(0, ...rects.map((rect) => rect.left));
        const right = Math.min(innerWidth, ...rects.map((rect) => rect.right));
        const top = Math.max(0, ...rects.map((rect) => rect.top));
        const bottom = Math.min(innerHeight, ...rects.map((rect) => rect.bottom));
        const bounds = { left, right, top, bottom };
        const radius = Math.max(...offsets.map(Math.abs));
        const insetX = horizontal ? radius : 0;
        const insetY = horizontal ? 0 : radius;
        const targets = new Set();
        if (right - left > insetX * 2 && bottom - top > insetY * 2)
          for (const row of [0.5, 0.25, 0.75])
            for (const column of [0.5, 0.25, 0.75]) {
              const x = Math.round(left + insetX + column * (right - left - 2 * insetX));
              const y = Math.round(top + insetY + row * (bottom - top - 2 * insetY));
              const hits = offsets.map((offset) =>
                document.elementFromPoint(x + (horizontal ? offset : 0), y + (horizontal ? 0 : offset)),
              );
              if (hits.every((target) => element.contains(target))) return { origin: { x, y } };
              for (const hit of hits)
                if (!element.contains(hit))
                  targets.add(
                    hit
                      ? [hit, hit.parentElement, hit.parentElement?.parentElement]
                          .filter(Boolean)
                          .map((node) =>
                            [node.localName, node.id, node.getAttribute('class')].filter(Boolean).join(':'),
                          )
                          .join(' < ')
                      : null,
                  );
            }
        return { bounds, targets: [...targets] };
      },
      { horizontal, offsets },
    );
    if (!origin)
      await page.screenshot({
        path: path.join(output, `mobile-gesture-${orientation.toLowerCase()}-${branch || 'all'}-miss.png`),
      });
    assert(
      origin,
      `${orientation} ${branch || 'all branches'} gesture needs exposed plot space: ${JSON.stringify({ bounds, targets })}`,
    );
    return (delta, id = 0) => ({
      id,
      x: origin.x + (horizontal ? delta : 0),
      y: origin.y + (horizontal ? 0 : delta),
    });
  }
  async function setGestureLayout(orientation, branch) {
    // A tap immediately after a gesture can be consumed to stop native scrolling.
    if ((await filters.getAttribute('aria-expanded')) === 'false') await filters.press('Enter');
    const branchFilter = page.locator('#branch');
    if ((await branchFilter.inputValue()) !== branch) await branchFilter.selectOption(branch);
    await page.getByRole('button', { name: orientation, exact: true }).press('Enter');
    await filters.press('Enter');
    await page.getByRole('button', { name: 'Filters', exact: true, expanded: false }).waitFor();
    await timelineIdle(page);
    const closePreview = page.getByRole('button', { name: 'Close preview', exact: true });
    if (await closePreview.isVisible()) {
      await closePreview.press('Enter');
      await closePreview.waitFor({ state: 'hidden' });
    }
  }
  for (const orientation of ['Vertical', 'Horizontal'])
    for (const branch of ['Presbyterian', '']) {
      await setGestureLayout(orientation, branch);
      const pinchOffsets = [-55, -25, 0, 25, 55];
      const point = await touchOrigin(orientation, branch, pinchOffsets);
      const a = [point(-25), point(25, 1)];
      const b = [point(-55), point(55, 1)];
      const initial = await domain(page);
      const scale = await page.evaluate(() => visualViewport.scale);
      await gesture(a, b);
      const zoomed = await domain(page);
      assert(domainSpan(zoomed) < domainSpan(initial) * 0.9, orientation + ' real pinch must zoom timeline');
      assert.equal(
        await page.evaluate(() => visualViewport.scale),
        scale,
        'Pinch inside timeline must not zoom webpage',
      );
      // Removing one finger rebases at the remaining contact; cancellation clears it.
      const reverse = await touchOrigin(orientation, branch, pinchOffsets);
      const wide = [reverse(-55), reverse(55, 1)];
      await startGesture(wide);
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [wide[0]] });
      assert(
        Math.abs(domainSpan(await domain(page)) - domainSpan(zoomed)) < 0.001,
        'Finger transition must not jump scale',
      );
      await client.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      await gesture(wide, [reverse(-25), reverse(25, 1)]);
      assert(domainSpan(await domain(page)) > domainSpan(zoomed) * 1.1, 'Reverse pinch must zoom out');
      assert(
        !(await page.getByRole('dialog', { name: 'Historical details' }).isVisible()),
        'Pinch must not activate a node',
      );
      await page.getByRole('button', { name: 'Zoom in', exact: true }).tap();
      const pan = await touchOrigin(orientation, branch, [0]);
      const beforePan = await domain(page);
      await gesture([pan(0)], [pan(-65)]);
      const panned = await pannedDomain(page, beforePan);
      assert(
        Math.max(...panned.map((v, i) => Math.abs(v - beforePan[i]))) > 0.1,
        orientation + ' ' + branch + ' One-finger drag must pan time ' + JSON.stringify({ beforePan, panned }),
      );
    }
  await setGestureLayout('Vertical', 'Presbyterian');
}

async function assertPhoneOverviewKey(page, url) {
  // Graphiti's phone overview requires exact-day intervals; Church History uses year precision.
  await page.route('**/shared/timeline-renderer.js?*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: `${await response.text()}
        const loadRenderer = window.loadTimelineRenderer;
        window.loadTimelineRenderer = async () => {
          const renderer = await loadRenderer();
          return {
            ...renderer,
            renderGraphiti(options) {
              const exactDate = (date) => ({ value: date.value + '-01-01' });
              return renderer.renderGraphiti({
                ...options,
                placementOf(record) {
                  const placement = options.placementOf(record);
                  if (placement.kind !== 'interval') return placement;
                  return {
                    ...placement,
                    start: exactDate(placement.start),
                    end: placement.end.kind === 'known'
                      ? { kind: 'known', date: exactDate(placement.end.date) }
                      : placement.end,
                  };
                },
              });
            },
          };
        };`,
    });
  });
  await page.goto(url);
  await timelineIdle(page);
  const filters = page.getByRole('button', { name: 'Filters', exact: true });
  await filters.press('Enter');
  await page.locator('#branch').selectOption('Presbyterian');
  await page.getByRole('button', { name: 'Horizontal', exact: true }).press('Enter');
  await filters.press('Enter');
  const phoneOverview = page.locator('.gt-surface[data-phone-overview]');
  await phoneOverview.waitFor();
  const toggle = page.getByRole('button', { name: 'Key and lists', exact: true });
  const lists = page.getByRole('dialog', { name: 'Key and lists', includeHidden: true });
  const key = lists.getByRole('region', { name: 'Timeline key', includeHidden: true });
  await page.setViewportSize({ width: 680, height: 844 });
  await phoneOverview.waitFor({ state: 'detached' });
  await page.setViewportSize({ width: 390, height: 844 });
  await phoneOverview.waitFor();
  assert.equal(await key.count(), 1, 'The control still references the key after Graphiti repaints');
  assert(await key.isHidden(), 'Phone overview keeps the key collapsed after repaint');
  await toggle.press('Enter');
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  assert(await key.isVisible());
  await page.keyboard.press('Escape');
  assert(await key.isHidden());
  assert(await toggle.evaluate((el) => el === document.activeElement));
}

async function assertPhoneTimeline(page, context, size, graphBefore) {
  assert.equal(await page.locator('#branch').isVisible(), false, 'Filters start collapsed');
  const filters = page.getByRole('button', { name: 'Filters', exact: true });
  async function openFilters() {
    if ((await filters.getAttribute('aria-expanded')) === 'false') await filters.tap();
  }
  async function closeFilters() {
    if ((await filters.getAttribute('aria-expanded')) === 'true') await filters.tap();
  }
  await page.getByRole('button', { name: 'Filters', exact: true }).tap();
  assert(await page.locator('#branch').isVisible());
  await page.locator('#branch').focus();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#branch').isVisible(), false);
  assert.equal(await page.locator('#mobile-settings-toggle').evaluate((el) => el === document.activeElement), true);
  await page.getByRole('button', { name: 'Filters', exact: true }).tap();
  assert.deepEqual(await page.locator('#graph').boundingBox(), graphBefore, 'Filters do not resize the timeline');
  assert(
    await page.locator('#view-settings').evaluate((el) => el.scrollWidth <= el.clientWidth),
    'Filter controls fit their panel',
  );
  await page.screenshot({ path: path.join(output, `mobile-settings-${size.width}x${size.height}.png`) });
  await page.locator('#branch').selectOption('Presbyterian');
  assert.equal(await page.getByRole('button', { name: 'Vertical', exact: true }).getAttribute('aria-pressed'), 'true');
  await timelineIdle(page);
  await assertPinchAndPan(page, context, filters);
  await closeFilters();
  const start = await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot());
  await page.getByRole('button', { name: 'Zoom in', exact: true }).tap();
  await timelineIdle(page);
  const afterZoom = await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot());
  assert(
    afterZoom.domain[1] - afterZoom.domain[0] < start.domain[1] - start.domain[0],
    'Touch zoom must narrow the visible date range',
  );
  const beforePan = await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot().domain[0]);
  await page.getByRole('button', { name: 'Later', exact: true }).tap();
  await timelineIdle(page);
  assert((await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot().domain[0])) > beforePan);
  await openFilters();
  await page.getByRole('button', { name: 'Horizontal', exact: true }).tap();
  await page.getByRole('button', { name: 'Date range', exact: true }).tap();
  assert(await page.locator('#year-from').isVisible());
  await page.getByRole('button', { name: 'Date range', exact: true }).tap();
  assert(!(await page.locator('#year-from').isVisible()));
  if (size.width === 390) await page.getByRole('button', { name: 'Reset', exact: true }).tap();
  await closeFilters();
  await page.evaluate(() => scrollTo(0, 0));
  await assertTimelineControlsFit(page, size);
  if (size.width === 390) {
    const swipeDistance = 160;
    await page.getByRole('button', { name: 'Zoom in', exact: true }).tap();
    await timelineIdle(page);
    const plot = page.locator('#graph .gt-viewport[data-orientation="horizontal"] .gt-surface');
    await plot.scrollIntoViewIfNeeded();
    await frame(page);
    const { origin, bounds } = await plot.evaluate((element, distance) => {
      const surface = element.getBoundingClientRect();
      const viewport = element.closest('.gt-viewport').getBoundingClientRect();
      const left = Math.max(0, viewport.left, surface.left) + distance;
      const right = Math.min(innerWidth, viewport.right, surface.right);
      const top = Math.max(0, viewport.top, surface.top);
      const bottom = Math.min(innerHeight, viewport.bottom, surface.bottom);
      for (let y = Math.ceil(top + 12); y < bottom - 12; y += 12)
        for (let x = Math.floor(right - 12); x > left + 12; x -= 12) {
          const hit = document.elementFromPoint(x, y);
          if (element.contains(hit) && !hit.closest('button, a')) return { origin: { x, y } };
        }
      return { bounds: { left, right, top, bottom } };
    }, swipeDistance);
    assert(origin, `Swipe needs exposed chart space: ${JSON.stringify(bounds)}`);
    const { x, y } = origin;
    const client = await context.newCDPSession(page);
    const before = await domain(page);
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    // Ease to a stop: Chromium can consume the next tap to cancel a high-velocity fling.
    for (let i = 1; i <= 8; i++) {
      const distance = swipeDistance * (1 - (1 - i / 8) ** 3);
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - distance, y }] });
      await frame(page);
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const after = await pannedDomain(page, before);
    assert(after[0] > before[0], `A real touch swipe must pan time horizontally: ${before} -> ${after}`);
  }
}

async function assertPhoneDetails(page, size, searchToggle) {
  assert.equal(
    await searchToggle.getAttribute('aria-expanded'),
    'false',
    'Search remains collapsed while exploring timeline',
  );
  await searchToggle.tap();
  assert.equal(await searchToggle.getAttribute('aria-expanded'), 'true', 'Search toolbar tap opens after a swipe');
  await page.locator('#search').fill('PCA');
  if (size.width === 390) await page.keyboard.press('Enter');
  else if (size.width === 320)
    await page.locator('#search-form').getByRole('button', { name: 'Find', exact: true }).tap();
  else await page.getByRole('button', { name: /^PCA ·/ }).tap();
  await page.locator('#search-form').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#search').inputValue(), 'PCA', 'Result selection preserves query');
  const dialog = page.getByRole('dialog', { name: 'Historical details' });
  await dialog.waitFor();
  assert.match(await page.locator('#details h2').innerText(), /Presbyterian Church in America/);
  await page.locator('#ancestry').waitFor();
  assert.match(await page.locator('#details').innerText(), /Why it formed/);
  assert(
    await page.locator('#details').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    'Profile text must fit its sheet',
  );
  await page.screenshot({ path: path.join(output, `mobile-profile-${size.width}x${size.height}.png`) });
  await page.getByRole('button', { name: 'Back to graph', exact: true }).tap();
  assert(!(await dialog.isVisible()));
  const selectedRange = await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot().domain),
    selectedYear = await page.evaluate(() => CHURCHTREE_DATA.nodes.find((node) => node.id === 'pca').start_year);
  assert(
    selectedRange[0] <= selectedYear && selectedRange[1] >= selectedYear,
    'Search must reveal the selected date on mobile: ' + JSON.stringify(selectedRange),
  );
  if (size.width === 320 || size.height === 390) {
    const snapshot = () =>
      page.evaluate(() => {
        const { domain } = CHURCHTREE_TIMELINE.snapshot();
        return { domain, branch: document.getElementById('branch').value };
      });
    const before = await snapshot();
    await page.getByRole('button', { name: 'Details', exact: true }).tap();
    await page.getByRole('button', { name: 'Back to graph', exact: true }).tap();
    assert.deepEqual(await snapshot(), before);
  }
  await page.getByRole('button', { name: 'Details', exact: true }).tap();
  assert(await dialog.isVisible());
  if (size.width === 390) {
    await resizeGraph(page, { width: 1280, height: 800 });
    assert(!(await dialog.isVisible()));
    assert(await searchToggle.isVisible());
    assert(!(await page.locator('#branch').isVisible()), 'Desktop filters stay collapsed');
    assert(await page.locator('#splitter').isVisible());
    assert.equal(await page.locator('#details').evaluate((el) => el.parentElement.tagName), 'MAIN');
    await resizeGraph(page, size);
    assert(!(await page.locator('#search-form').isVisible()), 'Returning to mobile collapses search');
    assert(!(await page.locator('#branch').isVisible()), 'Returning to mobile collapses settings');
    assert(!(await dialog.isVisible()));
    await page.getByRole('button', { name: 'Details', exact: true }).tap();
    assert(await dialog.isVisible());
  }
  await page.getByRole('button', { name: 'Back to graph', exact: true }).tap();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (await page.locator('#branch').isVisible()) await page.getByRole('button', { name: 'Filters', exact: true }).tap();
  await timelineIdle(page);
  await page.screenshot({ path: path.join(output, `mobile-graph-${size.width}x${size.height}.png`) });
}

async function assertNarrowScrollbarLayout(browser, base) {
  const page = await browser.newPage({ viewport: { width: 320, height: 256 }, hasTouch: true });
  try {
    await page.goto(`${base}/church-history/`);
    await timelineIdle(page);
    const { graphGutter, laneScrollbar, brandFits, clipped } = await page.evaluate(() => {
      const graph = document.querySelector('#graph');
      const plot = graph.querySelector('.gt-viewport');
      const brand = document.querySelector('.explorer-header .page-name');
      const search = document.querySelector('#mobile-search-toggle');
      const buttons = document.querySelectorAll(
        '.explorer-actions button, .explorer-header .site-menu-trigger, .calendar-toolbar .graph-tools button',
      );
      return {
        graphGutter: graph.offsetWidth - graph.clientWidth,
        laneScrollbar: plot.scrollWidth > plot.clientWidth && plot.offsetHeight > plot.clientHeight,
        brandFits:
          brand.scrollWidth <= brand.clientWidth &&
          brand.getBoundingClientRect().right <= search.getBoundingClientRect().left,
        clipped: [...buttons]
          .filter((button) => {
            // Header controls extend their touch target with ::after. Every point of the centred 44px
            // area must reach this button, or an adjacent control whose area shares the gap. Timeline
            // zoom and pan buttons only need a fully visible compact target.
            const { left, top, width, height } = button.getBoundingClientRect();
            const x = left + width / 2;
            const y = top + height / 2;
            const header = button.closest('.explorer-header');
            const reach = header ? Math.max(width, height, 44) / 2 - 0.5 : Math.min(width, height) / 2 - 1;
            if (!button.contains(document.elementFromPoint(x, y))) return true;
            const edges = [
              [x - reach, y],
              [x + reach, y],
              [x, y - reach],
              [x, y + reach],
            ];
            return (
              width < 32 ||
              height < 32 ||
              edges.some(([x, y]) => {
                const hit = document.elementFromPoint(x, y);
                return !hit || ![...buttons].some((control) => control.contains(hit));
              })
            );
          })
          .map((button) => button.getAttribute('aria-label')),
      };
    });
    assert.equal(graphGutter, 0, 'The narrow short window does not give the graph a vertical scrollbar');
    assert(laneScrollbar, 'The lane plot still has a native horizontal scrollbar');
    assert(brandFits, 'The full page name fits without overlapping Search');
    assert.deepEqual(clipped, [], 'Header, zoom and pan buttons have unobstructed 44px touch targets');
    await assertCalendarToolbar(page);
    await page.screenshot({ path: path.join(output, 'mobile-native-scrollbars-320x256.png') });
  } finally {
    await page.close();
  }
}

async function assertHeaderSearchLayout({ browser, base }) {
  const screenshots = process.env.CHURCHTREE_HEADER_SCREENSHOTS;
  const failures = [];
  for (const [width, height, deviceScaleFactor, hasTouch] of [
    [390, 844, 1, true],
    [320, 568, 1, true],
    [1227, 870, 1.5, false],
    ...(screenshots ? [[1440, 900, 1, false]] : []),
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor,
      hasTouch,
      isMobile: hasTouch,
    });
    try {
      await page.goto(process.env.CHURCHTREE_HEADER_TEST_URL || `${base}/church-history/`);
      await timelineIdle(page);
      if (screenshots) await page.screenshot({ path: path.join(screenshots, `header-${width}.png`) });
      const { insets, aligned } = await page.locator('#mobile-search-toggle').evaluate((button) => {
        const svg = button.querySelector('svg');
        const bounds = svg.getBBox();
        const matrix = svg.getScreenCTM();
        const start = new DOMPoint(bounds.x, bounds.y).matrixTransform(matrix);
        const end = new DOMPoint(bounds.x + bounds.width, bounds.y + bounds.height).matrixTransform(matrix);
        const box = button.getBoundingClientRect();
        const neighbors = [...button.closest('.page-bar').querySelectorAll('button')].filter(
          (neighbor) => neighbor.getClientRects().length,
        );
        return {
          insets: [start.x - box.left, box.right - end.x, start.y - box.top, box.bottom - end.y],
          aligned: neighbors.every((neighbor) => {
            const rect = neighbor.getBoundingClientRect();
            return Math.abs(rect.top - box.top) <= 1 && Math.abs(rect.bottom - box.bottom) <= 1;
          }),
        };
      });
      const [left, right, top, bottom] = insets;
      if (Math.abs(left - right) > 1 || Math.abs(top - bottom) > 1 || !aligned) {
        failures.push(`${width}x${height} @${deviceScaleFactor}: insets ${insets.join(', ')}, aligned: ${aligned}`);
      }
      assert.equal(await page.locator('.page-bar h1').count(), 1);
      assert.equal(await page.locator('.page-toolbar:visible, .header-panel:visible').count(), 0);
    } finally {
      await page.close();
    }
  }
  assert.deepEqual(failures, [], 'Search artwork must have equal opposing insets and align with the header buttons');
}

async function testMobile({ browser, server, base }) {
  await assertHeaderSearchLayout({ browser, base });
  if (process.argv.includes('--header-only')) return;
  await assertNarrowScrollbarLayout(browser, base);
  const context = await browser.newContext({ isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  for (const size of [
    { width: 390, height: 844 },
    { width: 320, height: 568 },
    { width: 768, height: 1024 },
    { width: 1024, height: 768 },
    { width: 844, height: 390 },
    { width: 667, height: 245 },
  ]) {
    const page = await context.newPage();
    await page.setViewportSize(size);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/church-history/`);
    await page.locator('#graph .graphiti-timeline[data-orientation="vertical"]').waitFor();
    assert.equal(await page.locator('#layout').inputValue(), 'timeline');
    assert.equal(await page.locator('#branch').inputValue(), '');
    assert.equal(await page.locator('#orientation-vertical').getAttribute('aria-pressed'), 'true');
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Page must fit the mobile width',
    );
    assert.equal(await page.locator('#splitter').isVisible(), false);
    const filters = page.getByRole('button', { name: 'Filters', exact: true });
    if (size.width === 320) await filters.tap();
    await page.locator('#mobile-pan').waitFor();
    assert(
      await page
        .locator('#mobile-pan button')
        .evaluateAll((buttons) =>
          buttons.every(
            (button) => getComputedStyle(button).whiteSpace === 'nowrap' && button.scrollWidth <= button.clientWidth,
          ),
        ),
      'Time navigation fits on one line',
    );
    if (size.width === 320) await filters.tap();
    await assertTimelineControlsFit(page, size);
    if (size.width === 390) {
      const searchToggle = page.getByRole('button', { name: 'Search church history', exact: true });
      const graphBefore = await assertPhoneSearch(page, size, searchToggle);
      await assertPhoneTimeline(page, context, size, graphBefore);
      await assertPhoneDetails(page, size, searchToggle);
    } else {
      await assertResponsiveLayouts(page, size);
    }
    assert.deepEqual(errors, []);
    await page.close();
    console.log(`Mobile ${size.width}×${size.height}: passed`);
  }
  const overview = await context.newPage();
  await overview.setViewportSize({ width: 390, height: 844 });
  await assertPhoneOverviewKey(overview, `http://127.0.0.1:${server.address().port}/church-history/`);
  await context.close();
}

browserTest(root, testMobile, {
  ignoreDefaultArgs: ['--hide-scrollbars'],
  args: ['--disable-features=OverlayScrollbar,FluentOverlayScrollbar'],
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
