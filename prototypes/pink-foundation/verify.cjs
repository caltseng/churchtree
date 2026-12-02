'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const content = require('./foundation-content.js');
const output = process.argv[2] || path.resolve(__dirname, '..', '..', '.tmp', 'pink-concepts-check');
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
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
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown')
      errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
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
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Timed out: ${method} ${JSON.stringify(params)}`));
      }, 15000);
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
    const keyCode = {
      Escape: 27,
      Tab: 9,
      ArrowRight: 39,
      ArrowDown: 40,
      ArrowLeft: 37,
      ArrowUp: 38,
      Home: 36,
      End: 35,
      Enter: 13,
    }[keyName];
    await cdp('Input.dispatchKeyEvent', {
      type: keyName === 'Enter' ? 'keyDown' : 'rawKeyDown',
      key: keyName,
      code: keyName,
      text: keyName === 'Enter' ? '\r' : undefined,
      windowsVirtualKeyCode: keyCode,
      nativeVirtualKeyCode: keyCode,
    });
    await cdp('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: keyName,
      code: keyName,
      windowsVirtualKeyCode: keyCode,
      nativeVirtualKeyCode: keyCode,
    });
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
    return evaluate(`(async () => {
      const petal = document.querySelector('.flower-petal[data-program="${program}"]');
      petal.scrollIntoView({block:'center',behavior:'instant'});
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      await Promise.all(document.querySelector('.flower-bloom').getAnimations({subtree:true}).map(animation => animation.finished));
      const rect = petal.querySelector('.petal-label').getBoundingClientRect();
      const x = rect.x + rect.width / 2;
      const y = rect.y + rect.height / 2;
      return {x,y,scroll:scrollY,hit:document.elementFromPoint(x,y)?.closest('.flower-petal')?.dataset.program};
    })()`);
  }
  async function verifyFlower(width) {
    const disciplines = ['social', 'education', 'health', 'life', 'community'];
    assert.equal(
      await evaluate(`document.querySelectorAll('.flower-petal').length`),
      5,
      'Exactly five interactive petals',
    );
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 });
    for (const program of disciplines) {
      const point = await petalPoint(program);
      assert.equal(point.hit, program, `${program} label is inside its own petal hit target at ${width}`);
      await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y });
      for (let attempt = 0; attempt < 20; attempt += 1) {
        if (
          await evaluate(
            `document.querySelector('.flower-petal[aria-expanded="true"]').dataset.program === '${program}'`,
          )
        )
          break;
        await pause(50);
      }
      await evaluate(`(async () => {
        await new Promise(requestAnimationFrame);
        const petal = document.querySelector('.flower-petal[data-program="${program}"]');
        await Promise.all(petal.getAnimations().map(animation => animation.finished));
      })()`);
      const hoverState = await evaluate(
        `({selected:document.querySelector('.flower-petal[aria-expanded="true"]').dataset.program,expanded:document.querySelectorAll('.flower-petal[aria-expanded="true"]').length,teasers:document.querySelectorAll('.petal-teaser:not([hidden])').length,hit:document.elementFromPoint(${point.x},${point.y})?.closest('.flower-petal')?.dataset.program,hovered:document.querySelector('.flower-petal:hover')?.dataset.program,viewport:[innerWidth,innerHeight,visualViewport.scale,visualViewport.offsetTop],scroll:scrollY})`,
      );
      assert(
        hoverState.selected === program && hoverState.expanded === 1 && hoverState.teasers === 1,
        `Trusted hover expands ${program}: ${JSON.stringify({ point, hoverState })}`,
      );
      const expansion = await evaluate(`(() => {
        const transform = new DOMMatrix(getComputedStyle(document.querySelector('.flower-petal[data-program="${program}"]')).transform);
        return Math.hypot(transform.a, transform.b);
      })()`);
      assert(expansion > 1.07, `${program} visibly expands on hover`);
      await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 });
      await pause(50);
      assert.equal(
        await evaluate(`document.querySelector('.flower-petal[aria-expanded="true"]').dataset.program`),
        program,
        'Expanded information persists after pointer leaves',
      );
      assert(
        await evaluate(
          `document.querySelector('#program-kicker').textContent.toLowerCase().includes(document.querySelector('.flower-petal[aria-expanded="true"]').getAttribute('aria-label').toLowerCase().replace(' and ', ' & '))`,
        ),
        'Expanded petal drives existing detail panel',
      );
    }
    await evaluate(`document.querySelector('.flower-petal[data-program="social"]').focus()`);
    await key('Tab');
    assert(
      await evaluate(
        `document.activeElement.dataset.program === 'education' && document.activeElement.getAttribute('aria-expanded') === 'true' && document.activeElement.matches(':focus-visible') && getComputedStyle(document.activeElement).boxShadow !== 'none'`,
      ),
      'Tab selects petal and shows visible focus',
    );
    await key('ArrowRight');
    assert.equal(
      await evaluate(`document.activeElement.dataset.program`),
      'health',
      'Arrow navigation selects next petal',
    );
    await key('End');
    assert.equal(await evaluate(`document.activeElement.dataset.program`), 'community', 'End reaches last petal');
    await key('Home');
    assert.equal(await evaluate(`document.activeElement.dataset.program`), 'social', 'Home reaches first petal');
    await key('Enter');
    assert.equal(
      await evaluate(`document.querySelector('.flower-petal[aria-expanded="true"]').dataset.program`),
      'social',
      'Enter keeps information expanded',
    );
    await evaluate(
      `document.querySelector('.flower-bloom').addEventListener('pointerdown', event => { window.lastFlowerPointerType = event.pointerType; }); document.activeElement.blur()`,
    );
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    for (const program of disciplines) {
      const point = await petalPoint(program);
      assert.equal(point.hit, program, `${program} has a usable touch target at ${width}`);
      await cdp('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: point.x, y: point.y, radiusX: 8, radiusY: 8 }],
      });
      await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await pause(280);
      assert(
        await evaluate(
          `window.lastFlowerPointerType === 'touch' && document.querySelector('.flower-petal[aria-expanded="true"]').dataset.program === '${program}' && !document.querySelector('.flower-petal[data-program="${program}"] .petal-teaser').hidden`,
        ),
        `Trusted touch tap expands ${program}`,
      );
      const dimensions = await evaluate(
        `(() => { const rect = document.querySelector('.flower-petal[data-program="${program}"]').getBoundingClientRect(); return {width:rect.width,height:rect.height}; })()`,
      );
      assert(dimensions.width >= 44 && dimensions.height >= 44, 'Petals exceed 44px touch target');
    }
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 });
  }
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Page.bringToFront');
  async function clickSlideshowControl(selector, touch = false) {
    const point = await evaluate(`(async () => {
      const button = document.querySelector(${JSON.stringify(selector)});
      button.scrollIntoView({block:'center',behavior:'instant'});
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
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
    const activeIndex = () =>
      evaluate(
        `[...document.querySelectorAll('.hero-slide')].findIndex(slide => slide.getAttribute('aria-hidden') === 'false')`,
      );
    const slideCount = await evaluate(`document.querySelectorAll('.hero-slide').length`);
    assert(slideCount >= 3, 'Slideshow includes existing and supplied photographs');
    assert(
      await evaluate(
        `['pink-arts-and-crafts.jpg','pink-courtyard.jpg'].every(src => document.querySelector('.hero-slide img[src="' + src + '"]'))`,
      ),
      'Both supplied photographs are included',
    );
    assert(
      await evaluate(
        `[...document.querySelectorAll('.hero-slideshow-controls button')].every(button => { const r = button.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; })`,
      ),
      `Slideshow touch targets at ${width}`,
    );
    const frameHeight = await evaluate(`document.querySelector('#hero-photos').getBoundingClientRect().height`);
    await clickSlideshowControl('[data-slide-next]');
    await key('Home');
    assert.equal(await activeIndex(), 0, 'Home selects first photo');
    assert(
      await evaluate(
        `getComputedStyle(document.querySelector('[data-play-icon]')).display !== 'none' && getComputedStyle(document.querySelector('[data-pause-icon]')).display === 'none'`,
      ),
      'Paused slideshow shows the Play icon',
    );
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
      assert(
        Math.abs(
          (await evaluate(`document.querySelector('#hero-photos').getBoundingClientRect().height`)) - frameHeight,
        ) < 1,
        'Changing photos does not shift layout',
      );
      await clickSlideshowControl('[data-slide-next]');
    }
    await key('End');
    assert.equal(await activeIndex(), slideCount - 1, 'End selects last photo');
    await key('ArrowRight');
    assert.equal(await activeIndex(), 0, 'Keyboard next wraps');
    await key('ArrowLeft');
    assert.equal(await activeIndex(), slideCount - 1, 'Keyboard previous wraps');
    assert(
      await evaluate(
        `document.querySelector('.hero-slideshow-controls').contains(document.activeElement) && getComputedStyle(document.activeElement).outlineStyle !== 'none'`,
      ),
      'Slideshow keyboard focus remains visible',
    );
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await clickSlideshowControl('[data-slide-next]', true);
    assert.equal(await activeIndex(), 0, 'Trusted touch advances photo');
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    assert(
      await evaluate(
        `!document.querySelector('.hero-slideshow .story-note') && document.querySelector('#about .story-note') && document.querySelector('.hero-photo-caption').getBoundingClientRect().top >= document.querySelector('#hero-photos').getBoundingClientRect().bottom && document.querySelector('.hero-slideshow-controls').getBoundingClientRect().top >= document.querySelector('.hero-photo-caption').getBoundingClientRect().bottom`,
      ),
      'Captions and controls are below photos; yellow story note is in the next section',
    );
    if (width === 1440) {
      await clickSlideshowControl('[data-slideshow-toggle]');
      await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 });
      assert.equal(
        await evaluate(`document.querySelector('[data-slideshow-toggle]').getAttribute('aria-label')`),
        'Pause photo slideshow',
        'Trusted Play click starts rotation despite focus pausing',
      );
      assert(
        await evaluate(
          `getComputedStyle(document.querySelector('[data-pause-icon]')).display !== 'none' && getComputedStyle(document.querySelector('[data-play-icon]')).display === 'none'`,
        ),
        'Rotating slideshow shows the Pause icon',
      );
      const beforeAuto = await activeIndex();
      const deadline = Date.now() + 9000;
      while ((await activeIndex()) === beforeAuto && Date.now() < deadline) await pause(80);
      const afterAuto = await activeIndex();
      if (afterAuto === beforeAuto) {
        const state = await evaluate(
          `({rotationRequested,pointerInside,visible,hidden:document.hidden,viewport:[innerWidth,innerHeight],rect:slideshow.getBoundingClientRect().toJSON(),focus:document.activeElement.outerHTML,dialogs:document.querySelectorAll('dialog[open]').length})`,
        );
        assert.fail(`Photos did not automatically advance: ${JSON.stringify(state)}`);
      }
      const hoverPoint = await evaluate(
        `(() => { const r = document.querySelector('#hero-photos').getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height*.45}; })()`,
      );
      await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', ...hoverPoint });
      const beforeHover = await activeIndex();
      await pause(6300);
      assert.equal(await activeIndex(), beforeHover, 'Hover pauses rotation');
      await evaluate(`document.activeElement.blur()`);
      await clickSlideshowControl('[data-slideshow-toggle]');
      assert.equal(
        await evaluate(`document.querySelector('[data-slideshow-toggle]').getAttribute('aria-label')`),
        'Play photo slideshow',
        'Trusted Pause click does not restart rotation on focus',
      );
      await clickSlideshowControl('[data-slideshow-toggle]');
      await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 });
      await key('Tab');
      assert.equal(
        await evaluate(`document.querySelector('[data-slideshow-toggle]').getAttribute('aria-label')`),
        'Play photo slideshow',
        'Tabbing to a different slideshow control pauses rotation',
      );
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
        const bounds = await evaluate(
          `(() => { const r = document.querySelector('.hero-slideshow').getBoundingClientRect(); return {x:0,y:r.y + scrollY,width:innerWidth,height:Math.ceil(r.height),scale:1}; })()`,
        );
        const capture = await cdp('Page.captureScreenshot', {
          format: 'png',
          captureBeyondViewport: true,
          clip: bounds,
        });
        await fs.writeFile(
          path.join(output, `futures-supplied-${index}-${width}.png`),
          Buffer.from(capture.data, 'base64'),
        );
      }
      await key('Home');
    }
  }
  async function verifySocialIcons() {
    const links = await evaluate(`(() => {
      return [...document.querySelector('.foundation-footer .social-links').querySelectorAll('a')].map(link => ({
        label:link.getAttribute('aria-label'), title:link.title, href:link.href,
        width:link.getBoundingClientRect().width, height:link.getBoundingClientRect().height,
        icon:!!link.querySelector('svg[aria-hidden="true"] path[d]'), text:link.textContent.trim(),
        target:link.target, rel:link.rel
      }));
    })()`);
    assert.deepEqual(
      links.map((link) => [link.label, link.title, link.href]),
      content.social.map((item) => [item.label, item.label, item.url]),
      'Icons preserve all four social destinations, accessible names and tooltips',
    );
    assert(
      links.every(
        (link) =>
          link.icon &&
          link.width >= 44 &&
          link.height >= 44 &&
          link.target === '_blank' &&
          link.rel.includes('noopener'),
      ),
      'Social icons have native 44px links and safe external targets',
    );
    assert.deepEqual(
      links.map((link) => link.text),
      ['', 'BG', '', ''],
      'Social labels become icons, with only a small badge distinguishing Facebook Bulgaria',
    );
    await evaluate(`document.querySelector('.foundation-footer .social-links a').focus()`);
    await key('Tab');
    assert(
      await evaluate(
        `document.activeElement.getAttribute('aria-label') === 'Facebook Bulgaria' && document.activeElement.matches(':focus-visible') && getComputedStyle(document.activeElement).outlineStyle !== 'none'`,
      ),
      'Social icons have native keyboard navigation and a visible focus ring',
    );
  }
  async function verifyCommunityMap(width, context) {
    assert.deepEqual(
      await evaluate(`[...document.querySelectorAll('[data-map-place]')].map(button => button.textContent)`),
      ['Tran', 'Peshtera', 'Breznik', 'Sofia'],
      'All four requested towns have selectable map labels',
    );
    const layout = await evaluate(`(() => {
      const root = document.querySelector('[data-community-map]');
      const frame = root.querySelector('.community-map-frame').getBoundingClientRect();
      const boxes = [...root.querySelectorAll('[data-map-place]')].map(button => {
        const rect = button.getBoundingClientRect();
        return {id:button.dataset.mapPlace,x:rect.x,y:rect.y,right:rect.right,bottom:rect.bottom,width:rect.width,height:rect.height};
      });
      const coveredDots = [...root.querySelectorAll('.map-halo')].filter(dot => {
        const rect = dot.getBoundingClientRect();
        return boxes.some(box => Math.min(box.right,rect.right)-Math.max(box.x,rect.x) > .5 && Math.min(box.bottom,rect.bottom)-Math.max(box.y,rect.y) > .5);
      }).length;
      return {boxes, frame:{x:frame.x,y:frame.y,right:frame.right,bottom:frame.bottom},
        coveredDots,
        overlap:boxes.some((a,i) => boxes.slice(i+1).some(b => Math.min(a.right,b.right)-Math.max(a.x,b.x) > .5 && Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y) > .5)),
        polygons:root.querySelectorAll('.map-country').length,
        finite:[...root.querySelectorAll('svg path')].every(path => !/NaN|undefined|Infinity/.test(path.getAttribute('d')))};
    })()`);
    assert(layout.polygons === 5 && layout.finite, 'Original regional boundaries project without invalid coordinates');
    assert(!layout.overlap, `Map town labels never overlap at ${width}/${context}: ${JSON.stringify(layout)}`);
    assert.equal(layout.coveredDots, 0, `Map labels leave every true geographic point visible at ${width}/${context}`);
    assert(
      layout.boxes.every(
        (box) =>
          box.width >= 44 &&
          box.height >= 44 &&
          box.x >= layout.frame.x + 5 &&
          box.y >= layout.frame.y + 5 &&
          box.right <= layout.frame.right - 5 &&
          box.bottom <= layout.frame.bottom - 5,
      ),
      `Map controls retain 44px targets and unclipped focus rings at ${width}/${context}: ${JSON.stringify(layout)}`,
    );
    for (const place of content.communities) {
      await clickSlideshowControl(`[data-map-place="${place.id}"]`);
      assert(
        await evaluate(`(() => {
        const root = document.querySelector('[data-community-map]');
        const place = foundationContent.communities.find(item => item.id === ${JSON.stringify(place.id)});
        const story = foundationContent.news.find(item => item.id === place.reading);
        const marker = root.querySelector('[data-map-dot="${place.id}"] circle.map-dot');
        const open = new URL(root.querySelector('[data-map-open]').href);
        return root.querySelectorAll('[data-map-place][aria-pressed="true"]').length === 1 &&
          root.querySelector('[data-map-place][aria-pressed="true"]').dataset.mapPlace === place.id &&
          root.querySelector('.is-selected').dataset.mapDot === place.id &&
          root.querySelector('[data-map-name]').textContent === place.name &&
          root.querySelector('[data-map-reading]').hash === '#' + place.reading &&
          root.querySelector('[data-map-copy]').textContent === (story ? story.intro : foundationContent.pages.about.sections.find(item => item.id === 'bulgaria').paragraphs[0]) &&
          root.querySelector('[data-map-date]').textContent === (story ? new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(story.date+'T12:00:00Z')) : '') &&
          root.querySelector('[aria-live="polite"]').contains(root.querySelector('[data-map-name]')) &&
          open.hostname === 'www.openstreetmap.org' &&
          Number(open.searchParams.get('mlat')) === place.coordinates[1] && Number(open.searchParams.get('mlon')) === place.coordinates[0] &&
          Math.abs(Number(marker.getAttribute('cy')) - (43.15 - place.coordinates[1]) * 420 / 1.65) < .001;
      })()`),
        `Native click selects ${place.name}, its true plotted point, unchanged dated content and correct reading/map links`,
      );
    }
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
    await clickSlideshowControl('[data-map-place="breznik"]', true);
    assert.equal(
      await evaluate(`document.querySelector('[data-map-name]').textContent`),
      'Breznik',
      'Native touch selects a map town',
    );
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    await evaluate(`document.querySelector('[data-map-place="tran"]').focus()`);
    await key('Tab');
    assert.equal(
      await evaluate(`document.activeElement.dataset.mapPlace`),
      'peshtera',
      'Tab reaches the next map town',
    );
    await key('ArrowRight');
    assert.equal(
      await evaluate(`document.querySelector('[data-map-name]').textContent`),
      'Breznik',
      'Arrow keys select adjacent map controls',
    );
    await key('End');
    assert.equal(await evaluate(`document.activeElement.dataset.mapPlace`), 'sofia', 'End reaches the final map town');
    await key('Home');
    await key('Enter');
    assert(
      await evaluate(
        `document.activeElement.dataset.mapPlace === 'tran' && document.activeElement.matches(':focus-visible') && getComputedStyle(document.activeElement).outlineStyle !== 'none' && document.querySelector('[data-map-name]').textContent === 'Tran'`,
      ),
      'Home/Enter preserve selection and visible keyboard focus',
    );
    await clickSlideshowControl('.map-info > summary');
    assert(
      await evaluate(
        `document.querySelector('.map-info').open && document.querySelector('.map-info').innerText.includes('not program addresses') && foundationContent.communities.every(place => [...document.querySelectorAll('.map-info a')].some(link => link.href === place.coordinateSource)) && document.querySelector('.map-credit a').href === 'https://www.naturalearthdata.com/'`,
      ),
      'Map sources, accuracy qualification and public-domain credit are available to pointer and keyboard users',
    );
    await clickSlideshowControl('.map-info > summary');
    const bounds = await evaluate(
      `(() => { const rect = document.querySelector('[data-community-map]').getBoundingClientRect();return {x:Math.floor(rect.x),y:Math.floor(rect.y+scrollY),width:Math.ceil(rect.width),height:Math.ceil(rect.height),scale:1}; })()`,
    );
    const screenshot = await cdp('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: true,
      clip: bounds,
    });
    await fs.writeFile(
      path.join(output, `community-map-${context}-${width}.png`),
      Buffer.from(screenshot.data, 'base64'),
    );
  }
  async function verifyCompactFooter(width) {
    await verifySocialIcons();
    assert.equal(
      await evaluate(`document.querySelector('.footer-top > p').textContent`),
      'Every child deserves the chance to live a happy, healthy and successful life.',
      'Footer mission retains its exact wording without a forced line break',
    );
    const layout = await evaluate(`(async () => {
      await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
      const footer = document.querySelector('.foundation-footer');
      const related = document.querySelector('.reader-related');
      const rect = footer.getBoundingClientRect();
      const top = related.getBoundingClientRect().top + scrollY;
      return {
        footer: rect.height, related: related.getBoundingClientRect().height,
        relatedTargets: [...related.querySelectorAll('a')].map(link => link.getBoundingClientRect().height),
        smallTargets: [...footer.querySelectorAll('a, summary')].filter(el => el.checkVisibility() && el.getBoundingClientRect().height < 43.9).map(el => el.textContent.trim()),
        overflow: document.documentElement.scrollWidth > innerWidth,
        bounds: {x:0,y:Math.floor(top),width:innerWidth,height:Math.ceil(rect.bottom + scrollY) - Math.floor(top),scale:1}
      };
    })()`);
    const maximum = width > 760 ? 280 : width > 360 ? 520 : 560;
    assert(layout.footer <= maximum, `Closed footer stays compact at ${width}: ${JSON.stringify(layout)}`);
    assert(
      layout.related <= 110 && layout.relatedTargets.every((height) => height >= 44 && height <= 45),
      `Related links avoid oversized arrow line boxes at ${width}: ${JSON.stringify(layout)}`,
    );
    assert.deepEqual(layout.smallTargets, [], `Compact footer preserves 44px touch targets at ${width}`);
    assert(!layout.overflow, `Compact footer does not overflow at ${width}`);
    const screenshot = await cdp('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: true,
      clip: layout.bounds,
    });
    await fs.writeFile(path.join(output, `compact-footer-${width}.png`), Buffer.from(screenshot.data, 'base64'));
    console.log(
      `Footer ${width}px: ${Math.round(layout.footer)}px; related strip ${Math.round(layout.related)}px; 44px targets preserved.`,
    );
  }
  async function verifyReader(width) {
    const records = [...Object.entries(content.pages), ...content.news.map((item) => [item.id, item])];
    for (const [id, record] of records) {
      await navigate(`explore.html#${id}`);
      const state = await evaluate(`(async () => {
        await Promise.all([...document.images].filter(image => image.getAttribute('src')).map(image => { image.loading='eager'; return image.decode(); }));
        return {width:innerWidth, scroll:document.documentElement.scrollWidth,
          title:document.querySelector('#reader-title').textContent,
          source:document.querySelector('.reader-heading .source-info a').href,
          count:document.querySelectorAll('#reader-view [data-collection-card]').length,
          sections:document.querySelectorAll('.reading-section[id]').length,
          missingNames:[...document.querySelectorAll('button')].filter(button => !button.getAttribute('aria-label') && !button.textContent.trim()).length};
      })()`);
      assert.equal(state.title, record.title, `Real rendered reader for ${id}`);
      assert.equal(state.source, record.source, `Precise original-source credit for ${id}`);
      assert(
        await evaluate(
          `!document.querySelector('.reader-heading .source-info').open && !document.querySelector('.reader-heading .source-info a').checkVisibility() && document.querySelectorAll('[data-footer-source] a').length === 1 && document.querySelector('[data-footer-source] a').href === 'https://pink.foundation/'`,
        ),
        `References stay collapsed; one visible footer credit on ${id}`,
      );
      assert.equal(state.sections, record.sections.length, `Every adapted passage renders for ${id}`);
      assert(state.scroll <= state.width + 1, `${id} overflows ${width}: ${JSON.stringify(state)}`);
      assert.equal(state.missingNames, 0, `Named controls on ${id}`);
      if (id === 'about') {
        assert(
          await evaluate(`(() => {
          const founder = document.getElementById('about/founder');
          const beginnings = document.getElementById('about/beginnings');
          return founder.querySelector('h2').textContent.includes('Bob Faber') &&
            /^I\\b/.test(founder.querySelector('p').textContent) &&
            /2010, we\\b/.test(beginnings.textContent) &&
            !/the founders|the founder’s account/i.test(founder.textContent + beginnings.textContent);
        })()`),
          'About names Bob Faber and renders the original personal/organizational voice, not third-person reporting',
        );
        await verifyCommunityMap(width, 'about');
      }
      if (record.author)
        assert(
          await evaluate(
            `document.querySelector('.article-byline').textContent.includes(${JSON.stringify(record.author)})`,
          ),
          `Keep the real author’s byline on ${id}`,
        );
      if (id === 'contact' || id === 'resources')
        assert(
          await evaluate(
            `[...document.querySelectorAll('.reading-section .social-links a')].every(link => link.querySelector('svg') && link.getAttribute('aria-label') && link.title)`,
          ),
          `Inline social channels also use named icons on ${id}`,
        );
      const counts = { clubs: 12, news: 7, photos: 21, 'press-releases': 4 };
      if (counts[id]) assert.equal(state.count, counts[id], `All source records visible on ${id}`);
      if (record.notice)
        assert.equal(
          await evaluate(`document.querySelector('.reader-heading .content-notice').textContent`),
          record.notice,
          `Visible qualifier on ${id}`,
        );
      if (record.info)
        assert(
          await evaluate(
            `!document.querySelector('.reader-heading .content-info').open && document.querySelector('.reader-heading .content-info').textContent.includes(${JSON.stringify(record.info[0])})`,
          ),
          `Supporting detail is retained but collapsed on ${id}`,
        );
      if ((width === 1440 || width === 390) && ['about', 'clubs', 'news', 'resources'].includes(id)) {
        const screenshot = await cdp('Page.captureScreenshot', { format: 'png' });
        await fs.writeFile(path.join(output, `reader-${id}-${width}.png`), Buffer.from(screenshot.data, 'base64'));
      }
    }
    await navigate('explore.html#about/bulgaria');
    await clickSlideshowControl('[data-map-place="peshtera"]');
    await clickSlideshowControl('[data-map-reading]');
    await pause(80);
    assert.equal(
      await evaluate(`document.querySelector('#reader-title').textContent`),
      content.news.find((item) => item.id === 'cheering-for-everyone').title,
      'Selected community opens its real story through a native link',
    );
    await evaluate('history.back()');
    await pause(80);
    assert(
      await evaluate(
        `location.hash === '#about/bulgaria' && document.querySelector('[data-map-name]').textContent === 'Peshtera'`,
      ),
      'Browser Back restores the About section and selected community',
    );
    await navigate('explore.html#life-skills');
    await verifyCompactFooter(width);
    if (width === 844) {
      await cdp('Emulation.setDeviceMetricsOverride', { width: 830, height: 824, deviceScaleFactor: 1, mobile: false });
      await verifyCompactFooter(830);
      await cdp('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false });
    }
    await navigate('explore.html#clubs');
    await evaluate(`document.querySelector('.skip-link').focus()`);
    await key('Enter');
    assert(
      await evaluate(`location.hash === '#clubs' && document.activeElement.id === 'reader-main'`),
      'Skip link focuses main without corrupting the reader route',
    );
    assert(
      await evaluate(
        `!document.querySelector('.reader-heading .content-notice') && !document.body.innerText.includes('A catalog, not a live schedule')`,
      ),
      'No rejected catalog disclaimer in the visible UI',
    );
    assert(
      await evaluate(
        `!document.querySelector('[data-collection-search]') && !document.querySelector('.collection-search') && !document.body.innerText.includes('Search the club catalog')`,
      ),
      'Club search field and label are removed, not hidden',
    );
    await evaluate(
      `document.querySelector('[data-collection-filter="Arts"]').click(); document.querySelector('[data-search^="Craft Workshop"] a').scrollIntoView({block:'center',behavior:'instant'})`,
    );
    assert.equal(
      await evaluate(`document.querySelectorAll('[data-collection-card]:not([hidden])').length`),
      4,
      'Club category filters work without a search input',
    );
    const before = await evaluate('scrollY');
    await clickSlideshowControl('[data-search^="Craft Workshop"] a');
    assert.equal(await evaluate('location.hash'), '#tran-partnership', 'Club opens its actual connected content');
    await evaluate('history.back()');
    await pause(150);
    assert(
      await evaluate(
        `location.hash === '#clubs' && document.querySelector('[data-collection-filter="Arts"]').getAttribute('aria-pressed') === 'true' && document.querySelectorAll('[data-collection-card]:not([hidden])').length === 4`,
      ),
      'Back restores club category without a search field',
    );
    assert(Math.abs((await evaluate('scrollY')) - before) < 8, 'Back preserves collection scroll position');
    await clickSlideshowControl('[data-collection-reset]');
    assert(
      await evaluate(
        `document.querySelectorAll('[data-collection-card]:not([hidden])').length === 12 && document.activeElement.matches('[data-collection-filter="all"]')`,
      ),
      'Reset restores all clubs and focuses Everything',
    );
    await navigate('explore.html#news');
    await evaluate(
      `document.querySelector('[data-collection-filter="announcement"]').click(); const input=document.querySelector('[data-collection-search]'); input.value='Breznik'; input.dispatchEvent(new Event('input',{bubbles:true}))`,
    );
    assert.equal(
      await evaluate(`document.querySelectorAll('[data-collection-card]:not([hidden])').length`),
      1,
      'News search and category filters still combine',
    );
    await clickSlideshowControl('.news-card:not([hidden])');
    await evaluate('history.back()');
    await pause(150);
    assert(
      await evaluate(
        `location.hash === '#news' && document.querySelector('[data-collection-search]').value === 'Breznik' && document.querySelector('[data-collection-filter="announcement"]').getAttribute('aria-pressed') === 'true'`,
      ),
      'Back restores the news query and filter',
    );
    await evaluate(
      `const search=document.querySelector('[data-collection-search]'); search.value='no-such-story-xyz'; search.dispatchEvent(new Event('input',{bubbles:true}))`,
    );
    assert(
      await evaluate(
        `!document.querySelector('[data-collection-empty]').hidden && document.querySelectorAll('[data-collection-card]:not([hidden])').length === 0`,
      ),
      'Useful empty state for unmatched search',
    );
    await clickSlideshowControl('[data-collection-reset]');
    assert(
      await evaluate(
        `document.querySelectorAll('[data-collection-card]:not([hidden])').length === 7 && document.activeElement.matches('[data-collection-search]')`,
      ),
      'News reset restores all stories and focuses search',
    );
    await navigate('explore.html#photos');
    await evaluate(
      `const category=document.querySelector('[data-photo="suppliedCrafts"]').dataset.category; [...document.querySelectorAll('[data-collection-filter]')].find(button => button.dataset.collectionFilter === category).click()`,
    );
    assert.equal(
      await evaluate(`document.querySelectorAll('[data-photo]:not([hidden])').length`),
      2,
      'Supplied images remain a distinct credited category',
    );
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await clickSlideshowControl('[data-photo="suppliedCrafts"]', true);
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    assert(
      await evaluate(
        `document.querySelector('#photo-dialog').open && /supplied/i.test(document.querySelector('#gallery-credit').textContent) && document.querySelector('#gallery-position').textContent === '1 / 2'`,
      ),
      'Touch opens photo lightbox with supplied-photo credit and filtered navigation',
    );
    await key('ArrowRight');
    assert.equal(
      await evaluate(`document.querySelector('#gallery-position').textContent`),
      '2 / 2',
      'Photo keyboard next',
    );
    await key('ArrowRight');
    assert.equal(
      await evaluate(`document.querySelector('#gallery-position').textContent`),
      '1 / 2',
      'Photo keyboard wraps',
    );
    await key('Escape');
    assert(
      await evaluate(
        `!document.querySelector('#photo-dialog').open && document.activeElement.dataset.photo === 'suppliedCrafts'`,
      ),
      'Native lightbox Escape restores exact trigger focus',
    );
    await clickSlideshowControl('[data-collection-reset]');
    await clickSlideshowControl('[data-photo="socialization"]');
    assert(
      await evaluate(
        `document.querySelector('#gallery-credit a').href === foundationContent.photos.find(item => item.id === 'socialization').source`,
      ),
      'Source-photo lightbox exposes its own original-page credit',
    );
    await key('Escape');
    await navigate('explore.html#resources');
    await evaluate(`document.querySelector('#reader-title').focus()`);
    await key('Tab');
    await key('Enter');
    assert(
      await evaluate(
        `document.querySelector('.content-info').open && document.activeElement.matches('.content-info summary') && getComputedStyle(document.activeElement).outlineStyle !== 'none'`,
      ),
      'Info opens with keyboard and retains visible focus',
    );
    assert.equal(
      await evaluate(`document.querySelectorAll('.document-card a[href$=".pdf"]').length`),
      3,
      'All original publications accessible',
    );
    await clickSlideshowControl('.document-card details summary');
    assert(
      await evaluate(
        `document.querySelector('.document-card details').open && /not a transcription/.test(document.querySelector('.document-card details').textContent)`,
      ),
      'Image-based brochure limitation available through keyboard-accessible disclosure',
    );
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: width < 500, maxTouchPoints: 1 });
    await clickSlideshowControl('.site-directory > summary', width < 500);
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    const menu = await evaluate(
      `(() => {const r=document.querySelector('.directory-panel').getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:innerWidth,height:innerHeight}})()`,
    );
    assert(
      menu.left >= -1 && menu.right <= menu.width + 1 && menu.top >= 0 && menu.bottom <= menu.height + 1,
      `Menu usable within ${width} viewport: ${JSON.stringify(menu)}`,
    );
    await key('Escape');
    assert(
      await evaluate(
        `!document.querySelector('.site-directory').open && document.activeElement.matches('.site-directory > summary')`,
      ),
      'Directory Escape closes and restores focus',
    );
    await navigate('explore.html#about/nigeria');
    assert(
      await evaluate(
        `document.getElementById('about/nigeria').getBoundingClientRect().top >= 0 && document.getElementById('about/nigeria').getBoundingClientRect().top < 70`,
      ),
      'Direct section link scrolls to the actual section',
    );
    for (const route of ['unknown-page', 'about/unknown-section']) {
      await navigate(`explore.html#${route}`);
      assert(
        await evaluate(
          `document.title.startsWith('Page not found') && document.querySelector('h1').textContent.includes('hasn’t bloomed')`,
        ),
        'Bad page/section exposes an error rather than a silent fallback',
      );
    }
    results.push(
      `Explore Pink ${width}px: all ${records.length} reader routes and images, exact source credits, 12 clubs, 7 articles, 21 images, 3 PDFs; search/category/empty/reset; browser-back state; touch/keyboard lightbox; bounded menu; deep links and missing-route errors: OK`,
    );
  }
  const results = [];
  for (const [width, height] of [
    [1440, 1000],
    [390, 844],
    [844, 390],
    [320, 740],
  ]) {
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
      assert.equal(
        await evaluate(`getComputedStyle(document.documentElement).getPropertyValue('--pink').trim()`),
        '#cc0066',
        'Original website primary pink',
      );
      assert(
        await evaluate(
          `[...document.querySelectorAll('.brand-logo img')].every(image => image.complete && image.naturalWidth === 250 && image.naturalHeight === 250 && image.getAttribute('src') === 'pink-logo.png') && document.querySelectorAll('.brand-logo img').length > 0`,
        ),
        'Original logo loads in every brand position',
      );
      assert.equal(
        await evaluate(`document.querySelectorAll('a.brand, a.future-brand').length`),
        0,
        'No recreated wordmarks remain',
      );
      if (page === 'futures.html') {
        assert(
          await evaluate(
            `[...document.querySelectorAll('.future-give')].filter(button => button.checkVisibility()).every(button => button.textContent.trim() === 'Give' && getComputedStyle(button).backgroundColor === 'rgb(204, 0, 102)' && parseFloat(getComputedStyle(button).fontSize) >= 18 && button.getBoundingClientRect().height >= 44)`,
          ),
          'Give buttons use the original bright pink, concise larger label and touch targets',
        );
        await verifySlideshow(width);
        await verifyCommunityMap(width, 'home');
        await verifySocialIcons();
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
          if (page === 'futures.html') {
            const route = {
              social: 'socialization',
              education: 'education',
              health: 'health-hygiene',
              life: 'life-skills',
              community: 'community-service',
            }[program];
            assert.equal(
              state.copy,
              content.pages[route].sections[0].paragraphs[0],
              'Every flower selection shares the reader’s first-person copy rather than a stale duplicate',
            );
          }
        }
        if (page === 'playground.html') {
          await evaluate(`document.querySelector('[data-open="program-dialog"]').click()`);
          assert(
            await evaluate(
              `document.querySelector('#program-dialog').open && document.querySelectorAll('#activity-steps li').length === 3 && document.querySelector('#activity-title').textContent.includes('thank-you')`,
            ),
          );
          await key('Escape');
          assert(await evaluate(`!document.querySelector('#program-dialog').open`), 'Escape closes modal');
          assert(await evaluate(`document.activeElement.dataset.open === 'program-dialog'`), 'Modal restores focus');
          await evaluate(
            `document.querySelector('[data-open="give-dialog"]').focus(); document.querySelector('[data-open="give-dialog"]').click()`,
          );
          assert(
            await evaluate(`document.querySelector('#give-dialog').contains(document.activeElement)`),
            'Modal receives focus',
          );
          for (let tab = 0; tab < 8; tab += 1) await key('Tab');
          assert(
            await evaluate(`document.querySelector('#give-dialog').contains(document.activeElement)`),
            'Modal traps keyboard focus',
          );
          await evaluate(
            `document.querySelector('[name="gift"][value="50"]').click(); document.querySelector('#preview-gift').click()`,
          );
          assert(
            await evaluate(
              `document.querySelector('.gift-status').textContent.includes('$50') && document.querySelector('.gift-status').textContent.includes('No money was charged')`,
            ),
            'Demo donation amount and confirmation',
          );
          await key('Escape');
          await evaluate(`document.querySelector('[data-open="story-dialog"]').click()`);
          assert(
            await evaluate(
              `document.querySelector('#story-dialog').open && document.querySelector('#story-dialog').textContent.includes('Cheering for Everyone') && document.querySelector('#story-dialog .story-original-credit a').href === 'https://pink.foundation/2026/10/cheering-for-everyone/'`,
            ),
            'Original story excerpt has direct source credit',
          );
          await key('Escape');
          await evaluate(`(() => {
          const form = document.querySelector('.newsletter');
          const input = form.querySelector('input');
          input.value = 'hello@example.com';
          form.requestSubmit();
        })()`);
          assert(
            await evaluate(
              `document.querySelector('.form-status').textContent.includes('hasn’t subscribed') && document.querySelector('.newsletter input').value === ''`,
            ),
            'Newsletter is a local-only demo',
          );
        } else {
          await evaluate(
            `document.querySelector('[data-open="give-dialog"]').focus(); document.querySelector('[data-open="give-dialog"]').click()`,
          );
          assert(
            await evaluate(
              `document.querySelector('#give-dialog').open && document.querySelector('#give-dialog a.future-give').href === foundationContent.give && !document.querySelector('#give-dialog input')`,
            ),
            'Real giving links only to the original external provider; no pretend transaction',
          );
          await key('Tab');
          assert(
            await evaluate(`document.querySelector('#give-dialog').contains(document.activeElement)`),
            'Giving dialog keeps keyboard focus',
          );
          await key('Escape');
          assert(
            await evaluate(`document.activeElement.dataset.open === 'give-dialog'`),
            'Giving dialog restores focus',
          );
          assert(
            await evaluate(
              `!document.querySelector('.newsletter-information input') && document.querySelector('.newsletter-information a').href === 'https://www.facebook.com/pinkamorphosis'`,
            ),
            'Newsletter uses the real social channel, not a fake endpoint or repetitive warning',
          );
        }
        assert(
          await evaluate(`localStorage.length === 0 && sessionStorage.length === 0`),
          'No local/session data collected',
        );
        const external = await evaluate(
          `performance.getEntriesByType('resource').filter(entry => !entry.name.startsWith(location.origin)).map(entry => entry.name)`,
        );
        assert.deepEqual(external, [], 'No external asset or submission requests');
        if (page === 'playground.html') {
          await evaluate(`document.querySelector('#joy-button').click()`);
          assert(
            await evaluate(`document.querySelector('#joy-status').textContent.includes('BELONG')`),
            'Joy interaction announces its result',
          );
          assert.equal(
            await evaluate(`getComputedStyle(document.querySelector('.play-hero')).backgroundColor`),
            'rgb(204, 0, 102)',
          );
          for (const [audience, program] of [
            ['families', 'social'],
            ['schools', 'education'],
            ['supporters', 'community'],
          ]) {
            await evaluate(`location.hash = '${audience}'`);
            await pause(80);
            assert(
              await evaluate(
                `document.querySelector('#audience-breadcrumb').textContent.includes('${audience.toUpperCase()}') && document.querySelectorAll('[data-audience-route][aria-current="location"]').length === 2`,
              ),
              `Audience route: ${audience}`,
            );
            await evaluate(`document.querySelector('[data-open="path-dialog"]').click()`);
            assert(
              await evaluate(
                `document.querySelector('#path-dialog').open && document.querySelectorAll('#path-steps li').length === 3 && document.querySelector('#path-kicker').textContent.includes('${audience.toUpperCase()}')`,
              ),
              'Audience-specific kit',
            );
            await evaluate(`document.querySelector('#path-kit-program').click()`);
            assert.equal(
              await evaluate(`document.querySelector('[data-program][aria-pressed="true"]').dataset.program`),
              program,
              'Audience kit reaches relevant discipline',
            );
          }
          await evaluate(`location.hash = 'families'`);
          await pause(60);
          await evaluate(`location.hash = 'schools'`);
          await pause(60);
          await evaluate(`history.back()`);
          await pause(130);
          assert(
            await evaluate(
              `location.hash === '#families' && document.querySelector('#audience-breadcrumb').textContent.includes('FAMILIES')`,
            ),
            'Audience browser back restores content',
          );
          await evaluate(`location.hash = 'supporters'`);
          await pause(60);
          await evaluate(
            `document.querySelector('[data-open="path-dialog"]').click(); document.querySelector('#path-gift').click()`,
          );
          assert(
            await evaluate(
              `document.querySelector('#give-dialog').open && !document.querySelector('#path-dialog').open`,
            ),
            'Supporter path reaches giving demo',
          );
          await key('Escape');
          for (const [entry, program] of [
            ['invitation', 'social'],
            ['bridge', 'education'],
            ['together', 'social'],
          ]) {
            await evaluate(`document.querySelector('.photo-story-card[data-entry="${entry}"]').click()`);
            assert(
              await evaluate(
                `document.querySelector('#library-dialog').open && !document.querySelector('#library-entry-credit').hidden`,
              ),
              'Playground photo card opens credited real story',
            );
            await evaluate(`document.querySelector('#library-program-link').click()`);
            assert.equal(
              await evaluate(`document.querySelector('[data-program][aria-pressed="true"]').dataset.program`),
              program,
              'Playground real story reaches connected discipline',
            );
          }
        } else {
          await verifyFlower(width);
          for (const [kind, count] of [
            ['story', 3],
            ['announcement', 4],
            ['all', 7],
          ]) {
            await evaluate(`document.querySelector('#news-collection [data-collection-filter="${kind}"]').click()`);
            assert.equal(
              await evaluate(
                `document.querySelectorAll('#news-collection [data-collection-card]:not([hidden])').length`,
              ),
              count,
              `Real news category ${kind}`,
            );
            assert(
              await evaluate(
                `[...document.querySelectorAll('#news-collection [data-collection-card][hidden]')].every(card => !card.checkVisibility())`,
              ),
              'Editorial card layouts do not override hidden filters',
            );
          }
          assert(
            await evaluate(
              `[...document.querySelectorAll('.news-card > .eyebrow')].every(meta => parseFloat(getComputedStyle(meta).fontSize) >= 11) && [...document.querySelectorAll('.news-card > p')].every(copy => parseFloat(getComputedStyle(copy).fontSize) >= 14)`,
            ),
            'News dates and descriptions remain readable at every viewport',
          );
          assert(
            await evaluate(
              `[...document.querySelectorAll('.news-card > strong, .news-card > p')].every(copy => copy.scrollHeight <= copy.clientHeight + 1 && getComputedStyle(copy).webkitLineClamp === 'none')`,
            ),
            'Every news headline and description is fully displayed without clamping',
          );
          assert(
            await evaluate(
              `JSON.stringify([...document.querySelectorAll('.footer-link')].map(link => link.getAttribute('href'))) === JSON.stringify([...document.querySelectorAll('.directory-link')].map(link => link.getAttribute('href'))) && [...document.querySelectorAll('.footer-group')].every(group => !group.open && !group.querySelector('.footer-link').checkVisibility())`,
            ),
            'Compact footer retains all directory destinations under closed groups',
          );
          await evaluate(`document.querySelector('.footer-top .text-link').focus()`);
          await key('Tab');
          assert(
            await evaluate(
              `document.activeElement.matches('.footer-group > summary') && getComputedStyle(document.activeElement).outlineStyle !== 'none'`,
            ),
            'Footer groups are reachable by Tab with visible focus',
          );
          await key('Enter');
          assert(
            await evaluate(
              `document.querySelector('.footer-group').open && document.querySelector('.footer-link').checkVisibility()`,
            ),
            'Enter expands existing footer destinations',
          );
          await key('Tab');
          assert(
            await evaluate(
              `document.activeElement.matches('.footer-link') && document.activeElement.getBoundingClientRect().height >= 44`,
            ),
            'Expanded footer links remain keyboard-accessible touch targets',
          );
          await clickSlideshowControl('.footer-group:nth-child(2) > summary');
          assert(
            await evaluate(`document.querySelectorAll('.footer-group')[1].open`),
            'Footer group also expands with a native pointer click',
          );
          await evaluate(`document.querySelectorAll('.footer-group').forEach(group => group.open = false)`);
          await evaluate(
            `document.querySelector('[data-program="social"]').click(); document.querySelector('[data-related-news]').click()`,
          );
          assert.equal(
            await evaluate(`document.querySelectorAll('#news-collection [data-collection-card]:not([hidden])').length`),
            3,
            'Flower connects to all three actual socialization stories/announcements',
          );
          assert(
            await evaluate(
              `document.querySelector('[data-program-detail-link]').hash === '#socialization' && !document.querySelector('#news-collection [data-collection-reset]').hidden`,
            ),
            'Flower leads to full discipline and resettable source-news topic',
          );
          await evaluate(`document.querySelector('#news-collection [data-collection-reset]').click()`);
          assert.equal(
            await evaluate(`document.querySelectorAll('#news-collection [data-collection-card]:not([hidden])').length`),
            7,
            'Topic filter clears',
          );
        }
        await evaluate(
          `document.querySelector('[data-program="social"]').click(); document.activeElement.blur(); window.scrollTo({top:0,behavior:'instant'})`,
        );
        if (page === 'futures.html' && width === 390) {
          assert(
            await evaluate(
              `document.querySelector('.future-art-frame').getBoundingClientRect().top < innerHeight * .65`,
            ),
            'Mobile hero reveals the real photograph within the upper two-thirds of the first screen',
          );
        }
        assert(
          await evaluate(
            `document.querySelector('.original-mission').textContent === 'Every child deserves the chance to live a happy, healthy and successful life.'`,
          ),
          'Original mission copied verbatim',
        );
        assert(
          await evaluate(
            `document.querySelector('#program-source a').href.endsWith('/core-discipline-socialization/') && ${page === 'futures.html' ? `document.querySelector('#program-copy').textContent === foundationContent.pages.socialization.sections[0].paragraphs[0]` : `document.querySelector('#program-copy').textContent.startsWith('At pre-school ages, 3 to 7 years old,')`}`,
          ),
          'Discipline copy preserves its precise source and the selected concept’s narrative treatment',
        );
        await evaluate(`document.querySelectorAll('img[loading="lazy"]').forEach(image => image.loading='eager')`);
        await pause(150);
        assert(
          await evaluate(
            `[...document.querySelectorAll('img[src$=".jpg"]')].every(image => image.complete && image.naturalWidth > 0) && document.querySelectorAll('img[src$=".jpg"]').length >= 3`,
          ),
          'Original website photos load locally without broken images',
        );
      }
      if (width === 1440 || width === 390) {
        await pause(150);
        const capture = await cdp('Page.captureScreenshot', {
          format: 'png',
          captureBeyondViewport: true,
          clip: { x: 0, y: 0, width, height, scale: 1 },
        });
        await fs.writeFile(
          path.join(output, `${page.replace('.html', '')}-${width}.png`),
          Buffer.from(capture.data, 'base64'),
        );
        if (page !== 'index.html') {
          await evaluate(
            `document.querySelector('${page === 'playground.html' ? '.audience-hub' : '.news-library'}').scrollIntoView({behavior:'instant'})`,
          );
          await pause(80);
          const journey = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
          await fs.writeFile(
            path.join(output, `${page.replace('.html', '')}-journey-${width}.png`),
            Buffer.from(journey.data, 'base64'),
          );
          if (page === 'futures.html') {
            await evaluate(`document.querySelector('#programs').scrollIntoView({behavior:'instant'})`);
            const flowerBounds = await evaluate(
              `(() => { const rect = document.querySelector('#programs').getBoundingClientRect(); return {x:0,y:rect.y + scrollY,width:innerWidth,height:Math.ceil(rect.height),scale:1}; })()`,
            );
            const flower = await cdp('Page.captureScreenshot', {
              format: 'png',
              captureBeyondViewport: true,
              clip: flowerBounds,
            });
            await fs.writeFile(path.join(output, `futures-flower-${width}.png`), Buffer.from(flower.data, 'base64'));
          }
        }
      }
      results.push(
        `${page} ${width}×${height}: original logo and #CC0066 pink; no overflow; named controls${page === 'playground.html' ? '; original audience routes, sample kits, demo dialogs and source-photo stories preserved' : page === 'futures.html' ? '; slideshow, flower mouse/keyboard/touch, seven real news items and topic filters, external-only giving, no email collection' : ''}: OK`,
      );
    }
    await verifyReader(width);
    await navigate('playground.html#schools');
    assert(
      await evaluate(`document.querySelector('#audience-breadcrumb').textContent.includes('SCHOOLS')`),
      'Direct audience deep link initializes school journey',
    );
    results.push('Audience school deep link initializes correct content: OK');
  }
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await navigate('playground.html');
  assert(
    await evaluate(
      `matchMedia('(prefers-reduced-motion: reduce)').matches && getComputedStyle(document.documentElement).scrollBehavior === 'auto'`,
    ),
    'Reduced motion respected',
  );
  await evaluate(`document.querySelector('#joy-button').click()`);
  assert.equal(
    await evaluate(`document.querySelector('.play-art').getAnimations().length`),
    0,
    'No joy animation under reduced motion',
  );
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await navigate('futures.html');
  await evaluate(`document.querySelector('.hero-slideshow').scrollIntoView({block:'center',behavior:'instant'})`);
  assert(
    await evaluate(
      `document.querySelector('[data-slideshow-toggle]').getAttribute('aria-label') === 'Play photo slideshow' && getComputedStyle(document.querySelector('.hero-slide')).transitionDuration === '0s'`,
    ),
    'Reduced motion starts slideshow paused without crossfade',
  );
  await pause(6300);
  assert(
    await evaluate(
      `document.querySelector('.hero-slide[aria-hidden="false"]').getAttribute('aria-label').startsWith('1 of ')`,
    ),
    'Reduced-motion slideshow does not automatically advance',
  );
  await clickSlideshowControl('[data-slide-next]');
  assert(
    await evaluate(
      `document.querySelector('.hero-slide[aria-hidden="false"] img').getAttribute('src') === 'pink-arts-and-crafts.jpg' && document.querySelector('.hero-slide').getAnimations().length === 0`,
    ),
    'Reduced-motion manual navigation still works without animation',
  );
  await evaluate(`document.querySelector('.flower-petal[data-program="health"]').focus()`);
  assert(
    await evaluate(
      `document.querySelector('.flower-petal[data-program="health"]').getAttribute('aria-expanded') === 'true' && getComputedStyle(document.querySelector('.flower-petal')).transitionDuration === '0s' && document.querySelector('.flower-petal[data-program="health"]').getAnimations().length === 0`,
    ),
    'Reduced motion removes flower transitions without losing expanded info',
  );
  assert.deepEqual(errors, [], 'No browser JavaScript exceptions');
  results.push(
    'Six-second automatic slideshow rotation, hover/focus/pause controls, reduced-motion support and zero browser JS exceptions: OK',
  );
  await fs.writeFile(path.join(output, 'verification.txt'), results.join('\n') + '\n');
  console.log(results.join('\n'));
  socket.close();
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (!testTargetId) return;
    const response = await fetch(`http://localhost:9228/json/close/${testTargetId}`);
    assert(response.ok, 'Isolated verification page closes');
  })
  .catch((error) => {
    console.error('Verification cleanup failed:', error);
    process.exitCode = 1;
  });
