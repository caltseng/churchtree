'use strict';
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

module.exports = async function verifyFireVisibility(url) {
  // Use the repository's standard platform-aware launcher, without flags that suppress real background behavior.
  const browser = await chromium.launch({
    channel: 'chromium',
    args: ['--window-size=1280,850'],
    headless: true,
    timeout: 20000,
    ignoreDefaultArgs: ['--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding']
  });
  try {
    const browserSession = await browser.newBrowserCDPSession();
    // Default-context targets are native tabs, not Playwright pages with forced focus emulation.
    const target = await browserSession.send('Target.createTarget', {url: 'about:blank'});
    const {sessionId} = await browserSession.send('Target.attachToTarget', {targetId: target.targetId, flatten: false});
    let nextId = 0;
    const pending = new Map();
    browserSession.on('Target.receivedMessageFromTarget', event => {
      if (event.sessionId !== sessionId) return;
      const message = JSON.parse(event.message);
      const request = pending.get(message.id);
      if (!request) return;
      clearTimeout(request.timeout);
      pending.delete(message.id);
      if (message.error) request.reject(new Error(JSON.stringify(message.error)));
      else request.resolve(message.result);
    });
    const send = (method, params = {}) => {
      if (method.startsWith('Target.')) return browserSession.send(method, params);
      return new Promise((resolve, reject) => {
        const id = ++nextId;
        const timeout = setTimeout(() => { pending.delete(id); reject(new Error(`${method} timed out`)); }, 10000);
        pending.set(id, {resolve, reject, timeout});
        browserSession.send('Target.sendMessageToTarget', {sessionId, message: JSON.stringify({id, method, params})}).catch(error => {
          clearTimeout(timeout);
          pending.delete(id);
          reject(error);
        });
      });
    };
    await send('Page.enable');
    await send('Page.navigate', { url });
    await send('Page.bringToFront');
    const read = async () => {
      const result = await send('Runtime.evaluate', { returnByValue: true, expression: `JSON.stringify({url:location.href,title:document.title,ready:document.readyState,hidden:document.hidden,visibility:document.visibilityState,states:[...document.querySelectorAll('[data-fire-scene]')].map(c=>({id:c.dataset.effect,running:c.dataset.running,time:c.motionState?.time,pixels:[...c.querySelectorAll('canvas')].map(canvas=>canvas.toDataURL())}))})` });
      assert.ok(!result.exceptionDetails, 'Native page evaluation failed');
      return JSON.parse(result.result.value);
    };
    let foreground;
    for (let i = 0; i < 50; i++) {
      foreground = await read();
      if (foreground.states.length === 2 && foreground.states.every(state => state.running === 'true')) break;
      await delay(100);
    }
    assert.equal(foreground.hidden, false);
    assert.equal(foreground.states.length, 2, JSON.stringify(foreground));
    assert.equal(foreground.states[0].running, 'true');
    await send('Page.bringToFront');
    await send('Page.captureScreenshot', { format: 'png' });
    for (let i = 0; i < 50; i++) {
      await delay(100);
      foreground = await read();
      if (foreground.states.every(state => state.time > 0)) break;
    }
    assert.ok(foreground.states.every(state => state.time > 0));
    const other = await send('Target.createTarget', { url: 'about:blank' });
    await send('Target.activateTarget', { targetId: other.targetId });
    let hidden;
    for (let i = 0; i < 50; i++) {
      hidden = await read();
      if (hidden.hidden) break;
      await delay(100);
    }
    assert.equal(hidden.hidden, true, 'Actual inactive Chromium tab must report hidden visibility');
    assert.ok(hidden.states.every(state => state.running === 'false'));
    await delay(500);
    const held = await read();
    assert.deepEqual(held.states.map(state => state.time), hidden.states.map(state => state.time));
    assert.deepEqual(held.states.map(state => state.pixels), hidden.states.map(state => state.pixels));
    await send('Target.activateTarget', { targetId: target.targetId });
    await send('Target.closeTarget', { targetId: other.targetId });
    let restored;
    for (let i = 0; i < 50; i++) {
      restored = await read();
      if (!restored.hidden && restored.states[0].running === 'true') break;
      await delay(100);
    }
    assert.equal(restored.hidden, false);
    assert.equal(restored.states[0].running, 'true');
    await delay(250);
    const advancing = await read();
    assert.ok(advancing.states[0].time > restored.states[0].time);
    for (const snapshot of [foreground, hidden, held, restored, advancing]) snapshot.states.forEach(state => {
      state.pixelHashes = state.pixels.map(pixels => require('node:crypto').createHash('sha256').update(pixels).digest('hex'));
      delete state.pixels;
    });
    return { method: 'Provisioned Chromium with repository-standard Playwright platform launcher; native CDP Target activation/inactivation with background overrides removed; no mocked visibility or focus emulation; exact canvas pixels and timeline freeze.', foreground, hidden, held, restored, advancing };
  } catch (error) {
    console.error('Native visibility check:', error);
    throw error;
  } finally {
    await browser.close();
  }
};
