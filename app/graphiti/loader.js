(() => {
  'use strict';
  const here = new URL(document.currentScript.src);
  const GRAPHITI_TIMEOUT_MS = 4000;

  function loadStyles(url, signal) {
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
      const stylesheet = document.createElement('link');
      stylesheet.rel = 'stylesheet';
      stylesheet.href = url;
      const fail = (error) => {
        stylesheet.remove();
        reject(error);
      };
      stylesheet.onload = resolve;
      stylesheet.onerror = () => fail(new Error(`Graphiti stylesheet did not load: ${url}`));
      signal.addEventListener('abort', () => fail(signal.reason), { once: true });
      document.head.append(stylesheet);
    });
  }

  window.loadGraphitiModule = async function (name, stylesheet) {
    const url = new URL(name, here);
    url.search = here.search;
    const controller = new AbortController();
    let timer;
    try {
      return await Promise.race([
        Promise.all([
          import(url),
          stylesheet ? loadStyles(new URL(stylesheet, url), controller.signal) : undefined,
        ]).then(([module]) => module),
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            reject(new Error(`Graphiti assets timed out: ${url}`));
          }, GRAPHITI_TIMEOUT_MS);
        }),
      ]);
    } catch (error) {
      controller.abort(error);
      throw error;
    } finally {
      clearTimeout(timer);
    }
  };
})();
