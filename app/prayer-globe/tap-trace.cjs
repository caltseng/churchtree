'use strict';

// Failure-only evidence for the quarantined mobile mode tap. Arming adds passive page listeners
// before navigation and no test round trips; evidence is read and written only after a failure.

const fs = require('node:fs');
const path = require('node:path');

const traceLimit = 256;
const collectTimeout = 5000;

function recordInput(limit) {
  if (window.__tapTrace) return;
  const events = [];
  const describe = (node) => {
    if (!(node instanceof Element)) return node ? node.nodeName : null;
    const label = node.getAttribute('aria-label') || node.textContent.trim().replace(/\s+/g, ' ').slice(0, 40);
    return (
      node.localName +
      (node.id ? '#' + node.id : '') +
      [...node.classList].map((name) => '.' + name).join('') +
      (node.dataset.modeChoice ? `[data-mode-choice=${node.dataset.modeChoice}]` : '') +
      (label ? ` "${label}"` : '')
    );
  };
  const push = (entry) => {
    events.push(entry);
    if (events.length > limit) events.shift();
  };
  const types = [
    'pointerdown',
    'pointerup',
    'pointercancel',
    'gotpointercapture',
    'lostpointercapture',
    'touchstart',
    'touchend',
    'touchcancel',
    'click',
  ];
  for (const type of types)
    addEventListener(
      type,
      (event) => {
        const point = event.changedTouches?.[0] ?? event;
        const x = point.clientX;
        const y = point.clientY;
        push({
          type,
          time: event.timeStamp,
          trusted: event.isTrusted,
          pointerType: event.pointerType,
          pointerId: event.pointerId,
          touches: event.touches?.length,
          x,
          y,
          target: describe(event.target),
          hit: Number.isFinite(x) ? describe(document.elementFromPoint(x, y)) : undefined,
          mode: document.body?.dataset.mode,
        });
      },
      { capture: true, passive: true },
    );
  const watch = () =>
    new MutationObserver(() =>
      push({ type: 'mode', time: performance.now(), mode: document.body.dataset.mode }),
    ).observe(document.body, { attributes: true, attributeFilter: ['data-mode'] });
  if (document.body) watch();
  else addEventListener('DOMContentLoaded', watch, { once: true });
  window.__tapTrace = { events, describe };
}

function pageState(name) {
  const { events = [], describe = String } = window.__tapTrace || {};
  const button = [...document.querySelectorAll('button')].find((node) => node.textContent.trim() === name);
  const box = button?.getBoundingClientRect();
  const x = box && box.left + box.width / 2;
  const y = box && box.top + box.height / 2;
  const viewport = window.visualViewport;
  return {
    timeOrigin: performance.timeOrigin,
    now: performance.now(),
    url: location.href,
    readyState: document.readyState,
    visibility: document.visibilityState,
    focused: document.hasFocus(),
    activeElement: describe(document.activeElement),
    mode: document.body?.dataset.mode,
    controllerReady: Boolean(window.prayerGlobeView),
    selected: describe(document.querySelector('article.profile.is-selected')),
    viewport: {
      width: innerWidth,
      height: innerHeight,
      scrollX,
      scrollY,
      devicePixelRatio,
      visual: viewport && {
        scale: viewport.scale,
        offsetLeft: viewport.offsetLeft,
        offsetTop: viewport.offsetTop,
        width: viewport.width,
        height: viewport.height,
      },
    },
    button: button && {
      element: describe(button),
      pressed: button.getAttribute('aria-pressed'),
      disabled: button.disabled,
      box: { x: box.x, y: box.y, width: box.width, height: box.height },
      hitAtCenter: describe(document.elementFromPoint(x, y)),
      stackAtCenter: document.elementsFromPoint(x, y).slice(0, 6).map(describe),
    },
    events,
  };
}

const withTimeout = (promise, label) =>
  Promise.race([
    promise,
    new Promise((resolve, reject) =>
      setTimeout(() => reject(new Error(`${label} did not finish in ${collectTimeout} ms`)), collectTimeout).unref(),
    ),
  ]);

async function armTapTrace(context) {
  await context.addInitScript(recordInput, traceLimit);
}

async function traceTapFailure({ page, id, viewport, button, directory, errors = [] }, check) {
  const marks = [];
  const mark = (label) => marks.push({ label, at: new Date().toISOString() });
  mark('start');
  try {
    await check(mark);
  } catch (error) {
    mark('failed');
    const name = `${id}-${viewport.width}x${viewport.height}`;
    const trace = {
      id,
      viewport,
      marks,
      error: String(error?.stack || error).replace(/\u001b\[\d+m/g, ''),
      pageErrors: errors,
    };
    try {
      const state = await withTimeout(page.evaluate(pageState, button), 'Page state capture');
      const at = (time) => new Date(state.timeOrigin + time).toISOString();
      for (const event of state.events) event.at = at(event.time);
      trace.page = { ...state, capturedAt: at(state.now) };
    } catch (captureError) {
      trace.captureError = String(captureError);
    }
    fs.mkdirSync(directory, { recursive: true });
    const file = path.join(directory, name + '.json');
    fs.writeFileSync(file, JSON.stringify(trace, null, 2) + '\n');
    try {
      await withTimeout(page.screenshot({ path: path.join(directory, name + '.png') }), 'Failure screenshot');
    } catch (captureError) {
      console.error(`Unable to save ${name} screenshot:`, captureError);
    }
    console.error(`Saved ${id} failure trace: ${path.relative(process.cwd(), file)}`);
    throw error;
  }
}

module.exports = { armTapTrace, traceTapFailure };
