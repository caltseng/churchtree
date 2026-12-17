const assert = require('node:assert/strict');

async function frame(page) {
  await page.evaluate(() => new Promise(requestAnimationFrame));
}

// Wait until fonts and CSS transitions are idle, e.g. before driving home-page cards whose
// font and resize callbacks re-run the card layout (closing any open card).
const settleLayout = (page) =>
  page.waitForFunction(
    (state) => {
      const busy =
        document.fonts.status === 'loading' ||
        document
          .getAnimations()
          .some((animation) => animation instanceof CSSTransition && animation.playState !== 'finished');
      // Check consecutive frames so font and resize callbacks can schedule a replacement layout.
      state.idleFrames = busy ? 0 : state.idleFrames + 1;
      return state.idleFrames >= 3;
    },
    { idleFrames: 0 },
    { timeout: 5000 },
  );

async function timelineIdle(page) {
  await page.locator('#graph .gt-viewport').waitFor();
  await frame(page);
}

async function resizeGraph(page, viewport) {
  await page.setViewportSize(viewport);
  await frame(page);
}

// The 2D timeline lists entries in Graphiti's Key and lists panel; the 3D view keeps its catalogue.
const timelineLists = (page) => page.locator('#graph :is(.gt-lists, .gt-catalogue)');

function timelineNode(page, id) {
  return timelineLists(page).locator(
    id ? `button[data-gt-action='${JSON.stringify(['node', id])}']` : `button[data-gt-action^='["node",']`,
  );
}

// Graphiti keeps the key and the entry and relationship list behind its Key and lists button.
async function openTimelineLists(page) {
  const toggle = page.locator('#graph .gt-lists-toggle');
  if ((await toggle.count()) && (await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  if (await toggle.count()) await page.locator('#graph .gt-lists:not([hidden]) .gt-stubs').waitFor();
}

// Opens the list of entries: the 2D Key and lists panel, or the 3D view's catalogue disclosure.
async function openCatalogue(page) {
  const catalogue = page.locator('#graph .gt3d .gt-catalogue');
  if (await catalogue.count()) {
    if (!(await catalogue.evaluate((el) => el.open))) await catalogue.locator('summary').click();
  } else await openTimelineLists(page);
}

const domainSpan = ([start, end]) => end - start;

async function assertCalendarToolbar(page) {
  const { graph, stage, plot, range, dateText, toggle, buttons, chartButtons } = await page
    .locator('.graph-stage')
    .evaluate((element) => {
      const box = (el) => el.getBoundingClientRect().toJSON();
      const graph = element.querySelector('#graph');
      const client = box(graph);
      client.right = client.left + graph.clientWidth;
      const range = element.querySelector('.gt-range');
      const text = document.createRange();
      text.selectNodeContents(range);
      return {
        graph: client,
        stage: box(element),
        plot: box(element.querySelector('.gt-frame')),
        range: box(range),
        dateText: box(text),
        toggle: box(element.querySelector('.gt-presentation-switch')),
        buttons: [...element.querySelectorAll('.graph-tools button')].filter((el) => el.offsetHeight).map(box),
        chartButtons: [...element.querySelectorAll('.calendar-toolbar :is(.gt-playback-toggle, .gt-lists-toggle)')]
          .filter((el) => el.offsetHeight)
          .map(box),
      };
    });
  assert(stage.bottom - graph.bottom <= 1, 'No controls reserve space below the scrollable chart');
  assert(buttons.length >= 2, 'Calendar zoom is visible');
  for (const button of buttons) {
    assert(button.width >= 32 && button.height >= 32, 'Calendar controls have usable targets');
    assert(
      button.left >= range.right && button.right <= graph.right,
      'Controls fit beside the dates and clear the scrollbar',
    );
    assert(button.bottom <= plot.top, 'Controls stay above the plot');
    assert.equal(button.top, buttons[0].top, 'Controls fit in one row');
  }
  assert.equal(chartButtons.length, 2, 'Play and Key and lists share the chart header');
  for (const button of chartButtons) {
    assert(button.width >= 32 && button.height >= 32, 'Play and Key and lists have usable targets');
    assert(Math.abs(button.top - buttons[0].top) <= 1, 'Play and Key and lists share the control row');
    assert(button.right <= range.left, 'Play and Key and lists precede the dates');
    assert(button.left >= toggle.right, 'Play and Key and lists clear the presentation switch');
  }
  assert(range.bottom > buttons[0].top && range.top < buttons[0].bottom, 'Dates share the control row');
  assert(Math.abs(buttons[0].top - toggle.top) <= 1, 'Controls share the presentation row');
  assert(
    toggle.right <= dateText.left || toggle.bottom <= dateText.top,
    `Dates fit beside or just below the presentation switch: ${JSON.stringify({ toggle, dateText, range })}`,
  );
}

module.exports = {
  frame,
  settleLayout,
  timelineIdle,
  resizeGraph,
  timelineNode,
  openCatalogue,
  openTimelineLists,
  domainSpan,
  assertCalendarToolbar,
};
