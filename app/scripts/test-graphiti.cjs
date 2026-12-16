const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const browserTest = require('./browser-test.cjs');
const { graphitiAsset } = browserTest;

const root = path.resolve(__dirname, '../../dist');
const output = path.resolve(__dirname, '../../.tmp/browser-check');
fs.mkdirSync(output, { recursive: true });
const view = (page) => page.evaluate(() => window.CHURCHTREE_TIMELINE.snapshot().domain);
const near = (a, b) => a.every((year, i) => Math.abs(year - b[i]) < 0.00001);
const showCalendar = (page) => page.getByRole('button', { name: 'Show calendar timeline' }).click();
const showRelationships = (page) => page.getByRole('button', { name: 'Explore relationships' }).click();
const catalogueActions = (page) =>
  page
    .locator('.gt-catalogue button[data-gt-action]')
    .evaluateAll((buttons) => buttons.map((button) => button.dataset.gtAction).sort());

async function assertEventCitation(page, control, { id, source, sources: [primary, ...additional] }) {
  await control.press('Enter');
  const detail = page.locator('.gt-inspector');
  const link = detail.getByRole('link', { name: primary.title, exact: true });
  await link.waitFor();
  assert.equal(await link.getAttribute('href'), primary.url, `${id}: recorded primary URL`);
  assert.equal(await detail.getByRole('link').count(), 1, `${id}: one actionable source`);
  if (additional.length) {
    const credit = detail.locator('p').filter({ has: page.getByRole('link', { name: primary.title, exact: true }) });
    assert((await credit.innerText()).includes(source), `${id}: full supplied credit is visible`);
    assert(
      await credit.evaluate((p) => p.scrollWidth <= p.clientWidth + 1 && p.scrollHeight <= p.clientHeight + 1),
      `${id}: full credit fits without clipping`,
    );
  }
  const close = detail.getByRole('button', { name: 'Close details' });
  await close.focus();
  const focused = (locator) => locator.evaluate((element) => element === document.activeElement);
  for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
    if (await focused(link)) break;
    await page.keyboard.press(key);
  }
  assert(await focused(link), `${id}: primary source is keyboard reachable`);
  // Capture native activation without leaving the explorer.
  await link.evaluate((anchor) => {
    delete window.citationActivated;
    anchor.addEventListener(
      'click',
      (event) => {
        event.preventDefault();
        window.citationActivated = anchor.href;
      },
      { once: true },
    );
  });
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => window.citationActivated), primary.url, `${id}: Enter activates the source`);
  await close.press('Enter');
  assert(await focused(control), `${id}: closing restores focus to the event`);
}

async function testNarrowEventCitations({ browser, base }) {
  const page = await browser.newPage({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
  try {
    await page.goto(`${base}/church-history/`);
    await assertNarrowEventCitations(page);
    console.log('Church History at 320px: 37 primary citation links and nine complete multi-source credits passed');
  } finally {
    await page.close();
  }
}

async function assertNarrowEventCitations(page) {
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
      if ((await filters.getAttribute('aria-expanded')) === 'true') await filters.click();
      yearInView = event.year;
    }
    const control = page.locator(`.gt-event-label[data-gt-action='${JSON.stringify(['event', event.id])}']`);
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
  const mark = await schism.boundingBox();
  const viewport = await host.locator('.gt-viewport').boundingBox();
  assert(
    mark && viewport && mark.x >= viewport.x && mark.x + mark.width <= viewport.x + viewport.width,
    'The first schism marker fits inside the calendar viewport',
  );
  // Which sets group at fit depends on font metrics, so check the naming contract rather than specific sets.
  const curated = await host.evaluate(() => window.CHURCHTREE_GROUPS.map(({ name, members }) => ({ name, members })));
  const groups = labels.locator('.gt-group-label');
  assert((await groups.count()) >= 2, 'The fitted calendar names its groups');
  for (const group of await groups.all()) {
    assert.match(await group.textContent(), /\d{4}/, 'Each group shows its date extent');
    assert.match(await group.getAttribute('aria-label'), /\b\d+ entries\b.*\b\d{4}\b/);
  }

  const { clipped, overlaps } = await labels
    .locator('.gt-label, .gt-edge-label, .gt-lane-title')
    .evaluateAll((controls) => {
      const bounds = controls.map((el) => el.getBoundingClientRect());
      const clipped = controls
        .filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
        .map((el) => el.textContent.trim());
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
  const eraName = eraNames.find((name) => curated.some((group) => name.startsWith(`Group: ${group.name}.`)));
  assert(eraName, 'At least one fitted group uses a curated title');
  const { name: title, members } = curated.find((group) => eraName.startsWith(`Group: ${group.name}.`));
  const count = Number(eraName.match(/\b(\d+) entries\b/)[1]);
  const era = labels.getByRole('button', { name: eraName, exact: true }).first();
  await era.scrollIntoViewIfNeeded();
  if (touch) await era.tap();
  else await era.focus();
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
  assert.match(await preview.locator('header').textContent(), new RegExp(`${count} entries`));
  if (touch) await preview.getByRole('button', { name: 'Close preview' }).tap();
  else {
    await era.press('Tab');
    assert(
      await preview
        .locator('li button')
        .first()
        .evaluate((control) => control === document.activeElement),
    );
    await preview.locator('li button').first().press('Escape');
    assert(await era.evaluate((control) => control === document.activeElement), 'Escape restores focus to the era');
  }
  await preview.waitFor({ state: 'hidden' });
}

async function testGraphiti({ browser, base }) {
  const url = `${base}/church-history/?example=keep#graph`;
  const url3D = url.replace('#graph', '&timeline=graphiti-3d#graph');
  const relationshipsURL = url.replace('#graph', '&presentation=relationships#graph');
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
    const range = await timeline.locator('.gt-range').boundingBox();
    const frame = await timeline.locator('.gt-frame').boundingBox();
    if (hasTouch) assert(button.width >= 44 && button.height >= 44, 'The presentation switch has a 44px touch target');
    assert(Math.abs(button.y - range.y) <= 1, 'Presentation toggle and date range share one row');
    assert(frame.y - button.y <= 52, 'The plot starts just below the compact header');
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
    const controls = await page.locator('.graph-tools').boundingBox();
    const graph = await page.locator('#graph').boundingBox();
    if (height >= 390) {
      assert(Math.abs(stage.y + stage.height - height) <= 1, 'Graph frame reaches the viewport bottom');
    } else {
      assert(stage.y + stage.height > height, 'Short landscape scrolls instead of overlapping the plot');
    }
    assert(controls.y + controls.height <= stage.y + stage.height, 'Controls stay inside the graph frame');
    assert(graph.y + graph.height <= controls.y, 'Controls stay clear of the scrollable plot and catalogue');
    const zoomOut = page.getByRole('button', { name: 'Zoom out', exact: true });
    const zoomIn = page.getByRole('button', { name: 'Zoom in', exact: true });
    await zoomOut.focus();
    await page.keyboard.press('Tab');
    assert(await zoomIn.evaluate((button) => button === document.activeElement), 'Zoom controls retain tab order');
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
      await page.getByText('All entries and relationships', { exact: true }).click();
      await page.locator('.gt-catalogue[open] [data-gt-action]').last().scrollIntoViewIfNeeded();
    }
    await page.close();
  }

  const desktop = await browser.newPage({ viewport: { width: 1200, height: 800 }, reducedMotion: 'reduce' });
  const requests = [];
  desktop.on('request', (request) => requests.push(new URL(request.url()).pathname));
  await desktop.goto(url);
  const picker = desktop.getByLabel('Find an entry');
  const neighborhood = desktop.locator('.gt-relationship-graph');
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
  assert.match(
    await plot.locator('.gt-node-label').filter({ hasText: 'Southern Methodist Episcopal Church' }).textContent(),
    /1845 to 1939/,
  );
  await filters.click();
  await desktop.getByRole('button', { name: 'Horizontal', exact: true }).click();
  if ((await filters.getAttribute('aria-expanded')) === 'true') await filters.click();
  const card = plot.locator('.gt-dated-card').filter({ hasText: 'Southern Methodist Episcopal Church' });
  assert.match(await card.textContent(), /1845 to 1939.*Southern denomination after the slavery split/);
  await card.focus();
  const related = desktop.getByRole('region', { name: /^Timeline preview:.*Methodist Episcopal Church/ });
  await related.waitFor();
  assert.match(await related.locator('li small').first().textContent(), /split over slavery, leading to.*1845/);
  await card.press('Escape');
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

  await showRelationships(desktop);
  assert.equal(desktop.url(), relationshipsURL);
  assert(!(await desktop.locator('#zoom-in').isVisible()), 'Date zoom only applies to the calendar');
  await filters.click();
  await branch.selectOption('Methodist');
  assert(await picker.isVisible(), 'Filtering preserves the chosen relationship view');
  assert.equal(desktop.url(), relationshipsURL);
  await branch.selectOption('');
  await filters.click();
  const mec = 'methodist-episcopal-church';
  const mecs = 'methodist-episcopal-church-south';
  const split = desktop.locator('.gt-relationship-graph button[data-gt-action=\'["edge","mec-to-mecs-1845"]\']');
  await picker.selectOption(mec);
  const fullRelationships = await view(desktop);
  await neighborhood.getByRole('heading', { name: 'Methodist Episcopal Church', exact: true }).waitFor();
  await neighborhood.getByRole('button', { name: /Explore Methodist Episcopal Church, South.*1845/ }).waitFor();
  assert.equal(await split.textContent(), 'Split');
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

  const catalogue = desktop.locator('.gt-catalogue');
  await catalogue.locator('summary').press('Enter');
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
  assert(near(await view(desktop), zoomed), 'Reading a node preserves the visible time domain');
  await desktop.locator('.gt-inspector').getByRole('button', { name: 'Close details' }).press('Enter');
  assert(await pca.evaluate((control) => control === document.activeElement));
  const edge = catalogue.locator('button[data-gt-action^=\'["edge",\']').first();
  await edge.press('Enter');
  await desktop.locator('#details h3', { hasText: 'Evidence' }).waitFor();
  assert(near(await view(desktop), zoomed), 'Reading a relationship preserves the visible time domain');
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
  assert(near(await view(desktop), zoomed), 'Entering 3D preserves the time domain');
  assert.deepEqual(await catalogueActions(desktop), actions2D, '3D uses the same nodes and relationships as 2D');
  assert.equal(await edge.getAttribute('aria-pressed'), 'true');
  const canvas = stage.locator('canvas');
  const pixels = await canvas.screenshot({ path: path.join(output, 'graphiti-church-history-3d.png') });
  await stage.press('ArrowRight');
  assert(await stage.evaluate((element) => element === document.activeElement), 'Keyboard orbit retains focus');
  assert.notDeepEqual(await canvas.screenshot(), pixels, 'Keyboard orbit rotates the scene in reduced-motion mode');
  assert(near(await view(desktop), zoomed), 'Orbit does not change the recorded time domain');

  const flat = desktop.getByRole('link', { name: 'Use Graphiti 2D' });
  assert.equal(await flat.getAttribute('href'), relationshipsURL);
  await flat.click();
  await neighborhood.waitFor();
  assert.equal(desktop.url(), relationshipsURL, 'Leaving 3D restores the active 2D presentation');
  await showCalendar(desktop);
  await plot.waitFor();
  assert.equal(desktop.url(), url);
  assert.equal(await canvas.count(), 0, 'One-click 2D rollback removes the WebGL canvas');
  assert(near(await view(desktop), zoomed));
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
  assert(near(await view(desktop), zoomed), 'Context loss preserves the time domain');
  assert.equal(await edge.getAttribute('aria-pressed'), 'true');

  assert.deepEqual(await desktop.locator('#timeline-renderer option').allTextContents(), [
    'Graphiti 2D',
    'Graphiti 3D',
  ]);
  await showRelationships(desktop);
  await picker.selectOption(mec);
  await split.click();
  await desktop.locator('.gt-inspector').getByRole('button', { name: 'Reveal on timeline' }).click();
  await plot.waitFor();
  assert.equal(new URL(desktop.url()).searchParams.has('presentation'), false, 'Reveal clears the relationship URL');
  assert(await desktop.locator('#zoom-in').isVisible(), 'Reveal restores the host calendar controls');

  await desktop.close();

  for (const asset of ['timeline-adapter.js', 'loader.js']) {
    const unavailable = await browser.newPage();
    await unavailable.route(graphitiAsset(asset), (route) => route.abort());
    await unavailable.goto(url);
    await unavailable.getByRole('alert').filter({ hasText: 'The timeline could not load' }).waitFor();
    assert.equal(await unavailable.locator('#graph svg, #graph .graphiti-timeline').count(), 0);
    await unavailable.unrouteAll();
    await unavailable.getByRole('button', { name: 'Retry', exact: true }).click();
    await unavailable.locator('#graph .graphiti-timeline').waitFor();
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
    assert.deepEqual(await catalogueActions(page), actions2D);
    assert.equal(await page.locator('.gt3d canvas').count(), 0);
    await page.close();
  }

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
      await page.goto(`${base}/${route}/${route === 'church-history' ? '' : '?view=timeline'}`);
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
              'vertical-rl',
              `${route} preserves its compact vertical lane titles`,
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
  assert(mobileSwitch.width >= 44 && mobileSwitch.height >= 44, 'The return switch keeps its touch target');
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
  await mobile.locator('.gt-catalogue summary').tap();
  const mobileNode = mobile.locator('.gt-catalogue button[data-gt-action=\'["node","pca"]\']');
  for (let visit = 0; visit < 2; visit++) {
    await mobileNode.tap();
    await mobile.locator('#mobile-details[open] #ancestry').waitFor();
    await mobile.getByRole('button', { name: 'Back to graph' }).tap();
    await mobile.locator('#mobile-details').waitFor({ state: 'hidden' });
    await mobile.waitForFunction(() => document.activeElement?.dataset.gtAction === '["node","pca"]');
  }
  await mobile.close();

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
      assert(width >= 44 && height >= 44, '3D camera zoom has 44px targets');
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
        assert(await page.locator('#interactive-view .source-line a').count());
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
    await page.mouse.click(x + width * 0.75, y + height / 2);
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
  console.log('Graphiti affiliation pies: data, evidence, keyboard, history, responsive layout and load errors passed');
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
