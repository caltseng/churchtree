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
        import(url).then(async (module) => {
          if (stylesheet) await loadStyles(new URL(stylesheet, url), controller.signal);
          return module;
        }),
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            const error = new Error(`Graphiti assets timed out: ${url}`);
            controller.abort(error);
            reject(error);
          }, GRAPHITI_TIMEOUT_MS);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  };
})();
