const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const browserTest = require('../scripts/browser-test.cjs');
const { graphitiAsset } = browserTest;
const { resizeGraph, openCatalogue, timelineNode, settleLayout } = require('../scripts/browser-state.cjs');
const { createHash } = require('node:crypto');
const { countryHistories } = require('../../site.config.json');
const repo = path.resolve(__dirname, '../..');
const root = path.resolve(repo, process.env.CHURCHTREE_TEST_ROOT || 'dist');
const output = path.join(repo, '.tmp/browser-check');
fs.mkdirSync(output, { recursive: true });
const flowCountry = countryHistories.find((country) => !country.readingChapters) || countryHistories[0];

async function resizeTimeline(page, viewport) {
  const plot = page.locator('#graph .gt-viewport');
  await resizeGraph(page, viewport);
  assert(await plot.isVisible());
  assert(
    await plot.evaluate((el) => el.getBoundingClientRect().right <= innerWidth),
    'Resized Graphiti plot fits the viewport',
  );
}

// Graphiti repaints the label layer a frame or more after an orientation change, once its
// ResizeObserver re-measures the viewport. Wait until labels stop being replaced so checks
// read settled, attached labels rather than nodes detached mid-repaint.
async function settleLabels(page) {
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const graph = document.getElementById('graph');
        const holdsLabels = (node) =>
          node.nodeType === 1 && (node.matches('.gt-labels, .gt-label') || node.querySelector('.gt-labels, .gt-label'));
        const touchesLabels = (record) =>
          record.target.closest?.('.gt-labels') || [...record.addedNodes, ...record.removedNodes].some(holdsLabels);
        let frames = 0,
          since = performance.now();
        const observer = new MutationObserver((records) => {
          if (!records.some(touchesLabels)) return;
          frames = 0;
          since = performance.now();
        });
        observer.observe(graph, { childList: true, subtree: true });
        const deadline = performance.now() + 10000;
        const tick = () => {
          const settled = ++frames >= 3 && performance.now() - since >= 200;
          if (!settled && performance.now() <= deadline) return requestAnimationFrame(tick);
          observer.disconnect();
          if (settled) resolve();
          else reject(new Error('Timeline labels kept repainting'));
        };
        requestAnimationFrame(tick);
      }),
  );
}

function readingFixtures(country, data) {
  const chapters = require(path.join(repo, country.source, 'reading.cjs'));
  const evidence = require(path.join(repo, country.source, 'observations.cjs'));
  const spread = evidence.observations.filter((row) => row.uncertainty.type === 'source-spread');
  const chapter = chapters.find(
    (chapter, index) =>
      index < chapters.length - 1 &&
      data.lanes.some(
        (lane) => !chapter.events.some((id) => data.events.find((event) => event.id === id).lane_id === lane.id),
      ),
  );
  assert(chapter && spread.length >= 2, 'Reading fixtures cover empty lanes and distinct source-spread estimates');
  return { chapters, chapter, next: chapters[chapters.indexOf(chapter) + 1], spread };
}

async function checkVisibleCitation(page, details) {
  const marker = details.locator('article .citation-marker').first();
  const id = await marker.evaluate((link) => link.hash.slice(1));
  const before = await page.evaluate(() => [location.href, history.length]);
  await marker.click();
  assert.deepEqual(await page.evaluate(() => [location.href, history.length]), before, 'Citation keeps the URL');
  assert.equal(await page.locator('#load-status').innerText(), '');
  const result = await page.evaluate(
    ({ id, host }) => {
      const matches = document.querySelectorAll(`[id="${CSS.escape(id)}"]`),
        target = matches[0],
        disclosure = target?.closest('details');
      return {
        count: matches.length,
        inVisibleDetail: !!target && document.querySelector(host).contains(target),
        open: !!disclosure?.open,
        focused: document.activeElement === target,
        visible: !!target && target.getBoundingClientRect().height > 0,
      };
    },
    { id, host: await details.evaluate((element) => '#' + element.id) },
  );
  assert.deepEqual(
    result,
    { count: 1, inVisibleDetail: true, open: true, focused: true, visible: true },
    `Citation ${id} opens in the visible detail`,
  );
}

// A linked Text record keeps the toolbar in view when both fit; later records start at the record.
async function checkTextLanding(page, url) {
  const landing = (id) =>
    page.evaluate((id) => {
      const toolbar = document.querySelector('.page-toolbar').getBoundingClientRect(),
        article = document.getElementById(id).getBoundingClientRect(),
        toolbarVisible = toolbar.top >= 0;
      return {
        toolbarVisible,
        // Later records can be taller than the space left below the toolbar.
        fits: !toolbarVisible || article.bottom <= innerHeight,
        articleTop: article.top >= 0 && article.top < innerHeight / 2,
        focused: document.activeElement.id === id,
      };
    }, id);
  const expected = (toolbarVisible) => ({ toolbarVisible, fits: true, articleTop: true, focused: true });
  await page.goto(`${url}?view=text`);
  const ids = await page.$$eval('#record-list > article', (articles) => articles.map((article) => article.id));
  const [first, later] = [ids[0], ids[Math.floor(ids.length / 2)]];
  for (const [id, toolbarVisible] of [
    [first, true],
    [later, false],
  ]) {
    await page.goto(`${url}?view=text#${id}`, { waitUntil: 'load' });
    assert.deepEqual(await landing(id), expected(toolbarVisible), `Direct Text link to ${id}`);
    await page.reload({ waitUntil: 'load' });
    assert.deepEqual(await landing(id), expected(toolbarVisible), `Reloaded Text link to ${id}`);
  }
  await page.goto(`${url}?view=timeline#${first}`, { waitUntil: 'load' });
  await page.locator('#graph .graphiti-timeline').waitFor();
  const phone = page.viewportSize().width < 1100;
  const dialog = page.locator('#record-dialog');
  await page.locator(phone ? '#read-record-in-text' : '#text-view').click();
  assert.deepEqual(await landing(first), expected(true), 'Timeline to Text switch');
  await page.goBack();
  await page.locator('#graph .graphiti-timeline').waitFor();
  if (phone) await dialog.waitFor({ state: 'visible' });
  await page.goForward();
  await page.locator(`#record-list > #${first}`).waitFor({ state: 'visible' });
  assert.deepEqual(await landing(first), expected(true), 'Forward to Text');
  if (phone) {
    await page.goBack();
    await dialog.waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    assert.equal(new URL(page.url()).hash, '', 'Dismissing the Timeline sheet clears the selected record');
    await page.locator('#text-view').click();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'record-list', 'Text opens without a selection');
  }
}

async function checkReading(page, url, data, viewport, fixtures) {
  const { chapters, chapter, next, spread } = fixtures;
  const first = chapters[0],
    feature = data.events.find((event) => event.id === first.feature);
  await page.goto(`${url}?lane=${feature.lane_id}`);
  await page.locator('#graph .graphiti-timeline').waitFor();
  const deepLink = new URL(page.url());
  assert.equal(deepLink.pathname, new URL(url).pathname);
  assert.equal(deepLink.searchParams.get('lane'), feature.lane_id);
  assert(!(await page.locator('#reading-panel').isVisible()));
  assert.equal(await page.locator('#lane').inputValue(), feature.lane_id);
  await page.goto(`${url}?view=era&era=${first.id}#${feature.id}`);
  await page.locator('#reading-selection article').waitFor();
  await page.locator('#timeline-view').click();
  if (viewport.width < 1100) await page.locator('#record-dialog').waitFor({ state: 'visible' });
  await checkVisibleCitation(page, page.locator(viewport.width < 1100 ? '#record-dialog' : '#selection'));
  await page.goBack();
  await page.locator('#reading-panel').waitFor({ state: 'visible' });
  await page.waitForFunction(
    () =>
      !document.getElementById('record-dialog').open &&
      document.getElementById('reading-panel').contains(document.activeElement),
  );
  assert(await page.locator('#reading-selection article').isVisible());
  await page.goto(`${url}?view=text#${feature.id}`);
  await page.locator(`#record-list > #${feature.id}`).waitFor();
  await page.locator('#timeline-view').click();
  await page.locator('#record-dialog').waitFor({ state: 'visible' });
  await page.goBack();
  await page.waitForFunction(() => !document.getElementById('record-dialog').open);
  assert(await page.locator(`#record-list > #${feature.id}`).isVisible());
  const alternateFor = (chapter) => {
    const featured = data.events.find((event) => event.id === chapter.feature);
    return data.events.find((event) => chapter.events.includes(event.id) && event.lane_id !== featured.lane_id);
  };
  const mixed = chapters.find(alternateFor);
  assert(mixed, 'At least one Era includes an episode in a different lane than its featured episode');
  const alternate = alternateFor(mixed);
  await page.goto(`${url}?view=era&era=${mixed.id}`);
  await page.locator('#reading-panel').waitFor({ state: 'visible' });
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.locator('#lane').selectOption(alternate.lane_id);
  await page.locator('#filters-panel button', { hasText: 'Apply' }).click();
  assert.equal(new URL(page.url()).hash, '');
  const selectedEpisode = page.locator('#episodes button[aria-pressed="true"]');
  assert.equal(await selectedEpisode.count(), 1);
  assert.equal(
    await page.locator('#reading-selection h3').innerText(),
    await selectedEpisode.locator('strong').innerText(),
  );
  await page.goto(`${url}?view=era`);
  for (const chapter of chapters) {
    await page.locator(`[data-chapter="${chapter.id}"]`).click();
    assert.equal(await page.locator('#chapter-title').innerText(), chapter.title);
    assert.equal(await page.locator('#episodes button').count(), chapter.events.length);
    for (const id of chapter.events) {
      const button = page.locator(`[data-event="${id}"]`);
      await button.focus();
      await page.keyboard.press('Enter');
      await page.waitForURL((url) => url.hash === '#' + id, { timeout: 5000 });
      assert(await page.locator('#reading-selection article .citation-marker').count());
      assert(await page.locator('#reading-selection .critical-note').isVisible());
      assert(
        await page
          .locator('#reading-selection article')
          .innerText()
          .then((text) => text.includes(data.events.find((e) => e.id === id).summary)),
      );
      assert(!(await page.locator('#record-dialog').isVisible()));
      await page.locator('#reading-selection .record-evidence > summary').click();
      assert(await page.locator('#reading-selection .sources li').first().isVisible());
      await page.locator('#back-to-episodes').click();
      assert.equal(await page.evaluate(() => document.activeElement.dataset.event), id);
    }
  }
  const selected = data.events.find((event) => event.id === chapter.feature);
  await page.goto(`${url}?view=era&era=${chapter.id}&lane=${selected.lane_id}#${selected.id}`);
  await page.locator('#reading-selection article').waitFor();
  assert.equal(await page.locator('#chapter-title').innerText(), chapter.title);
  assert.equal(await page.locator('#lane').inputValue(), selected.lane_id);
  await page.reload();
  await page.locator('#reading-selection article').waitFor();
  assert((await page.locator('#reading-selection').innerText()).includes(selected.title));
  await page.locator('#next-chapter').click();
  assert.equal(new URL(page.url()).searchParams.get('era'), next.id);
  await page.goBack();
  assert.equal(await page.locator('#chapter-title').innerText(), chapter.title);
  const emptyLane = data.lanes.find(
    (lane) => !chapter.events.some((id) => data.events.find((event) => event.id === id).lane_id === lane.id),
  );
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.locator('#lane').selectOption(emptyLane.id);
  await page.locator('#filters-panel button', { hasText: 'Apply' }).click();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#episodes button').count(), 0);
  assert(await page.locator('#episode-empty').isVisible());
  assert((await page.locator('#size-evidence').innerText()).includes(chapter.gap));
  await page.goto(`${url}?view=era&era=${spread[0].chapter}`);
  for (const observation of spread) {
    const detail = page.locator(`#size-${observation.id}`);
    await detail.waitFor({ state: 'visible' });
    await detail.locator('summary').click();
    assert((await detail.innerText()).includes(observation.uncertainty.note));
    assert((await detail.innerText()).includes(observation.attribution));
    assert(await detail.locator('a').first().isVisible());
  }
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(output, `china-era-${viewport.width}.png`) });
  await page.goto(url);
}

async function checkTimelineLayout(page, viewport, country) {
  const views = page.getByRole('group', { name: 'History view', exact: true });
  assert.equal(await views.getByRole('button').count(), 3);
  for (const name of ['Era navigator', 'Timeline', 'Text'])
    assert.equal(await views.getByRole('button', { name, exact: true }).count(), 1);
  const plot = page.locator('#graph .gt-viewport');
  const geometry = await plot.evaluate((element) => {
    const toolbar = document.querySelector('.page-toolbar');
    const header = document.querySelector('.gt-calendar > .gt-header');
    const box = element.getBoundingClientRect();
    const controls = [...header.querySelectorAll('button')].filter((button) => button.checkVisibility());
    const range = header.querySelector('.gt-range');
    return {
      plotTop: box.top,
      unused: innerHeight - box.bottom,
      scroll: document.scrollingElement.scrollHeight - innerHeight,
      toolbarHeight: toolbar.getBoundingClientRect().height,
      toolbarFits: toolbar.scrollWidth <= toolbar.clientWidth + 1,
      headerFits: header.scrollWidth <= header.clientWidth + 1,
      rangeFits: range.scrollWidth <= range.clientWidth + 1,
      buttons: controls.map((button) => button.getAttribute('aria-label') || button.textContent.trim()),
      rows: [...new Set(controls.map((button) => button.getBoundingClientRect().top))].length,
      flowing: element.closest('.graphiti-timeline').hasAttribute('data-flow'),
    };
  });
  const label = `${country.id} ${viewport.width}x${viewport.height}: ${JSON.stringify(geometry)}`;
  assert(geometry.flowing, `Graphiti allocates spare rows: ${label}`);
  assert(geometry.unused <= 8 && geometry.scroll <= 1, `No space or page scroll below plot: ${label}`);
  assert(
    geometry.toolbarHeight <= 48 &&
      geometry.toolbarFits &&
      geometry.rows === 1 &&
      geometry.headerFits &&
      geometry.rangeFits,
    `Compact controls and one readable range: ${label}`,
  );
  assert(
    geometry.plotTop <= (viewport.width >= 1100 ? Math.ceil(viewport.height * 0.15) : 140),
    `Chrome leaves space for data: ${label}`,
  );
  for (const name of ['Pan earlier', 'Pan later', 'Zoom in', 'Zoom out'])
    assert(geometry.buttons.includes(name), `Graphiti toolbar contains ${name}: ${label}`);
  assert.equal(await page.locator('#graph .gt-range:visible').count(), 1);
  const info = page.getByRole('button', { name: 'Info', exact: true });
  const scope = page.getByRole('heading', { name: 'Scope, gaps and evidence' });
  await info.press('Enter');
  assert(await scope.evaluate((heading) => document.activeElement === heading));
  assert.match(await page.locator('#scope-info').innerText(), /Gaps are not extinction dates/);
  assert.equal((await plot.boundingBox()).y, geometry.plotTop);
  await page.keyboard.press('Escape');
  assert(await info.evaluate((button) => document.activeElement === button));
  assert(!(await scope.isVisible()));
  await openCatalogue(page);
  assert.equal((await plot.boundingBox()).y, geometry.plotTop);
  assert.equal((await plot.boundingBox()).height, viewport.height - geometry.unused - geometry.plotTop);
  await page.getByRole('button', { name: 'Close key and lists' }).click();
}

browserTest(root, async ({ browser, base }) => {
  const started = performance.now();
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  await Promise.all(
    countryHistories.map(async (country) => {
      const data = require(path.join(repo, country.source, 'data.cjs'));
      const reading = country.readingChapters ? readingFixtures(country, data) : null;
      const record = data.events.find((event) => event.date.kind !== 'unknown');
      const lane = record.lane_id;
      const from = '100';
      const to = '2100';
      const url = base + '/' + country.path;
      for (const viewport of [
        { width: 1440, height: 900 },
        { width: 390, height: 844 },
        { width: 320, height: 568 },
        { width: 844, height: 390 },
      ]) {
        const fullFlow = country.id === flowCountry.id && viewport.width === 390;
        const page = await context.newPage(),
          errors = [];
        await page.setViewportSize(viewport);
        page.on('pageerror', (error) => errors.push(error.message));
        if (viewport.width === 390) {
          await page.goto(base + '/');
          await settleLayout(page);
          await page.locator('.toy[data-id="global-church"] .toy-trigger').focus();
          await page.locator('.toy[data-id="global-church"] .toy-action').focus();
          await page.keyboard.press('Enter');
          await page.waitForURL('**/global-church/');
          // Observe the card navigation before starting a separate deep-link navigation.
          await Promise.all([
            page.waitForURL(url, { waitUntil: 'load' }),
            page.locator(`.tool-card[data-id="${country.id}"]`).press('Enter'),
          ]);
        } else await page.goto(url);
        if (country.readingChapters) {
          if (viewport.width === 390) {
            await checkReading(page, url, data, viewport, reading);
            await page.goto(`${url}?view=timeline`);
            await openCatalogue(page);
            await timelineNode(page, 'montecorvino-report').press('Enter');
            await page.locator('#record-dialog').waitFor({ state: 'visible' });
            assert.equal(new URL(page.url()).searchParams.get('era'), 'medieval');
            await page.goBack();
            await page.locator('#record-dialog').waitFor({ state: 'hidden' });
            assert.equal(new URL(page.url()).searchParams.has('era'), false);
            await page.waitForFunction(() => document.activeElement.matches('#graph .gt-viewport'), null, {
              timeout: 5000,
            });
          } else {
            await page.goto(`${url}?view=era&era=${reading.spread[0].chapter}`);
            await page.locator('#reading-panel').waitFor({ state: 'visible' });
            await page.locator('#episodes button').first().click();
            await page.locator('#reading-selection article').waitFor();
            await page.locator('#reading-selection .record-evidence > summary').click();
            assert(await page.locator('#reading-selection .sources li').first().isVisible());
            await page.locator(`#size-${reading.spread[0].id} summary`).click();
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            await page.screenshot({ path: path.join(output, `china-era-${viewport.width}.png`) });
            await page.locator('#timeline-view').click();
            if (viewport.width < 1100) {
              await page.locator('#record-dialog').waitFor({ state: 'visible' });
              await checkVisibleCitation(page, page.locator('#record-dialog'));
              await page.keyboard.press('Escape');
            } else {
              assert(await page.locator('#selection article').isVisible());
              await checkVisibleCitation(page, page.locator('#selection'));
            }
            await page.goto(url);
          }
        }
        await page.locator('#graph .graphiti-timeline').waitFor();
        await checkTimelineLayout(page, viewport, country);
        if (!reading && viewport.width === 390) {
          await page.locator('#era-view').click();
          await page.locator('#reading-panel').waitFor();
          await page.locator('#reading-selection article .citation-marker').first().waitFor();
          const firstEra = await page.locator('#chapter-title').innerText();
          await page.locator('#next-chapter').click();
          assert.notEqual(await page.locator('#chapter-title').innerText(), firstEra);
          await page.goto(`${url}?view=timeline`);
          await page.locator('#graph .graphiti-timeline').waitFor();
        }
        assert.equal(new URL(page.url()).pathname, new URL(url).pathname);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert(
          await page.locator('#graph').evaluate((element) => {
            const box = element.getBoundingClientRect();
            return Math.min(box.bottom, innerHeight) - Math.max(box.top, 0) >= Math.min(180, innerHeight * 0.4);
          }),
          `Useful graph area is visible initially: ${country.id} ${viewport.width}x${viewport.height} ${JSON.stringify(await page.locator('#graph').boundingBox())}`,
        );
        assert(
          await page.locator('#graph .gt-labels .gt-lane-title').evaluateAll((labels) => {
            const boxes = labels.map((label) => label.getBoundingClientRect()).sort((a, b) => a.left - b.left);
            return boxes.length > 0 && boxes.every((box, index) => !index || box.left >= boxes[index - 1].right);
          }),
          'Lane headings do not overlap',
        );
        if (fullFlow) {
          await page.getByRole('button', { name: 'Filters', exact: true }).click();
          await page.locator('#lane').selectOption(lane);
          await page.locator('#year-from').fill('2000');
          await page.locator('#year-to').fill('1800');
          await page.keyboard.press('Escape');
          await page.locator('#orientation').click();
          const draft = new URL(page.url()).searchParams;
          assert.equal(draft.get('orientation'), 'horizontal');
          for (const key of ['lane', 'from', 'to']) assert.equal(draft.has(key), false, `${key} remains unapplied`);
          await page.reload();
          await page.locator('#graph .gt-viewport[data-orientation="horizontal"]').waitFor();
          assert.equal(await page.locator('#year-from').inputValue(), '');
          await page.getByRole('button', { name: 'Filters', exact: true }).click();
          await page.locator('#lane').selectOption(lane);
          await page.locator('#year-from').fill(from);
          await page.locator('#year-to').fill(to);
          await page.locator('#filters-panel button', { hasText: 'Apply' }).click();
          await page.getByRole('button', { name: 'Filters', exact: true }).click();
          assert.equal(new URL(page.url()).searchParams.get('lane'), lane);
        }

        for (const orientation of ['vertical', 'horizontal']) {
          if (fullFlow) await page.goto(`${url}?from=${from}&to=${to}&lane=${lane}`);
          await page.locator('#graph .graphiti-timeline').waitFor();
          const range = page.locator('#graph .gt-range');
          await page.waitForFunction(() => document.querySelector('#graph .gt-range')?.textContent);
          const period = await range.innerText();
          const toggle = page.locator('#orientation');
          if ((await toggle.getAttribute('aria-pressed')) !== String(orientation === 'horizontal'))
            await toggle.click();
          await page.locator(`#graph .graphiti-timeline[data-orientation="${orientation}"]`).waitFor();
          await settleLabels(page);
          assert.equal(await range.innerText(), period);
          for (const selector of ['.gt-lane-title', '.gt-label']) {
            // Query and read in one task so a repaint cannot detach the labels being checked.
            const modes = await page.evaluate(
              (selector) =>
                [...document.querySelectorAll(`#graph .gt-labels ${selector}`)].map(
                  (label) => getComputedStyle(label).writingMode,
                ),
              selector,
            );
            assert(
              modes.length > 0 && modes.every((mode) => mode === 'horizontal-tb'),
              `${country.id} ${viewport.width}x${viewport.height} ${orientation}: text reads left to right (${selector}) ${JSON.stringify([...new Set(modes)])}`,
            );
          }
          if (orientation === 'horizontal') {
            assert(
              await page.locator('#graph .gt-axis .gt-date').evaluateAll((labels) => {
                const boxes = labels.map((label) => label.getBoundingClientRect()).sort((a, b) => a.left - b.left);
                return (
                  boxes.length > 0 && boxes.every((box, index) => !index || box.left >= boxes[index - 1].right - 1)
                );
              }),
              'Horizontal date labels remain readable',
            );
          }
          if (!fullFlow) {
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            await openCatalogue(page);
            assert(await timelineNode(page).count());
            const verifyShortcuts = viewport.width === 1440 && country.readingChapters && orientation === 'vertical';
            if (verifyShortcuts) {
              const entry = timelineNode(page).first();
              await entry.press('Enter');
              await page.locator('#selection article').waitFor({ state: 'visible' });
              assert(await entry.evaluate((el) => el === document.activeElement));
              await page.keyboard.press('Shift+F2');
              assert(await page.locator('#selection h3').evaluate((el) => el === document.activeElement));
              await page.keyboard.press('Tab');
              assert(
                await page
                  .locator('#selection h3 + p .citation-marker')
                  .first()
                  .evaluate((el) => el === document.activeElement),
              );
              await page.keyboard.press('Shift+F2');
              assert(await entry.evaluate((el) => el === document.activeElement));
              assert.equal(await range.innerText(), period);
            }
            await page.getByRole('button', { name: 'Close key and lists' }).click();
            if (verifyShortcuts) {
              const drawing = page.locator('#graph .gt-viewport .gt-surface > svg');
              const originalHeight = Number(await drawing.getAttribute('height'));
              await resizeTimeline(page, { ...viewport, height: 420 });
              // CSS resizes before Graphiti repaints; an old cluster can disappear during activation.
              await page.waitForFunction(
                (height) => {
                  const resized = document.querySelector('#graph .gt-viewport .gt-surface > svg')?.height.baseVal.value;
                  return resized > 0 && resized < height;
                },
                originalHeight,
                { timeout: 5000 },
              );
              const cluster = page.locator('#graph .gt-labels .gt-group-label:visible').first();
              await cluster.press('Enter', { timeout: 5000 });
              await page
                .locator('#graph .gt-selection-card')
                .filter({ hasText: 'Members keep their own dates and relationships.' })
                .waitFor({ timeout: 5000 });
              await page.keyboard.press('F2');
              await page.waitForFunction(() => document.activeElement?.closest('#graph .gt-selection-card'), null, {
                timeout: 5000,
              });
              await resizeTimeline(page, viewport);
            }
            await page.screenshot({ path: path.join(output, `${country.id}-${orientation}-${viewport.width}.png`) });
            continue;
          }
          if (fullFlow) {
            await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
            await page.waitForFunction(
              (previous) => document.querySelector('#graph .gt-range').textContent !== previous,
              period,
            );
            const zoomed = await range.innerText();
            assert.notEqual(zoomed, period);
            if (orientation === 'vertical') {
              await page.getByRole('button', { name: 'Text', exact: true }).click();
              await page.locator('#record-list').waitFor({ state: 'visible' });
              await page.goBack();
              await range.waitFor({ state: 'visible' });
              assert.equal(await range.innerText(), zoomed);
            }
            await resizeTimeline(page, { ...viewport, width: viewport.width + 40 });
            assert.equal(await range.innerText(), zoomed);
            await resizeTimeline(page, { ...viewport, width: viewport.width + 40, height: viewport.height + 40 });
            assert.equal(await range.innerText(), zoomed);
            await resizeTimeline(page, viewport);
          }
          await openCatalogue(page);
          const entry = timelineNode(page).first();
          await entry.press('Enter');
          const details = viewport.width < 1100 ? page.locator('#record-dialog') : page.locator('#selection');
          await details.waitFor({ state: 'visible' });
          await details.locator('article').waitFor({ state: 'visible' });
          const selectedRange = await range.innerText();
          assert(await details.locator('article').isVisible());
          assert(await details.locator('article .citation-marker').count());
          assert(await details.locator('.critical-note').isVisible());
          await details.locator('.record-evidence > summary').click();
          assert(await details.locator('.sources li').first().isVisible());
          if (viewport.width < 1100) {
            const entryAction = await entry.getAttribute('data-gt-action');
            const entryFocused = async () => {
              // Chromium dispatches a dialog's close event, which clears the chart selection, with the next frame.
              await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve())));
              await page.waitForFunction(
                (action) =>
                  !document.getElementById('record-dialog').open && document.activeElement?.dataset.gtAction === action,
                entryAction,
              );
            };
            await page.locator('#back-to-timeline').click();
            await entryFocused();
            // The dismissed entry reopens by keyboard and by pointer, returning focus to it each time.
            await page.keyboard.press('Enter');
            await details.locator('article').waitFor({ state: 'visible' });
            await page.keyboard.press('Escape');
            await entryFocused();
            await timelineNode(page, JSON.parse(entryAction)[1]).click();
            await details.locator('article').waitFor({ state: 'visible' });
            await page.locator('#back-to-timeline').click();
            await entryFocused();
          }
          assert.equal(await range.innerText(), selectedRange);
          if (fullFlow) {
            assert.equal(await page.locator('#lane').inputValue(), lane);
            assert.equal(await page.locator('#year-from').inputValue(), from);
          }
          assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          await page.screenshot({ path: path.join(output, `${country.id}-${orientation}-${viewport.width}.png`) });
        }

        const linked = new URL(page.url());
        linked.hash = record.id;
        await page.goto(linked.href);
        const details = viewport.width < 1100 ? page.locator('#record-dialog') : page.locator('#selection');
        await details.getByRole('heading', { name: record.title, exact: true }).waitFor();
        await details.locator('.record-evidence > summary').click();
        assert(await details.locator('.sources li').first().isVisible());
        assert.equal(await page.locator(`[id="${record.id}"]`).count(), 1);
        const anchors = await page.$$eval(`#record-list > #${record.id} .sources [id]`, (entries) =>
          entries.map((entry) => [entry.id, document.querySelectorAll(`[id="${entry.id}"]`).length]),
        );
        assert(anchors.length);
        for (const [id, count] of anchors)
          assert(!id.startsWith('selected-') && count === 1, `${country.id}: unique Text anchor ${id}`);
        assert(await details.locator('.critical-note').isVisible());
        assert(await details.evaluate((element) => element.scrollWidth <= element.clientWidth + 1));
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        if (viewport.width < 1100) await page.keyboard.press('Escape');
        if (fullFlow) {
          await page.getByRole('button', { name: 'Search', exact: true }).click();
          await page.locator('#search').fill(record.title.toUpperCase().replaceAll(' ', '-'));
          await page.locator('#search-panel button').click();
          assert(await page.locator(`#record-list #${record.id}`).isVisible());
          assert((await page.locator('#record-list article:visible').count()) < data.events.length);
          for (const [query, message] of [
            [`?from=${to}&to=${from}`, /From no later than To/],
            ['?from=oops', /Use whole years/],
          ]) {
            await page.goto(url + query);
            await page.locator('#period-error').filter({ hasText: message }).waitFor();
            assert(await page.locator('#record-list article').first().isVisible());
          }
        }
        if (country.id === flowCountry.id && [1440, 390].includes(viewport.width)) await checkTextLanding(page, url);
        assert.deepEqual(errors, []);
        await page.close();
        console.log(
          `${country.title}: ${fullFlow ? 'shared interaction flow' : 'orientation, evidence and layout smoke'} ${viewport.width}x${viewport.height} passed`,
        );
      }
      const noJS = await browser.newPage({ javaScriptEnabled: false });
      await noJS.goto(base + '/global-church/');
      await noJS.locator(`.tool-card[data-id="${country.id}"]`).click();
      assert.equal(await noJS.locator('#record-list article').count(), data.events.length);
      await noJS.locator(`#${record.id} .record-evidence > summary`).click();
      assert(await noJS.locator(`#${record.id} .sources li`).first().isVisible());
      assert(!(await noJS.locator('#timeline-panel').isVisible()));
      await noJS.close();
      const offline = await browser.newPage();
      await offline.route(graphitiAsset('timeline-adapter.js'), (route) => route.abort());
      if (country.readingChapters) {
        const feature = data.events.find((event) => event.id === reading.chapters[0].feature);
        await offline.goto(`${url}?view=era#${feature.id}`);
        await offline.locator('#reading-selection article').waitFor();
        assert((await offline.locator('#reading-selection').innerText()).includes(feature.title));
      }
      await offline.goto(url + '?view=timeline');
      await offline.getByRole('alert').filter({ hasText: 'The timeline could not load or render' }).waitFor();
      assert.equal(await offline.locator('#graph svg, #graph .graphiti-timeline').count(), 0);
      assert(await offline.getByRole('button', { name: 'Retry', exact: true }).isVisible());
      await offline.locator('#text-view').click();
      assert.equal(await offline.locator('#record-list article:visible').count(), data.events.length);
      await offline.close();
    }),
  );
  await context.close();
  const manifest = countryHistories.map((country) => ({
    route: country.id,
    events: require(path.join(repo, country.source, 'data.cjs')).events.map((event) => event.id),
    viewports: ['1440x900', '390x844', '320x568', '844x390'],
  }));
  console.log(
    JSON.stringify({
      suite: 'countries',
      browser: browser.version(),
      cases: manifest.length * 4,
      records: manifest.reduce((sum, row) => sum + row.events.length, 0),
      manifestSha256: createHash('sha256').update(JSON.stringify(manifest)).digest('hex'),
      seconds: (performance.now() - started) / 1000,
    }),
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
