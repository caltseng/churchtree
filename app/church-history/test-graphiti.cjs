const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const browserTest = require('../scripts/browser-test.cjs');
const {
  assertCalendarToolbar,
  openTimelineLists,
  timelineIdle,
  timelineNode,
} = require('../scripts/browser-state.cjs');
const { graphitiAsset } = browserTest;

const root = path.resolve(__dirname, '../../dist');
const output = path.resolve(__dirname, '../../.tmp/browser-check');
fs.mkdirSync(output, { recursive: true });
const mec = 'methodist-episcopal-church';
const view = (page) => page.evaluate(() => window.CHURCHTREE_TIMELINE.snapshot().domain);
const near = (a, b) => a.every((year, i) => Math.abs(year - b[i]) < 0.00001);
const showCalendar = (page) => page.getByRole('button', { name: 'Show calendar timeline' }).click();
const showRelationships = (page) => page.getByRole('button', { name: 'Explore relationships' }).click();
const catalogueActions = (page) =>
  page
    .locator(':is(.gt-lists-index, .gt3d .gt-catalogue) button[data-gt-action]')
    .evaluateAll((buttons) => buttons.map((button) => button.dataset.gtAction).sort());

async function assertEventCitation(page, control, { id, sources, citations }) {
  await control.press('Enter');
  const detail = page.locator('.gt-event-details');
  const links = detail.locator('.graphiti-citations a');
  await links.first().waitFor();
  const markers = sources.map((_, i) => `[${i + 1}]`);
  assert.deepEqual(await links.allTextContents(), markers, `${id}: all markers appear in source order`);
  const line = detail.locator('p').filter({ has: page.locator('.graphiti-citations a') });
  assert((await line.textContent()).endsWith(markers.join('')), `${id}: citations end the date line`);
  assert.doesNotMatch(await detail.innerText(), /^\s*Sources?:/m);
  const close = detail.getByRole('button', { name: 'Close details' });
  const link = links.first();
  await control.press('F2');
  await close.focus();
  const focused = (locator) => locator.evaluate((element) => element === document.activeElement);
  for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
    if (await focused(link)) break;
    await page.keyboard.press(key);
  }
  assert(await focused(link), `${id}: primary source is keyboard reachable`);
  assert.notEqual(await link.evaluate((anchor) => getComputedStyle(anchor).outlineStyle), 'none');
  for (const [i, source] of sources.entries()) {
    const marker = detail.getByRole('link', {
      name: `Source ${i + 1}: ${source.publisher || source.title}`,
      exact: true,
    });
    const href = await marker.getAttribute('href');
    await marker.press('Enter');
    const dialog = page.locator('#timeline-evidence[open]');
    const entry = dialog.locator(`[id="${href.slice(1)}"]`);
    assert(await entry.isVisible(), `${id}: Enter opens evidence for ${markers[i]}`);
    assert(await focused(entry), `${id}: evidence receives focus`);
    const text = await entry.innerText();
    for (const credit of [markers[i], source.title, source.publisher, source.published].filter(Boolean))
      assert(text.includes(credit), `${id}: evidence retains ${credit}`);
    for (const { locator } of citations.filter(({ source_id }) => source_id === source.id)) {
      if (locator) assert(text.includes(locator), `${id}: evidence retains ${locator}`);
    }
    if (source.url) assert.equal(await entry.locator('a').evaluate((anchor) => anchor.href), new URL(source.url).href);
    await dialog.getByRole('button', { name: 'Back to chart' }).press('Enter');
    await dialog.waitFor({ state: 'hidden' });
  }
  await close.press('Enter');
  assert(await focused(control), `${id}: closing restores focus to the event`);
}

async function testNarrowEventCitations({ browser, base }) {
  const page = await browser.newPage({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
  try {
    await page.goto(`${base}/church-history/?calendar=classic`);
    await assertNarrowEventCitations(page);
    console.log('Church History at 320px: inline citations and complete evidence for all 37 events passed');
  } finally {
    await page.close();
  }
}

// All lanes at 320×640 must leave the vertical month plot visible without a nested #graph scrollbar.
async function assertVerticalMonthLayout(page, label) {
  const layout = await label.evaluate((control) => {
    const graph = document.querySelector('#graph');
    const timeline = graph.querySelector('.graphiti-timeline');
    const plot = graph.querySelector('.gt-viewport').getBoundingClientRect();
    const box = control.getBoundingClientRect();
    const inView = (rect) => rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth;
    return {
      level: timeline.dataset.level,
      orientation: timeline.dataset.orientation,
      lanes: graph.querySelectorAll('.gt-labels button.gt-lane-title').length,
      graphOverflow: graph.scrollHeight - graph.clientHeight,
      plotHeight: plot.height,
      plotInView: inView(plot),
      labelInView: inView(box) && box.top >= plot.top && box.bottom <= plot.bottom,
      text: control.textContent,
    };
  });
  assert.equal(layout.level, 'months');
  assert.equal(layout.orientation, 'vertical');
  assert.match(layout.text, /Lutheran Reformation/);
  assert(layout.lanes > 10, 'All tradition lanes are offered');
  assert.equal(layout.graphOverflow, 0, 'The vertical month view leaves #graph without a vertical scrollbar');
  assert(layout.plotHeight >= 240, `The vertical month plot has real height (${layout.plotHeight}px)`);
  assert(layout.plotInView, 'The vertical month plot is within the viewport');
  assert(layout.labelInView, 'The 1517 Lutheran Reformation label is visible in the plot');
}

async function assertNarrowEventCitations(page) {
  await timelineIdle(page);
  const events = await page.evaluate(() => window.CHURCHTREE_DATA.presentation.events);
  assert.equal(events.length, 37, 'All curated events are present');
  assert.deepEqual(
    events
      .filter(({ sources }) => sources.length > 1)
      .map(({ id }) => id)
      .sort(),
    [
      'event-abcusa-1907',
      'event-elca-1987',
      'event-english-reformation-1534',
      'event-nbca-1915',
      'event-pca-split-1973',
      'event-pcusa-merge-1983',
      'event-pnbc-1961',
      'event-umc-1968',
      'event-upcusa-merge-1958',
    ],
  );
  const filters = page.getByRole('button', { name: 'Filters', exact: true });
  const start = page.getByRole('spinbutton', { name: 'Timeline start year' });
  let yearInView;
  for (const event of events) {
    if (event.year !== yearInView) {
      if ((await filters.getAttribute('aria-expanded')) === 'false') await filters.click();
      if (!(await start.isVisible())) await page.getByRole('button', { name: 'Date range', exact: true }).click();
      await start.fill(String(event.year - 1));
      await page.getByRole('spinbutton', { name: 'Timeline end year' }).fill(String(event.year + 1));
      await page.getByRole('button', { name: 'Apply', exact: true }).click();
      assert(
        near(await view(page), [event.year - 1, event.year + 1]),
        `${event.id}: calendar uses the requested two-year detail window`,
      );
      if ((await filters.getAttribute('aria-expanded')) === 'true') await filters.click();
      yearInView = event.year;
    }
    const control = page.locator(`.gt-event-label[data-gt-action='${JSON.stringify(['event', event.id])}']`);
    await control.waitFor();
    if (event.year === 1517) await assertVerticalMonthLayout(page, control);
    await assertEventCitation(page, control, event);
  }
}

async function selectRenderer(page, value) {
  const filters = page.getByRole('button', { name: 'Filters', exact: true });
  if ((await filters.getAttribute('aria-expanded')) === 'false') await filters.click();
  await page.getByLabel('Timeline renderer').selectOption(value);
  if ((await filters.getAttribute('aria-expanded')) === 'true') await filters.click();
}

async function assertUprightTimelineText(plot, width, orientation, { singleLine = true } = {}) {
  await plot.locator('.gt-lane-title').first().waitFor({ state: 'attached' });
  await plot.locator('.gt-axis .gt-date').first().waitFor({ state: 'attached' });
  const sideways = await plot.evaluate((root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const failures = new Set();
    const rotated = (matrix) =>
      Math.abs(matrix.b) > 0.0001 || Math.abs(matrix.c) > 0.0001 || matrix.a < 0 || matrix.d < 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim()) continue;
      const element = node.parentElement;
      if (element.closest('script, style, svg title, svg desc')) continue;
      for (let ancestor = element; ancestor && root.contains(ancestor); ancestor = ancestor.parentElement) {
        const style = getComputedStyle(ancestor);
        if (
          style.writingMode !== 'horizontal-tb' ||
          (style.rotate !== 'none' && style.rotate !== '0deg') ||
          (style.transform !== 'none' && rotated(new DOMMatrixReadOnly(style.transform))) ||
          (ancestor instanceof SVGTextContentElement && ancestor.getScreenCTM() && rotated(ancestor.getScreenCTM()))
        ) {
          failures.add(node.textContent.trim());
          break;
        }
      }
    }
    return [...failures];
  });
  assert.deepEqual(sideways, [], `Church History timeline text is upright at ${width}px (${orientation})`);
  if (!singleLine) return;
  const unfittedWords = await plot.locator('.gt-labels .gt-lane-title').evaluateAll((titles) =>
    titles.flatMap((title) => {
      if (/\s/.test(title.textContent.trim())) return [];
      const range = document.createRange();
      range.selectNodeContents(title);
      return range.getClientRects().length > 1 || title.scrollWidth > title.clientWidth + 1 ? [title.textContent] : [];
    }),
  );
  assert.deepEqual(unfittedWords, [], `Single-word lane titles fit on one line at ${width}px (${orientation})`);
}

async function assertNamedCalendar(host, touch) {
  const labels = host.locator('.gt-labels');
  const schism = labels.locator('.gt-node-label').filter({ hasText: 'Roman Catholic Church (1054 schism)' });
  // Phone widths open on the 1907 milestone lane, so bring the first lane into view before measuring its marker.
  const scrollLeft = await host.locator('.gt-viewport').evaluate((viewport) => {
    const before = viewport.scrollLeft;
    const box = viewport.getBoundingClientRect();
    const lane = viewport.closest('.graphiti-timeline').querySelector('.gt-lane-title')?.getBoundingClientRect();
    if (lane && lane.left < box.left) viewport.scrollLeft -= box.left - lane.left;
    return before;
  });
  const mark = await schism.boundingBox();
  const viewport = await host.locator('.gt-viewport').boundingBox();
  await host.locator('.gt-viewport').evaluate((viewport, left) => (viewport.scrollLeft = left), scrollLeft);
  assert(
    mark && viewport && mark.x >= viewport.x && mark.x + mark.width <= viewport.x + viewport.width,
    'The first schism marker fits inside the calendar viewport',
  );
  // Which sets group at fit depends on font metrics, so check the naming contract rather than specific sets.
  const curated = await host.evaluate(() => window.CHURCHTREE_DATA.presentation.eras);
  const groups = labels.locator('.gt-group-label');
  assert((await groups.count()) >= 2, 'The fitted calendar names its groups');
  for (const group of await groups.all()) {
    assert.match(await group.textContent(), /\d{4}/, 'Each group shows its date extent');
    assert.match(await group.getAttribute('aria-label'), /\b\d+ members\b.*\b\d{4}\b/);
  }

  const { clipped, overlaps } = await labels
    .locator('.gt-label, .gt-edge-label, .gt-lane-title')
    .evaluateAll((controls) => {
      const bounds = controls.map((el) => el.getBoundingClientRect());
      // Compact junction names truncate by design; their title (the full name, which may differ from a
      // short label) and Key keep the full name.
      const clipped = controls
        .filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
        .filter((el) => !el.classList.contains('gt-junction-compact') || !el.title.trim())
        .map((el) => `${el.textContent.trim()} [${el.className}${el.title ? `; title=${el.title}` : ''}]`);
      const overlaps = controls.flatMap((el, i) => {
        const a = bounds[i];
        return bounds.slice(i + 1).flatMap((b, j) => {
          const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          return width > 1 && height > 1 ? [[el.textContent.trim(), controls[i + 1 + j].textContent.trim()]] : [];
        });
      });
      return { clipped, overlaps };
    });
  assert.deepEqual(clipped, [], 'Calendar labels fit inside their controls');
  assert.deepEqual(overlaps, [], 'Calendar labels leave each other visible');

  const eraNames = await labels
    .getByRole('button', { name: /^Group: / })
    .evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));
  const eraName = eraNames.find((name) => curated.some(({ title }) => name.startsWith(`Group: ${title}.`)));
  assert(eraName, 'At least one fitted group uses a curated title');
  const { title, members } = curated.find(({ title }) => eraName.startsWith(`Group: ${title}.`));
  const count = Number(eraName.match(/\b(\d+) members\b/)[1]);
  const era = labels.getByRole('button', { name: eraName, exact: true }).first();
  await era.scrollIntoViewIfNeeded();
  if (touch) {
    await era.tap();
    const dialog = host.page().getByRole('dialog', { name: 'Historical details' });
    await dialog.getByRole('heading', { name: title, exact: true }).waitFor();
    const marker = dialog.getByRole('link', { name: /^Source 1: / });
    const target = await marker.getAttribute('href');
    await marker.tap();
    await dialog.locator(`${target} a[href^="http"]`).waitFor();
    const included = await dialog
      .locator('#group-members button')
      .evaluateAll((buttons) => buttons.map((button) => button.dataset.id));
    assert.equal(included.length, count, 'The sidebar lists exactly the counted group members');
    assert(
      included.every((id) => members.includes(id)),
      'The sidebar lists only members of the curated group',
    );
    await dialog.getByRole('button', { name: 'Back to graph' }).tap();
    return;
  }
  await era.focus();
  const preview = host.getByRole('region', { name: `Timeline preview: ${title}` });
  await preview.waitFor();
  const previewed = await preview
    .locator('li button')
    .evaluateAll((buttons) => buttons.map((b) => JSON.parse(b.dataset.gtAction)[1]));
  assert.equal(previewed.length, count, 'The preview lists exactly the counted group members');
  assert(
    previewed.every((id) => members.includes(id)),
    `The preview lists only members of ${title}`,
  );
  assert.match(await preview.locator('header').textContent(), new RegExp(`${count} members`));
  await era.press('Tab');
  assert(
    await preview
      .locator('li button')
      .first()
      .evaluate((control) => control === document.activeElement),
  );
  await preview.locator('li button').first().press('Escape');
  assert(await era.evaluate((control) => control === document.activeElement), 'Escape restores focus to the era');
  await preview.waitFor({ state: 'hidden' });
}

async function assertResponsiveLayout(browser, url) {
  for (const [width, height] of [
    [360, 800],
    [830, 824],
    [844, 390],
    [667, 245],
    [1100, 800],
    [1920, 900],
  ]) {
    const hasTouch = width === 360 || height <= 390;
    const page = await browser.newPage({ viewport: { width, height }, isMobile: hasTouch, hasTouch });
    if (width === 360) {
      // Exercise wider fallback fonts in both measured and rendered lane titles.
      await page.route(
        ({ pathname }) => pathname.endsWith('/shared/explorer.css'),
        async (route) => {
          const response = await route.fetch();
          await route.fulfill({
            response,
            body: `${await response.text()}
  #canvas #graph .graphiti-timeline[data-orientation="vertical"] .gt-lane-title { letter-spacing: .14em; }`,
          });
        },
      );
    }
    await page.goto(url);
    const timeline = page.locator('#graph .graphiti-timeline');
    await page.getByRole('group', { name: /timeline plot/i }).waitFor();
    assert(await page.locator('#zoom-in').isVisible(), 'The calendar and its zoom controls are visible on load');
    assert(await page.getByRole('button', { name: 'Explore relationships' }).isVisible(), 'Relationships are optional');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const relationships = page.getByRole('button', { name: 'Explore relationships' });
    const button = await relationships.boundingBox();
    const frame = await timeline.locator('.gt-frame').boundingBox();
    if (hasTouch)
      assert(button.width >= 32 && button.height >= 32, 'The presentation switch has a usable touch target');
    assert(frame.y - button.y <= 52, 'The plot starts just below the compact header');
    const graphBox = await page.locator('#graph').boundingBox();
    // Graphiti keeps a 160px minimum plot, so only taller graphs can be checked for filling.
    if (height > 500)
      assert(frame.height >= graphBox.height * 0.75, `The plot fills the graph (${frame.height}/${graphBox.height}px)`);
    const playback = timeline.getByRole('group', { name: 'Timeline playback' });
    const play = timeline.getByRole('button', { name: 'Play history', exact: true });
    await play.waitFor();
    const playBox = await play.boundingBox();
    assert(playBox.width >= 32 && playBox.height >= 32, 'Playback is reachable even in short layouts');
    assert(playBox.y + playBox.height <= frame.y, 'Play sits in the header above the plot');
    assert(await playback.isHidden(), 'The strip starts closed');
    const scrollBefore = await page.evaluate(() => scrollY);
    if (width === 844) await play.press('Enter');
    else if (width === 667) await play.press('Space');
    else await play.click();
    assert.equal(await play.getAttribute('aria-pressed'), 'true');
    assert.equal(await play.getAttribute('data-gt-state'), 'playing');
    const activeFrame = await timeline.locator('.gt-frame').boundingBox();
    const panel = await playback.boundingBox();
    assert(panel && panel.x >= activeFrame.x && panel.x + panel.width <= activeFrame.x + activeFrame.width + 1);
    assert(panel.height <= 40, `The playback strip stays compact (${panel.height}px)`);
    assert(
      panel.y >= activeFrame.y && panel.y + panel.height <= activeFrame.y + activeFrame.height + 1,
      'Playback overlays the plot',
    );
    const scrollDelta = (await page.evaluate(() => scrollY)) - scrollBefore;
    assert.deepEqual(
      { ...activeFrame, y: activeFrame.y + scrollDelta },
      frame,
      'Playback reveals the controls without changing the plot layout',
    );
    const date = playback.getByRole('slider', { name: 'Playback date' });
    assert.match(await date.getAttribute('aria-valuetext'), /^\d{1,4}$/, 'Year-only data omits month and day');
    if (height <= 390) {
      const pause = playback.getByRole('button', { name: 'Pause', exact: true });
      assert(
        await pause.evaluate((el) => {
          const { top, bottom } = el.getBoundingClientRect();
          return el === document.activeElement && top >= 0 && bottom <= innerHeight;
        }),
        'Keyboard Play reveals the focused Pause button',
      );
      await page.keyboard.press('Tab');
      assert(
        await playback
          .getByRole('button', { name: 'Stop', exact: true })
          .evaluate((el) => el === document.activeElement),
      );
      await page.keyboard.press('Tab');
      assert(await playback.getByRole('combobox', { name: 'Speed' }).evaluate((el) => el === document.activeElement));
      assert.equal(await play.getAttribute('data-gt-state'), 'playing', 'Tabbing to Speed does not pause playback');
    }
    if (width === 844) {
      for (let tick = 0; tick < 2; tick++) {
        await page.waitForFunction(
          (previous) => document.querySelector('.gt-playback-date').textContent !== previous,
          await date.getAttribute('aria-valuetext'),
        );
      }
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.waitForFunction(() => document.querySelector('.gt-playback-toggle').dataset.gtState === 'paused');
      assert.equal(await play.getAttribute('aria-pressed'), 'false');
      const paused = await date.inputValue();
      await page.waitForTimeout(300);
      assert.equal(await date.inputValue(), paused, 'Keyboard-started playback stops advancing under reduced motion');
    }
    await playback.getByRole('button', { name: 'Stop', exact: true }).click();
    assert(await playback.isHidden(), 'Stop closes the playback overlay');
    assert(
      await play.evaluate((button) => {
        const { top, bottom } = button.getBoundingClientRect();
        return button === document.activeElement && top >= 0 && bottom <= innerHeight;
      }),
      'Stop restores visible toolbar focus',
    );
    if (width === 844) {
      const full = await view(page);
      await page.getByRole('button', { name: 'Zoom in', exact: true }).tap();
      await timelineIdle(page);
      assert(!near(await view(page), full), 'Zoom makes a reset observable');
      await page.getByRole('button', { name: 'Key and lists', exact: true }).tap();
      const lists = page.getByRole('dialog', { name: 'Key and lists' });
      await lists.waitFor();
      const filters = page.getByRole('button', { name: 'Filters', exact: true });
      await filters.tap();
      assert(await lists.isHidden(), 'Opening Filters dismisses the chart popover');
      assert(
        await page.locator('#timeline-renderer').evaluate((select) => {
          const { left, top, width, height } = select.getBoundingClientRect();
          return select === document.elementFromPoint(left + width / 2, top + height / 2);
        }),
        'The renderer selector is reachable by touch',
      );
      await page.getByRole('button', { name: 'Reset', exact: true }).tap();
      await timelineIdle(page);
      assert(near(await view(page), full), 'Reset works after opening Filters over the chart');
      await filters.tap();
    }
    await assertCalendarToolbar(page);
    assert.equal(await relationships.getAttribute('title'), 'Explore relationships');
    assert.equal(await relationships.textContent(), '', 'The switch is icon only');
    assert(await relationships.locator('svg[aria-hidden="true"]').isVisible());
    for (const orientation of ['vertical', 'horizontal']) {
      if (orientation === 'horizontal')
        await page.locator('#orientation-horizontal').evaluate((button) => button.click());
      await assertUprightTimelineText(
        timeline.and(page.locator(`[data-orientation="${orientation}"]`)),
        width,
        orientation,
        { singleLine: height >= 390 },
      );
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    const stage = await page.locator('.graph-stage').boundingBox();
    if (height >= 390) {
      assert(Math.abs(stage.y + stage.height - height) <= 1, 'Graph frame reaches the viewport bottom');
    } else {
      assert(stage.y + stage.height > height, 'Short landscape scrolls instead of overlapping the plot');
    }
    await assertCalendarToolbar(page);
    const zoomOut = page.getByRole('button', { name: 'Zoom out', exact: true });
    const zoomIn = page.getByRole('button', { name: 'Zoom in', exact: true });
    await zoomOut.focus();
    await page.keyboard.press('Tab');
    assert(await zoomIn.evaluate((button) => button === document.activeElement), 'Zoom controls retain tab order');
    const beforeZoom = await view(page);
    await page.keyboard.press('Enter');
    assert(!near(await view(page), beforeZoom), 'Keyboard activation zooms the calendar');
    if (width === 360) {
      // An explicit Horizontal choice survives zooming into phone detail levels, which otherwise read vertically.
      for (let step = 0; step < 12 && (await timeline.getAttribute('data-level')) === 'overview'; step++)
        await page.locator('#zoom-in').click();
      assert.notEqual(await timeline.getAttribute('data-level'), 'overview');
      assert.equal(await timeline.getAttribute('data-orientation'), 'horizontal');
      await page.keyboard.press('Tab');
      assert(await page.locator('#time-earlier').evaluate((button) => button === document.activeElement));
      await page.keyboard.press('Tab');
      assert(await page.locator('#time-later').evaluate((button) => button === document.activeElement));
      await openTimelineLists(page);
      await page.locator('.gt-lists-index [data-gt-action]').last().scrollIntoViewIfNeeded();
      await page.getByRole('button', { name: 'Close key and lists' }).click();
    }
    await page.close();
  }
}

async function assertCalendarDetails(desktop, url) {
  const plot = desktop.getByRole('group', { name: /timeline plot/i });
  await plot.waitFor();
  assert.equal(desktop.url(), url, 'Mounting the default calendar leaves the URL alone');
  assert.equal(await plot.getAttribute('data-orientation'), 'vertical');
  const initialRange = await view(desktop);
  const filters = desktop.getByRole('button', { name: 'Filters', exact: true });
  await filters.click();
  await desktop.getByRole('button', { name: 'Horizontal', exact: true }).click();
  await filters.click();
  await desktop.locator('#zoom-in').click();
  assert(!near(await view(desktop), initialRange));
  await filters.click();
  await desktop.getByRole('button', { name: 'Reset', exact: true }).click();
  assert(near(await view(desktop), initialRange), 'Reset restores the full date range');
  assert(await plot.isVisible(), 'Reset keeps the proportional calendar');
  assert.equal(await plot.getAttribute('data-orientation'), 'horizontal', 'Reset preserves the chosen orientation');
  await desktop.getByRole('button', { name: 'Vertical', exact: true }).click();
  if ((await filters.getAttribute('aria-expanded')) === 'true') await filters.click();

  const branch = desktop.locator('#branch');
  await filters.click();
  await branch.selectOption('Methodist');
  await desktop.getByRole('button', { name: 'Date range', exact: true }).click();
  await desktop.getByRole('spinbutton', { name: 'Timeline start year' }).fill('1835');
  await desktop.getByRole('spinbutton', { name: 'Timeline end year' }).fill('1855');
  await desktop.getByRole('button', { name: 'Apply', exact: true }).click();
  if ((await filters.getAttribute('aria-expanded')) === 'true') await filters.click();
  const scopedRange = await view(desktop);
  assert(near(scopedRange, [1835, 1855]), 'The selected window excludes the earlier Methodist origin');
  const splitRoute = desktop.locator('.gt-labels button[data-gt-action=\'["edge","mec-to-mecs-1845"]\']');
  await splitRoute.waitFor();
  assert.match(await splitRoute.textContent(), /split/i, 'The plotted relationship has a meaningful visible label');
  const routeName = await splitRoute.getAttribute('aria-label');
  assert.match(
    routeName,
    /Methodist Episcopal Church.*Methodist Episcopal Church, South/,
    'A clipped origin does not hide either endpoint name',
  );
  assert.match(routeName, /split over slavery, leading to Methodist Episcopal Church, South · 1845/i);
  await splitRoute.press('Enter');
  await desktop.locator('#details').getByRole('heading', { name: 'Split over slavery' }).waitFor();
  await desktop.locator('#details h3', { hasText: 'Evidence' }).waitFor();
  assert(near(await view(desktop), scopedRange), 'Opening a calendar relationship keeps the date range');
  const card = plot.locator(
    '.gt-labels .gt-dated-card[data-gt-action=\'["node","methodist-episcopal-church-south"]\']',
  );
  assert.match(await card.textContent(), /Southern Methodist Episcopal Church/);
  assert.match(await card.locator('.gt-qualifier').textContent(), /1845\u20131939/);
  assert.match(await card.getAttribute('aria-label'), /1845 to 1939/);
  await filters.click();
  await desktop.getByRole('button', { name: 'Horizontal', exact: true }).click();
  if ((await filters.getAttribute('aria-expanded')) === 'true') await filters.click();
  assert.match(
    await card.locator('.gt-qualifier').textContent(),
    /1845\u20131939.*Southern denomination after the slavery split/,
  );
  assert.match(await card.getAttribute('aria-label'), /1845 to 1939/);
  await card.focus();
  const related = desktop.getByRole('region', { name: /^Timeline preview:.*Methodist Episcopal Church/ });
  await related.waitFor();
  await related.locator('li small', { hasText: /^1845\u20131939/ }).waitFor();
  await related.locator('li small', { hasText: /split over slavery, leading to.*1845/ }).waitFor();
  await card.press('Escape');
  await card.press('Enter');
  await desktop
    .locator('#details')
    .getByRole('heading', { name: /Methodist Episcopal Church, South/ })
    .waitFor();
  assert(near(await view(desktop), scopedRange), 'Opening a plotted node keeps the date range');
  // Months level: curated, cited events form their own lane with everyday names and source credit.
  if ((await filters.getAttribute('aria-expanded')) === 'false') await filters.click();
  const startYear = desktop.getByRole('spinbutton', { name: 'Timeline start year' });
  if (!(await startYear.isVisible())) await desktop.getByRole('button', { name: 'Date range', exact: true }).click();
  await startYear.fill('1844');
  await desktop.getByRole('spinbutton', { name: 'Timeline end year' }).fill('1846');
  await desktop.getByRole('button', { name: 'Apply', exact: true }).click();
  if ((await filters.getAttribute('aria-expanded')) === 'true') await filters.click();
  assert.equal(await desktop.locator('#graph .graphiti-timeline').getAttribute('data-level'), 'months');
  const event = plot.locator('.gt-event-label[data-gt-action=\'["event","event-mecs-1845"]\']');
  await event.waitFor();
  assert.match(await event.getAttribute('aria-label'), /^Southern Methodist Episcopal Church formed\. .*1845/);
  assert.equal(await plot.locator('.gt-event-label', { hasText: /\bMECS\b/ }).count(), 0, 'Events use everyday names');
  assert.equal(
    await plot.locator('.gt-event-label[data-gt-action*="event-sbc-1845"]').count(),
    0,
    'Events from other traditions stay out of a filtered branch',
  );
  const cited = await desktop.evaluate(() =>
    window.CHURCHTREE_DATA.presentation.events.find(({ id }) => id === 'event-mecs-1845'),
  );
  await assertEventCitation(desktop, event, cited);
  await desktop.evaluate(() => (document.documentElement.dataset.theme = 'ink'));
  await desktop.locator('#graph .graphiti-timeline[data-theme="dark"]').waitFor();
  await desktop.screenshot({ path: path.join(output, 'graphiti-church-history-months-dark.png') });
  await desktop.evaluate(() => (document.documentElement.dataset.theme = 'parchment'));
  await desktop.locator('#graph .graphiti-timeline[data-theme="light"]').waitFor();
  await filters.click();
  await branch.selectOption('');
  await filters.click();
}

async function assertRelationshipNavigation(browser, desktop, url, relationshipsURL) {
  const picker = desktop.getByLabel('Find an entry');
  const neighborhood = desktop.locator('.gt-relationship-graph');
  const plot = desktop.getByRole('group', { name: /timeline plot/i });
  const filters = desktop.getByRole('button', { name: 'Filters', exact: true });
  const branch = desktop.locator('#branch');
  await showRelationships(desktop);
  assert.equal(desktop.url(), relationshipsURL);
  assert(!(await desktop.locator('#zoom-in').isVisible()), 'Date zoom only applies to the calendar');
  await filters.click();
  await branch.selectOption('Methodist');
  assert(await picker.isVisible(), 'Filtering preserves the chosen relationship view');
  assert.equal(desktop.url(), relationshipsURL);
  await branch.selectOption('');
  await filters.click();
  const mecs = 'methodist-episcopal-church-south';
  const split = desktop.locator('.gt-relationship-graph button[data-gt-action=\'["edge","mec-to-mecs-1845"]\']');
  await picker.selectOption(mec);
  const fullRelationships = await view(desktop);
  await neighborhood.getByRole('heading', { name: 'Methodist Episcopal Church', exact: true }).waitFor();
  await neighborhood.getByRole('button', { name: /Explore Methodist Episcopal Church, South.*1845/ }).waitFor();
  assert.match(await split.textContent(), /split over slavery, leading to/i);
  assert(await neighborhood.getByText('split over slavery, leading to', { exact: true }).isVisible());
  assert.match(await split.getAttribute('aria-label'), /Methodist Episcopal Church.*Methodist Episcopal Church, South/);
  await desktop.screenshot({ path: path.join(output, 'graphiti-church-history-relationships.png') });
  await split.click();
  await desktop.locator('#details').getByRole('heading', { name: 'Split over slavery' }).waitFor();
  await desktop.locator('#details h3', { hasText: 'Evidence' }).waitFor();
  await neighborhood.locator(`button[data-gt-action='["node","${mecs}"]']`).click();
  await neighborhood.getByRole('heading', { name: 'Methodist Episcopal Church, South' }).waitFor();
  assert.match(await neighborhood.locator('.gt-incoming').textContent(), /1845/);
  assert.equal(await picker.inputValue(), mecs);
  assert(near(await view(desktop), fullRelationships), 'Following endpoints does not change the date window');
  await showCalendar(desktop);
  assert.equal(desktop.url(), url, 'Returning to calendar clears only the presentation parameter');
  const lineagePage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    const lineageURL = new URL(url);
    lineageURL.searchParams.delete('calendar');
    await lineagePage.goto(lineageURL.href);
    const lineageFilters = lineagePage.getByRole('button', { name: 'Filters', exact: true });
    await lineageFilters.click();
    await lineagePage.locator('#branch').selectOption('Anglican');
    const startYear = lineagePage.getByRole('spinbutton', { name: 'Timeline start year' });
    if (!(await startYear.isVisible()))
      await lineagePage.getByRole('button', { name: 'Date range', exact: true }).click();
    await startYear.fill('1780');
    await lineagePage.getByRole('spinbutton', { name: 'Timeline end year' }).fill('1790');
    await lineagePage.getByRole('button', { name: 'Apply', exact: true }).click();
    if ((await lineageFilters.getAttribute('aria-expanded')) === 'true') await lineageFilters.click();
    const lineagePlot = lineagePage.getByRole('group', { name: /timeline plot/i });
    await lineagePlot.press('+');
    const episcopalWire = lineagePage.locator(
      '.gt-named-wire[data-gt-lineage-edge="church-of-england-to-episcopal-church-1785"] + .gt-named-wire-hit > title',
    );
    await episcopalWire.waitFor({ state: 'attached' });
    assert.match(
      await episcopalWire.textContent(),
      /Church of England provided the Anglican roots of Episcopal Church.*1785/,
    );
  } finally {
    await lineagePage.close();
  }
  const full = await view(desktop);
  await plot.press('+');
  const zoomed = await view(desktop);
  assert(zoomed[1] - zoomed[0] < full[1] - full[0]);
  await desktop.getByRole('button', { name: 'Explore relationships' }).press('Enter');
  await neighborhood.getByRole('heading', { name: 'Methodist Episcopal Church, South' }).waitFor();
  const calendar = desktop.getByRole('button', { name: 'Show calendar timeline' });
  assert.equal(await calendar.getAttribute('title'), 'Show calendar timeline');
  assert(await calendar.evaluate((button) => button === document.activeElement), 'Switching retains keyboard focus');
  assert(near(await view(desktop), zoomed), 'The neighborhood preserves the zoomed calendar window');
  await showCalendar(desktop);
  const toggle = desktop.getByRole('button', { name: 'Filters', exact: true });
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  await desktop.getByRole('button', { name: 'Horizontal', exact: true }).click();
  assert.equal(await plot.getAttribute('data-orientation'), 'horizontal');
  assert(near(await view(desktop), zoomed), 'Orientation change preserves the visible time domain');

  const catalogue = desktop.locator('.gt-lists-index');
  await openTimelineLists(desktop);
  const expected = await desktop.evaluate(() => {
    const { nodes, edges } = window.CHURCHTREE_DATA;
    const excluded = ['church-of-jesus-christ-of-latter-day-saints', 'jehovahs-witnesses'];
    const ids = new Set(nodes.map(({ id }) => id).filter((id) => !excluded.includes(id)));
    const plotted = edges.filter(({ from_id, to_id }) => {
      return ids.has(from_id) && ids.has(to_id) && ![from_id, to_id].includes('catholic-church');
    });
    return [ids.size, plotted.length];
  });
  assert.deepEqual(
    await Promise.all(
      ['node', 'edge'].map((kind) => catalogue.locator(`button[data-gt-action^='["${kind}",']`).count()),
    ),
    expected,
    'Grouping and culling keep all scoped records and plotted relationships accessible',
  );
  const pca = catalogue.locator('button[data-gt-action=\'["node","pca"]\']');
  await pca.press('Enter');
  await desktop
    .locator('#details')
    .getByRole('heading', { name: /Presbyterian Church in America/ })
    .waitFor();
  await desktop.locator('#details #ancestry').waitFor();
  const [start, end] = await view(desktop);
  assert(start <= 1973 && end >= 1973, 'Selecting an entry from the list reveals its start date');
  assert.equal(await desktop.locator('.gt-inspector').count(), 0);
  assert(await pca.evaluate((control) => control === document.activeElement));
  const edge = catalogue.locator('button[data-gt-action=\'["edge","mec-to-mecs-1845"]\']');
  await edge.press('Enter');
  await desktop.locator('#details').getByRole('heading', { name: 'Split over slavery' }).waitFor();
  const calendarDomain = await view(desktop);
  assert(calendarDomain[0] <= 1845 && calendarDomain[1] >= 1845, 'Selecting a relationship reveals its recorded date');
  return { calendarDomain, action: await edge.getAttribute('data-gt-action') };
}

async function assertRendererSwitching(desktop, { url, relationshipsURL, requests, calendarDomain, action }) {
  const picker = desktop.getByLabel('Find an entry');
  const neighborhood = desktop.locator('.gt-relationship-graph');
  const plot = desktop.getByRole('group', { name: /timeline plot/i });
  const split = desktop.locator('.gt-relationship-graph button[data-gt-action=\'["edge","mec-to-mecs-1845"]\']');
  const edge = desktop.locator(`:is(.gt-lists-index, .gt3d .gt-catalogue) button[data-gt-action='${action}']`);
  assert.equal(await desktop.locator('#graph .time-node').count(), 0, 'Graphiti is the default timeline');
  assert.equal(await desktop.getByRole('link', { name: 'Use the standard timeline' }).count(), 0);
  assert(!requests.some((asset) => asset.endsWith('/timeline-3d.js')), 'The default 2D view never requests 3D');
  const actions2D = await catalogueActions(desktop);
  await showRelationships(desktop);
  await selectRenderer(desktop, 'graphiti-3d');
  assert.equal(await desktop.locator('.graph-tools .zoom').isVisible(), false, '3D uses its native camera zoom only');
  const stage = desktop.getByRole('group', { name: /^3D timeline\./ });
  await stage.waitFor();
  assert.equal(desktop.url(), relationshipsURL.replace('#graph', '&timeline=graphiti-3d#graph'));
  assert.equal(
    await desktop.locator('.gt3d .gt-catalogue summary').evaluate((label) => getComputedStyle(label).writingMode),
    'horizontal-tb',
    'The 3D catalogue text stays upright',
  );
  assert(near(await view(desktop), calendarDomain), 'Entering 3D preserves the time domain');
  assert.deepEqual(await catalogueActions(desktop), actions2D, '3D uses the same nodes and relationships as 2D');
  assert.equal(await edge.getAttribute('aria-pressed'), 'true');
  const canvas = stage.locator('canvas');
  const pixels = await canvas.screenshot({ path: path.join(output, 'graphiti-church-history-3d.png') });
  await stage.press('ArrowRight');
  assert(await stage.evaluate((element) => element === document.activeElement), 'Keyboard orbit retains focus');
  assert.notDeepEqual(await canvas.screenshot(), pixels, 'Keyboard orbit rotates the scene in reduced-motion mode');
  assert(near(await view(desktop), calendarDomain), 'Orbit does not change the recorded time domain');

  const flat = desktop.getByRole('link', { name: 'Use Graphiti 2D' });
  assert.equal(await flat.getAttribute('href'), relationshipsURL);
  await flat.click();
  await neighborhood.waitFor();
  assert.equal(desktop.url(), relationshipsURL, 'Leaving 3D restores the active 2D presentation');
  await showCalendar(desktop);
  await plot.waitFor();
  assert.equal(desktop.url(), url);
  assert.equal(await canvas.count(), 0, 'One-click 2D rollback removes the WebGL canvas');
  assert(near(await view(desktop), calendarDomain));
  await openTimelineLists(desktop);
  assert.equal(await edge.getAttribute('aria-pressed'), 'true');

  await selectRenderer(desktop, 'graphiti-3d');
  await stage.waitFor();
  await stage.focus();
  await canvas.evaluate((element) => element.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
  await desktop.getByRole('alert').filter({ hasText: 'Graphiti 3D could not load or render' }).waitFor();
  assert(!(await plot.isVisible()), 'Context loss does not switch renderers');
  assert(await desktop.getByRole('button', { name: 'Retry', exact: true }).isVisible());
  await flat.click();
  await plot.waitFor();
  assert(near(await view(desktop), calendarDomain), 'Context loss preserves the time domain');
  await openTimelineLists(desktop);
  assert.equal(await edge.getAttribute('aria-pressed'), 'true');

  await desktop.getByRole('button', { name: 'Close key and lists' }).click();
  assert.deepEqual(await desktop.locator('#timeline-renderer option').allTextContents(), [
    'Graphiti 2D',
    'Classic calendar',
    'Graphiti 3D',
  ]);
  await showRelationships(desktop);
  await picker.selectOption(mec);
  await split.click();
  await desktop.locator('#details').getByRole('button', { name: 'Reveal on timeline' }).click();
  await plot.waitFor();
  assert.equal(new URL(desktop.url()).searchParams.has('presentation'), false, 'Reveal clears the relationship URL');
  assert(await desktop.locator('#zoom-in').isVisible(), 'Reveal restores the host calendar controls');

  const baptist = desktop.getByRole('button', { name: 'Show only Baptist', exact: true });
  await baptist.click();
  assert.equal(new URL(desktop.url()).searchParams.get('lane'), 'Baptist');
  await selectRenderer(desktop, 'graphiti-3d');
  await stage.waitFor();
  await desktop.getByRole('button', { name: 'Filters', exact: true }).click();
  await desktop.getByRole('button', { name: 'Reset', exact: true }).click();
  await flat.click();
  await plot.waitFor();
  await desktop.getByRole('button', { name: 'Share timeline' }).click();
  const link = await desktop.getByRole('textbox', { name: 'Timeline link' }).inputValue();
  assert.equal(new URL(link).searchParams.has('lane'), false, 'A spatial reset clears the shared lane');

  await desktop.close();
  return actions2D;
}

async function assertRendererRecovery(browser, url, url3D, actions2D) {
  for (const asset of ['timeline-adapter.js', 'loader.js']) {
    const unavailable = await browser.newPage();
    await unavailable.route(graphitiAsset(asset), (route) => route.abort());
    await unavailable.goto(url);
    await unavailable.getByRole('alert').filter({ hasText: 'The timeline could not load' }).waitFor();
    assert.equal(await unavailable.locator('#graph svg, #graph .graphiti-timeline').count(), 0);
    assert(await unavailable.locator('.gt-lists-toggle').isHidden(), 'No key toggle without a timeline');
    await unavailable.unrouteAll();
    await unavailable.getByRole('button', { name: 'Retry', exact: true }).click();
    await unavailable.locator('#graph .graphiti-timeline').waitFor();
    await unavailable.locator('.gt-lists-toggle').waitFor();
    await unavailable.close();
  }

  for (const failure of ['webgl2', 'asset']) {
    const page = await browser.newPage();
    if (failure === 'webgl2') {
      await page.addInitScript(() => {
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          return type === 'webgl2' ? null : getContext.call(this, type, ...args);
        };
      });
    } else await page.route(graphitiAsset('timeline-3d.js'), (route) => route.abort());
    await page.goto(url3D);
    await page.getByRole('alert').filter({ hasText: 'Graphiti 3D could not load or render' }).waitFor();
    assert(!(await page.locator('#graph').isVisible()));
    assert.equal(new URL(page.url()).searchParams.get('timeline'), 'graphiti-3d');
    await page.getByRole('link', { name: 'Use Graphiti 2D' }).click();
    await page.getByRole('group', { name: /timeline plot/i }).waitFor();
    await openTimelineLists(page);
    assert.deepEqual(await catalogueActions(page), actions2D);
    assert.equal(await page.locator('.gt3d canvas').count(), 0);
    await page.close();
  }
}

async function assertDefaultCalendars(browser, base) {
  // Default Graphiti timelines: calendar ticks, a pinned axis and titled tradition/country lanes.
  for (const route of ['church-history', 'china-history', 'cambodia-history', 'thailand-history']) {
    for (const size of [
      { width: 1440, height: 900 },
      { width: 375, height: 812 },
    ]) {
      // Coarse pointers keep 44px Graphiti targets; the 1440 fit is for a desktop (fine) pointer.
      const page = await browser.newPage({
        viewport: size,
        isMobile: size.width < 1100,
        hasTouch: size.width < 1100,
      });
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      const fallbackRequests = [];
      page.on('request', (request) => {
        const legacy = /\/shared\/(horizontal-)?timeline\.js$/.test(request.url());
        if (legacy || /d3js\.org/.test(request.url())) fallbackRequests.push(request.url());
      });
      await page.goto(`${base}/${route}/${route === 'church-history' ? '?calendar=classic' : '?view=timeline'}`);
      const host = page.locator('#graph .graphiti-timeline, #timeline .graphiti-timeline').first();
      await host.waitFor();
      await host.locator('.gt-axis .gt-date').first().waitFor();
      if (route === 'church-history') {
        assert(await host.locator('.gt-viewport').isVisible(), 'The calendar is visible without toggling views');
        assert.equal(await host.locator('.gt-lane-title').first().textContent(), 'Catholic');
        await assertNamedCalendar(host, size.width < 1100);
      } else {
        assert.equal(await host.locator('.gt-presentation-switch').count(), 0, 'Country timelines stay calendar-only');
      }
      assert(await host.locator('.gt-lane-title').count(), `${route} titles its lanes`);
      if (size.width === 1440)
        for (const orientation of route === 'church-history' ? ['vertical', 'horizontal'] : ['vertical']) {
          if (orientation === 'horizontal')
            await page.evaluate(() => document.getElementById('orientation-horizontal').click());
          await page.locator(`#graph [data-orientation="${orientation}"]`).first().waitFor();
          const outside = await host.evaluate(
            (timeline, { canScroll, vertical }) => {
              const viewport = timeline.querySelector('.gt-viewport');
              const plot = viewport.getBoundingClientRect();
              const axis = timeline.querySelector('.gt-axis').getBoundingClientRect();
              const { scrollLeft, scrollTop } = viewport;
              const left = vertical && canScroll ? axis.right : plot.left;
              const top = !vertical && canScroll ? axis.bottom : plot.top;
              const right = plot.left + viewport.clientLeft + viewport.clientWidth;
              const bottom = plot.top + viewport.clientTop + viewport.clientHeight;
              const titles = [...timeline.querySelectorAll('.gt-labels .gt-lane-title')];
              const outside = titles.filter((title) => {
                if (canScroll) {
                  viewport.scrollTo(0, 0);
                  const box = title.getBoundingClientRect();
                  viewport.scrollTo(Math.max(0, box.right - right + 1), Math.max(0, box.bottom - bottom + 1));
                }
                const box = title.getBoundingClientRect();
                return (
                  box.left < left - 1 ||
                  box.right > right + 1 ||
                  box.top < top - 1 ||
                  box.bottom > bottom + 1 ||
                  title.scrollHeight > title.clientHeight + 1
                );
              });
              viewport.scrollTo(scrollLeft, scrollTop);
              return outside.map((title) => title.textContent);
            },
            { canScroll: route === 'church-history', vertical: orientation === 'vertical' },
          );
          assert.deepEqual(outside, [], `${route} can show every lane at 1440 in ${orientation} orientation`);
          if (route !== 'church-history') {
            const title = host.locator('.gt-labels .gt-lane-title').last();
            assert.equal(
              await title.evaluate((heading) => getComputedStyle(heading).writingMode),
              'horizontal-tb',
              `${route} keeps its vertical lane titles upright`,
            );
          }
          if (orientation === 'horizontal')
            await page.evaluate(() => document.getElementById('orientation-vertical').click());
        }
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${route} fits`);
      assert.deepEqual(fallbackRequests, [], `${route} does not load the D3 timeline when Graphiti succeeds`);
      assert.deepEqual(errors, [], `${route} has no uncaught browser errors`);
      await page.screenshot({ path: path.join(output, `graphiti-${route}-${size.width}.png`) });
      await page.close();
    }
  }
}

async function assertPhoneCalendar(browser, url, relationshipsURL) {
  const mobile = await browser.newPage({
    viewport: { width: 320, height: 640 },
    isMobile: true,
    hasTouch: true,
  });
  await mobile.goto(url);
  await mobile.getByRole('button', { name: 'Explore relationships' }).tap();
  assert.equal(mobile.url(), relationshipsURL);
  await mobile.reload();
  const mobileCalendar = mobile.getByRole('button', { name: 'Show calendar timeline' });
  await mobileCalendar.waitFor();
  assert.equal(mobile.url(), relationshipsURL, 'Reload restores the opted-in relationship presentation');
  assert.equal(await mobileCalendar.getAttribute('title'), 'Show calendar timeline');
  const mobileSwitch = await mobileCalendar.boundingBox();
  assert(mobileSwitch.width >= 32 && mobileSwitch.height >= 32, 'The return switch keeps its touch target');
  await mobile.getByLabel('Find an entry').selectOption(mec);
  await mobile.getByRole('button', { name: 'Back to graph' }).tap();
  await mobile.locator('.gt-relationship-focus').getByText('Methodist Episcopal Church', { exact: true }).waitFor();
  assert(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await mobileCalendar.tap();
  assert.equal(mobile.url(), url);
  const mobilePlot = mobile.getByRole('group', { name: /timeline plot/i });
  await mobilePlot.waitFor();
  const session = await mobile.context().newCDPSession(mobile);
  for (const [orientation, size] of [
    ['vertical', { width: 320, height: 640 }],
    ['horizontal', { width: 640, height: 360 }],
  ]) {
    await mobile.setViewportSize(size);
    if (orientation === 'horizontal') {
      await mobile.getByRole('button', { name: 'Filters', exact: true }).tap();
      await mobile.getByRole('button', { name: 'Horizontal', exact: true }).tap();
      await mobile.getByRole('button', { name: 'Filters', exact: true }).tap();
    }
    assert.equal(await mobilePlot.getAttribute('data-orientation'), orientation);
    const box = await mobilePlot.boundingBox();
    assert(Math.min(box.y + box.height, size.height) - box.y >= 120, 'Usable plot in the first touch viewport');
    assert(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No page-wide overflow');
    const y = Math.round(box.y + (Math.min(box.y + box.height, size.height) - box.y) / 2);
    const x = Math.round(box.x + box.width / 2);
    const point = (delta, id) => ({
      x: x + (orientation === 'horizontal' ? delta : 0),
      y: y + (orientation === 'vertical' ? delta : 0),
      id,
    });
    const touch = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
    const before = await view(mobile);
    await touch('touchStart', [point(-20, 1)]);
    await touch('touchStart', [point(-20, 1), point(20, 2)]);
    await touch('touchMove', [point(-44, 1), point(44, 2)]);
    await touch('touchEnd', []);
    const after = await view(mobile);
    assert(after[1] - after[0] < before[1] - before[0], `Touch pinch zooms the ${orientation} timeline`);
    assert.equal(await mobile.locator('#mobile-details').evaluate((dialog) => dialog.open), false);
  }
  await openTimelineLists(mobile);
  const mobileNode = timelineNode(mobile, 'pca');
  for (let visit = 0; visit < 2; visit++) {
    await mobileNode.tap();
    await mobile.locator('#mobile-details[open] #ancestry').waitFor();
    await mobile.getByRole('button', { name: 'Back to graph' }).tap();
    await mobile.locator('#mobile-details').waitFor({ state: 'hidden' });
    await mobile.waitForFunction(() => document.activeElement?.dataset.gtAction === '["node","pca"]');
  }
  await mobile.close();
}

async function assertTouch3D(browser, url3D) {
  const touch3D = await browser.newPage({
    viewport: { width: 320, height: 640 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  await touch3D.goto(url3D);
  const mobileCanvas = touch3D.locator('.gt3d canvas');
  await mobileCanvas.waitFor();
  for (const viewport of [
    { width: 320, height: 640 },
    { width: 640, height: 360 },
  ]) {
    await touch3D.setViewportSize(viewport);
    const box = await mobileCanvas.boundingBox();
    const stage = await touch3D.locator('.graph-stage').boundingBox();
    const timeControls = await touch3D.locator('#mobile-pan').boundingBox();
    assert(Math.abs(stage.y + stage.height - viewport.height) <= 1, '3D graph frame reaches the viewport bottom');
    assert(timeControls.y + timeControls.height <= stage.y + stage.height, '3D date navigation is in the graph frame');
    for (const name of ['Zoom in', 'Zoom out']) {
      const zoom = touch3D.getByRole('button', { name, exact: true });
      assert.equal(await zoom.count(), 1, '3D does not duplicate its native camera controls');
      const { width, height } = await zoom.boundingBox();
      assert(width >= 32 && height >= 32, '3D camera zoom has usable targets');
    }
    assert(
      Math.min(box.y + box.height, viewport.height) - box.y >= 120,
      '3D canvas is usable in the first touch viewport',
    );
    assert(
      await touch3D.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      '3D has no page-wide overflow',
    );
  }
  const catalogue3D = touch3D.locator('.gt3d .gt-catalogue');
  const summary3D = catalogue3D.locator('summary');
  const touchNode = catalogue3D.locator('button[data-gt-action=\'["node","pca"]\']');
  for (const viewport of [
    { width: 640, height: 360 },
    { width: 320, height: 640 },
  ]) {
    await touch3D.setViewportSize(viewport);
    await summary3D.tap();
    await touch3D.locator('.gt3d .gt-catalogue[open]').waitFor({ timeout: 5000 });
    await touchNode.tap();
    await touch3D.locator('#mobile-details[open] #ancestry').waitFor();
    await touch3D.getByRole('button', { name: 'Back to graph' }).tap();
    await touch3D.waitForFunction(() => document.activeElement?.dataset.gtAction === '["node","pca"]');
    await summary3D.tap();
    await touch3D.locator('.gt3d .gt-catalogue:not([open])').waitFor({ timeout: 5000 });
  }
  // Chromium suppresses the next synthetic tap immediately after a drag.
  await touch3D.setViewportSize({ width: 640, height: 360 });
  const touchSession = await touch3D.context().newCDPSession(touch3D);
  const frame = await mobileCanvas.screenshot();
  const start = await mobileCanvas.evaluate((canvas) => {
    const { left, right, top, bottom } = canvas.getBoundingClientRect();
    for (let y = Math.max(0, Math.ceil(top)) + 12; y < Math.min(innerHeight, bottom) - 12; y += 14) {
      for (let x = Math.ceil(left) + 12; x < Math.min(innerWidth, right) - 60; x += 16) {
        if ([0, 12, 24, 36, 48].every((n) => document.elementFromPoint(x + n, y) === canvas)) return { x, y };
      }
    }
    return null;
  });
  assert(start, '3D labels leave exposed canvas area for touch drag');
  const touch = (type, touchPoints) => touchSession.send('Input.dispatchTouchEvent', { type, touchPoints });
  await touch('touchStart', [{ id: 1, ...start }]);
  for (let dx = 12; dx <= 48; dx += 12) await touch('touchMove', [{ id: 1, x: start.x + dx, y: start.y }]);
  await touch('touchEnd', []);
  assert.notDeepEqual(await mobileCanvas.screenshot(), frame, 'Touch drag orbits the scene');
  await touch3D.close();
}

async function assertFocusDismissal(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.goto(url);
  const plot = page.getByRole('group', { name: /timeline plot/i });
  await plot.waitFor();
  const selection = () => page.evaluate(() => window.CHURCHTREE_TIMELINE.selection());
  const close = page.locator('#details').getByRole('button', { name: 'Close details' });
  const intro = page.locator('#details .badge', { hasText: 'Explore this scope' });
  // Empty plot space: inside the viewport but on no card, line, route or control.
  const emptyPoint = () =>
    page.locator('#graph .gt-viewport').evaluate((viewport) => {
      const box = viewport.getBoundingClientRect();
      const interactive = 'button, a, input, select, label, [data-gt-action], [data-gt-mark], .gt-preview';
      for (let y = box.top + 8; y < box.bottom - 8; y += 6)
        for (let x = box.left + 8; x < box.right - 8; x += 6) {
          const hit = document.elementFromPoint(x, y);
          if (hit && viewport.contains(hit) && !hit.closest(interactive)) return { x, y };
        }
    });
  async function focusChurch() {
    const card = plot.locator('.gt-labels .gt-dated-card[data-gt-action^=\'["node",\']:visible').first();
    await card.click();
    await close.waitFor();
    assert.equal((await selection())?.kind, 'node', 'Clicking a church focuses it');
    return card;
  }
  async function assertDismissed(how) {
    await intro.waitFor();
    assert.equal(await selection(), null, `${how} clears the focused church`);
    assert.equal(await close.count(), 0, `${how} leaves no record open`);
    await page.waitForFunction(() => !document.querySelector('#graph [data-lineage-trace]'));
  }

  await focusChurch();
  const quiet = page.locator('#graph .gt-labels [data-lineage-trace="quiet"]').first();
  await quiet.waitFor({ state: 'attached' });
  assert.equal(
    Number(await quiet.evaluate((element) => getComputedStyle(element).opacity)),
    0.6,
    'Unrelated branches stay readable while a church is focused',
  );
  const point = await emptyPoint();
  assert(point, 'The plot has empty space to click');
  const range = await view(page);
  await page.mouse.click(point.x, point.y);
  await assertDismissed('Clicking empty plot space');
  assert(near(await view(page), range), 'Dismissing keeps the date range');

  await focusChurch();
  const drag = await emptyPoint();
  await page.mouse.move(drag.x, drag.y);
  await page.mouse.down();
  await page.mouse.move(drag.x + 40, drag.y + 40, { steps: 4 });
  await page.mouse.up();
  assert.equal((await selection())?.kind, 'node', 'Panning the plot keeps the focused church');
  await close.waitFor();

  await close.focus();
  assert(await close.isVisible(), 'The close button is visible');
  await page.keyboard.press('Enter');
  await assertDismissed('The close button');
  assert(
    await page.locator('#graph').evaluate((graph) => graph === document.activeElement),
    'Focus returns to the graph',
  );

  await focusChurch();
  // Graphiti's own Escape first closes a card preview; reading the details, one press dismisses.
  await page.locator('#details h2').click();
  await page.keyboard.press('Escape');
  await assertDismissed('Escape');

  // From a plot card, Escape (after Graphiti closes any card preview) keeps the reader's place.
  const action = await (await focusChurch()).getAttribute('data-gt-action');
  for (let press = 0; press < 2 && (await selection()); press++) await page.keyboard.press('Escape');
  await assertDismissed('Escape from the plot');
  await page.waitForFunction((action) => document.activeElement?.dataset.gtAction === action, action);
  await page.close();
}

async function testGraphiti({ browser, base }) {
  const url = `${base}/church-history/?example=keep&calendar=classic#graph`;
  const url3D = url.replace('#graph', '&timeline=graphiti-3d#graph');
  const relationshipsURL = url.replace('#graph', '&presentation=relationships#graph');
  await assertResponsiveLayout(browser, url);
  await assertFocusDismissal(browser, url);

  const desktop = await browser.newPage({ viewport: { width: 1200, height: 800 }, reducedMotion: 'reduce' });
  const requests = [];
  desktop.on('request', (request) => requests.push(new URL(request.url()).pathname));
  await desktop.goto(url);
  await assertCalendarDetails(desktop, url);
  const { calendarDomain, action } = await assertRelationshipNavigation(browser, desktop, url, relationshipsURL);
  const actions2D = await assertRendererSwitching(desktop, { url, relationshipsURL, requests, calendarDomain, action });
  await assertRendererRecovery(browser, url, url3D, actions2D);
  await assertDefaultCalendars(browser, base);
  await assertPhoneCalendar(browser, url, relationshipsURL);
  await assertTouch3D(browser, url3D);
}

browserTest(
  root,
  async (context) => {
    await testNarrowEventCitations(context);
    if (!process.argv.includes('--event-citations-only')) await testGraphiti(context);
  },
  {
    args: ['--disable-features=SyntheticPointerActions', '--enable-unsafe-swiftshader'],
  },
).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
