(() => {
  'use strict';
  const here = new URL(document.currentScript.src);
  function loadStyles(url) {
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
      document.head.append(stylesheet);
    });
  }

  window.loadGraphitiModule = async function (name, stylesheet) {
    const url = new URL(name, here);
    url.search = here.search;
    const module = await import(url);
    if (stylesheet) await loadStyles(new URL(stylesheet, url));
    return module;
  };

  window.showGraphitiError = function (container, message, error) {
    console.error(message, error);
    const note = document.createElement('p');
    note.setAttribute('role', 'alert');
    note.textContent = message;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Retry';
    retry.onclick = () => location.reload();
    container.replaceChildren(note, retry);
  };
})();
