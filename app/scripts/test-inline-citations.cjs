const assert = require('node:assert/strict');
const path = require('node:path');
const browserTest = require('./browser-test.cjs');
const { openCatalogue, timelineNode } = require('./browser-state.cjs');

const root = path.resolve(__dirname, '../..', process.env.CHURCHTREE_TEST_ROOT || 'dist');
const screenshotDir = process.env.CITATION_SCREENSHOTS;
const baseline = process.argv.includes('--baseline');

async function verify(page, claim) {
  const markers = claim.locator('.citation-marker');
  await markers.first().waitFor();
  assert.match(await claim.innerText(), /(?:\[\d+\])+$/);
  for (const marker of await markers.all()) {
    const text = await marker.innerText();
    const number = text.match(/^\[(\d+)\]$/)?.[1];
    assert(number, text);
    assert.match(await marker.getAttribute('aria-label'), new RegExp(`^Source ${number}: \\S`));
    const href = await marker.getAttribute('href');
    const target = page.locator(`[id="${href.slice(1)}"]`);
    assert.equal(await target.count(), 1, href);
    assert(
      (await target.locator('a[href]').count()) || (await target.getAttribute('href'))?.startsWith('https://'),
      href,
    );
  }
  assert.doesNotMatch(await page.locator('main').innerText(), /^\s*Sources?:/m);
  await page.keyboard.press('Tab');
  await markers.first().focus();
  assert.notEqual(await markers.first().evaluate((el) => getComputedStyle(el).outlineStyle), 'none');
  const href = await markers.first().getAttribute('href');
  await page.keyboard.press('Enter');
  assert(await page.locator(`[id="${href.slice(1)}"]`).isVisible(), 'Keyboard reveals the numbered source entry');
}

browserTest(root, async ({ browser, base }) => {
  const viewports = screenshotDir
    ? [
        { width: 1440, height: 900 },
        { width: 1227, height: 870, deviceScaleFactor: 1.5 },
        { width: 390, height: 844 },
      ]
    : [{ width: 390, height: 844 }];
  for (const viewport of viewports) {
    const { deviceScaleFactor, ...size } = viewport;
    const page = await browser.newPage({ viewport: size, deviceScaleFactor });
    await page.goto(`${base}/prayer-globe/#thailand`);
    const item = page
      .locator('#thailand .briefing-item')
      .filter({ hasText: 'Thai Sign Language Scripture is a distinct need' });
    await item.waitFor();
    if (screenshotDir) {
      await item.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: path.join(screenshotDir, `${baseline ? 'before' : 'after'}-${size.width}.png`),
        animations: 'disabled',
        scale: 'css',
      });
    }
    if (!baseline) await verify(page, item.locator('p').last());
    await page.close();
  }
  if (baseline) return;
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${base}/thailand-history/?view=text`);
  await verify(page, page.locator('#record-list article .record-meta').first());
  await page.goto(`${base}/us-denominations/?view=attendance&format=list`);
  await verify(page, page.locator('#interactive-view [data-attendance] td').first());
  await page.goto(`${base}/wcf/10.html`);
  const proofs = page.locator('details.scripture-proofs').first();
  await proofs.locator('summary').click();
  const proof = proofs.locator('div > ul:not(.note-citations) > li').first();
  const lastReference = proof.locator('a:not(.citation-marker)').last();
  const proofMarker = proof.locator('.citation-marker').last();
  const [referenceBox, markerBox] = [await lastReference.boundingBox(), await proofMarker.boundingBox()];
  assert(
    markerBox.y < referenceBox.y + referenceBox.height && markerBox.x > referenceBox.x,
    'Scripture-proof marker ends the reference line',
  );
  await verify(page, proof);
  await page.goto(`${base}/church-history/`);
  await page.getByRole('button', { name: 'Key and lists', exact: true }).waitFor();
  await openCatalogue(page);
  await timelineNode(page, 'episcopal-church').click();
  await verify(page, page.locator('#details li').filter({ hasText: 'First General Convention' }).first());
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
