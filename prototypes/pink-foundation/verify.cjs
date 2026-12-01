'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const output = process.argv[2] || path.resolve(__dirname, '..', '..', '.tmp', 'pink-concepts-check');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function main() {
  await fs.mkdir(output, { recursive: true });
  const targets = await (await fetch('http://localhost:9228/json')).json();
  const target = targets.find(item => item.type === 'page');
  assert(target, 'Isolated Edge page must be available');
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let nextId = 0;
  const pending = new Map();
  const errors = [];
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
    if (!message.id) return;
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    clearTimeout(request.timer);
    if (message.error) request.reject(new Error(JSON.stringify(message.error)));
    else request.resolve(message.result);
  });
  function cdp(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Timed out: ${method} ${JSON.stringify(params)}`)); }, 15000);
      pending.set(id, { resolve, reject, timer });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const response = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (response.exceptionDetails) throw new Error(JSON.stringify(response.exceptionDetails));
    return response.result.value;
  }
  async function key(keyName) {
    const keyCode = { Escape: 27, Tab: 9, ArrowRight: 39, ArrowDown: 40, ArrowLeft: 37, ArrowUp: 38, Home: 36, End: 35, Enter: 13 }[keyName];
    await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: keyName, code: keyName, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: keyName, code: keyName, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode });
    await pause(40);
  }
  async function navigate(page) {
    const url = `http://localhost:4173/${page}`;
    await cdp('Page.navigate', { url });
    for (let attempt = 0; attempt < 50; attempt += 1) {
      await pause(40);
      if (await evaluate(`document.readyState === 'complete' && location.href === ${JSON.stringify(url)}`)) return;
    }
    throw new Error(`Page not ready: ${page}`);
  }
  async function petalPoint(program) {
    return evaluate(`(() => {
      const petal = document.querySelector('.flower-petal[data-program="${program}"]');
      petal.scrollIntoView({block:'center',behavior:'instant'});
      const rect = petal.querySelector('.petal-label').getBoundingClientRect();
      const x = rect.x + rect.width / 2;
      const y = rect.y + rect.height / 2;
      return {x,y,hit:document.elementFromPoint(x,y)?.closest('.flower-petal')?.dataset.program};
    })()`);
  }
  async function verifyFlower(width) {
    const disciplines = ['social', 'education', 'health', 'life', 'community'];
    assert.equal(await evaluate(`document.querySelectorAll('.flower-petal').length`), 5, 'Exactly five interactive petals');
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 });
    for (const program of disciplines) {
      const point = await petalPoint(program);
      assert.equal(point.hit, program, `${program} label is inside its own petal hit target at ${width}`);
      await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y });
      await pause(260);
      assert(await evaluate(`document.querySelector('.flower-petal[aria-expanded="true"]').dataset.program === '${program}' && document.querySelectorAll('.flower-petal[aria-expanded="true"]').length === 1 && document.querySelectorAll('.petal-teaser:not([hidden])').length === 1`), `Trusted hover expands ${program}`);
      const expansion = await evaluate(`(() => {
        const transform = new DOMMatrix(getComputedStyle(document.querySelector('.flower-petal[data-program="${program}"]')).transform);
        return Math.hypot(transform.a, transform.b);
      })()`);
      assert(expansion > 1.07, `${program} visibly expands on hover`);
      await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 });
      await pause(50);
      assert.equal(await evaluate(`document.querySelector('.flower-petal[aria-expanded="true"]').dataset.program`), program, 'Expanded information persists after pointer leaves');
      assert(await evaluate(`document.querySelector('#program-kicker').textContent.toLowerCase().includes(document.querySelector('.flower-petal[aria-expanded="true"]').getAttribute('aria-label').toLowerCase().replace(' and ', ' & '))`), 'Expanded petal drives existing detail panel');
    }
    await evaluate(`document.querySelector('.flower-petal[data-program="social"]').focus()`);
    await key('Tab');
    assert(await evaluate(`document.activeElement.dataset.program === 'education' && document.activeElement.getAttribute('aria-expanded') === 'true' && document.activeElement.matches(':focus-visible') && getComputedStyle(document.activeElement).boxShadow !== 'none'`), 'Tab selects petal and shows visible focus');
    await key('ArrowRight');
    assert.equal(await evaluate(`document.activeElement.dataset.program`), 'health', 'Arrow navigation selects next petal');
    await key('End');
    assert.equal(await evaluate(`document.activeElement.dataset.program`), 'community', 'End reaches last petal');
    await key('Home');
    assert.equal(await evaluate(`document.activeElement.dataset.program`), 'social', 'Home reaches first petal');
    await key('Enter');
    assert.equal(await evaluate(`document.querySelector('.flower-petal[aria-expanded="true"]').dataset.program`), 'social', 'Enter keeps information expanded');
    await evaluate(`document.querySelector('.flower-bloom').addEventListener('pointerdown', event => { window.lastFlowerPointerType = event.pointerType; }); document.activeElement.blur()`);
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    for (const program of disciplines) {
      const point = await petalPoint(program);
      assert.equal(point.hit, program, `${program} has a usable touch target at ${width}`);
      await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: point.x, y: point.y, radiusX: 8, radiusY: 8 }] });
      await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await pause(280);
      assert(await evaluate(`window.lastFlowerPointerType === 'touch' && document.querySelector('.flower-petal[aria-expanded="true"]').dataset.program === '${program}' && !document.querySelector('.flower-petal[data-program="${program}"] .petal-teaser').hidden`), `Trusted touch tap expands ${program}`);
      const dimensions = await evaluate(`(() => { const rect = document.querySelector('.flower-petal[data-program="${program}"]').getBoundingClientRect(); return {width:rect.width,height:rect.height}; })()`);
      assert(dimensions.width >= 44 && dimensions.height >= 44, 'Petals exceed 44px touch target');
    }
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 });
  }
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Page.bringToFront');
  const results = [];
  for (const [width, height] of [[1440, 1000], [390, 844], [844, 390], [320, 740]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 });
    for (const page of ['index.html', 'playground.html', 'futures.html']) {
      await navigate(page);
      await pause(100);
      const layout = await evaluate(`({
        width: innerWidth, scroll: document.documentElement.scrollWidth,
        brokenAnchors: [...document.querySelectorAll('a[href^="#"]')].filter(a => !document.querySelector(a.getAttribute('href'))).map(a => a.outerHTML),
        missingNames: [...document.querySelectorAll('button')].filter(b => !b.getAttribute('aria-label') && !b.textContent.trim()).length,
        title: document.title
      })`);
      assert(layout.scroll <= layout.width + 1, `${page} overflow at ${width}: ${JSON.stringify(layout)}`);
      assert.equal(layout.brokenAnchors.length, 0, `${page} anchor targets`);
      assert.equal(layout.missingNames, 0, `${page} accessible button names`);
      assert.equal(await evaluate(`getComputedStyle(document.documentElement).getPropertyValue('--pink').trim()`), '#cc0066', 'Original website primary pink');
      assert(await evaluate(`[...document.querySelectorAll('.brand-logo img')].every(image => image.complete && image.naturalWidth === 250 && image.naturalHeight === 250 && image.getAttribute('src') === 'pink-logo.png') && document.querySelectorAll('.brand-logo img').length > 0`), 'Original logo loads in every brand position');
      assert.equal(await evaluate(`document.querySelectorAll('a.brand, a.future-brand').length`), 0, 'No recreated wordmarks remain');
      if (page !== 'index.html') {
        console.log(`Checking interactions: ${page} at ${width}`);
        for (const program of ['social', 'education', 'health', 'life', 'community']) {
          const state = await evaluate(`(() => {
            document.querySelector('[data-program="${program}"]').click();
            return { selected: document.querySelectorAll('[data-program][aria-pressed="true"]').length,
              name: document.querySelector('#program-kicker').textContent,
              copy: document.querySelector('#program-copy').textContent,
              selectedKey: document.querySelector('[data-program][aria-pressed="true"]').dataset.program };
          })()`);
          assert.equal(state.selected, 1);
          assert.equal(state.selectedKey, program);
          assert(state.copy.length > 50);
        }
        await evaluate(`document.querySelector('[data-open="program-dialog"]').click()`);
        assert(await evaluate(`document.querySelector('#program-dialog').open && document.querySelectorAll('#activity-steps li').length === 3 && document.querySelector('#activity-title').textContent.includes('thank-you')`));
        await key('Escape');
        assert(await evaluate(`!document.querySelector('#program-dialog').open`), 'Escape closes modal');
        assert(await evaluate(`document.activeElement.dataset.open === 'program-dialog'`), 'Modal restores focus');
        await evaluate(`document.querySelector('[data-open="give-dialog"]').focus(); document.querySelector('[data-open="give-dialog"]').click()`);
        assert(await evaluate(`document.querySelector('#give-dialog').contains(document.activeElement)`), 'Modal receives focus');
        for (let tab = 0; tab < 8; tab += 1) await key('Tab');
        assert(await evaluate(`document.querySelector('#give-dialog').contains(document.activeElement)`), 'Modal traps keyboard focus');
        await evaluate(`document.querySelector('[name="gift"][value="50"]').click(); document.querySelector('#preview-gift').click()`);
        assert(await evaluate(`document.querySelector('.gift-status').textContent.includes('$50') && document.querySelector('.gift-status').textContent.includes('No money was charged')`), 'Demo donation amount and confirmation');
        await key('Escape');
        await evaluate(`document.querySelector('[data-open="story-dialog"]').click()`);
        assert(await evaluate(`document.querySelector('#story-dialog').open && document.querySelector('#story-dialog').textContent.includes('Cheering for Everyone') && document.querySelector('#story-dialog .story-original-credit a').href === 'https://pink.foundation/2026/10/cheering-for-everyone/'`), 'Original story excerpt has direct source credit');
        await key('Escape');
        await evaluate(`(() => {
          const form = document.querySelector('.newsletter');
          const input = form.querySelector('input');
          input.value = 'hello@example.com';
          form.requestSubmit();
        })()`);
        assert(await evaluate(`document.querySelector('.form-status').textContent.includes('hasn’t subscribed') && document.querySelector('.newsletter input').value === ''`), 'Newsletter is a local-only demo');
        assert(await evaluate(`localStorage.length === 0 && sessionStorage.length === 0`), 'No local/session data collected');
        const external = await evaluate(`performance.getEntriesByType('resource').filter(entry => !entry.name.startsWith(location.origin)).map(entry => entry.name)`);
        assert.deepEqual(external, [], 'No external asset or submission requests');
        if (page === 'playground.html') {
          await evaluate(`document.querySelector('#joy-button').click()`);
          assert(await evaluate(`document.querySelector('#joy-status').textContent.includes('BELONG')`), 'Joy interaction announces its result');
          assert.equal(await evaluate(`getComputedStyle(document.querySelector('.play-hero')).backgroundColor`), 'rgb(204, 0, 102)');
          for (const [audience, program] of [['families', 'social'], ['schools', 'education'], ['supporters', 'community']]) {
            await evaluate(`location.hash = '${audience}'`);
            await pause(80);
            assert(await evaluate(`document.querySelector('#audience-breadcrumb').textContent.includes('${audience.toUpperCase()}') && document.querySelectorAll('[data-audience-route][aria-current="location"]').length === 2`), `Audience route: ${audience}`);
            await evaluate(`document.querySelector('[data-open="path-dialog"]').click()`);
            assert(await evaluate(`document.querySelector('#path-dialog').open && document.querySelectorAll('#path-steps li').length === 3 && document.querySelector('#path-kicker').textContent.includes('${audience.toUpperCase()}')`), 'Audience-specific kit');
            await evaluate(`document.querySelector('#path-kit-program').click()`);
            assert.equal(await evaluate(`document.querySelector('[data-program][aria-pressed="true"]').dataset.program`), program, 'Audience kit reaches relevant discipline');
          }
          await evaluate(`location.hash = 'families'`);
          await pause(60);
          await evaluate(`location.hash = 'schools'`);
          await pause(60);
          await evaluate(`history.back()`);
          await pause(130);
          assert(await evaluate(`location.hash === '#families' && document.querySelector('#audience-breadcrumb').textContent.includes('FAMILIES')`), 'Audience browser back restores content');
          await evaluate(`location.hash = 'supporters'`);
          await pause(60);
          await evaluate(`document.querySelector('[data-open="path-dialog"]').click(); document.querySelector('#path-gift').click()`);
          assert(await evaluate(`document.querySelector('#give-dialog').open && !document.querySelector('#path-dialog').open`), 'Supporter path reaches giving demo');
          await key('Escape');
          for (const [entry, program] of [['invitation', 'social'], ['bridge', 'education'], ['together', 'social']]) {
            await evaluate(`document.querySelector('.photo-story-card[data-entry="${entry}"]').click()`);
            assert(await evaluate(`document.querySelector('#library-dialog').open && !document.querySelector('#library-entry-credit').hidden`), 'Playground photo card opens credited real story');
            await evaluate(`document.querySelector('#library-program-link').click()`);
            assert.equal(await evaluate(`document.querySelector('[data-program][aria-pressed="true"]').dataset.program`), program, 'Playground real story reaches connected discipline');
          }
        } else {
          await verifyFlower(width);
          for (const [kind, count] of [['story', 4], ['activity', 1], ['note', 1], ['all', 6]]) {
            await evaluate(`document.querySelector('[data-library-filter="${kind}"]').click()`);
            assert.equal(await evaluate(`document.querySelectorAll('[data-entry]:not([hidden])').length`), count, `Library category ${kind}`);
          }
          for (const [entry, program] of [['invitation', 'social'], ['bridge', 'education'], ['care', 'health'], ['again', 'life'], ['thanks', 'community'], ['together', 'social']]) {
            await evaluate(`document.querySelector('[data-entry="${entry}"]').click()`);
            assert(await evaluate(`document.querySelector('#library-dialog').open && /ILLUSTRATIVE|PINK FOUNDATION ORIGINAL/.test(document.querySelector('#library-entry-kind').textContent)`), `Library entry ${entry} opens with correct source/sample label`);
            if (['invitation', 'bridge', 'together'].includes(entry)) {
              assert(await evaluate(`!document.querySelector('#library-entry-credit').hidden && document.querySelector('#library-original-link').href.startsWith('https://pink.foundation/2026/10/') && document.querySelector('#library-entry-photo').getAttribute('src').endsWith('.jpg')`), 'Published stories carry original photo and direct article link');
            }
            await evaluate(`document.querySelector('#library-program-link').click()`);
            assert.equal(await evaluate(`document.querySelector('[data-program][aria-pressed="true"]').dataset.program`), program, `Library entry ${entry} links to correct discipline`);
          }
          await evaluate(`document.querySelector('.related-library').click()`);
          assert.equal(await evaluate(`document.querySelectorAll('[data-entry]:not([hidden])').length`), 2, 'Program connects to related library entries');
          assert(await evaluate(`!document.querySelector('#clear-library-topic').hidden && document.querySelector('#library-count').textContent.includes('Socialization')`), 'Related content topic is visible');
          await evaluate(`document.querySelector('#clear-library-topic').click()`);
          assert.equal(await evaluate(`document.querySelectorAll('[data-entry]:not([hidden])').length`), 6, 'Topic filter clears');
        }
        await evaluate(`document.querySelector('[data-program="social"]').click(); document.activeElement.blur(); window.scrollTo({top:0,behavior:'instant'})`);
        assert(await evaluate(`document.querySelector('.original-mission').textContent === 'Every child deserves the chance to live a happy, healthy and successful life.'`), 'Original mission copied verbatim');
        assert(await evaluate(`document.querySelector('#program-source a').href.endsWith('/core-discipline-socialization/') && document.querySelector('#program-copy').textContent.startsWith('At pre-school ages, 3 to 7 years old,')`), 'Original discipline copy has a precise source');
        await evaluate(`document.querySelectorAll('img[loading="lazy"]').forEach(image => image.loading='eager')`);
        await pause(150);
        assert(await evaluate(`[...document.querySelectorAll('img[src$=".jpg"]')].every(image => image.complete && image.naturalWidth > 0) && document.querySelectorAll('img[src$=".jpg"]').length >= 3`), 'Original website photos load locally without broken images');
      }
      if (width === 1440 || width === 390) {
        await pause(150);
        const capture = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height, scale: 1 } });
        await fs.writeFile(path.join(output, `${page.replace('.html', '')}-${width}.png`), Buffer.from(capture.data, 'base64'));
        if (page !== 'index.html') {
          await evaluate(`document.querySelector('${page === 'playground.html' ? '.audience-hub' : '.story-library'}').scrollIntoView({behavior:'instant'})`);
          await pause(80);
          const journey = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
          await fs.writeFile(path.join(output, `${page.replace('.html', '')}-journey-${width}.png`), Buffer.from(journey.data, 'base64'));
          if (page === 'futures.html') {
            await evaluate(`document.querySelector('#programs').scrollIntoView({behavior:'instant'})`);
            const flowerBounds = await evaluate(`(() => { const rect = document.querySelector('#programs').getBoundingClientRect(); return {x:0,y:rect.y + scrollY,width:innerWidth,height:Math.ceil(rect.height),scale:1}; })()`);
            const flower = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: flowerBounds });
            await fs.writeFile(path.join(output, `futures-flower-${width}.png`), Buffer.from(flower.data, 'base64'));
          }
        }
      }
      results.push(`${page} ${width}×${height}: original PNG logo, #CC0066 pink, layout, anchors${page === 'index.html' ? '' : ', 5 program selections, activity/story/giving dialogs, keyboard focus, newsletter, no external requests, sourced mission and program copy, 3 original-photo stories with credits'}${page === 'playground.html' ? ', 3 audience routes and tailored kits, relevant program links, browser back' : page === 'futures.html' ? ', five-petal trusted hover/keyboard/touch, persistent expansion, 4 library filters, 3 published stories + 3 labeled samples, two-way program/topic discovery' : ''} OK`);
    }
    await navigate('playground.html#schools');
    assert(await evaluate(`document.querySelector('#audience-breadcrumb').textContent.includes('SCHOOLS')`), 'Direct audience deep link initializes school journey');
    results.push('Audience school deep link initializes correct content: OK');
  }
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await navigate('playground.html');
  assert(await evaluate(`matchMedia('(prefers-reduced-motion: reduce)').matches && getComputedStyle(document.documentElement).scrollBehavior === 'auto'`), 'Reduced motion respected');
  await evaluate(`document.querySelector('#joy-button').click()`);
  assert.equal(await evaluate(`document.querySelector('.play-art').getAnimations().length`), 0, 'No joy animation under reduced motion');
  await navigate('futures.html');
  await evaluate(`document.querySelector('.flower-petal[data-program="health"]').focus()`);
  assert(await evaluate(`document.querySelector('.flower-petal[data-program="health"]').getAttribute('aria-expanded') === 'true' && getComputedStyle(document.querySelector('.flower-petal')).transitionDuration === '0s' && document.querySelector('.flower-petal[data-program="health"]').getAnimations().length === 0`), 'Reduced motion removes flower transitions without losing expanded info');
  assert.deepEqual(errors, [], 'No browser JavaScript exceptions');
  results.push('Reduced-motion support and zero browser JS exceptions: OK');
  await fs.writeFile(path.join(output, 'verification.txt'), results.join('\n') + '\n');
  console.log(results.join('\n'));
  socket.close();
}
main().catch(error => { console.error(error); process.exit(1); });
