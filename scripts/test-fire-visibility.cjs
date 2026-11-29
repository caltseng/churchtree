'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const toolRequire = require('node:module').createRequire(path.join(process.cwd(), 'package.json'));
const { chromium } = toolRequire('playwright');
const { ws: WebSocket } = require(path.join(path.dirname(toolRequire.resolve('playwright-core')), 'lib', 'utilsBundle.js'));
const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

module.exports = async function verifyFireVisibility(url) {
  const profile = fs.mkdtempSync(path.join(__dirname, 'native-visibility-'));
  const child = spawn(chromium.executablePath(), [
    '--headless',
    '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--window-size=1280,850', url
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let socket;
  let send;
  try {
    const debuggerURL = await new Promise((resolve, reject) => {
      let output = '';
      const timeout = setTimeout(() => reject(new Error(`Native Chromium debugger did not start within 20s. stderr: ${output}`)), 20000);
      child.once('error', error => { clearTimeout(timeout); reject(error); });
      child.once('exit', (code, signal) => {
        clearTimeout(timeout);
        reject(new Error(`Native Chromium exited before debugger startup (code=${code}, signal=${signal}). stderr: ${output}`));
      });
      child.stderr.on('data', chunk => {
        output += chunk;
        const match = output.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (match) { clearTimeout(timeout); resolve(match[1]); }
      });
    });
    const host = new URL(debuggerURL).host;
    let target;
    for (let i = 0; i < 50 && !target; i++) {
      const targets = await (await fetch(`http://${host}/json/list`)).json();
      target = targets.find(item => item.type === 'page' && item.url.startsWith(url));
      if (!target) await delay(100);
    }
    assert.ok(target, 'Native preview target missing');
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
    let nextId = 0;
    const pending = new Map();
    socket.on('message', data => {
      const message = JSON.parse(String(data));
      const request = pending.get(message.id);
      if (!request) return;
      clearTimeout(request.timeout); pending.delete(message.id);
      if (message.error) request.reject(new Error(JSON.stringify(message.error)));
      else request.resolve(message.result);
    });
    send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++nextId;
      const timeout = setTimeout(() => { pending.delete(id); reject(new Error(`${method} timed out`)); }, 10000);
      pending.set(id, { resolve, reject, timeout });
      socket.send(JSON.stringify({ id, method, params }));
    });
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
    assert.deepEqual(held.states.map(state => state.transform), hidden.states.map(state => state.transform));
    await send('Target.activateTarget', { targetId: target.id });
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
    return { method: 'Provisioned native Chromium headless over raw CDP; no Playwright focus/visibility emulation; actual tab activation/inactivation, not mocked visibility; exact canvas pixels and timeline freeze.', foreground, hidden, held, restored, advancing };
  } catch (error) {
    console.error('Native visibility check:', error);
    throw error;
  } finally {
    if (send && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ id: 999999, method: 'Browser.close' }));
      await Promise.race([new Promise(resolve => socket.once('close', resolve)), delay(3000)]);
    }
    if (socket) socket.terminate();
    if (child.exitCode === null) {
      await Promise.race([new Promise(resolve => child.once('exit', resolve)), delay(3000)]);
      if (child.exitCode === null) child.kill();
    }
    await fs.promises.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    child.stderr.destroy();
    child.unref();
  }
};
