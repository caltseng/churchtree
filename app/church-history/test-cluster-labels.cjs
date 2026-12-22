const assert = require('node:assert/strict');
const path = require('node:path');
const browserTest = require('../scripts/browser-test.cjs');

async function clusters(page, name, requireCrossEra = false) {
  const rows = await page
    .locator('#graph button.gt-group-label[data-gt-action^=\'["group",\']:not(.gt-overscan *)')
    .evaluateAll((buttons) => {
      const { nodes, presentation } = window.CHURCHTREE_DATA;
      const byId = new Map(nodes.map((node) => [node.id, node]));
      return buttons.map((button) => {
        const [, ids] = JSON.parse(button.dataset.gtAction);
        const caption = button.cloneNode(true);
        caption.querySelectorAll('.gt-group-context').forEach((el) => el.remove());
        const label = caption.textContent.trim();
        const lane = byId.get(ids[0]).tradition_family;
        const era = window.churchClusterEra(presentation.eras, ids)?.title;
        const isAuthoredTitle = presentation.eras.some((era) => era.lane === lane && era.title === label);
        const memberNames = ids.flatMap((id) => {
          const { name, short_label } = byId.get(id);
          return [name, short_label, presentation.bodies[id]?.shortLabel].filter(Boolean);
        });
        return { lane, ids, label, era, isAuthoredTitle, memberNames };
      });
    });
  console.log(`\n${name} (${rows.length} clusters)`);
  for (const { lane, label, ids } of rows) console.log(`- ${lane}: ${label} (${ids.join(', ')})`);
  for (const { lane, label, era, isAuthoredTitle, memberNames } of rows) {
    assert.ok(label);
    const normalize = (value) =>
      value
        .toLowerCase()
        .replace(/[\p{P}\p{S}]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const title = normalize(label);
    const laneTitle = normalize(lane);
    assert.doesNotMatch(title, /^\d+(?: (?:entries|members|items|nodes|records|bodies|more))?$/);
    assert.notEqual(title, laneTitle);
    if (title.startsWith(`${laneTitle} `)) {
      assert.doesNotMatch(
        title.slice(laneTitle.length + 1),
        /^\d+(?: (?:entries|members|items|nodes|records|bodies|more))?$/,
      );
    }
    if (era) assert.equal(label, era);
    else {
      assert.equal(isAuthoredTitle, false, `${label} cannot name a cross-era cluster`);
      assert.ok(
        memberNames.some((name) => label.includes(name)),
        `Cross-era label must name a member: ${label}`,
      );
    }
  }
  if (requireCrossEra)
    assert.ok(
      rows.some(({ era }) => !era),
      `${name} must exercise cross-era fallback`,
    );
  return rows;
}

const separatistMembers = ['baptist-movement', 'early-baptist-amsterdam', 'english-separatists'];
const separatistTitle = (rows) =>
  rows.find(({ ids }) => ids.length === separatistMembers.length && separatistMembers.every((id) => ids.includes(id)))
    ?.label;

browserTest(path.resolve(__dirname, '../../dist'), async ({ browser, base }) => {
  let zoomedClusterCount = 0;
  for (const [width, height, deviceScaleFactor] of [
    [1440, 900, 1],
    [1227, 870, 1.5],
    [390, 844, 1],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor,
      isMobile: width === 390,
      hasTouch: width === 390,
      reducedMotion: 'reduce',
    });
    try {
      await page.goto(`${base}/church-history/?calendar=classic`);
      await page.locator('#graph .gt-calendar .gt-node-label').first().waitFor({ state: 'attached' });
      const overview = await clusters(page, `${width}x${height} overview`, true);
      assert.equal(separatistTitle(overview), 'English Separatist beginnings');
      await page.getByRole('button', { name: 'Filters', exact: true }).click();
      const start = page.getByRole('spinbutton', { name: 'Timeline start year' });
      if (!(await start.isVisible())) await page.getByRole('button', { name: 'Date range', exact: true }).click();
      await start.fill('1590');
      await page.getByRole('spinbutton', { name: 'Timeline end year' }).fill('1628');
      await page.getByRole('button', { name: 'Apply', exact: true }).click();
      const decades = page.locator('#graph .gt-calendar-mount[data-level="decades"]');
      await decades.locator('.gt-date').first().waitFor();
      const zoomed = await clusters(page, `${width}x${height} decades (1590–1628)`);
      zoomedClusterCount += zoomed.length;
      // Font metrics can change which members fit as individual cards at the same viewport size.
      for (const id of separatistMembers) {
        const card = decades.locator(`button.gt-node-label[data-gt-action='["node","${id}"]']:not(.gt-overscan *)`);
        const groups = zoomed.filter(({ ids }) => ids.includes(id)).length;
        assert.equal((await card.count()) + groups, 1, `${id} must appear once at decades zoom`);
      }
    } finally {
      await page.close();
    }
  }
  assert.ok(zoomedClusterCount > 0, 'Decades must exercise cluster labels in at least one viewport');
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
