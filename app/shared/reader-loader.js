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
      const { origin, release } = window.MAIN_BRANCH_CONTENT;
      if (origin === null) throw new Error('Content service is not configured.');
      const response = await fetch(`${origin}/api/v1/${encodeURIComponent(release)}/readers/${kind}/${number}`);
      if (!response.ok)
        throw new Error(
          response.status === 409
            ? 'This version is no longer available. Reload the page.'
            : 'Unable to load this reading.',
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
