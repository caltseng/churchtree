'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { armTapTrace, startNativeTapTrace, traceTapFailure } = require('./tap-trace.cjs');

const id = 'prayer-globe-mobile-mode';
const viewport = { width: 390, height: 844 };
const button = 'Christian prayer';
const page = (switches) => `<!doctype html>
<meta name="viewport" content="width=device-width, initial-scale=1">
<body data-mode="overview">
  <button data-mode-choice="prayer" aria-pressed="false" style="width:120px;height:44px">${button}</button>
  <script>
    window.prayerGlobeView = {};
    ${switches ? `document.querySelector('button').onclick = () => (document.body.dataset.mode = 'prayer');` : ''}
  </script>
</body>`;

async function run(t, switches) {
  const server = http.createServer((_, response) => response.end(page(switches)));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const channel = process.env.PLAYWRIGHT_CHANNEL || 'msedge';
  const browser = await chromium.launch({ ...(channel === 'chromium' ? {} : { channel }), headless: true });
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tap-trace-'));
  t.after(async () => {
    await browser.close();
    server.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const saveNativeTrace = await startNativeTapTrace(browser, directory);
  const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true });
  await armTapTrace(context, true);
  const tab = await context.newPage();
  await tab.goto(`http://127.0.0.1:${server.address().port}/`);
  const check = traceTapFailure({ page: tab, id, viewport, button, directory, saveNativeTrace }, async (mark) => {
    await tab.getByRole('button', { name: button }).tap();
    mark('tapped');
    await tab.locator('body[data-mode="prayer"]').waitFor({ timeout: 500 });
  });
  return { check, directory };
}

test('a failed mode tap saves correlated DOM and Chromium traces and a screenshot', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { check, directory } = await run(t, false);
  await assert.rejects(check, /Timeout 500ms exceeded/);
  const name = `${id}-${viewport.width}x${viewport.height}`;
  const nativeName = 'prayer-globe-native-tap.json';
  assert.deepEqual(fs.readdirSync(directory).sort(), [name + '.json', name + '.png', nativeName]);
  const trace = JSON.parse(fs.readFileSync(path.join(directory, name + '.json'), 'utf8'));
  assert.deepEqual(trace.viewport, viewport);
  assert.deepEqual(
    trace.marks.map(({ label }) => label),
    ['start', 'tapped', 'failed'],
  );
  assert.match(trace.error, /body\[data-mode="prayer"\]/);
  const { page: state } = trace;
  assert.equal(state.mode, 'overview');
  assert.equal(state.controllerReady, true);
  assert.equal(state.button.hitAtCenter, 'button[data-mode-choice=prayer] "Christian prayer"');
  assert.equal(state.viewport.width, viewport.width);
  const types = state.events.map(({ type }) => type);
  for (const type of ['pointerdown', 'touchstart', 'pointerup', 'touchend', 'click'])
    assert(types.includes(type), type);
  const down = state.events.find(({ type }) => type === 'pointerdown');
  assert.equal(down.pointerType, 'touch');
  assert.equal(down.trusted, true);
  assert.equal(down.hit, state.button.hitAtCenter);
  assert(Date.parse(down.at) <= Date.parse(state.capturedAt));

  const native = JSON.parse(fs.readFileSync(path.join(directory, nativeName), 'utf8'));
  const prefix = `prayer-globe-mode-tap:${viewport.width}x${viewport.height}:`;
  const nativeMarks = native.events.filter(({ name }) => name.startsWith(prefix)).sort((a, b) => a.ts - b.ts);
  assert.deepEqual(
    nativeMarks.map(({ name }) => name.slice(prefix.length)),
    types,
  );
  const nearTap = ({ ts }) => Math.abs(ts - nativeMarks[0].ts) < 500_000;
  assert(
    native.events.some((event) => nearTap(event) && /TouchStart/.test(event.name)),
    'native touch start near DOM tap',
  );
  assert(
    native.events.some((event) => nearTap(event) && /GestureTap(?!Down|Cancel)/.test(event.name)),
    'native gesture tap near DOM tap',
  );
});

test('a passing mode tap writes nothing', async (t) => {
  const { check, directory } = await run(t, true);
  await check;
  assert.deepEqual(fs.readdirSync(directory), []);
});
