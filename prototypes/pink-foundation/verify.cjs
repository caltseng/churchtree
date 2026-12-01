'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const output = process.argv[2] || path.resolve(__dirname, '..', '..', '.tmp', 'pink-concepts-check');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let testTargetId;

async function main() {
  await fs.mkdir(output, { recursive: true });
  const response = await fetch('http://localhost:9228/json/new?about:blank', { method: 'PUT' });
  assert(response.ok, 'Isolated Edge page must be available');
  const target = await response.json();
  testTargetId = target.id;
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
      await evaluate(`(async () => {
        await new Promise(requestAnimationFrame);
        const petal = document.querySelector('.flower-petal[data-program="${program}"]');
        await Promise.all(petal.getAnimations().map(animation => animation.finished));
      })()`);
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
  async function clickSlideshowControl(selector, touch = false) {
    const point = await evaluate(`(() => {
      const button = document.querySelector(${JSON.stringify(selector)});
      button.scrollIntoView({block:'center',behavior:'instant'});
      const rect = button.getBoundingClientRect();
      return {x:rect.x + rect.width / 2,y:rect.y + rect.height / 2};
    })()`);
    if (touch) {
      await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
      await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...point });
      await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point });
    }
    await pause(80);
  }
  async function verifySlideshow(width) {
    const activeIndex = () => evaluate(`[...document.querySelectorAll('.hero-slide')].findIndex(slide => slide.getAttribute('aria-hidden') === 'false')`);
    const slideCount = await evaluate(`document.querySelectorAll('.hero-slide').length`);
    assert(slideCount >= 3, 'Slideshow includes existing and supplied photographs');
    assert(await evaluate(`['pink-arts-and-crafts.jpg','pink-courtyard.jpg'].every(src => document.querySelector('.hero-slide img[src="' + src + '"]'))`), 'Both supplied photographs are included');
    assert(await evaluate(`[...document.querySelectorAll('.hero-slideshow-controls button')].every(button => { const r = button.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; })`), `Slideshow touch targets at ${width}`);
    const frameHeight = await evaluate(`document.querySelector('#hero-photos').getBoundingClientRect().height`);
    await clickSlideshowControl('[data-slide-next]');
    await key('Home');
    assert.equal(await activeIndex(), 0, 'Home selects first photo');
    assert(await evaluate(`getComputedStyle(document.querySelector('[data-play-icon]')).display !== 'none' && getComputedStyle(document.querySelector('[data-pause-icon]')).display === 'none'`), 'Paused slideshow shows the Play icon');
    await clickSlideshowControl('[data-slide-previous]');
    assert.equal(await activeIndex(), slideCount - 1, 'Previous wraps to last photo');
    await clickSlideshowControl('[data-slide-next]');
    assert.equal(await activeIndex(), 0, 'Next wraps to first photo');
    for (let index = 0; index < slideCount; index += 1) {
      const state = await evaluate(`(() => {
        const slide = document.querySelector('.hero-slide[aria-hidden="false"]');
        const image = slide.querySelector('img');
        return { count:document.querySelectorAll('.hero-slide[aria-hidden="false"]').length,
          loaded:image.complete && image.naturalWidth > 0, alt:image.alt,
          source:slide.dataset.source || null, href:document.querySelector('#hero-photo-credit a')?.href || null,
          credit:document.querySelector('#hero-photo-credit').textContent,
          expectedCredit:slide.dataset.credit,
          caption:document.querySelector('#hero-photo-description').textContent,
          expectedCaption:slide.dataset.caption,
          announced:document.querySelector('#hero-slide-status').textContent };
      })()`);
      assert.equal(state.count, 1, 'Exactly one slide exposed to assistive technology');
      assert(state.loaded && state.alt.length > 10, 'Current photo loads with descriptive alt text');
      assert.equal(state.href, state.source, 'Credit links belong only to the current photo');
      assert(state.credit.includes(state.expectedCredit), 'Current photo has the right attribution');
      assert.equal(state.caption, state.expectedCaption, 'Visible caption follows the current photo');
      assert(state.announced.includes(state.alt), 'Manual navigation announces current photo');
      assert(Math.abs(await evaluate(`document.querySelector('#hero-photos').getBoundingClientRect().height`) - frameHeight) < 1, 'Changing photos does not shift layout');
      await clickSlideshowControl('[data-slide-next]');
    }
    await key('End');
    assert.equal(await activeIndex(), slideCount - 1, 'End selects last photo');
    await key('ArrowRight');
    assert.equal(await activeIndex(), 0, 'Keyboard next wraps');
    await key('ArrowLeft');
    assert.equal(await activeIndex(), slideCount - 1, 'Keyboard previous wraps');
    assert(await evaluate(`document.querySelector('.hero-slideshow-controls').contains(document.activeElement) && getComputedStyle(document.activeElement).outlineStyle !== 'none'`), 'Slideshow keyboard focus remains visible');
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await clickSlideshowControl('[data-slide-next]', true);
    assert.equal(await activeIndex(), 0, 'Trusted touch advances photo');
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    assert(await evaluate(`!document.querySelector('.hero-slideshow .story-note') && document.querySelector('#about .story-note') && document.querySelector('.hero-photo-caption').getBoundingClientRect().top >= document.querySelector('#hero-photos').getBoundingClientRect().bottom && document.querySelector('.hero-slideshow-controls').getBoundingClientRect().top >= document.querySelector('.hero-photo-caption').getBoundingClientRect().bottom`), 'Captions and controls are below photos; yellow story note is in the next section');
    if (width === 1440) {
      await clickSlideshowControl('[data-slideshow-toggle]');
      await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 });
      assert.equal(await evaluate(`document.querySelector('[data-slideshow-toggle]').getAttribute('aria-label')`), 'Pause photo slideshow', 'Trusted Play click starts rotation despite focus pausing');
      assert(await evaluate(`getComputedStyle(document.querySelector('[data-pause-icon]')).display !== 'none' && getComputedStyle(document.querySelector('[data-play-icon]')).display === 'none'`), 'Rotating slideshow shows the Pause icon');
      const beforeAuto = await activeIndex();
      const deadline = Date.now() + 9000;
      while (await activeIndex() === beforeAuto && Date.now() < deadline) await pause(80);
      const afterAuto = await activeIndex();
      if (afterAuto === beforeAuto) {
        const state = await evaluate(`({rotationRequested,pointerInside,visible,hidden:document.hidden,viewport:[innerWidth,innerHeight],rect:slideshow.getBoundingClientRect().toJSON(),focus:document.activeElement.outerHTML,dialogs:document.querySelectorAll('dialog[open]').length})`);
        assert.fail(`Photos did not automatically advance: ${JSON.stringify(state)}`);
      }
      const hoverPoint = await evaluate(`(() => { const r = document.querySelector('#hero-photos').getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height*.45}; })()`);
      await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', ...hoverPoint });
      const beforeHover = await activeIndex();
      await pause(6300);
      assert.equal(await activeIndex(), beforeHover, 'Hover pauses rotation');
      await evaluate(`document.activeElement.blur()`);
      await clickSlideshowControl('[data-slideshow-toggle]');
      assert.equal(await evaluate(`document.querySelector('[data-slideshow-toggle]').getAttribute('aria-label')`), 'Play photo slideshow', 'Trusted Pause click does not restart rotation on focus');
      await clickSlideshowControl('[data-slideshow-toggle]');
      await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 });
      await key('Tab');
      assert.equal(await evaluate(`document.querySelector('[data-slideshow-toggle]').getAttribute('aria-label')`), 'Play photo slideshow', 'Tabbing to a different slideshow control pauses rotation');
      const beforeFocus = await activeIndex();
      await pause(6300);
      assert.equal(await activeIndex(), beforeFocus, 'Focused slideshow stays paused until explicit Play');
    }
    await evaluate(`document.querySelector('[data-slide-next]').focus()`);
    await key('Home');
    // Full-page capture can alter headless viewport visibility; capture after timing checks.
    if (width === 1440 || width === 390) {
      for (const index of [1, 2]) {
        await key('ArrowRight');
        await pause(750);
        const bounds = await evaluate(`(() => { const r = document.querySelector('.hero-slideshow').getBoundingClientRect(); return {x:0,y:r.y + scrollY,width:innerWidth,height:Math.ceil(r.height),scale:1}; })()`);
        const capture = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: bounds });
        await fs.writeFile(path.join(output, `futures-supplied-${index}-${width}.png`), Buffer.from(capture.data, 'base64'));
      }
      await key('Home');
    }
  }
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
      assert.equal(layout.width, width, 'Browser uses the requested viewport width');
      assert(layout.scroll <= layout.width + 1, `${page} overflow at ${width}: ${JSON.stringify(layout)}`);
      assert.equal(layout.brokenAnchors.length, 0, `${page} anchor targets`);
      assert.equal(layout.missingNames, 0, `${page} accessible button names`);
      assert.equal(await evaluate(`getComputedStyle(document.documentElement).getPropertyValue('--pink').trim()`), '#cc0066', 'Original website primary pink');
      assert(await evaluate(`[...document.querySelectorAll('.brand-logo img')].every(image => image.complete && image.naturalWidth === 250 && image.naturalHeight === 250 && image.getAttribute('src') === 'pink-logo.png') && document.querySelectorAll('.brand-logo img').length > 0`), 'Original logo loads in every brand position');
      assert.equal(await evaluate(`document.querySelectorAll('a.brand, a.future-brand').length`), 0, 'No recreated wordmarks remain');
      if (page === 'futures.html') {
        assert(await evaluate(`[...document.querySelectorAll('.future-give')].every(button => button.textContent.trim() === 'Give' && getComputedStyle(button).backgroundColor === 'rgb(204, 0, 102)' && parseFloat(getComputedStyle(button).fontSize) >= 18 && button.getBoundingClientRect().height >= 44)`), 'Give buttons use the original bright pink, concise larger label and touch targets');
        await verifySlideshow(width);
      }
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
      results.push(`${page} ${width}×${height}: original PNG logo, #CC0066 pink, layout, anchors${page === 'index.html' ? '' : ', 5 program selections, activity/story/giving dialogs, keyboard focus, newsletter, no external requests, sourced mission and program copy, 3 original-photo stories with credits'}${page === 'playground.html' ? ', 3 audience routes and tailored kits, relevant program links, browser back' : page === 'futures.html' ? ', hero slideshow with both supplied photos, current-photo credits, trusted mouse/keyboard/touch navigation, five-petal trusted hover/keyboard/touch, persistent expansion, 4 library filters, 3 published stories + 3 labeled samples, two-way program/topic discovery' : ''} OK`);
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
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await navigate('futures.html');
  await evaluate(`document.querySelector('.hero-slideshow').scrollIntoView({block:'center',behavior:'instant'})`);
  assert(await evaluate(`document.querySelector('[data-slideshow-toggle]').getAttribute('aria-label') === 'Play photo slideshow' && getComputedStyle(document.querySelector('.hero-slide')).transitionDuration === '0s'`), 'Reduced motion starts slideshow paused without crossfade');
  await pause(6300);
  assert(await evaluate(`document.querySelector('.hero-slide[aria-hidden="false"]').getAttribute('aria-label').startsWith('1 of ')`), 'Reduced-motion slideshow does not automatically advance');
  await clickSlideshowControl('[data-slide-next]');
  assert(await evaluate(`document.querySelector('.hero-slide[aria-hidden="false"] img').getAttribute('src') === 'pink-arts-and-crafts.jpg' && document.querySelector('.hero-slide').getAnimations().length === 0`), 'Reduced-motion manual navigation still works without animation');
  await evaluate(`document.querySelector('.flower-petal[data-program="health"]').focus()`);
  assert(await evaluate(`document.querySelector('.flower-petal[data-program="health"]').getAttribute('aria-expanded') === 'true' && getComputedStyle(document.querySelector('.flower-petal')).transitionDuration === '0s' && document.querySelector('.flower-petal[data-program="health"]').getAnimations().length === 0`), 'Reduced motion removes flower transitions without losing expanded info');
  assert.deepEqual(errors, [], 'No browser JavaScript exceptions');
  results.push('Six-second automatic slideshow rotation, hover/focus/pause controls, reduced-motion support and zero browser JS exceptions: OK');
  await fs.writeFile(path.join(output, 'verification.txt'), results.join('\n') + '\n');
  console.log(results.join('\n'));
  socket.close();
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (!testTargetId) return;
  const response = await fetch(`http://localhost:9228/json/close/${testTargetId}`);
  assert(response.ok, 'Isolated verification page closes');
}).catch(error => { console.error('Verification cleanup failed:', error); process.exitCode = 1; });
