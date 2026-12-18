'use strict';
const assert = require('node:assert/strict');
const { playlistUrl } = require('./data.cjs');

async function nativeVisibility(browser, url, audioBytes) {
  // Managed Playwright pages force visibility through their primary CDP session.
  const session = await browser.newBrowserCDPSession();
  const { targetId } = await session.send('Target.createTarget', { url: 'about:blank' });
  let other,
    nextId = 0;
  try {
    const { sessionId } = await session.send('Target.attachToTarget', { targetId, flatten: false });
    const send = async (method, params = {}, completion) => {
      const id = ++nextId;
      let listener, timer;
      try {
        return await new Promise((resolve, reject) => {
          listener = (event) => {
            if (event.sessionId !== sessionId) return;
            const message = JSON.parse(event.message);
            if (message.id === id && message.error) reject(new Error(method + ': ' + JSON.stringify(message.error)));
            else if (completion ? message.method === completion : message.id === id) resolve(message.result);
          };
          session.on('Target.receivedMessageFromTarget', listener);
          timer = setTimeout(
            () => reject(new Error(method + ' timed out: ' + (params.expression || '').slice(0, 80))),
            10000,
          );
          session
            .send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id, method, params }) })
            .catch(reject);
        });
      } finally {
        clearTimeout(timer);
        session.off('Target.receivedMessageFromTarget', listener);
      }
    };
    const evaluate = async (expression) => {
      const result = await send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
        userGesture: true,
      });
      assert(!result.exceptionDetails, JSON.stringify(result.exceptionDetails));
      return result.result.value;
    };
    await send('Runtime.runIfWaitingForDebugger');
    await send('Page.enable');
    await send('Page.navigate', { url }, 'Page.loadEventFired');
    await send('Page.bringToFront');
    await evaluate(`new Promise(resolve => {
      const ready = () => document.querySelector('[data-effect="emberline"]')?.motionState?.ready
        ? resolve(true) : requestAnimationFrame(ready);
      ready();
    })`);
    await evaluate(`(async () => {
      const audio = document.querySelector('audio');
      audio.src = 'data:audio/wav;base64,${audioBytes.toString('base64')}';
      audio.loop = true;
      await audio.play();
      const scene = document.querySelector('[data-effect="emberline"]');
      const snapshot = () => ({time: scene.motionState.time, pixels: scene.querySelector('canvas').toDataURL()});
      window.fireSnapshot = snapshot;
      const before = snapshot();
      await new Promise(resolve => {
        const drawn = () => scene.dataset.running === 'true' && snapshot().pixels !== before.pixels
          ? resolve() : requestAnimationFrame(drawn);
        drawn();
      });
      window.fireHidden = new Promise(resolve => document.addEventListener('visibilitychange', () => {
        if (document.hidden) resolve(snapshot());
      }));
    })()`);
    await send('Page.captureScreenshot', { format: 'png' });
    other = (await session.send('Target.createTarget', { url: 'about:blank' })).targetId;
    await session.send('Target.activateTarget', { targetId: other });
    const frozen = await evaluate('window.fireHidden');
    assert(
      await evaluate(`document.hidden &&
        document.querySelector('[data-effect="emberline"]').dataset.running === 'false'`),
    );
    await session.send('Target.activateTarget', { targetId: other });
    assert.deepEqual(await evaluate('window.fireSnapshot()'), frozen, 'Hidden canvas and clock freeze');
    await session.send('Target.activateTarget', { targetId });
    await send('Page.captureScreenshot', { format: 'png' });
    assert(
      await evaluate(`new Promise(resolve => {
      const resumed = () => !document.hidden && window.fireSnapshot().time > ${frozen.time}
        ? resolve(true) : requestAnimationFrame(resumed);
      resumed();
    })`),
    );
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    assert(
      await evaluate(`new Promise(resolve => {
        const stopped = () => document.querySelector('[data-effect="emberline"]').dataset.running === 'false'
          ? resolve(!document.querySelector('audio').paused) : requestAnimationFrame(stopped);
        stopped();
      })`),
      'Reduced motion stops decoration without stopping audio',
    );
  } finally {
    if (other) await session.send('Target.closeTarget', { targetId: other });
    await session.send('Target.closeTarget', { targetId });
    await session.detach();
  }
}

module.exports = async function visibility(browser, url, audioBytes) {
  await nativeVisibility(browser, url, audioBytes);
  for (const mode of ['no-js', 'reduced', 'no-webgl']) {
    const context = await browser.newContext({
      javaScriptEnabled: mode !== 'no-js',
      hasTouch: true,
      reducedMotion: mode === 'reduced' ? 'reduce' : 'no-preference',
    });
    try {
      if (mode === 'no-webgl')
        await context.addInitScript(() => {
          const original = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (type, ...args) {
            return type === 'webgl' ? null : original.call(this, type, ...args);
          };
        });
      const page = await context.newPage();
      const images = [];
      page.on('response', (response) => {
        if (response.request().resourceType() === 'image') images.push(response);
      });
      await page.goto(url);
      const header = page.getByRole('banner');
      const intro = header.getByText(
        'Word Made Fire makes short Bible-verse music. Browse its songs here or listen on Suno.',
        { exact: true },
      );
      assert(await header.getByText('Ancient words. Fresh beats.', { exact: true }).isVisible());
      assert(await intro.isVisible());
      assert.equal(
        await intro.getByRole('link', { name: 'listen on Suno', exact: true }).getAttribute('href'),
        playlistUrl,
      );
      assert.doesNotMatch(
        await page.locator('#about').innerText(),
        /Ancient words\.|Fresh beats\.|Word Made Fire makes short Bible-verse music\./,
      );
      await page.waitForFunction(() =>
        [...document.images].every((image) => !image.getAttribute('src') || (image.complete && image.naturalWidth > 0)),
      );
      if (mode === 'reduced') {
        // Covers load when their card scrolls into view, so wait for every on-screen cover first.
        await page.waitForFunction(() =>
          [...document.querySelectorAll('img.song-artwork')].every((image) => {
            const box = image.getBoundingClientRect();
            const onScreen = box.bottom > 0 && box.top < innerHeight;
            return !onScreen || (image.getAttribute('src') && image.complete && image.naturalWidth > 0);
          }),
        );
        assert(
          await page.evaluate(() =>
            [...document.querySelectorAll('img.song-artwork[src]')].every((image) => {
              const box = image.getBoundingClientRect();
              return box.bottom > 0 && box.top < innerHeight;
            }),
          ),
          'Only on-screen song covers load before scrolling',
        );
        const bytes = await Promise.all(images.map(async (response) => (await response.body()).length));
        // The compact header leaves two rows of song art on the first screen. The budget covers the header
        // scene, those covers and the player's now-playing art, which shows a random song (up to 30 KB).
        assert(bytes.reduce((sum, size) => sum + size, 0) <= 200000, 'Fire images before scrolling stay within 200 KB');
        assert.equal(await page.locator('[data-fire-scene] canvas:visible').count(), 0);
      }
      if (mode === 'no-webgl') {
        await page.waitForFunction(() => document.querySelector('[data-effect="pages"]').motionState.error);
        assert.doesNotMatch(await page.locator('body').textContent(), /Static artwork|WebGL unavailable/);
        assert.equal(await header.locator('[data-effect="pages"] canvas:visible').count(), 0);
      }
      if (mode !== 'no-js') {
        await page.locator('.song-card').last().scrollIntoViewIfNeeded();
        await page.waitForFunction(
          () => document.querySelector('.song-card:last-of-type .song-artwork')?.naturalWidth > 0,
        );
      }
      assert(await page.locator('[data-effect="pages"] img').isVisible());
      if (mode === 'no-js') {
        assert(await page.locator('.song-card h3 a').first().isVisible());
        assert.equal(await page.locator('.open-player:visible').count(), 0);
        const details = page.locator('.song-details').first();
        await details.locator('summary').tap();
        assert(await details.evaluate((element) => element.open));
        await details.locator('summary').tap();
        assert(!(await details.evaluate((element) => element.open)));
      }
    } finally {
      await context.close();
    }
  }
};
