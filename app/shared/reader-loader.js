(() => {
  'use strict';
  const routes = {
    wcf: { param: 'chapter', count: 33 },
    wsc: { param: 'question', count: 107 },
    wlc: { param: 'question', count: 196 },
  };
  const kind = location.pathname.split('/').filter(Boolean).pop();
  const route = routes[kind];
  const status = document.getElementById('reader-status');
  const values = new URLSearchParams(location.search).getAll(route.param);
  const number = values.length ? values[0] : '1';
  if (values.length > 1 || !/^[1-9]\d*$/.test(number) || Number(number) > route.count) {
    status.textContent = 'This reading does not exist.';
    status.setAttribute('role', 'alert');
    return;
  }
  async function load() {
    status.textContent = 'Loading reading…';
    try {
      const response = await window.ContentClient.fetchContent(
        `readers/${kind}/${number}`,
        'Unable to load this reading.',
      );
      if (!response.headers.get('Content-Type')?.startsWith('text/html')) throw new Error('Invalid reading response.');
      const html = await response.text();
      document.open();
      document.write(html);
      document.close();
    } catch (error) {
      status.textContent = error.message || 'Unable to load this reading.';
      status.setAttribute('role', 'alert');
      const retry = document.createElement('button');
      retry.textContent = 'Retry';
      retry.addEventListener('click', load);
      status.append(' ', retry);
    }
  }
  load();
})();
