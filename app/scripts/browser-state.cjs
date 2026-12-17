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

function timelineNode(page, id) {
  const catalogue = page.locator('#graph .gt-catalogue');
  return catalogue.locator(
    id ? `button[data-gt-action='${JSON.stringify(['node', id])}']` : `button[data-gt-action^='["node",']`,
  );
}

// Church History keeps the key and entry lists behind one toolbar button, which appears once the
// timeline has drawn; 3D shows the lists without it.
async function openTimelineLists(page) {
  await page.waitForFunction(
    () =>
      document.querySelector('#timeline-extras-toggle')?.checkVisibility() ||
      document.querySelector('#graph .gt-catalogue summary')?.checkVisibility(),
  );
  const toggle = page.locator('#timeline-extras-toggle:visible');
  if ((await toggle.count()) && (await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
}

async function openCatalogue(page) {
  await openTimelineLists(page);
  const catalogue = page.locator('#graph .gt-catalogue');
  if (!(await catalogue.evaluate((el) => el.open))) await catalogue.locator('summary').click();
}

const domainSpan = ([start, end]) => end - start;

async function assertCalendarToolbar(page) {
  const { graph, stage, plot, range, dateText, toggle, buttons, lanePickerVisible } = await page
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
        lanePickerVisible: element.querySelector('.gt-lane-picker').checkVisibility(),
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
  assert(range.bottom > buttons[0].top && range.top < buttons[0].bottom, 'Dates share the control row');
  if (!lanePickerVisible) {
    assert(Math.abs(buttons[0].top - toggle.top) <= 1, 'Controls share the presentation row');
    assert(
      toggle.right <= dateText.left || toggle.bottom <= dateText.top,
      `Dates fit beside or just below the presentation switch: ${JSON.stringify({ toggle, dateText, range })}`,
    );
  }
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
