'use strict';
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const scenes = [...document.querySelectorAll('[data-fire-scene]')];
  const pause = document.querySelector('#fire-motion-pause');
  const replay = document.querySelector('#fire-motion-replay');
  const status = document.querySelector('#fire-motion-status');
  let paused = false;
  let frame = null;
  scenes.forEach(scene => {
    scene.motionState = { ready: false, visible: false, time: 0, stamp: null, renderer: null, error: null };
    scene.addEventListener('motionerror', update);
  });

  function schedule() {
    if (frame === null && scenes.some(scene => scene.dataset.running === 'true')) frame = requestAnimationFrame(tick);
  }
  function update() {
    for (const scene of scenes) {
      const state = scene.motionState;
      const rendered = state.ready && !state.error && !reduced.matches;
      const running = rendered && state.visible && !document.hidden && !paused;
      if (scene.dataset.running !== String(running)) state.stamp = null;
      scene.dataset.rendered = String(rendered);
      scene.dataset.running = String(running);
    }
    const available = !reduced.matches && !document.hidden && scenes.some(scene => scene.motionState.ready && !scene.motionState.error);
    pause.disabled = replay.disabled = !available;
    pause.setAttribute('aria-pressed', String(paused));
    pause.setAttribute('aria-label', paused ? 'Resume artwork motion' : 'Pause artwork motion');
    pause.title = pause.getAttribute('aria-label');
    pause.querySelector('[data-pause-icon]').hidden = paused;
    pause.querySelector('[data-resume-icon]').hidden = !paused;
    const errors = scenes.filter(scene => scene.motionState.error).map(scene => scene.motionState.error);
    status.classList.toggle('sr-only', errors.length === 0);
    status.textContent = errors.length ? `Static artwork: ${errors.join('; ')}`
      : reduced.matches ? 'Static artwork / reduced motion'
      : paused ? 'Artwork paused' : '';
    if (!scenes.some(scene => scene.dataset.running === 'true') && frame !== null) {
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
      state.renderer.render(state.time);
    }
    schedule();
  }
  pause.addEventListener('click', () => { paused = !paused; update(); });
  replay.addEventListener('click', () => {
    paused = false;
    for (const scene of scenes) {
      const state = scene.motionState;
      state.time = 0;
      state.stamp = null;
      if (state.ready && !state.error && !reduced.matches) state.renderer.render(0);
    }
    update();
  });
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) entry.target.motionState.visible = entry.isIntersecting;
    update();
  });
  scenes.forEach(scene => observer.observe(scene));
  document.addEventListener('visibilitychange', update);
  reduced.addEventListener('change', update);
  // Reduced motion on initial load needs no graphics contexts or raster extraction.
  function initialize() {
    if (reduced.matches) return;
    for (const scene of scenes) {
      const state = scene.motionState;
      if (state.loading || state.ready || state.error) continue;
      state.loading = true;
      window.createFireScene(scene).then(renderer => {
        state.renderer = renderer;
        state.ready = true;
        renderer.render(0);
        update();
      }).catch(error => {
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
