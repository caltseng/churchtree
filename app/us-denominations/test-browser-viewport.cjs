const assert = require('node:assert/strict');
const path = require('node:path');
const {
  data,
  view,
  output,
  rootId,
  familyId,
  religionId,
  affiliationId,
  thresholdId,
  numericLeafId,
  alternateFamilyId,
  alternateLeafId,
  traditionId,
  intersectionId,
  smallTraditionId,
  scopedAttendance,
  firstDimension,
  secondDimension,
  firstPopulation,
  secondPopulation,
  qualifiedPopulation,
  demographicRecord,
  demographicSource,
  labelPattern,
} = require('./test-browser-fixtures.cjs');

// Page-bound helpers shared by every viewport scenario.
function viewportHelpers(page, content, size) {
  async function heading(name) {
    assert.equal(await content.locator('#group-heading').textContent(), name);
  }
  async function openInfo(name) {
    const detail = content.locator('.info-detail');
    const summary = detail.locator('summary');
    assert.match(await summary.textContent(), name);
    assert.equal(await detail.getAttribute('open'), null, 'Secondary provenance starts collapsed');
    assert(await content.locator('.citation-marker').first().isVisible(), 'Inline source stays visible');
    assert.match(await content.locator('.credit:visible').textContent(), /©.*Pew Research Center/);
    await summary.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    assert(await summary.evaluate((el) => el === document.activeElement), 'Keyboard reaches Info');
    assert(await summary.evaluate((el) => getComputedStyle(el).outlineStyle !== 'none'), 'Info focus is visible');
    await page.keyboard.press('Enter');
    assert(await detail.locator('.info-body').isVisible(), 'Enter opens provenance');
    assert(await summary.evaluate((el) => el === document.activeElement), 'Opening keeps focus on Info');
    await page.keyboard.press('Space');
    assert.equal(await detail.getAttribute('open'), null, 'Space closes provenance');
    await page.keyboard.press('Space');
    assert(await detail.locator('.info-body').isVisible(), 'Space reopens provenance');
    assert.match(await detail.textContent(), /has not reviewed or endorsed/);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Open Info fits');
  }
  async function fits() {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No horizontal clipping');
    const rows = await content.locator('.row-target').evaluateAll((elements) =>
      elements.map((el) => ({
        height: el.getBoundingClientRect().height,
        scroll: el.scrollWidth,
        width: el.clientWidth,
      })),
    );
    assert(
      rows.every((row) => row.height >= 32 && row.scroll <= row.width + 1),
      'Names wrap within usable targets',
    );
    for (const id of ['back', 'reset', 'list-toggle', 'affiliation-view']) {
      // Compact toolbar buttons reach 44px through their ::after hit area.
      const hitHeight = await page.locator('#' + id).evaluate((el) => {
        const inset = parseFloat(getComputedStyle(el, '::after').top);
        // The ::after hit area is positioned from the padding box.
        return inset < 0 ? el.clientHeight - 2 * inset : el.getBoundingClientRect().height;
      });
      assert(hitHeight >= 44, `#${id} has a 44px touch target`);
    }
  }
  async function open(id, name) {
    const target = content.locator(`.row-target[data-group="${id}"]`);
    if (size.width < 700) await target.tap();
    else await target.click();
    await heading(name);
    assert(
      await content.locator('#group-heading').evaluate((el) => el === document.activeElement),
      'Drill-in focuses heading',
    );
    await fits();
  }
  async function chartSnapshot() {
    return page.evaluate(() => {
      const viewport = document.querySelector('.chart-viewport'),
        chart = viewport.firstElementChild;
      return {
        scale: Number(chart.style.zoom),
        left: viewport.scrollLeft,
        top: viewport.scrollTop,
        width: chart.getBoundingClientRect().width,
        pageScale: visualViewport.scale,
      };
    });
  }
  async function selectSlice(id) {
    const slice = content.locator(`.gp-slice[data-gp-id="${id}"]`);
    await slice.scrollIntoViewIfNeeded();
    const point = await slice.evaluate((el) => {
      const bounds = el.getBoundingClientRect();
      for (let y = Math.ceil(bounds.top) + 3; y < bounds.bottom - 3; y += 2)
        for (let x = Math.ceil(bounds.left) + 3; x < bounds.right - 3; x += 2)
          if (
            [
              [0, 0],
              [-3, 0],
              [3, 0],
              [0, -3],
              [0, 3],
            ].every(([dx, dy]) => document.elementFromPoint(x + dx, y + dy) === el)
          )
            return { x, y };
      return null;
    });
    assert(point, `Slice ${id} is hit-testable`);
    if (size.width < 700) await page.touchscreen.tap(point.x, point.y);
    else await page.mouse.click(point.x, point.y);
  }
  return { heading, openInfo, fits, open, chartSnapshot, selectSlice };
}

async function checkPieLayouts({ page, content, base, size, heading }) {
  await heading(data.records[rootId].label);
  await content.locator('.gp-slice').first().waitFor();
  assert.equal(await content.locator('.chart-viewport').count(), 0, 'Pie replaces the pan/zoom bar chart');
  assert.match(await content.locator('.info-body').textContent(), /Published denominator: 100% of U.S. adults/);
  assert(await content.locator('.gp-coverage').isHidden());
  assert(await content.locator('.citation-marker').first().isVisible(), 'Root keeps a visible inline source link');
  assert.equal(await content.locator('.info-detail').getAttribute('open'), null, 'Secondary notes start behind Info');
  assert.equal(await content.locator('.estimate-list details').count(), 0, 'No disclosures inside the estimate list');
  assert(
    await content.locator('.info-detail').evaluate((info) => {
      const chart = info.closest('.pie-chart').querySelector('.affiliation-graphiti');
      return Boolean(chart.compareDocumentPosition(info) & Node.DOCUMENT_POSITION_FOLLOWING);
    }),
    'Shared Info follows the breakdown',
  );
  for (const [lens, group] of [
    ['families', rootId],
    ['families', religionId],
    ['families', affiliationId],
    ['families', familyId],
    ['traditions', affiliationId],
    ['traditions', smallTraditionId],
  ]) {
    await page.goto(`${base}/us-denominations/?view=${lens}&group=${group}`);
    const layout = await content.locator('.gp-plot').evaluate(async (plot) => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const box = plot.getBoundingClientRect();
      const labels = [...plot.querySelectorAll('.gp-left button, .gp-right button')];
      const names = [...plot.querySelectorAll('.gp-names text')].filter((label) => !/^\d+$/.test(label.textContent));
      const rects = [...labels, ...names].map((label) => label.getBoundingClientRect());
      const data = window.US_AFFILIATION_DATA;
      const slices = [...plot.querySelectorAll('.gp-slice')];
      const normalize = (label) => label.replace(/\s+/g, '');
      const uncalled = new Set(slices.map((slice) => slice.dataset.gpId));
      for (const label of labels) uncalled.delete(label.dataset.gpId);
      const inlineNames = new Set([...uncalled].map((id) => normalize(data.records[id].label)));
      return {
        count: labels.length + names.length,
        slices: slices.length,
        text:
          names.every((label) => inlineNames.has(normalize(label.textContent))) &&
          labels.every((label) => {
            const record = data.records[label.dataset.gpId];
            return (
              label.textContent.includes(record.label) &&
              label.textContent.includes(record.valueText) &&
              label.scrollWidth <= label.clientWidth + 1
            );
          }),
        fits: rects.every(
          (rect) =>
            rect.left >= box.left &&
            rect.right <= box.right + 1 &&
            rect.top >= box.top &&
            rect.bottom <= box.bottom + 1,
        ),
        separated: rects.every((a, i) =>
          rects.every(
            (b, j) => i === j || a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom,
          ),
        ),
      };
    });
    assert(layout.count > 0 && layout.count <= layout.slices, 'Graphiti labels numeric slices without duplication');
    assert(
      layout.text && layout.fits && layout.separated,
      `Full readable labels fit without overlap: ${lens}/${group}`,
    );
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Callouts never widen the page',
    );
    if (group === smallTraditionId)
      await content
        .locator('.graphiti-pie')
        .screenshot({ path: path.join(output, `us-pie-labels-${lens}-${group}-${size.width}.png`) });
  }
}

async function checkCallouts({ page, content, base, size, heading }) {
  for (const group of [religionId, familyId]) {
    await page.goto(`${base}/us-denominations/?view=families&group=${group}`);
    const callout = content.locator('.gp-left button, .gp-right button').first();
    const id = await callout.getAttribute('data-gp-id');
    assert.equal(await content.locator(`.gp-slice[data-gp-id="${id}"]`).count(), 1);
    if (size.width < 700) await callout.tap();
    else await callout.click();
    await heading(data.records[id].label);
    assert(
      await content.locator('#group-heading').evaluate((el) => el === document.activeElement),
      'Callout drill-in focuses heading',
    );
    await page.locator('#back').click();
    await heading(data.records[group].label);
    assert(
      await content
        .locator(`.row-target[data-group="${id}"], .row-detail[data-group="${id}"]`)
        .evaluate((el) => el === document.activeElement),
      'Back retains existing child-link focus',
    );
  }
}

async function checkChartGestures({ page, context, content, base, size, chartSnapshot }) {
  await page.goto(base + '/us-denominations/?view=attendance');
  await content.locator('.graphiti-bars').waitFor();
  const viewport = content.locator('.chart-viewport');
  await viewport.scrollIntoViewIfNeeded();
  const initialChart = await chartSnapshot();
  if (size.width === 320) {
    const client = await context.newCDPSession(page);
    async function gesture(start, end) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: start });
      for (let i = 1; i <= 12; i++) {
        await client.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: start.map((point, index) => ({
            id: index,
            x: point.x + ((end[index].x - point.x) * i) / 12,
            y: point.y + ((end[index].y - point.y) * i) / 12,
          })),
        });
        await page.evaluate(() => new Promise(requestAnimationFrame));
      }
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    const box = await viewport.boundingBox();
    const x = box.x + box.width / 2;
    const y = (Math.max(15, box.y) + Math.min(size.height - 15, box.y + box.height)) / 2;
    const start = [
      { id: 0, x: x - 25, y },
      { id: 1, x: x + 25, y },
    ];
    const end = [
      { id: 0, x: x - 55, y },
      { id: 1, x: x + 55, y },
    ];
    await gesture(start, end);
    const pinched = await chartSnapshot();
    assert(pinched.width > initialChart.width * 1.8, 'Real pinch enlarges actual chart geometry');
    assert.equal(pinched.pageScale, initialChart.pageScale, 'Chart pinch never zooms the webpage');
    assert(
      Math.abs((pinched.left + box.width / 2) / pinched.scale - box.width / 2) < 4,
      'Pinch anchors the chart midpoint',
    );
    assert.equal(new URL(page.url()).search, '?view=attendance', 'Pinch never changes the view');
    await gesture([{ id: 0, x, y }], [{ id: 0, x: x - 50, y: y - 40 }]);
    const panned = await chartSnapshot();
    assert(panned.left > pinched.left + 30 && panned.top > pinched.top + 20, 'Real drag pans both axes');
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: end });
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [end[0]] });
    assert.equal((await chartSnapshot()).scale, panned.scale, 'Finger transition does not jump zoom');
    await client.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await gesture(end, start);
    assert((await chartSnapshot()).scale < panned.scale * 0.7, 'Reverse pinch zooms out');
    for (let i = 0; i < 3; i++) await gesture(start, end);
    assert.equal((await chartSnapshot()).scale, 4, 'Pinch upper bound');
    for (let i = 0; i < 4; i++) await gesture(end, start);
    assert.equal((await chartSnapshot()).scale, 1, 'Pinch lower bound');
    await page.screenshot({ path: path.join(output, `us-chart-gestures-${size.width}.png`), fullPage: true });
    await page.reload();
  } else if (size.width >= 700) {
    await viewport.focus();
    await page.keyboard.press('+');
    assert((await chartSnapshot()).width > initialChart.width * 1.2, 'Keyboard zoom enlarges geometry');
    await page.keyboard.press('ArrowRight');
    assert((await chartSnapshot()).left > 0, 'Keyboard pans chart');
    const box = await viewport.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + 80);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -250);
    await page.keyboard.up('Control');
    assert((await chartSnapshot()).scale > 1.5, 'Ctrl+wheel zooms chart');
    await page.keyboard.press('0');
    assert.equal((await chartSnapshot()).scale, 1);
  }
}

async function checkWideLayoutSummary({ page, content, base, size, openInfo }) {
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await openInfo(/Estimate notes.*religious service attendance/);
  await page.goto(
    base +
      `/us-denominations/?view=demographics&dimension=${qualifiedPopulation.dimension}&population=${qualifiedPopulation.id}`,
  );
  assert((await content.textContent()).includes(qualifiedPopulation.denominatorLabel));
  assert(await content.locator('.citation-marker').first().isVisible());
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  // Toolbar fields are compact (32px) on desktop and 44px tall on touch screens.
  for (const id of ['demographic-dimension', 'demographic-population'])
    assert((await page.locator('#' + id).boundingBox()).height >= (size.width < 700 ? 44 : 32));
  await page.screenshot({ path: path.join(output, `us-demographics-${size.width}.png`), fullPage: true });
}

async function checkDrillDown({ page, content, base, size, heading, fits, open, openInfo, selectSlice }) {
  await page.goto(base + `/us-denominations/?view=families&group=${familyId}`);
  await content.locator('.info-detail summary').click();
  await content.locator('.graphiti-pie').waitFor();
  assert.match(await content.locator(`.gp-slice[data-gp-id="${numericLeafId}"] title`).textContent(), /of U.S. adults/);
  assert.equal(
    await content.locator(`.gp-slice[data-gp-id="${thresholdId}"]`).count(),
    0,
    'Threshold never becomes a slice',
  );
  assert.match(await content.locator('.info-body').textContent(), /Published denominator: .*of U\.S\. adults/);
  assert.match(await content.locator('.pie-notes:visible').textContent(), /not itemized as numeric estimates/);
  await selectSlice(numericLeafId);
  await heading(data.records[numericLeafId].label);
  assert.match(await content.textContent(), /No finer breakdown is published/);
  assert(await content.locator(`.gp-slice.is-selected[data-gp-id="${numericLeafId}"]`).isVisible());
  assert(await content.locator('.citation-marker').first().isVisible(), 'Leaf keeps a visible inline source link');
  assert.match(await content.locator('.credit:visible').textContent(), /©.*Pew Research Center/);
  assert((await content.locator('.info-body').isVisible()) === false, 'Leaf notes start collapsed behind Info');
  await content.locator('.info-detail summary').focus();
  await page.keyboard.press('Enter');
  assert(await content.locator('.info-body').isVisible(), 'Info opens by keyboard');
  assert.match(await content.locator('.info-body').textContent(), /has not reviewed or endorsed/);
  assert(
    await content.locator('.info-detail summary').evaluate((el) => el === document.activeElement),
    'Focus stays on Info',
  );
  await page.locator('#back').click();
  await heading(data.records[familyId].label);
  assert(await content.locator('.info-detail[open] .info-body').isVisible(), 'Back restores shared Info');
  await page.locator('#list-toggle').click();
  assert(await content.locator('.graphiti-pie').isHidden(), 'List hides the pie');
  await page.locator('#list-toggle').click();
  await content.locator('.graphiti-pie').waitFor();
  await content.locator(`[data-record="${thresholdId}"] .row-detail`).click();
  await heading(data.records[thresholdId].label);
  assert.match(await content.locator('.selected-estimate').textContent(), /<.*% of U.S. adults/);
  assert(await content.locator('.graphiti-pie').isVisible(), 'Threshold leaf retains its parent chart');
  assert.equal(await content.locator('.gp-slice.is-selected').count(), 0, 'Thresholds never acquire a slice');
  await page.goto(base + `/us-denominations/?view=families&group=${religionId}`);
  await selectSlice(affiliationId);
  await heading(data.records[affiliationId].label);
  assert(
    await content.locator('#group-heading').evaluate((el) => el === document.activeElement),
    'Slice drill-in focuses heading',
  );
  await content.getByRole('button', { name: 'Up one level' }).click();
  await heading(data.records[religionId].label);
  assert.match(
    await content.locator('.pie-notes:visible').textContent(),
    /above the published .*scaled to their total/,
  );
  await fits();
  await page.goto(base + '/us-denominations/');
  await heading(data.records[rootId].label);
  assert(await content.locator('.national-value').count());
  assert(await page.locator('#back').isDisabled());
  await open(religionId, data.records[religionId].label);
  await open(affiliationId, data.records[affiliationId].label);
  await open(familyId, data.records[familyId].label);
  assert.match(await content.locator('.selected-estimate').textContent(), /% of U.S. adults/);
  assert.equal(await content.locator(`[data-record="${numericLeafId}"] .row-target`).count(), 0);
  assert.match(await content.locator('.coverage').textContent(), /Selected published detail/);
  const threshold = data.records[thresholdId];
  const thresholdSource = view.sourceFor(data, threshold);
  await openInfo(labelPattern(data.records[familyId].label));
  const infoBody = content.locator('.info-body');
  assert((await infoBody.textContent()).includes(thresholdSource.locator));
  assert(await infoBody.locator(`a[href="${thresholdSource.url}"]`).first().isVisible());
  assert(await infoBody.locator('.source-records strong').getByText(threshold.label, { exact: true }).isVisible());
  const chartSources = await infoBody.textContent();
  const chartRows = await content.locator('.estimate-row').evaluateAll((rows) =>
    rows.map((row) => ({
      id: row.dataset.record,
      value: row.querySelector('.national-value').textContent,
      name: row.querySelector('.row-label').textContent,
    })),
  );
  await page.locator('#list-toggle').click();
  const listRows = await content.locator('.estimate-row').evaluateAll((rows) =>
    rows.map((row) => ({
      id: row.dataset.record,
      value: row.querySelector('.national-value').textContent,
      name: row.querySelector('.row-label').textContent,
    })),
  );
  assert.deepEqual(listRows, chartRows);
  assert(await infoBody.isVisible(), 'List preserves affiliation Info');
  assert.equal(await infoBody.textContent(), chartSources);
  assert.equal(await content.locator('.graphiti-pie').count(), 0);
  assert(await page.locator('#list-toggle').evaluate((el) => el === document.activeElement));
  await page.reload();
  assert.equal(await page.locator('#list-toggle').getAttribute('aria-pressed'), 'true');
  await page.locator('#list-toggle').click();
  await page.locator('#back').click();
  await heading(data.records[affiliationId].label);
  assert(
    await content.locator(`[data-group="${familyId}"].row-target`).evaluate((el) => el === document.activeElement),
  );
  await open(alternateFamilyId, data.records[alternateFamilyId].label);
  await page.screenshot({
    path: path.join(output, `us-affiliation-${alternateFamilyId}-${size.width}.png`),
    fullPage: true,
  });
  await page.locator('#affiliation-view').selectOption('traditions');
  await heading(data.records[affiliationId].label);
  assert(await content.locator('.precision-note').isVisible());
  await open(traditionId, data.records[traditionId].label);
  await open(intersectionId, data.records[intersectionId].label);
  await page.reload();
  await heading(data.records[intersectionId].label);
  assert.match(page.url(), new RegExp(`view=traditions&group=${intersectionId}`));
  await page.screenshot({
    path: path.join(output, `us-affiliation-${intersectionId}-${size.width}.png`),
    fullPage: true,
  });
  await page.locator('#back').click();
  await heading(data.records[traditionId].label);
  await page.goBack();
  await heading(data.records[intersectionId].label);
  await page.goForward();
  await heading(data.records[traditionId].label);
  await page.locator('#reset').click();
  await heading(data.records[rootId].label);
  assert.equal(await page.locator('#affiliation-view').inputValue(), 'traditions');
  await page.goto(base + `/us-denominations/?view=families&group=${alternateLeafId}`);
  await page.locator('#affiliation-view').selectOption('traditions');
  await heading(data.records[alternateLeafId].label);
  assert.match(await content.textContent(), /No finer breakdown is published/);
  for (const id of [traditionId, intersectionId])
    assert((await content.locator('.breadcrumbs').textContent()).includes(data.records[id].label));
  for (const [query, name] of [
    [`?view=traditions&group=${familyId}`, data.records[affiliationId].label],
    [`?view=families&group=${traditionId}`, data.records[affiliationId].label],
    ['?view=bad&group=%3Cscript%3E', data.records[rootId].label],
    [`?view=families&group=${familyId}&group=${religionId}`, data.records[rootId].label],
  ]) {
    await page.goto(base + '/us-denominations/' + query);
    await heading(name);
    assert.match(await page.locator('#route-status').textContent(), /corrected/);
  }
  await page.goto(base + `/us-denominations/?view=families&group=${familyId}`);
  await fits();
  await page.screenshot({ path: path.join(output, `us-affiliation-${familyId}-${size.width}.png`), fullPage: true });
}

function comparisonRows(content, key) {
  return content.locator('tbody tr').evaluateAll(
    (rows, key) =>
      rows.map((row) => ({
        id: row.dataset[key],
        label: row.querySelector('th').firstChild.textContent,
        value: row.querySelector('.gb-display, td strong').textContent,
      })),
    key,
  );
}

async function checkAttendance({ page, content, base, size, heading, openInfo }) {
  await page.locator('#affiliation-view').selectOption('attendance');
  await heading('Religious service attendance');
  await content.locator('.graphiti-bars').waitFor();
  assert(await content.locator('#group-heading').evaluate((el) => el === document.activeElement));
  assert.equal(new URL(page.url()).search, '?view=attendance');
  assert(!(await page.locator('#back').isVisible()));
  assert(!(await page.locator('#reset').isVisible()));
  assert.equal(await content.locator('.breadcrumbs, .row-target, .selected-estimate').count(), 0);
  assert.equal(await content.locator('tbody tr').count(), data.attendance.records.length);
  assert.match(await content.textContent(), /Adults in each religious group/);
  assert.match(await content.textContent(), /excluding weddings and funerals/);
  assert.match(await content.textContent(), /ATTENDPERRLS/);
  assert(!/ of U.S. adults/.test(await content.textContent()));
  await openInfo(/Estimate notes.*religious service attendance/);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const attendanceRows = () => comparisonRows(content, 'attendance');
  const attendanceChart = await attendanceRows();
  for (const record of data.attendance.records) {
    const row = content.locator(`[data-attendance="${record.id}"]`);
    const ratio = await row
      .locator('.gb-track')
      .evaluate((track) => track.firstElementChild.getBoundingClientRect().width / track.clientWidth);
    assert(Math.abs(ratio - record.barValue / 100) < 0.015, 'Bar uses a fixed 100% scale');
  }
  assert.equal(await content.locator('tbody details').count(), 0);
  assert((await content.locator('.source-records').textContent()).includes(view.sourceFor(data, scopedAttendance).row));
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: path.join(output, `us-attendance-${size.width}.png`), fullPage: true });
  await page.locator('#list-toggle').click();
  assert.deepEqual(await attendanceRows(), attendanceChart);
  assert(await content.locator('.info-detail[open] .info-body').isVisible(), 'List preserves attendance Info');
  assert.equal(await content.locator('.graphiti-bars').count(), 0);
  assert(await page.locator('#list-toggle').evaluate((el) => el === document.activeElement));
  await page.locator('#affiliation-view').selectOption('families');
  await heading(data.records[familyId].label);
  assert.equal(await page.locator('#list-toggle').getAttribute('aria-pressed'), 'true');
  await page.goBack();
  await heading('Religious service attendance');
  await page.goBack();
  assert.equal(await page.locator('#list-toggle').getAttribute('aria-pressed'), 'false');
  await page.goForward();
  assert.equal(await page.locator('#list-toggle').getAttribute('aria-pressed'), 'true');
  await page.reload();
  await heading('Religious service attendance');
  await page.locator('#affiliation-view').selectOption('traditions');
  await heading(data.records[rootId].label);
  await page.goto(base + `/us-denominations/?view=attendance&group=${numericLeafId}`);
  await heading('Religious service attendance');
  assert.match(await page.locator('#route-status').textContent(), /corrected/);
  assert.equal(new URL(page.url()).search, '?view=attendance');
}

async function checkDemographics({ page, content, base, size, heading, openInfo }) {
  await page.goto(base + `/us-denominations/?view=families&group=${familyId}`);
  await page.locator('#affiliation-view').selectOption('demographics');
  await heading(`Affiliations within ${firstPopulation.label}`);
  assert.equal(
    new URL(page.url()).search,
    `?view=demographics&dimension=${firstDimension.id}&population=${firstPopulation.id}`,
  );
  assert(!(await page.locator('#back').isVisible()) && !(await page.locator('#reset').isVisible()));
  assert.equal(await content.locator('.breadcrumbs, .row-target, .selected-estimate').count(), 0);
  for (const { id: dimension } of data.demographics.dimensions) {
    const populations = data.demographics.populations.filter((row) => row.dimension === dimension).map((row) => row.id);
    await page.locator('#demographic-dimension').selectOption(dimension);
    for (const population of populations) {
      await page.locator('#demographic-population').selectOption(population);
      assert.equal(
        await content.locator('tbody tr').count(),
        data.demographics.populations.find((row) => row.id === population).records.length,
      );
      assert.match(await content.textContent(), /within this population, not its share of a religion/);
      assert.match(await content.textContent(), /No intersectional combinations/);
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'Demographic content wraps',
      );
      for (const id of ['demographic-dimension', 'demographic-population']) {
        assert((await page.locator('#' + id).boundingBox()).height >= 32);
      }
    }
  }
  await page.locator('#demographic-dimension').selectOption(qualifiedPopulation.dimension);
  await page.locator('#demographic-population').selectOption(qualifiedPopulation.id);
  await heading(`Affiliations within ${qualifiedPopulation.label}`);
  await content.locator('.graphiti-bars').waitFor();
  assert(await content.locator('#group-heading').evaluate((el) => el === document.activeElement));
  assert((await content.textContent()).includes(qualifiedPopulation.denominatorLabel));
  const demographicRows = () => comparisonRows(content, 'demographic');
  const demographicChart = await demographicRows();
  const barRatio = await content
    .locator(`[data-demographic="${demographicRecord.id}"] .gb-track`)
    .evaluate((track) => track.firstElementChild.getBoundingClientRect().width / track.clientWidth);
  assert(Math.abs(barRatio - demographicRecord.barValue / 100) < 0.015);
  await page.locator('#list-toggle').click();
  assert.deepEqual(await demographicRows(), demographicChart);
  assert.equal(await content.locator('.graphiti-bars').count(), 0);
  await openInfo(labelPattern(qualifiedPopulation.label));
  assert((await content.locator('.info-body').textContent()).includes(demographicSource.column));
  assert(await content.locator('.info-body').locator(`a[href="${demographicSource.url}"]`).first().isVisible());
  await page.locator('#list-toggle').click();
  assert(await content.locator('.info-detail[open] .info-body').isVisible(), 'Chart preserves demographic Info');
  await page.locator('#list-toggle').click();
  await page.screenshot({ path: path.join(output, `us-demographics-${size.width}.png`), fullPage: true });
  await page.locator('#affiliation-view').selectOption('attendance');
  await heading('Religious service attendance');
  assert(!(await page.locator('#demographic-controls').isVisible()));
  await page.locator('#affiliation-view').selectOption('families');
  await heading(data.records[familyId].label);
  await page.locator('#affiliation-view').selectOption('demographics');
  await heading(`Affiliations within ${qualifiedPopulation.label}`);
  assert.equal(await page.locator('#list-toggle').getAttribute('aria-pressed'), 'true');
  await page.reload();
  await heading(`Affiliations within ${qualifiedPopulation.label}`);
  await page.locator('#demographic-dimension').selectOption(secondDimension.id);
  await heading(`Affiliations within ${secondPopulation.label}`);
  const methods = page.getByRole('dialog', { name: 'Sources and methodology' });
  const info = page.getByRole('button', { name: 'Info', exact: true });
  const unchangedURL = page.url();
  await info.press('Enter');
  await methods.waitFor();
  for (const detail of await page.locator('#methodology > details').all()) {
    const summary = detail.locator('summary').first();
    assert.equal(await detail.getAttribute('open'), null, 'Methodology starts collapsed');
    await summary.focus();
    await page.keyboard.press('Enter');
    assert(await detail.locator('.info-body').isVisible(), 'Methodology opens by keyboard');
    assert(await summary.evaluate((el) => el === document.activeElement), 'Methodology retains focus');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Open methodology fits');
    await page.keyboard.press('Space');
    assert.equal(await detail.getAttribute('open'), null, 'Methodology closes by keyboard');
  }
  await page.keyboard.press('Escape');
  await methods.waitFor({ state: 'hidden' });
  assert(await info.evaluate((el) => el === document.activeElement));
  assert.equal(page.url(), unchangedURL);
  await page.goBack();
  await heading(`Affiliations within ${qualifiedPopulation.label}`);
  await page.goForward();
  await heading(`Affiliations within ${secondPopulation.label}`);
  await page.goto(
    base +
      `/us-denominations/?view=demographics&dimension=${secondDimension.id}&population=${qualifiedPopulation.id}&group=${familyId}`,
  );
  await heading(`Affiliations within ${secondPopulation.label}`);
  assert.match(await page.locator('#route-status').textContent(), /corrected/);
  assert.equal(
    new URL(page.url()).search,
    `?view=demographics&dimension=${secondDimension.id}&population=${secondPopulation.id}`,
  );
}

async function checkTheme({ page, size }) {
  await page.getByRole('button', { name: 'Site menu', exact: true }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.locator('input[value="ink"]').check();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'ink');
  await page.screenshot({ path: path.join(output, `us-affiliation-ink-${size.width}.png`), fullPage: true });
}

async function checkViewport(browser, base, size) {
  const context = await browser.newContext({
    viewport: size,
    isMobile: size.width < 700,
    hasTouch: size.width < 700,
    reducedMotion: 'reduce',
  });
  const page = await context.newPage(),
    errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base + '/');
  await page.locator('.toy[data-id="us-denominations"] .toy-trigger').focus();
  await page.locator('.toy[data-id="us-denominations"] .toy-action').click();
  const content = page.locator('#interactive-view');
  const t = { page, context, content, base, size, ...viewportHelpers(page, content, size) };
  await checkPieLayouts(t);
  await checkCallouts(t);
  await checkChartGestures(t);
  if (size.width !== 320) {
    await checkWideLayoutSummary(t);
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`U.S. pie, attendance and demographic layout ${size.width}px: passed`);
    return;
  }
  await checkDrillDown(t);
  await checkAttendance(t);
  await checkDemographics(t);
  await checkTheme(t);
  assert.deepEqual(errors, []);
  await context.close();
  console.log(`U.S. shared interaction flow, touch gestures, history, lists and sources ${size.width}px: passed`);
}

module.exports = { checkViewport };
