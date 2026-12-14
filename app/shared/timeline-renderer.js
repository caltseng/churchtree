/* Graphiti renders timelines by default; D3 loads on opt-out or Graphiti load failure. */
(function () {
  'use strict';
  const here = new URL(document.currentScript.src);
  const moduleURL = (src) => {
    const url = new URL(src, here);
    // Load the adapter in step with the versioned loader across Pages releases.
    url.search = here.search;
    return url;
  };
  const script = (src) =>
    new Promise((resolve, reject) => {
      const element = document.createElement('script');
      element.src = new URL(src, here);
      element.onload = resolve;
      element.onerror = () => reject(new Error(src + ' did not load'));
      document.head.append(element);
    });
  const loadFallback = async (scripts) => {
    try {
      for (const src of scripts) await script(src);
      return { graphiti: null };
    } catch (error) {
      console.error('Fallback timeline unavailable', error);
      return { graphiti: null, fallbackFailed: true };
    }
  };
  window.loadTimelineRenderer = async function (fallbackScripts, { legacy = false, timeout = 4000 } = {}) {
    if (legacy) return loadFallback(fallbackScripts);
    let timer;
    try {
      const adapter = await Promise.race([
        import(moduleURL('./graphiti/timeline-adapter.js')).then(async (module) => {
          await module.loadStyles(timeout);
          return module;
        }),
        new Promise((resolve, reject) => {
          timer = setTimeout(() => reject(new Error('Graphiti did not load in time')), timeout);
        }),
      ]);
      return {
        graphiti: adapter.renderGraphiti,
        yearDate: adapter.yearDate,
        yearPoint: adapter.yearPoint,
        loadSpatial: () => import(moduleURL('./graphiti/timeline-3d.js')).then((module) => module.mountTimeline3D),
      };
    } catch (error) {
      console.error('Graphiti timeline unavailable', error);
      return loadFallback(fallbackScripts);
    } finally {
      clearTimeout(timer);
    }
  };
})();
