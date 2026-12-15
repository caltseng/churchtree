const assert = require('node:assert/strict'),
  fs = require('fs'),
  path = require('path');
const browserTest = require('./browser-test.cjs');
const { frame, timelineIdle, resizeGraph } = require('./browser-state.cjs');
const repoRoot = path.resolve(__dirname, '../..'),
  root = path.resolve(repoRoot, process.env.CHURCHTREE_TEST_ROOT || 'dist'),
  output = path.join(repoRoot, '.tmp/browser-check');
fs.mkdirSync(output, { recursive: true });
browserTest(
  root,
  async ({ browser, server }) => {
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
      await page.locator('#graph svg[aria-label^="Proportional timeline"]').waitFor();
      assert.equal(await page.locator('#layout').inputValue(), 'timeline');
      assert.equal(await page.locator('#branch').inputValue(), '');
      assert.equal(await page.locator('#orientation-vertical').getAttribute('aria-pressed'), 'true');
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'Page must fit the mobile width',
      );
      assert.equal(await page.locator('#splitter').isVisible(), false);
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
      async function assertTimelineControlsFit() {
        const stage = await page.locator('.graph-stage').boundingBox();
        const controls = await page.locator('.graph-tools').boundingBox();
        const legend = await page.locator('.legend').boundingBox();
        if (size.height >= 390) {
          assert(Math.abs(stage.y + stage.height - size.height) <= 1, 'Graph frame extends to the viewport bottom');
        } else {
          assert(stage.y + stage.height > size.height, 'Short landscape scrolls instead of overlapping the controls');
        }
        assert(controls.y + controls.height <= stage.y + stage.height, 'Controls stay inside the graph frame');
        assert(legend.y >= size.height, 'Timeline legend follows the first viewport');
        const graph = await page.locator('#graph').boundingBox();
        assert(controls.y >= graph.y + graph.height, 'Overlay does not cover the scrollable plot');
        const buttons = await page.locator('.graph-tools button').evaluateAll((buttons) =>
          buttons.map((button) => {
            const { x, y, width, height } = button.getBoundingClientRect();
            return { x, y, width, height };
          }),
        );
        for (const { x, y, width, height } of buttons) {
          assert(width >= 44 && height >= 44, 'Timeline controls have 44px targets');
          assert(x >= stage.x && x + width <= stage.x + stage.width, 'Timeline controls fit the graph width');
          assert.equal(y, controls.y, 'Timeline controls align on one row');
        }
      }
      await assertTimelineControlsFit();
      if (size.width !== 390) {
        for (const orientation of ['Vertical', 'Horizontal']) {
          await page.getByRole('button', { name: 'Filters', exact: true }).tap();
          await page.getByRole('button', { name: orientation, exact: true }).tap();
          await page.getByRole('button', { name: 'Filters', exact: true }).tap();
          await assertTimelineControlsFit();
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
        if (size.width === 320)
          await page.locator('#search-form').getByRole('button', { name: 'Find', exact: true }).tap();
        else await page.getByRole('button', { name: /^PCA ·/ }).tap();
        const dialog = page.getByRole('dialog', { name: 'Historical details' });
        await dialog.waitFor();
        assert(await page.locator('#details').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
        const before = await page.evaluate(() => {
          const { domain, scale } = CHURCHTREE_TIMELINE.snapshot();
          return { domain, scale };
        });
        await page.getByRole('button', { name: 'Back to graph', exact: true }).tap();
        await page.getByRole('button', { name: 'Details', exact: true }).tap();
        await page.getByRole('button', { name: 'Back to graph', exact: true }).tap();
        assert.deepEqual(
          await page.evaluate(() => {
            const { domain, scale } = CHURCHTREE_TIMELINE.snapshot();
            return { domain, scale };
          }),
          before,
        );
        assert.deepEqual(errors, []);
        await page.close();
        console.log(`Mobile layout ${size.width}x${size.height}: passed`);
        continue;
      }
      const searchToggle = page.getByRole('button', { name: 'Search church history', exact: true });
      assert(!(await page.locator('#search-form').isVisible()), 'Search starts collapsed');
      const graphBefore = await page.locator('#graph').boundingBox();
      await page.screenshot({ path: path.join(output, `mobile-search-collapsed-${size.width}.png`) });
      if (size.width === 390 || size.width === 320 || size.height === 390) {
        await page.getByRole('button', { name: 'Zoom in', exact: true }).tap();
        await page.waitForFunction(() => CHURCHTREE_TIMELINE.snapshot().scale >= 1.7);
        const node = page.locator('#graph .node[data-id="episcopal-church"]');
        await node.scrollIntoViewIfNeeded();
        const snapshot = () =>
          page.evaluate(() => {
            const { domain, scale } = CHURCHTREE_TIMELINE.snapshot();
            return { domain, scale };
          });
        const before = await snapshot();
        await node.tap();
        await page.getByRole('dialog', { name: 'Historical details' }).waitFor();
        assert.match(await page.locator('#details h2').innerText(), /Episcopal Church/);
        assert.equal(await page.locator('#branch').inputValue(), '');
        assert.deepEqual(await snapshot(), before);
        await page.getByRole('button', { name: 'Back to graph' }).tap();
        assert.deepEqual(await snapshot(), before);
      }
      await searchToggle.tap();
      assert.equal(await searchToggle.getAttribute('aria-expanded'), 'true');
      assert(
        await page.locator('#search').evaluate((el) => el === document.activeElement),
        'Opening search focuses input',
      );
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
      assert.equal(
        await page.getByRole('button', { name: 'Vertical', exact: true }).getAttribute('aria-pressed'),
        'true',
      );
      await timelineIdle(page);
      if (size.width === 390) {
        const client = await context.newCDPSession(page);
        async function gesture(points, endPoints) {
          await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points });
          for (let i = 1; i <= 12; i++) {
            await client.send('Input.dispatchTouchEvent', {
              type: 'touchMove',
              touchPoints: points.map((p, j) => ({
                id: j,
                x: p.x + ((endPoints[j].x - p.x) * i) / 12,
                y: p.y + ((endPoints[j].y - p.y) * i) / 12,
              })),
            });
            await frame(page);
          }
          await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await frame(page);
        }
        for (const orientation of ['Vertical', 'Horizontal'])
          for (const branch of ['Presbyterian', '']) {
            await openFilters();
            await page.locator('#branch').selectOption(branch);
            await page.getByRole('button', { name: orientation, exact: true }).tap();
            await closeFilters();
            await page.locator('#graph').scrollIntoViewIfNeeded();
            await timelineIdle(page);
            const box = await page.locator('#graph').boundingBox(),
              x = box.x + box.width * 0.58,
              y = box.y + Math.min(box.height * 0.6, 180);
            const a = [
                { id: 0, x: x - 25, y: y - 25 },
                { id: 1, x: x + 25, y: y + 25 },
              ],
              b = [
                { id: 0, x: x - 55, y: y - 55 },
                { id: 1, x: x + 55, y: y + 55 },
              ];
            const initial = await page.evaluate(() => ({ s: CHURCHTREE_TIMELINE.snapshot(), v: visualViewport.scale }));
            await gesture(a, b);
            const zoomed = await page.evaluate(() => ({ s: CHURCHTREE_TIMELINE.snapshot(), v: visualViewport.scale }));
            assert(zoomed.s.scale > initial.s.scale * 1.6, orientation + ' real pinch must zoom timeline');
            assert.equal(zoomed.v, initial.v, 'Pinch inside timeline must not zoom webpage');
            assert(zoomed.s.domain[1] - zoomed.s.domain[0] < initial.s.domain[1] - initial.s.domain[0]);
            // Removing one finger rebases at the remaining contact; cancellation clears it.
            await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: b });
            await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [b[0]] });
            const transition = await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot());
            assert(Math.abs(transition.scale - zoomed.s.scale) < 0.001, 'Finger transition must not jump scale');
            await client.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
            await gesture(b, a);
            const reversed = await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot());
            assert(reversed.scale < zoomed.s.scale * 0.7, 'Reverse pinch must zoom out');
            assert(
              !(await page.getByRole('dialog', { name: 'Historical details' }).isVisible()),
              'Pinch must not activate a node',
            );
            await page.getByRole('button', { name: 'Zoom in', exact: true }).tap();
            await timelineIdle(page);
            const domain = await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot().domain);
            await gesture([{ id: 0, x, y }], [{ id: 0, x: x - 65, y: y - 65 }]);
            const panned = await page.evaluate(() => CHURCHTREE_TIMELINE.snapshot().domain);
            assert(
              Math.max(...panned.map((v, i) => Math.abs(v - domain[i]))) > 0.1,
              orientation + ' ' + branch + ' One-finger drag must pan time ' + JSON.stringify({ domain, panned }),
            );
          }
        await openFilters();
        await page.locator('#branch').selectOption('Presbyterian');
        await page.getByRole('button', { name: 'Vertical', exact: true }).tap();
      }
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
      await closeFilters();
      await page.evaluate(() => scrollTo(0, 0));
      await assertTimelineControlsFit();
      if (size.width === 390) {
        await page.getByRole('button', { name: 'Zoom in', exact: true }).tap();
        await timelineIdle(page);
        assert(
          await page.locator('#graph').evaluate((el) => el.scrollWidth > el.clientWidth),
          'Zoom creates a pannable horizontal scene',
        );
        await page.locator('#graph').scrollIntoViewIfNeeded();
        const box = await page.locator('#graph').boundingBox();
        const client = await context.newCDPSession(page);
        const x = box.x + box.width * 0.86,
          y = box.y + box.height * 0.55;
        const before = await page.locator('#graph').evaluate((el) => el.scrollLeft);
        await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let i = 1; i <= 8; i++)
          await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - i * 20, y }] });
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForFunction((previous) => document.getElementById('graph').scrollLeft > previous, before);
        assert(
          (await page.locator('#graph').evaluate((el) => el.scrollLeft)) > before,
          'A real touch swipe must scroll time horizontally',
        );
      }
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
            const { domain, scale } = CHURCHTREE_TIMELINE.snapshot();
            return { domain, scale, branch: document.getElementById('branch').value };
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
      if (await page.locator('#branch').isVisible())
        await page.getByRole('button', { name: 'Filters', exact: true }).tap();
      await timelineIdle(page);
      await page.screenshot({ path: path.join(output, `mobile-graph-${size.width}x${size.height}.png`) });
      assert.deepEqual(errors, []);
      await page.close();
      console.log(`Mobile ${size.width}×${size.height}: passed`);
    }
    await context.close();
  },
  { rendererFallback: true },
).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
