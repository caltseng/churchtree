const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const browserTest = require('../scripts/browser-test.cjs');
const { createHash } = require('node:crypto');
const view = require('./view.js');
const data = require('./build.cjs').publicData(require('./data.cjs').loadData());
const familyLens = data.lenses.families,
  traditionLens = data.lenses.traditions;
const panel = (lens, id) => lens.panels.find((row) => row.parentId === id);
const rootId = familyLens.rootId;
const thresholdPanel = familyLens.panels.find(
  (row) =>
    data.records[row.parentId].kind === 'family' &&
    row.children.some((id) => data.records[id].status === 'threshold') &&
    row.children.some((id) => data.records[id].barValue !== null && !panel(familyLens, id)),
);
assert(thresholdPanel, 'A family panel has both numeric and threshold leaves');
const familyId = thresholdPanel.parentId;
const [religionId, affiliationId] = view.ancestors(data, 'families', familyId).slice(1);
const thresholdId = thresholdPanel.children.find((id) => data.records[id].status === 'threshold');
const numericLeafId = thresholdPanel.children
  .filter((id) => data.records[id].barValue !== null && !panel(familyLens, id))
  .sort((a, b) => data.records[b].barValue - data.records[a].barValue)[0];
const alternatePanel = familyLens.panels.find(
  (row) =>
    row.parentId !== familyId &&
    data.records[row.parentId].kind === 'family' &&
    row.children.some((id) => !panel(familyLens, id) && view.ancestors(data, 'traditions', id).length >= 4),
);
assert(alternatePanel, 'A different family shares a leaf with a nested tradition');
const alternateFamilyId = alternatePanel.parentId;
const alternateLeafId = alternatePanel.children.find((id) => view.ancestors(data, 'traditions', id).length >= 4);
const [traditionId, intersectionId] = view.ancestors(data, 'traditions', alternateLeafId).slice(-2);
const smallTraditionId = panel(traditionLens, affiliationId)
  .children.filter((id) => panel(traditionLens, id))
  .sort((a, b) => data.records[a].barValue - data.records[b].barValue)[0];
const religionLeaves = panel(familyLens, religionId).children.filter(
  (id) => !panel(familyLens, id) && data.records[id].barValue > 0,
);
const largeChildId = religionLeaves.sort((a, b) => data.records[b].barValue - data.records[a].barValue)[0];
const smallChildId = religionLeaves
  .filter((id) => id !== largeChildId)
  .sort((a, b) => data.records[a].barValue - data.records[b].barValue)[0];
const rootSlices = panel(familyLens, rootId).children.filter((id) => data.records[id].barValue !== null);
const rootSiblingId = rootSlices[1],
  lastRootSliceId = rootSlices.at(-1);
const otherRootId = rootSlices.find((id) => id !== religionId && panel(familyLens, id));
const rootAttendance = data.attendance.records.find((row) => row.populationId === rootId);
const scopedAttendance = data.attendance.records.find((row) => row.populationId === smallTraditionId);
const firstDimension = data.demographics.dimensions[0],
  secondDimension = data.demographics.dimensions[1];
const lastDimension = data.demographics.dimensions.at(-1);
const populationsFor = (dimension) => data.demographics.populations.filter((row) => row.dimension === dimension.id);
const firstPopulation = populationsFor(firstDimension)[0],
  secondPopulation = populationsFor(secondDimension)[0];
const lastFirstPopulation = populationsFor(lastDimension)[0],
  lastPopulation = populationsFor(lastDimension).at(-1);
const qualifiedPopulation = data.demographics.populations.find((row) => /English-speaking/.test(row.denominatorLabel));
assert(
  qualifiedPopulation && rootAttendance && scopedAttendance && smallChildId,
  'Required source and population fixtures exist',
);
const demographicRecord = qualifiedPopulation.records.find((row) => row.barValue > 0);
const demographicSource = view.sourceFor(data, demographicRecord);
const labelPattern = (label) => new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const repo = path.resolve(__dirname, '..');
const root = path.resolve(repo, process.env.CHURCHTREE_TEST_ROOT || 'dist');
const output = path.join(repo, '.tmp', 'browser-check');
fs.mkdirSync(output, { recursive: true });

browserTest(root, async ({ browser, base }) => {
  const started = performance.now();
  const checkViewport = async (size) => {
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
    await page.locator('.tool-card[data-id="us-denominations"]').click();
    const content = page.locator('#interactive-view');
    async function heading(name) {
      assert.equal(await content.locator('#group-heading').textContent(), name);
    }
    async function openInfo(name) {
      const detail = content.locator('.info-detail');
      const summary = detail.locator('summary');
      assert.match(await summary.textContent(), name);
      assert.equal(await detail.getAttribute('open'), null, 'Secondary provenance starts collapsed');
      assert(await content.locator('.source-line a').first().isVisible(), 'Direct source stays visible');
      assert.match(await content.locator('.source-line').textContent(), /©.*Pew Research Center/);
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
        rows.every((row) => row.height >= 44 && row.scroll <= row.width + 1),
        'Names wrap within 44px targets',
      );
      for (const id of ['back', 'reset', 'list-toggle', 'affiliation-view']) {
        assert((await page.locator('#' + id).boundingBox()).height >= 44);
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
      await content.locator('.pie').scrollIntoViewIfNeeded();
      const point = await page.evaluate((group) => {
        const slice = [...document.querySelectorAll('.pie-slice')].find((el) => el.dataset.group === group);
        const mid = (Number(slice.dataset.start) + Number(slice.dataset.end)) / 2;
        const svg = slice.ownerSVGElement,
          p = svg.createSVGPoint();
        p.x = 80 * Math.cos(mid);
        p.y = 80 * Math.sin(mid);
        const screen = p.matrixTransform(svg.getScreenCTM());
        return { x: screen.x, y: screen.y };
      }, id);
      assert.equal(
        await page.evaluate(({ x, y }) => document.elementFromPoint(x, y).closest('.pie-slice')?.dataset.group, point),
        id,
        'Slice midpoint is hit-testable',
      );
      if (size.width < 700) await page.touchscreen.tap(point.x, point.y);
      else await page.mouse.click(point.x, point.y);
    }
    await heading(data.records[rootId].label);
    assert(await content.locator('.pie-slice').count(), 'Root pie has numeric affiliation slices');
    assert.equal(await content.locator('.chart-viewport').count(), 0, 'Pie replaces the pan/zoom bar chart');
    assert.match(await content.locator('.pie-help').textContent(), /Full circle: all U\.S\. adults\./);
    assert(await content.locator('.source-line a').first().isVisible(), 'Root keeps a visible direct source link');
    assert.equal(await content.locator('.info-detail').getAttribute('open'), null, 'Secondary notes start behind Info');
    for (const [lens, group] of [
      ['families', rootId],
      ['families', religionId],
      ['families', affiliationId],
      ['families', familyId],
      ['traditions', affiliationId],
      ['traditions', smallTraditionId],
    ]) {
      await page.goto(`${base}/us-denominations/?view=${lens}&group=${group}`);
      const layout = await content.locator('.pie-plot').evaluate(async (plot) => {
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const pie = plot.querySelector('.pie'),
          box = plot.getBoundingClientRect();
        const labels = [...plot.querySelectorAll('.pie-callout')];
        const rects = labels.map((label) => label.getBoundingClientRect());
        const data = window.US_AFFILIATION_DATA;
        return {
          count: labels.length,
          slices: pie.querySelectorAll('.pie-slice').length,
          connectors: plot.querySelectorAll('.pie-connectors path').length,
          outsideRing: [...plot.querySelectorAll('.pie-connectors path')].every((path) => {
            const inverse = pie.getScreenCTM().inverse(),
              screen = path.getScreenCTM();
            for (let i = 0; i <= 30; i++) {
              const point = path
                .getPointAtLength((path.getTotalLength() * i) / 30)
                .matrixTransform(screen)
                .matrixTransform(inverse);
              if (Math.hypot(point.x, point.y) < 101) return false;
            }
            return true;
          }),
          text: labels.every((label) => {
            const record = data.records[label.dataset.callout];
            return (
              label.querySelector('span').textContent === record.label &&
              label.querySelector('strong').textContent.includes('%') &&
              label.scrollWidth <= label.clientWidth + 1 &&
              parseFloat(getComputedStyle(label).fontSize) >= 14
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
          order: Boolean(
            plot
              .closest('.chart')
              .querySelector('.estimate-list')
              .compareDocumentPosition(document.getElementById('pie-notes')) & Node.DOCUMENT_POSITION_FOLLOWING,
          ),
          described: pie.getAttribute('aria-describedby'),
        };
      });
      assert.equal(layout.count, layout.slices, 'Every slice has a category and value beside the chart');
      assert.equal(layout.connectors, layout.count, 'Leader lines identify even small slices');
      assert(layout.outsideRing, 'Callout leaders never run across another slice');
      assert(
        layout.text && layout.fits && layout.separated,
        `Full readable labels fit without overlap: ${lens}/${group}`,
      );
      assert(layout.order, 'Supporting notes follow the complete key');
      assert.equal(layout.described, 'pie-help pie-notes', 'Context and moved caveats remain associated');
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'Callouts never widen the page',
      );
      if (group === smallTraditionId)
        await content
          .locator('.pie-figure')
          .screenshot({ path: path.join(output, `us-pie-labels-${lens}-${group}-${size.width}.png`) });
    }
    for (const [group, id, name, part] of [
      [religionId, affiliationId, data.records[affiliationId].label, 'span'],
      [religionId, largeChildId, data.records[largeChildId].label, 'strong'],
      [religionId, smallChildId, data.records[smallChildId].label, 'span'],
      [familyId, numericLeafId, data.records[numericLeafId].label, 'strong'],
    ]) {
      await page.goto(`${base}/us-denominations/?view=families&group=${group}`);
      const callout = content.locator(`.pie-callout[data-group="${id}"]`);
      const slice = content.locator(`.pie-slice[data-group="${id}"]`);
      assert.equal(await callout.getAttribute('href'), await slice.getAttribute('href'));
      assert.equal(await callout.getAttribute('aria-label'), await slice.getAttribute('aria-label'));
      assert((await callout.boundingBox()).height >= 44, 'Callout is a touch target');
      if (size.width < 700) await callout.locator(part).tap();
      else await callout.locator(part).click();
      await heading(name);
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
    await page.goto(base + '/us-denominations/?view=attendance');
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
    if (size.width !== 320) {
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await openInfo(/Info.*religious service attendance/);
      await page.goto(
        base +
          `/us-denominations/?view=demographics&dimension=${qualifiedPopulation.dimension}&population=${qualifiedPopulation.id}`,
      );
      assert((await content.textContent()).includes(qualifiedPopulation.denominatorLabel));
      assert(await content.locator('.source-line a').first().isVisible());
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      for (const id of ['demographic-dimension', 'demographic-population'])
        assert((await page.locator('#' + id).boundingBox()).height >= 44);
      await page.screenshot({ path: path.join(output, `us-demographics-${size.width}.png`), fullPage: true });
      assert.deepEqual(errors, []);
      await context.close();
      console.log(`U.S. pie, attendance and demographic layout ${size.width}px: passed`);
      return;
    }
    await page.goto(base + `/us-denominations/?view=families&group=${familyId}`);
    await content.locator(`[data-record="${numericLeafId}"] summary`).click();
    assert(await content.locator('.pie-slice').count());
    assert.match(
      await content.locator(`.pie-slice[data-group="${numericLeafId}"]`).getAttribute('aria-label'),
      /of U.S. adults\. Open details$/,
    );
    assert.equal(
      await content.locator(`.pie-slice[data-group="${thresholdId}"]`).count(),
      0,
      'Threshold never becomes a slice',
    );
    assert(
      (await content.locator('#pie-help').textContent()).includes(`Full circle: ${data.records[familyId].label},`),
    );
    assert.match(await content.locator('#pie-help').textContent(), /of U\.S\. adults/);
    assert.match(await content.locator('#pie-notes').textContent(), /Hatched: not itemized by Pew\. Not an estimate/);
    assert.match(await content.locator('#pie-notes').textContent(), /No slice: .*<.*%/);
    await selectSlice(numericLeafId);
    await heading(data.records[numericLeafId].label);
    assert.match(await content.textContent(), /No finer breakdown is published/);
    assert.equal(await content.locator('.pie').count(), 0, 'Leaf draws no finer pie');
    assert(await content.locator('.source-line a').first().isVisible(), 'Leaf keeps a visible direct source link');
    assert.match(await content.locator('.source-line').textContent(), /©.*Pew Research Center/);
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
    assert(
      (await content.locator(`[data-record="${numericLeafId}"] .row-source`).getAttribute('open')) !== null,
      'Back restores source disclosure',
    );
    await page.locator('#list-toggle').click();
    assert(await content.locator('.pie').isHidden(), 'List hides the pie');
    await page.locator('#list-toggle').click();
    assert(await content.locator('.pie').isVisible(), 'Chart restores the pie');
    await content.locator(`[data-record="${thresholdId}"] .row-detail`).click();
    await heading(data.records[thresholdId].label);
    assert.match(await content.locator('.selected-estimate').textContent(), /<.*% of U.S. adults/);
    assert.equal(await content.locator('.bar, .pie').count(), 0, 'Threshold leaf never acquires a bar or slice');
    await page.goto(base + `/us-denominations/?view=families&group=${religionId}`);
    await selectSlice(affiliationId);
    await heading(data.records[affiliationId].label);
    assert(
      await content.locator('#group-heading').evaluate((el) => el === document.activeElement),
      'Slice drill-in focuses heading',
    );
    assert(
      (await content.locator('.pie-help').textContent()).includes(`Full circle: ${data.records[affiliationId].label},`),
    );
    await content.locator('.pie-center').scrollIntoViewIfNeeded();
    if (size.width < 700) await content.locator('.pie-center').tap();
    else await content.locator('.pie-center').click();
    await heading(data.records[religionId].label);
    assert.match(await content.locator('#pie-help').textContent(), /Circle: published child total,/);
    assert((await content.locator('#pie-help').textContent()).includes(`Selected ${data.records[religionId].label}:`));
    assert.match(await content.locator('#pie-notes').textContent(), /circle is scaled to their total/);
    await fits();
    await page.goto(base + '/us-denominations/');
    await heading(data.records[rootId].label);
    assert(await content.locator('.national-value').count());
    assert(await page.locator('#back').isDisabled());
    await open(religionId, data.records[religionId].label);
    await open(affiliationId, data.records[affiliationId].label);
    await open(familyId, data.records[familyId].label);
    assert.match(await content.locator('.selected-estimate').textContent(), /% of U.S. adults/);
    assert.equal(await content.locator(`[data-record="${thresholdId}"] .bar`).count(), 0);
    assert.equal(await content.locator(`[data-record="${numericLeafId}"] .row-target`).count(), 0);
    assert.match(await content.locator('.coverage').textContent(), /Selected published detail/);
    await content.locator(`[data-record="${thresholdId}"] summary`).click();
    assert(
      (await content.locator(`[data-record="${thresholdId}"] .row-source`).textContent()).includes(
        view.sourceFor(data, data.records[thresholdId]).locator,
      ),
    );
    assert(await content.locator(`[data-record="${thresholdId}"] a[href$=".pdf"]`).isVisible());
    const chartRows = await content.locator('.estimate-row').evaluateAll((rows) =>
      rows.map((row) => ({
        id: row.dataset.record,
        value: row.querySelector('.national-value').textContent,
        name: row.querySelector('.row-label').textContent,
        source: row.querySelector('.row-source').textContent,
      })),
    );
    await page.locator('#list-toggle').click();
    const listRows = await content.locator('.estimate-row').evaluateAll((rows) =>
      rows.map((row) => ({
        id: row.dataset.record,
        value: row.querySelector('.national-value').textContent,
        name: row.querySelector('.row-label').textContent,
        source: row.querySelector('.row-source').textContent,
      })),
    );
    assert.deepEqual(listRows, chartRows);
    assert.equal(await content.locator('.bar:visible').count(), 0);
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
    await page.locator('#affiliation-view').selectOption('attendance');
    await heading('Religious service attendance');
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
    await openInfo(/Info.*religious service attendance/);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const attendanceRows = () =>
      content.locator('tbody tr').evaluateAll((rows) =>
        rows.map((row) => ({
          id: row.dataset.attendance,
          text: row.textContent,
        })),
      );
    const attendanceChart = await attendanceRows();
    for (const record of data.attendance.records) {
      const row = content.locator(`[data-attendance="${record.id}"]`);
      const percent = parseFloat(await row.locator('td strong').textContent());
      const ratio = await row
        .locator('.bar-track')
        .evaluate((track) => track.firstElementChild.getBoundingClientRect().width / (track.clientWidth - 1));
      assert(Math.abs(ratio - percent / 100) < 0.01, 'Bar uses a fixed 100% scale');
    }
    await content.locator(`[data-attendance="${scopedAttendance.id}"] summary`).click();
    assert(await content.locator(`[data-attendance="${scopedAttendance.id}"] a`).isVisible());
    assert(
      (await content.locator(`[data-attendance="${scopedAttendance.id}"] .row-source`).textContent()).includes(
        view.sourceFor(data, scopedAttendance).row,
      ),
    );
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: path.join(output, `us-attendance-${size.width}.png`), fullPage: true });
    await page.locator('#list-toggle').click();
    assert.deepEqual(await attendanceRows(), attendanceChart);
    assert(await content.locator('.info-detail[open] .info-body').isVisible(), 'List preserves attendance Info');
    assert.equal(await content.locator('.bar:visible').count(), 0);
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
      const populations = data.demographics.populations
        .filter((row) => row.dimension === dimension)
        .map((row) => row.id);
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
          assert((await page.locator('#' + id).boundingBox()).height >= 44);
        }
      }
    }
    await page.locator('#demographic-dimension').selectOption(qualifiedPopulation.dimension);
    await page.locator('#demographic-population').selectOption(qualifiedPopulation.id);
    await heading(`Affiliations within ${qualifiedPopulation.label}`);
    assert(await content.locator('#group-heading').evaluate((el) => el === document.activeElement));
    assert((await content.textContent()).includes(qualifiedPopulation.denominatorLabel));
    const demographicRows = () => content.locator('tbody tr').evaluateAll((rows) => rows.map((row) => row.textContent));
    const demographicChart = await demographicRows();
    const barRatio = await content
      .locator(`[data-demographic="${demographicRecord.id}"] .bar-track`)
      .evaluate((track) => track.firstElementChild.getBoundingClientRect().width / (track.clientWidth - 1));
    const percent = parseFloat(
      await content.locator(`[data-demographic="${demographicRecord.id}"] td strong`).textContent(),
    );
    assert(Math.abs(barRatio - percent / 100) < 0.01);
    await page.locator('#list-toggle').click();
    assert.deepEqual(await demographicRows(), demographicChart);
    assert.equal(await content.locator('.bar:visible').count(), 0);
    await content.locator(`[data-demographic="${demographicRecord.id}"] summary`).click();
    assert(await content.locator(`[data-demographic="${demographicRecord.id}"] a`).isVisible());
    assert(
      (await content.locator(`[data-demographic="${demographicRecord.id}"] .row-source`).textContent()).includes(
        demographicSource.column,
      ),
    );
    await openInfo(labelPattern(qualifiedPopulation.label));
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
    await page.getByRole('button', { name: 'Site menu', exact: true }).click();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.locator('input[value="ink"]').check();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'ink');
    await page.screenshot({ path: path.join(output, `us-affiliation-ink-${size.width}.png`), fullPage: true });
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`U.S. shared interaction flow, touch gestures, history, lists and sources ${size.width}px: passed`);
  };

  const checkAccessibilityAndMotion = async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 960 }, reducedMotion: 'reduce' });
    await page.goto(base + '/us-denominations/');
    const content = page.locator('#interactive-view');
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('.skip-link').evaluate((el) => el === document.activeElement), true);
    await page.keyboard.press('Enter');
    async function tabTo(selector) {
      for (let i = 0; i < 80; i++) {
        if (await page.locator(selector).evaluate((el) => el === document.activeElement)) return;
        await page.keyboard.press('Tab');
      }
      throw new Error('Keyboard could not reach ' + selector);
    }
    for (const id of [religionId, affiliationId, familyId]) {
      await tabTo(`#interactive-view .row-target[data-group="${id}"]`);
      assert(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle !== 'none'));
      await page.keyboard.press('Enter');
      assert(await content.locator('#group-heading').evaluate((el) => el === document.activeElement));
    }
    await page.keyboard.press('Shift+Tab');
    assert((await page.evaluate(() => document.activeElement.textContent)).includes(data.records[affiliationId].label));
    await page.keyboard.press('Enter');
    assert(
      await content.locator(`.row-target[data-group="${familyId}"]`).evaluate((el) => el === document.activeElement),
    );
    await page.goto(base + '/us-denominations/');
    await tabTo(`#interactive-view .pie-slice[data-group="${religionId}"]`);
    assert.equal(await content.locator('.pie-slice[tabindex="0"]').count(), 1, 'Pie is a single tab stop');
    assert(
      await page.evaluate(() => getComputedStyle(document.activeElement.querySelector('path')).strokeWidth === '4px'),
      'Focused slice is outlined',
    );
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.group), rootSiblingId);
    assert(
      await content.locator(`[data-record="${rootSiblingId}"]`).evaluate((el) => el.classList.contains('is-active')),
      'Focused slice highlights its row',
    );
    await page.keyboard.press('End');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.group), lastRootSliceId);
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    assert.equal(await content.locator('#group-heading').textContent(), data.records[rootSiblingId].label);
    assert(await content.locator('#group-heading').evaluate((el) => el === document.activeElement));
    await tabTo('#interactive-view .pie-center');
    await page.keyboard.press('Enter');
    assert.equal(await content.locator('#group-heading').textContent(), data.records[rootId].label);
    await page.goto(base + `/us-denominations/?view=families&group=${religionId}`);
    await tabTo(`#interactive-view .pie-callout[data-group="${affiliationId}"]`);
    assert(
      await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle !== 'none'),
      'Callout focus is visible',
    );
    assert(
      await content
        .locator(`.pie-slice[data-group="${affiliationId}"]`)
        .evaluate((el) => el.classList.contains('is-active')),
      'Callout focus highlights its slice',
    );
    await page.keyboard.press('Enter');
    assert.equal(
      await content.locator('#group-heading').textContent(),
      data.records[affiliationId].label,
      'Enter selects callout',
    );
    assert(await content.locator('#group-heading').evaluate((el) => el === document.activeElement));
    await page.goto(base + `/us-denominations/?view=families&group=${religionId}`);
    await tabTo(`#interactive-view .pie-slice[data-group="${affiliationId}"]`);
    await page.keyboard.press(' ');
    assert.equal(
      await content.locator('#group-heading').textContent(),
      data.records[affiliationId].label,
      'Space selects a slice',
    );
    await page.goto(base + `/us-denominations/?view=families&group=${familyId}`);
    await tabTo('#affiliation-view');
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    assert.equal(await content.locator('#group-heading').textContent(), 'Religious service attendance');
    assert(await content.locator('#group-heading').evaluate((el) => el === document.activeElement));
    await tabTo(`#interactive-view [data-attendance="${rootAttendance.id}"] summary`);
    assert(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle !== 'none'));
    await page.keyboard.press('Enter');
    await tabTo(`#interactive-view [data-attendance="${rootAttendance.id}"] a`);
    assert(await page.evaluate(() => document.activeElement.href.includes('pewresearch.org')));
    await page.goto(
      base + `/us-denominations/?view=demographics&dimension=${firstDimension.id}&population=${firstPopulation.id}`,
    );
    await tabTo('#demographic-dimension');
    assert(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle !== 'none'));
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    assert.equal(
      await content.locator('#group-heading').textContent(),
      `Affiliations within ${lastFirstPopulation.label}`,
    );
    await tabTo('#demographic-population');
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    assert.equal(await content.locator('#group-heading').textContent(), `Affiliations within ${lastPopulation.label}`);
    await tabTo(`#interactive-view [data-demographic="${religionId}"] summary`);
    await page.keyboard.press('Enter');
    await tabTo(`#interactive-view [data-demographic="${religionId}"] a`);
    assert(await page.evaluate(() => document.activeElement.href.includes('pewresearch.org')));
    // A 1280px desktop browser at 200% page zoom has a 640px CSS layout viewport.
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setDeviceMetricsOverride', {
      width: 640,
      height: 480,
      deviceScaleFactor: 2,
      mobile: false,
    });
    assert.equal(await page.evaluate(() => innerWidth), 640);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: path.join(output, 'us-affiliation-200-percent-layout.png'), fullPage: true });
    await page.close();

    const noJS = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 568 } });
    const staticPage = await noJS.newPage();
    await staticPage.goto(base + '/us-denominations/');
    assert(await staticPage.locator('#static-view').isVisible());
    assert(!(await staticPage.locator('#route-controls').isVisible()));
    assert(!(await staticPage.locator('#interactive-view').isVisible()));
    for (const label of [
      data.records[religionId].label,
      data.records[affiliationId].label,
      data.records[familyId].label,
    ]) {
      const summary = staticPage
        .locator('#static-view > section')
        .first()
        .getByText(`Explore ${label} — published children`, { exact: true });
      await summary.click();
    }
    const staticFamily = staticPage.locator(`#static-families-${familyId}`);
    assert(await staticFamily.isVisible());
    assert.match(
      await staticFamily.locator(`[data-record="${thresholdId}"] .national-value`).textContent(),
      /<.*% of U.S. adults/,
    );
    const thresholdSource = staticFamily.locator(`[data-record="${thresholdId}"] .row-source a`);
    await thresholdSource.focus();
    await staticPage.keyboard.press('Enter');
    const sourceLocator = staticPage.locator(new URL(staticPage.url()).hash);
    assert(await sourceLocator.isVisible(), 'Keyboard follows a static row to its shared locator without JS');
    assert((await sourceLocator.textContent()).includes(view.sourceFor(data, data.records[thresholdId]).column));
    assert(await sourceLocator.locator('a[href$=".pdf"]').isVisible());
    await staticPage.goto(
      base + `/us-denominations/?view=traditions&group=${intersectionId}#static-traditions-${intersectionId}`,
    );
    assert(
      await staticPage.locator(`#static-traditions-${intersectionId}`).isVisible(),
      'No-JS fragment opens nested ancestors',
    );
    assert(await staticPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await staticPage.screenshot({ path: path.join(output, 'us-affiliation-no-js-320.png'), fullPage: true });
    await staticPage.goto(base + '/us-denominations/?view=attendance#static-attendance');
    const attendance = staticPage.locator('#static-attendance');
    assert(await attendance.isVisible());
    assert.equal(await attendance.locator('tbody tr').count(), data.attendance.records.length);
    assert(await attendance.locator(`[data-attendance="${rootAttendance.id}"] a`).isVisible());
    assert.match(await attendance.textContent(), /Adults in each religious group/);
    assert.match(await attendance.textContent(), /ATTENDPERRLS/);
    assert(await staticPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await staticPage.screenshot({ path: path.join(output, 'us-attendance-no-js-320.png'), fullPage: true });
    await staticPage.goto(
      base +
        `/us-denominations/?view=demographics&dimension=${qualifiedPopulation.dimension}&population=${qualifiedPopulation.id}#static-demographics-${qualifiedPopulation.id}`,
    );
    const demographic = staticPage.locator(`#static-demographics-${qualifiedPopulation.id}`);
    assert(await demographic.isVisible());
    if (!(await demographic.evaluate((el) => el.open))) await demographic.locator(':scope > summary').click();
    assert.equal(
      await demographic.locator('tbody tr').count(),
      data.demographics.populations.find((row) => row.id === qualifiedPopulation.id).records.length,
    );
    assert((await demographic.textContent()).includes(qualifiedPopulation.denominatorLabel));
    assert(await demographic.locator(`[data-demographic="${religionId}"] a`).isVisible());
    await demographic.locator('a[href="#static-demographic-notes"]').click();
    assert.match(await staticPage.locator('#static-demographic-notes').textContent(), /No intersectional combinations/);
    assert(await staticPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await staticPage.screenshot({ path: path.join(output, 'us-demographics-no-js-320.png'), fullPage: true });
    await noJS.close();
    for (const size of [
      { width: 1280, height: 960 },
      { width: 390, height: 844 },
    ]) {
      const motion = await browser.newPage({
        viewport: size,
        isMobile: size.width < 700,
        hasTouch: size.width < 700,
        reducedMotion: 'no-preference',
      });
      const motionErrors = [];
      motion.on('pageerror', (error) => motionErrors.push(error.message));
      // Keep protocol latency from completing animations between rapid inputs or state assertions.
      await motion.clock.install({ time: new Date(0) });
      await motion.clock.pauseAt(new Date(1000));
      await motion.goto(base + '/us-denominations/');
      await motion.locator(`.pie-slice[data-group="${religionId}"]`).focus();
      await motion.keyboard.press('Enter');
      assert(
        await motion.locator('.pie').evaluate((el) => el.classList.contains('pie-zooming')),
        'Selected slice zooms before navigation',
      );
      assert.equal(new URL(motion.url()).searchParams.get('group'), rootId, 'Zoom finishes before drilling in');
      await motion.clock.runFor(400);
      await motion.locator('#group-heading', { hasText: data.records[religionId].label }).waitFor();
      assert(
        await motion.locator('.pie').evaluate((el) => el.classList.contains('pie-enter-in')),
        'Child pie zooms in',
      );
      await motion.locator('.pie-center').click();
      await motion.locator('#group-heading', { hasText: data.records[rootId].label }).waitFor();
      assert(
        await motion.locator('.pie').evaluate((el) => el.classList.contains('pie-enter-out')),
        'Parent pie zooms out',
      );
      if (size.width === 1280) {
        await motion.clock.runFor(1100);
        assert.equal(
          await motion
            .locator('.pie-busy, .pie-zooming, .pie-sweeping, .pie-collapsing, .pie-chosen, .pie-underlay')
            .count(),
          0,
        );
        assert(await motion.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.deepEqual(motionErrors, []);
        await motion.close();
        console.log('Desktop motion layout and settled-state smoke: passed');
        continue;
      }
      const press = async (group) => {
        await motion.locator(`.pie-slice[data-group="${group}"]`).focus();
        await motion.keyboard.press('Enter');
      };
      // After any interrupted motion, the pie must rest at its true geometry with no transient state left behind.
      const assertSettled = async (group, label) => {
        await motion.clock.runFor(1100);
        await motion.locator('#group-heading', { hasText: label }).waitFor();
        assert.equal(new URL(motion.url()).searchParams.get('group'), group, `Rapid input ends at ${label}`);
        assert.equal(
          await motion
            .locator('.pie-busy, .pie-zooming, .pie-sweeping, .pie-collapsing, .pie-chosen, .pie-underlay')
            .count(),
          0,
          `No transient pie state remains at ${label}`,
        );
        assert.deepEqual(
          await motion.evaluate(() => {
            const view = window.USAffiliationView,
              data = window.US_AFFILIATION_DATA;
            const fresh = document.createElement('div');
            fresh.innerHTML = view.renderView(data, view.readURL(data, location.search).state);
            const expected = new Map(
              [...fresh.querySelectorAll('.pie-slice')].map((el) => [
                el.dataset.group,
                el.querySelector('path').getAttribute('d'),
              ]),
            );
            return [...document.querySelectorAll('#interactive-view .pie-slice')]
              .filter((el) => el.querySelector('path').getAttribute('d') !== expected.get(el.dataset.group))
              .map((el) => el.dataset.group);
          }),
          [],
          `Slices rest at their published geometry at ${label}`,
        );
      };
      await press(religionId);
      await press(otherRootId);
      await assertSettled(religionId, data.records[religionId].label);
      await motion.goto(base + '/us-denominations/');
      await press(religionId);
      await motion.clock.runFor(400);
      await motion.waitForFunction(
        (label) =>
          document.querySelector('#group-heading')?.textContent === label &&
          document.querySelector('.pie.pie-sweeping'),
        data.records[religionId].label,
        { polling: 'raf' },
      );
      await press(affiliationId);
      await assertSettled(affiliationId, data.records[affiliationId].label);
      await press(familyId);
      await motion.locator('#back').click();
      await assertSettled(religionId, data.records[religionId].label);
      await motion.locator('#back').click();
      await motion.waitForFunction(
        (label) =>
          document.querySelector('#group-heading')?.textContent === label && document.querySelector('.pie .pie-chosen'),
        data.records[rootId].label,
        { polling: 'raf' },
      );
      await press(religionId);
      await assertSettled(religionId, data.records[religionId].label);
      await motion.locator('#reset').click();
      await assertSettled(rootId, data.records[rootId].label);
      assert.deepEqual(motionErrors, []);
      await motion.close();
      console.log(`Pie transitions, rapid input and interruption with motion allowed ${size.width}px: passed`);
    }
    console.log(
      'Keyboard-only drill/restore, 200% equivalent CSS layout, and no-JS nested sources: passed. Real screen-reader testing is not performed.',
    );
  };
  await Promise.all([
    ...[
      { width: 320, height: 568 },
      { width: 667, height: 375 },
      { width: 1440, height: 1000 },
    ].map(checkViewport),
    checkAccessibilityAndMotion(),
  ]);
  const manifest = {
    records: Object.keys(data.records),
    attendance: data.attendance.records.map((row) => row.id),
    populations: data.demographics.populations.map((row) => row.id),
    selected: [
      rootId,
      religionId,
      affiliationId,
      familyId,
      numericLeafId,
      thresholdId,
      alternateFamilyId,
      alternateLeafId,
      traditionId,
      intersectionId,
      smallTraditionId,
      largeChildId,
      smallChildId,
    ],
    viewports: ['320x568', '667x375', '1440x1000', '1280x960', '390x844', '640x480'],
  };
  console.log(
    JSON.stringify({
      suite: 'us-denominations',
      browser: browser.version(),
      records: manifest.records.length,
      attendance: manifest.attendance.length,
      populations: manifest.populations.length,
      manifestSha256: createHash('sha256').update(JSON.stringify(manifest)).digest('hex'),
      seconds: (performance.now() - started) / 1000,
    }),
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
