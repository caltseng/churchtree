'use strict';
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const scenes = [...document.querySelectorAll('[data-fire-scene]')];
  const status = document.querySelector('#fire-motion-status');
  const audio = document.querySelector('#library-audio');
  let playing = false;
  let frame = null;
  scenes.forEach((scene) => {
    scene.motionState = { ready: false, visible: false, time: 0, stamp: null, renderer: null, error: null };
    scene.addEventListener('motionerror', update);
  });

  function schedule() {
    if (frame === null && scenes.some((scene) => scene.dataset.running === 'true')) frame = requestAnimationFrame(tick);
  }
  function update() {
    for (const scene of scenes) {
      const state = scene.motionState;
      const rendered = state.ready && !state.error && !reduced.matches;
      const mediaActive =
        scene.dataset.effect !== 'emberline' ||
        (playing && !audio.paused && !audio.ended && !audio.error && audio.readyState >= 3);
      const running = rendered && state.visible && !document.hidden && mediaActive;
      if (scene.dataset.running !== String(running)) {
        state.stamp = null;
        scene.dataset.running = String(running);
      }
      if (scene.dataset.rendered !== String(rendered)) scene.dataset.rendered = String(rendered);
    }
    const errors = scenes.filter((scene) => scene.motionState.error).map((scene) => scene.motionState.error);
    status.classList.toggle('sr-only', errors.length === 0);
    const message = errors.length ? `Static artwork: ${errors.join('; ')}` : '';
    if (status.textContent !== message) status.textContent = message;
    if (!scenes.some((scene) => scene.dataset.running === 'true') && frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
    schedule();
  }
  function tick(now) {
    frame = null;
    for (const scene of scenes) {
      if (scene.dataset.running !== 'true') continue;
      const state = scene.motionState;
      if (state.stamp !== null) state.time += Math.min(now - state.stamp, 100);
      state.stamp = now;
      if (
        scene.dataset.effect === 'waves' ||
        state.lastDraw === undefined ||
        state.time - state.lastDraw >= 1000 / 30
      ) {
        state.renderer.render(state.time);
        state.lastDraw = state.time;
      }
    }
    schedule();
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) entry.target.motionState.visible = entry.isIntersecting;
    update();
  });
  scenes.forEach((scene) => observer.observe(scene));
  document.addEventListener('visibilitychange', update);
  reduced.addEventListener('change', update);
  audio.addEventListener('playing', () => {
    playing = true;
    update();
  });
  for (const event of ['play', 'pause', 'waiting', 'seeking', 'ended', 'error', 'emptied', 'loadstart']) {
    audio.addEventListener(event, () => {
      playing = false;
      update();
    });
  }
  // Reduced motion on initial load needs no graphics contexts or raster extraction.
  function initialize() {
    if (reduced.matches) return;
    for (const scene of scenes) {
      const state = scene.motionState;
      if (state.loading || state.ready || state.error) continue;
      state.loading = true;
      window
        .createFireScene(scene)
        .then((renderer) => {
          state.renderer = renderer;
          state.ready = true;
          renderer.render(0);
          update();
        })
        .catch((error) => {
          console.error('Word Made Fire artwork cannot animate:', error);
          state.error = error.message;
          update();
        });
    }
  }
  reduced.addEventListener('change', initialize);
  initialize();
  update();
})();
