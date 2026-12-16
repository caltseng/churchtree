(function () {
  'use strict';
  const here = new URL(document.currentScript.src);
  const moduleURL = (src) => {
    const url = new URL(src, here);
    // Load the adapter in step with the versioned loader across Pages releases.
    url.search = here.search;
    return url;
  };
  window.loadTimelineRenderer = () =>
    window.loadGraphitiModule(moduleURL('./graphiti/timeline-adapter.js'), 'timeline-browser.css');
  window.loadSpatialTimeline = async () => {
    const { mountTimeline3D } = await window.loadGraphitiModule(moduleURL('./graphiti/timeline-3d.js'));
    return mountTimeline3D;
  };
})();
