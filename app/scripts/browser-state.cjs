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
  const catalogue = page.locator('#graph .gt-lists-index, #graph .gt3d .gt-catalogue');
  return catalogue.locator(
    id ? `button[data-gt-action='${JSON.stringify(['node', id])}']` : `button[data-gt-action^='["node",']`,
  );
}

async function openTimelineLists(page) {
  const toggle = page.getByRole('button', { name: 'Key and lists', exact: true });
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
}

async function openCatalogue(page) {
  const catalogue = page.locator('#graph .gt3d .gt-catalogue');
  if (!(await catalogue.count())) await openTimelineLists(page);
  else if (!(await catalogue.evaluate((el) => el.open))) await catalogue.locator('summary').click();
}

const domainSpan = ([start, end]) => end - start;

async function assertCalendarToolbar(page) {
  const { graph, stage, plot, range, dateText, toggle, buttons } = await page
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
        buttons: [
          ...element.querySelectorAll(
            '.calendar-toolbar :is(.graph-tools button, .gt-playback-toggle, .gt-lists-toggle)',
          ),
        ]
          .filter((el) => el.offsetHeight)
          .map(box),
      };
    });
  assert(stage.bottom - graph.bottom <= 1, 'No controls reserve space below the scrollable chart');
  assert(buttons.length >= 4, 'Zoom, playback and Key and lists are visible');
  for (const button of buttons) {
    assert(button.width >= 32 && button.height >= 32, 'Calendar controls have usable targets');
    assert(
      (button.left >= dateText.right || button.bottom <= dateText.top) && button.right <= graph.right + 1,
      'Controls fit beside the dates and clear the scrollbar',
    );
    assert(button.bottom <= plot.top, 'Controls stay above the plot');
    assert.equal(button.top, buttons[0].top, 'Controls fit in one row');
  }
  assert(dateText.right <= range.right + 1 && dateText.bottom <= plot.top, 'The full date range fits above the plot');
  assert(Math.abs(buttons[0].top - toggle.top) <= 1, 'Controls share the presentation row');
  assert(toggle.right <= dateText.left || toggle.bottom <= dateText.top, 'Dates clear the presentation switch');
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
