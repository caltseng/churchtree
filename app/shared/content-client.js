(() => {
  'use strict';
  function getConfig() {
    const config = window.MAIN_BRANCH_CONTENT;
    if (typeof config?.origin !== 'string' || !config.release) throw new Error('Content service is not configured.');
    return config;
  }
  async function fetchContent(path, fallbackMessage, options) {
    const { origin, release } = getConfig();
    const response = await fetch(`${origin}/api/v1/${encodeURIComponent(release)}/${path}`, options);
    if (!response.ok)
      throw Object.assign(
        new Error(response.status === 409 ? 'This version is no longer available. Reload the page.' : fallbackMessage),
        { status: response.status },
      );
    return response;
  }
  window.ContentClient = { getConfig, fetchContent };
})();
