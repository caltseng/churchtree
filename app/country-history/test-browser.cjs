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

async function checkReading(page, url, data, viewport, fixtures) {
  const { chapters, chapter, next, spread } = fixtures;
  const first = chapters[0],
    feature = data.events.find((event) => event.id === first.feature);
  await page.locator('#reading-panel').waitFor({ state: 'visible' });
  assert(!(await page.locator('#record-dialog').isVisible()));
  await page.goto(`${url}?lane=${feature.lane_id}`);
  await page.locator('#graph .graphiti-timeline').waitFor();
  assert(!(await page.locator('#reading-panel').isVisible()));
  assert.equal(await page.locator('#lane').inputValue(), feature.lane_id);
  await page.goto(`${url}?view=era&era=${first.id}#${feature.id}`);
  await page.locator('#reading-selection article').waitFor();
  await page.locator('#proportional-view').click();
  if (viewport.width < 1100) await page.locator('#record-dialog').waitFor({ state: 'visible' });
  await page.goBack();
  await page.locator('#reading-panel').waitFor({ state: 'visible' });
  await page.waitForFunction(
    () =>
      !document.getElementById('record-dialog').open &&
      document.getElementById('reading-panel').contains(document.activeElement),
  );
  assert(await page.locator('#reading-selection article').isVisible());
  await page.goto(url);
  await page.locator('#reading-panel').waitFor({ state: 'visible' });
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
  assert.equal(await page.locator('#reading-lane').inputValue(), selected.lane_id);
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
  await page.locator('#reading-lane').selectOption(emptyLane.id);
  assert.equal(await page.locator('#episodes button').count(), 0);
  assert.match(await page.locator('#episode-count').innerText(), /No episodes match/);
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
  await page.locator('#proportional-view').click();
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
        { width: 1440, height: 1000 },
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
          await page.locator(`.tool-card[data-id="${country.id}"]`).focus();
          await page.keyboard.press('Enter');
        } else await page.goto(url);
        if (country.readingChapters) {
          if (viewport.width === 390) await checkReading(page, url, data, viewport, reading);
          else {
            await page.goto(`${url}?view=era&era=${reading.spread[0].chapter}`);
            await page.locator('#reading-panel').waitFor({ state: 'visible' });
            await page.locator('#episodes button').first().click();
            await page.locator('#reading-selection article').waitFor();
            await page.locator('#reading-selection .record-evidence > summary').click();
            assert(await page.locator('#reading-selection .sources li').first().isVisible());
            await page.locator(`#size-${reading.spread[0].id} summary`).click();
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            await page.screenshot({ path: path.join(output, `china-era-${viewport.width}.png`) });
            await page.locator('#proportional-view').click();
            if (viewport.width < 1100) {
              await page.locator('#record-dialog').waitFor({ state: 'visible' });
              await page.keyboard.press('Escape');
            } else assert(await page.locator('#selection article').isVisible());
            await page.goto(url);
            await page.locator('#proportional-view').click();
          }
        }
        await page.locator('#graph .graphiti-timeline').waitFor();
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
          await page.locator('#year-from').fill(from);
          await page.locator('#year-to').fill(to);
          await page.locator('#filters-panel button', { hasText: 'Apply' }).click();
          await page.getByRole('button', { name: 'Filters', exact: true }).click();
          assert.equal(new URL(page.url()).searchParams.get('lane'), lane);
        }

        for (const orientation of ['vertical', 'horizontal']) {
          if (fullFlow) await page.goto(`${url}?from=${from}&to=${to}&lane=${lane}`);
          await page.locator('#graph .graphiti-timeline').waitFor();
          const period = await page.locator('#visible-range').innerText();
          await page.locator('#' + orientation).click();
          await page.locator(`#graph .graphiti-timeline[data-orientation="${orientation}"]`).waitFor();
          assert.equal(await page.locator('#visible-range').innerText(), period);
          await settleLabels(page);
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
            // Entry lists render only inside the open Key and lists panel.
            await openCatalogue(page);
            assert(await timelineNode(page).count());
            await page.locator('#graph .gt-lists-toggle').click();
            await page.screenshot({ path: path.join(output, `${country.id}-${orientation}-${viewport.width}.png`) });
            continue;
          }
          if (fullFlow) {
            await page.locator('#zoom-in').click();
            await page.waitForFunction(
              (previous) => document.getElementById('visible-range').textContent !== previous,
              period,
            );
            const zoomed = await page.locator('#visible-range').innerText();
            assert.notEqual(zoomed, period);
            await resizeTimeline(page, { ...viewport, width: viewport.width + 40 });
            assert.equal(await page.locator('#visible-range').innerText(), zoomed);
            await resizeTimeline(page, { ...viewport, width: viewport.width + 40, height: viewport.height + 40 });
            assert.equal(await page.locator('#visible-range').innerText(), zoomed);
            await resizeTimeline(page, viewport);
          }
          await openCatalogue(page);
          await timelineNode(page).first().press('Enter');
          const details = viewport.width < 1100 ? page.locator('#record-dialog') : page.locator('#selection');
          await details.waitFor({ state: 'visible' });
          await details.locator('article').waitFor({ state: 'visible' });
          const selectedRange = await page.locator('#visible-range').innerText();
          assert(await details.locator('article').isVisible());
          assert(await details.locator('article .citation-marker').count());
          assert(await details.locator('.critical-note').isVisible());
          await details.locator('.record-evidence > summary').click();
          assert(await details.locator('.sources li').first().isVisible());
          if (viewport.width < 1100) {
            await page.locator('#back-to-timeline').click();
            await page.waitForFunction(() => document.getElementById('graph').contains(document.activeElement));
          }
          assert.equal(await page.locator('#visible-range').innerText(), selectedRange);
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
      await offline.locator(country.readingChapters ? '#sourced-view' : '#text-view').click();
      assert.equal(await offline.locator('#record-list article:visible').count(), data.events.length);
      await offline.close();
    }),
  );
  await context.close();
  const manifest = countryHistories.map((country) => ({
    route: country.id,
    events: require(path.join(repo, country.source, 'data.cjs')).events.map((event) => event.id),
    viewports: ['1440x1000', '390x844', '320x568', '844x390'],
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
