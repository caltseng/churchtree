/* Graphiti renders timelines by default; D3 loads on opt-out or Graphiti load failure. */
(function () {
  'use strict';
  const here = new URL(document.currentScript.src);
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
  window.loadTimelineRenderer = async function (fallbackScripts, { legacy = false } = {}) {
    if (legacy) return loadFallback(fallbackScripts);
    try {
      const adapter = await window.loadGraphitiModule('timeline-adapter.js', 'timeline-browser.css');
      return {
        graphiti: adapter.renderGraphiti,
        yearDate: adapter.yearDate,
        yearPoint: adapter.yearPoint,
        loadSpatial: async () => {
          const { mountTimeline3D } = await window.loadGraphitiModule('timeline-3d.js');
          return mountTimeline3D;
        },
      };
    } catch (error) {
      console.error('Graphiti timeline unavailable', error);
      return loadFallback(fallbackScripts);
    }
  };
})();
