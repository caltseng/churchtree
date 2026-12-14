/* Graphiti renders timelines; the D3 timeline renderers load only when Graphiti cannot. */
(function () {
  'use strict';
  const here = document.currentScript.src;
  const script = (src) =>
    new Promise((resolve, reject) => {
      const element = document.createElement('script');
      element.src = new URL(src, here);
      element.onload = resolve;
      element.onerror = () => reject(new Error(src + ' did not load'));
      document.head.append(element);
    });
  window.loadTimelineRenderer = async function (fallbackScripts, timeout = 4000) {
    let timer;
    try {
      const adapter = await Promise.race([
        import(new URL('./graphiti/timeline-adapter.js', here)).then(async (module) => {
          await module.loadStyles(timeout);
          return module;
        }),
        new Promise((resolve, reject) => {
          timer = setTimeout(() => reject(new Error('Graphiti did not load in time')), timeout);
        }),
      ]);
      return { graphiti: adapter.renderGraphiti, yearDate: adapter.yearDate, yearPoint: adapter.yearPoint };
    } catch (error) {
      console.error('Graphiti timeline unavailable', error);
      try {
        for (const src of fallbackScripts) await script(src);
      } catch (fallbackError) {
        console.error('Fallback timeline unavailable', fallbackError);
      }
      return { graphiti: null };
    } finally {
      clearTimeout(timer);
    }
  };
})();
