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
  intersectionId,
  rootSiblingId,
  lastRootSliceId,
  otherRootId,
  rootAttendance,
  firstDimension,
  firstPopulation,
  lastFirstPopulation,
  lastPopulation,
  qualifiedPopulation,
} = require('./test-browser-fixtures.cjs');

async function checkKeyboardAndZoom(browser, base) {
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
}

async function checkNoJavaScript(browser, base) {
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
}

async function checkMotion(browser, base, size) {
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
  assert(await motion.locator('.pie').evaluate((el) => el.classList.contains('pie-enter-in')), 'Child pie zooms in');
  await motion.locator('.pie-center').click();
  await motion.locator('#group-heading', { hasText: data.records[rootId].label }).waitFor();
  assert(await motion.locator('.pie').evaluate((el) => el.classList.contains('pie-enter-out')), 'Parent pie zooms out');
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
    return;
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
      document.querySelector('#group-heading')?.textContent === label && document.querySelector('.pie.pie-sweeping'),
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

async function checkAccessibilityAndMotion(browser, base) {
  await checkKeyboardAndZoom(browser, base);
  await checkNoJavaScript(browser, base);
  for (const size of [
    { width: 1280, height: 960 },
    { width: 390, height: 844 },
  ])
    await checkMotion(browser, base, size);
  console.log(
    'Keyboard-only drill/restore, 200% equivalent CSS layout, and no-JS nested sources: passed. Real screen-reader testing is not performed.',
  );
}

module.exports = { checkAccessibilityAndMotion };
