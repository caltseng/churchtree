(function () {
  'use strict';
  window.loadTimelineRenderer = async () => window.loadGraphitiModule('timeline-adapter.js', 'timeline-browser.css');
  window.loadSpatialTimeline = async () => {
    const { mountTimeline3D } = await window.loadGraphitiModule('timeline-3d.js');
    return mountTimeline3D;
  };
})();
