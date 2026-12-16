async function frame(page) {
  await page.evaluate(() => new Promise(requestAnimationFrame));
}

async function timelineIdle(page) {
  await page.locator('#graph .gt-viewport').waitFor();
  await frame(page);
}

async function resizeGraph(page, viewport) {
  await page.setViewportSize(viewport);
  await frame(page);
}

function timelineNode(page, id) {
  const catalogue = page.locator('#graph .gt-catalogue');
  return catalogue.locator(
    id ? `button[data-gt-action='${JSON.stringify(['node', id])}']` : `button[data-gt-action^='["node",']`,
  );
}

async function openCatalogue(page) {
  const catalogue = page.locator('#graph .gt-catalogue');
  if (!(await catalogue.evaluate((el) => el.open))) await catalogue.locator('summary').click();
}

const domainSpan = ([start, end]) => end - start;

module.exports = { frame, timelineIdle, resizeGraph, timelineNode, openCatalogue, domainSpan };
