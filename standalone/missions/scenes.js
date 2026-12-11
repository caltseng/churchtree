/* global BABYLON */
// Shared scene kit: chapter navigation, tour, media, Babylon.js primitives, Caleb and the render loop.
// Each page loads one stage module (home-scenes.js or mission-scenes.js) that calls startLittleScenes.
window.startLittleScenes = (stage) => {
  'use strict';

  const worldView = new URLSearchParams(window.location.search).get('view') !== 'storybook';
  document.body.classList.toggle('world', worldView);
  document.querySelectorAll('[data-view]').forEach((link) => {
    if ((link.dataset.view === 'world') === worldView) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  const chapters = [...document.querySelectorAll('.chapter')];
  const sceneIdFor = (chapter) => chapter.dataset.scene || chapter.id;
  const sceneIds = chapters.map(sceneIdFor);
  const span = (progress, from, to) => Math.min(1, Math.max(0, (progress - from) / (to - from)));
  const ease = (k) => k * k * (3 - 2 * k);
  const links = [...document.querySelectorAll('.scene-nav a')];
  const canvas = document.getElementById('world');
  const fallback = document.getElementById('scene-fallback');
  const motionToggle = document.getElementById('motion-toggle');
  const tourToggle = document.getElementById('tour-toggle');
  const familyVideo = document.getElementById('family-video');
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused = preference.matches;
  let active = 0;
  let selectScene = () => {};
  let tourEnabled = stage.tour && !preference.matches;
  let tourTimer;
  let syncRendering = () => {};

  function goToChapter(index) {
    chapters[index].scrollIntoView({
      behavior: preference.matches ? 'instant' : 'smooth',
      block: 'start',
    });
  }
  function scheduleTour() {
    window.clearTimeout(tourTimer);
    if (tourEnabled && !document.hidden && (!familyVideo || familyVideo.paused || familyVideo.ended)) {
      tourTimer = window.setTimeout(() => {
        const selectingText = window.getSelection().toString().length > 0;
        const editing = document.activeElement.matches('input, textarea, select, [contenteditable]');
        if (!selectingText && !editing) goToChapter((active + 1) % chapters.length);
        scheduleTour();
      }, 15000);
    }
  }
  // Repeated steps during a smooth scroll build on the pending target, not the lagging active chapter.
  let stepTarget = 0;
  let stepTargetAt = 0;
  function stepChapter(step) {
    const from = performance.now() - stepTargetAt < 900 ? stepTarget : active;
    const next = Math.min(chapters.length - 1, Math.max(0, from + step));
    stepTarget = next;
    stepTargetAt = performance.now();
    if (next !== from) goToChapter(next);
  }
  window.addEventListener('keydown', (event) => {
    scheduleTour();
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (document.activeElement.matches('input, textarea, select, video, audio, [contenteditable], [role=tab]')) return;
    event.preventDefault();
    stepChapter(step);
  });
  const prevButton = document.getElementById('scene-prev');
  const nextButton = document.getElementById('scene-next');
  function updateStepButtons() {
    prevButton.disabled = active === 0;
    nextButton.disabled = active === chapters.length - 1;
  }
  prevButton.addEventListener('click', () => stepChapter(-1));
  nextButton.addEventListener('click', () => stepChapter(1));
  prevButton.hidden = false;
  nextButton.hidden = false;
  updateStepButtons();
  function updateToggleLabels() {
    [
      [tourToggle, !tourEnabled, 'automatic tour'],
      [motionToggle, paused, 'avatar animation'],
    ].forEach(([button, stopped, activity]) => {
      const label = `${stopped ? 'Resume' : 'Pause'} ${activity}`;
      button.setAttribute('aria-label', label);
      button.title = label;
      button.setAttribute('aria-pressed', String(stopped));
    });
  }
  tourToggle.hidden = false;
  tourToggle.addEventListener('click', () => {
    tourEnabled = !tourEnabled;
    updateToggleLabels();
    scheduleTour();
  });
  ['wheel', 'touchstart', 'pointerdown'].forEach((event) => {
    window.addEventListener(event, scheduleTour, { passive: true });
  });
  preference.addEventListener('change', () => {
    paused = preference.matches;
    tourEnabled = stage.tour && !preference.matches;
    updateToggleLabels();
    scheduleTour();
    if (preference.matches) familyVideo?.pause();
    else playFamilyVideo();
    syncRendering();
  });
  updateToggleLabels();
  scheduleTour();

  const shippedButtons = [...document.querySelectorAll('.shipped-logos button')];
  document.querySelectorAll('.shipped-logos[hidden]').forEach((group) => {
    group.hidden = false;
  });
  function showShipped(target) {
    shippedButtons.forEach((button) => {
      const open = button === target;
      button.setAttribute('aria-expanded', String(open));
      document.getElementById(button.getAttribute('aria-controls')).hidden = !open;
    });
  }
  shippedButtons.forEach((button) => button.addEventListener('click', () => showShipped(button)));
  showShipped(shippedButtons[0]);

  const mediaTabs = [...document.querySelectorAll('.media-tabs button')];
  let selectedMedia = 2;
  function playFamilyVideo() {
    if (
      !familyVideo ||
      chapters[active].id !== 'family' ||
      selectedMedia !== 2 ||
      preference.matches ||
      document.hidden
    )
      return;
    if (familyVideo.ended) familyVideo.currentTime = 0;
    familyVideo.play().catch((error) => {
      if (error.name === 'AbortError' && (chapters[active].id !== 'family' || selectedMedia !== 2 || document.hidden))
        return;
      document.getElementById('family-video-status').textContent =
        'Automatic playback is unavailable. Press Play to watch silently.';
      console.warn('Family video autoplay could not start.', error);
    });
  }
  function selectMedia(index) {
    selectedMedia = index;
    if (index !== 2) familyVideo.pause();
    mediaTabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      const panel = document.getElementById(tab.getAttribute('aria-controls'));
      panel.hidden = i !== index;
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', tab.id);
      panel.tabIndex = 0;
    });
    if (index === 2) playFamilyVideo();
  }
  mediaTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectMedia(index));
    tab.addEventListener('keydown', (event) => {
      let next;
      if (event.key === 'ArrowRight') next = (index + 1) % mediaTabs.length;
      else if (event.key === 'ArrowLeft') next = (index + mediaTabs.length - 1) % mediaTabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = mediaTabs.length - 1;
      else return;
      event.preventDefault();
      selectMedia(next);
      mediaTabs[next].focus();
    });
  });
  if (familyVideo) {
    document.querySelector('.media-tabs').hidden = false;
    selectMedia(2);
  }
  ['play', 'pause', 'ended'].forEach((event) => familyVideo?.addEventListener(event, scheduleTour));
  familyVideo?.addEventListener('volumechange', () => {
    if (!familyVideo.muted) familyVideo.muted = true;
  });
  let resumeFamilyVideo = false;
  document.addEventListener('visibilitychange', () => {
    scheduleTour();
    if (familyVideo && document.hidden) {
      resumeFamilyVideo = !familyVideo.paused;
      familyVideo.pause();
    } else if (familyVideo && resumeFamilyVideo) {
      resumeFamilyVideo = false;
      playFamilyVideo();
    }
    syncRendering();
  });

  function activate(index) {
    if (index === active) return;
    if (chapters[active].id === 'family') familyVideo?.pause();
    active = index;
    const chapter = chapters[index];
    document.getElementById('activity-label').textContent = chapter.dataset.activity;
    links.forEach((link, i) => {
      if (i === index) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
    selectScene(index);
    updateStepButtons();
    if (chapter.id === 'family') playFamilyVideo();
  }

  // Sample inside the reading area, above the docked scene on narrow screens.
  let scrollPending = false;
  function updateChapter() {
    scrollPending = false;
    const narrow = window.matchMedia('(max-width: 680px)').matches;
    const visual = document.querySelector('.visual').getBoundingClientRect();
    const readingLine = narrow ? visual.top * 0.4 : window.innerHeight * 0.45;
    let nearest = 0;
    chapters.forEach((chapter, index) => {
      if (chapter.getBoundingClientRect().top <= readingLine) nearest = index;
    });
    activate(nearest);
  }
  window.addEventListener(
    'scroll',
    () => {
      scheduleTour();
      if (!scrollPending) {
        scrollPending = true;
        window.requestAnimationFrame(updateChapter);
      }
    },
    { passive: true },
  );
  window.addEventListener('resize', updateChapter);

  function showFailure(message, error) {
    fallback.hidden = false;
    document.getElementById('fallback-message').textContent = message;
    motionToggle.hidden = true;
    console.error(message, error);
  }
  if (typeof BABYLON === 'undefined' || !BABYLON.Engine.isSupported()) {
    showFailure(
      'The animated preview is unavailable. It needs WebGL and access to the Babylon.js CDN. You can still read every chapter and compare the layouts.',
    );
    updateChapter();
    return;
  }

  let engine;
  try {
    engine = new BABYLON.Engine(canvas, false, { stencil: false }, false);
    const scene = new BABYLON.Scene(engine);
    scene.skipPointerMovePicking = true;
    const palette = getComputedStyle(document.body);
    const paletteColor = (name) => palette.getPropertyValue('--' + name).trim();
    scene.clearColor = BABYLON.Color4.FromHexString(paletteColor('stage') + 'ff');
    const camera = new BABYLON.FreeCamera('story-camera', new BABYLON.Vector3(7, 7, -10), scene);
    camera.mode = BABYLON.Camera.ORTHOGRAPHIC_CAMERA;
    camera.minZ = 0.1;
    camera.maxZ = 160;
    const light = new BABYLON.HemisphericLight('daylight', new BABYLON.Vector3(-0.4, 1, -0.6), scene);
    light.intensity = 0.8;
    light.groundColor = BABYLON.Color3.FromHexString(paletteColor('scene-ground'));
    const sun = new BABYLON.DirectionalLight('sun', new BABYLON.Vector3(-1, -2, 1), scene);
    sun.intensity = 0.3;

    const colors = {
      grass: paletteColor('scene-grass'),
      edge: paletteColor('scene-edge'),
      wall: paletteColor('scene-wall'),
      wood: '#bd8a58',
      darkWood: '#735642',
      teal: '#4f9d9d',
      navy: '#303d52',
      skin: '#d9a17c',
      hair: '#292d31',
      white: '#eee8d3',
      leaf: '#668c63',
      trunk: '#876449',
      gold: '#d7b166',
      screen: '#293e46',
      blue: '#7daab4',
      clay: '#bc775a',
      paper: '#f5edda',
      ink: '#577b7b',
    };
    const materials = new Map();
    function material(color) {
      if (!materials.has(color)) {
        const mat = new BABYLON.StandardMaterial(color, scene);
        mat.diffuseColor = BABYLON.Color3.FromHexString(color);
        mat.specularColor = BABYLON.Color3.Black();
        materials.set(color, mat);
      }
      return materials.get(color);
    }
    function box(name, x, y, z, w, h, d, color, parent) {
      const mesh = BABYLON.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
      mesh.position.set(x, y, z);
      mesh.material = material(colors[color] || color);
      if (parent) mesh.parent = parent;
      return mesh;
    }
    function node(name, position = [0, 0, 0], parent) {
      const result = new BABYLON.TransformNode(name, scene);
      result.position.set(...position);
      if (parent) result.parent = parent;
      return result;
    }
    const spacing = 13;
    function island(root, index, floor, prefix = '') {
      box(prefix + 'island-edge', 0, -0.22, 0.6, 8, 0.48, 6, 'edge', root);
      box(prefix + 'island-floor', 0, 0.035, 0.6, 8, 0.08, 6, floor, root);
      if (index < sceneIds.length - 1) {
        box(
          prefix ? prefix + 'path' : 'connecting-path',
          spacing / 2,
          -0.02,
          -0.7,
          spacing - 8,
          0.15,
          1.1,
          'wood',
          root,
        );
      }
    }
    function bench(root, x, z, style = 'garden', width = style === 'picnic' ? 1.7 : style === 'mail' ? 1.6 : 2.8) {
      const [seatY, seatHeight, seatDepth, backY, backHeight, legOffset, legWidth, legHeight] = {
        garden: [0.65, 0.16, 0.65, 1.02, 0.62, width * 0.36, 0.16, 0.6],
        picnic: [0.55, 0.18, 0.6, 1, 0.65, 0.6, 0.14, 0.5],
        mail: [0.6, 0.15, 0.6, 1.02, 0, 0.6, 0.12, 0.6],
      }[style];
      box('bench-seat', x, seatY, z, width, seatHeight, seatDepth, 'wood', root);
      if (backHeight) box('bench-back', x, backY, z + 0.3, width, backHeight, 0.12, 'wood', root);
      [-1, 1].forEach((side) => {
        box('bench-foot', x + side * legOffset, 0.3, z, legWidth, legHeight, 0.5, 'darkWood', root);
      });
    }
    function createSpeechBubble(parent, name, style = 'huddle') {
      const [width, height, tailX, tailY, tailWidth, tailHeight, dotOffset, dotSize, dotDepth] = {
        huddle: [0.7, 0.38, -0.2, -0.24, 0.14, 0.12, 0.18, 0.08, 0.03],
        welcome: [0.65, 0.35, -0.18, -0.2, 0.1, 0.1, 0.17, 0.055, 0.025],
      }[style];
      const root = node(name, [0, 0, 0], parent);
      box('speech-cloud', 0, 0, 0, width, height, 0.12, 'paper', root);
      box('speech-tail', tailX, tailY, 0, tailWidth, tailHeight, 0.1, 'paper', root);
      const dots = [-dotOffset, 0, dotOffset].map((x) => {
        return box('speech-dot', x, 0, -0.07, dotSize, dotSize, dotDepth, 'ink', root);
      });
      return { root, dots };
    }
    function tree(root, x, z, small = false) {
      const scale = small ? 0.65 : 1;
      box('tree-trunk', x, 0.9 * scale, z, 0.3, 1.8 * scale, 0.3, 'trunk', root);
      box('leaves', x, 2.05 * scale, z, 1.5 * scale, 1.25 * scale, 1.3 * scale, 'leaf', root);
      box('treetop', x - 0.15, 2.75 * scale, z, 1 * scale, 0.5 * scale, 0.85 * scale, 'grass', root);
    }
    function table(root, x, z, style = 'desk') {
      const [width, depth, height] = {
        desk: [2.4, 1, 1.22],
        fellowship: [1.65, 1, 0.88],
        kingdom: [3.4, 1.3, 1.15],
        exploration: [3.2, 1.6, 1.15],
        conversation: [1.45, 0.95, 0.85],
      }[style];
      const desk = style === 'desk';
      box(desk ? 'desktop' : 'community-table', x, height, z, width, desk ? 0.16 : 0.14, depth, 'wood', root);
      [-1, 1].forEach((side) => {
        box(
          desk ? 'desk-leg' : 'table-foot',
          x + side * (desk ? 0.9 : width * 0.35),
          desk ? 0.57 : height / 2,
          z,
          0.14,
          desk ? 1.15 : height,
          depth * 0.7,
          'darkWood',
          root,
        );
      });
    }
    function book(root, x, y, z, color = 'clay') {
      box('book-cover', x, y, z, 0.8, 0.08, 0.58, color, root);
      box('book-pages', x, y + 0.05, z, 0.72, 0.06, 0.51, 'paper', root);
      box('book-spine', x, y + 0.08, z, 0.045, 0.045, 0.51, color, root);
    }
    function person(root, x, z, shirt = 'teal', scale = 1) {
      const actor = node('person', [x, 0, z], root);
      actor.scaling.setAll(scale);
      const leftLeg = node('left-leg', [-0.19, 0.68, 0], actor);
      const rightLeg = node('right-leg', [0.19, 0.68, 0], actor);
      [leftLeg, rightLeg].forEach((leg) => {
        box('trouser', 0, -0.28, 0, 0.29, 0.62, 0.32, 'navy', leg);
        box('shoe', 0, -0.6, -0.065, 0.32, 0.14, 0.46, 'white', leg);
      });
      box('hoodie', 0, 1, 0, 0.8, 0.76, 0.43, shirt, actor);
      box('hoodie-pocket', 0, 0.83, -0.23, 0.43, 0.18, 0.04, shirt, actor);
      box('face', 0, 1.67, 0, 0.57, 0.58, 0.48, 'skin', actor);
      const cap = box('cap', 0, 2, 0.015, 0.65, 0.18, 0.55, 'hair', actor);
      const capBrim = box('cap-brim', 0, 1.94, -0.3, 0.68, 0.08, 0.3, 'hair', actor);
      [-0.13, 0.13].forEach((eye) => box('eye', eye, 1.72, -0.247, 0.055, 0.055, 0.025, 'hair', actor));
      box('smile', 0, 1.51, -0.25, 0.17, 0.045, 0.025, 'white', actor);
      const arms = [-1, 1].map((side) => {
        const arm = node('arm', [side * 0.49, 1.3, 0], actor);
        box('sleeve', 0, -0.19, 0, 0.24, 0.42, 0.3, shirt, arm);
        box('hand', 0, -0.45, 0, 0.21, 0.2, 0.24, 'skin', arm);
        return arm;
      });
      const tips = arms.map((arm) => node('hand-tip', [0, -0.52, 0], arm));
      return { root: actor, arms, tips, legs: [leftLeg, rightLeg], cap, capBrim };
    }

    function facing(fromX, fromZ, toX, toZ) {
      return Math.atan2(-(toX - fromX), -(toZ - fromZ));
    }
    function handTip(actor, i, parent) {
      actor.root.computeWorldMatrix(true);
      actor.arms[i].computeWorldMatrix(true);
      actor.tips[i].computeWorldMatrix(true);
      return actor.tips[i].getAbsolutePosition().subtract(parent.position);
    }

    const caleb = person(null, 0, 0.1);
    caleb.capBrim.position.z = 0.3;
    caleb.cap.material = material('#00274c');
    caleb.capBrim.material = material('#00274c');
    ['10001', '11011', '10101', '10001', '10001'].forEach((row, y) => {
      [...row].forEach((pixel, x) => {
        if (pixel === '1')
          box(
            'maize-cap-mark',
            (x - 2) * 0.033,
            2 + (2 - y) * 0.027,
            0.303,
            0.033,
            0.027,
            0.012,
            '#ffcb05',
            caleb.root,
          );
      });
    });
    const seatedLegs = node('seated-legs', [0, 0.68, 0], caleb.root);
    [-0.19, 0.19].forEach((x) => {
      box('seated-thigh', x, 0, -0.18, 0.29, 0.28, 0.62, 'navy', seatedLegs);
      box('seated-shin', x, -0.23, -0.45, 0.29, 0.62, 0.32, 'navy', seatedLegs);
      box('seated-shoe', x, -0.55, -0.51, 0.32, 0.14, 0.46, 'white', seatedLegs);
    });
    seatedLegs.setEnabled(false);
    // A stage returns { animated, seated, accessories(id, still), pose(id, time, positionX) }.
    const stageScene = stage.build({
      scene,
      colors,
      material,
      box,
      node,
      spacing,
      sceneIds,
      island,
      bench,
      createSpeechBubble,
      tree,
      table,
      book,
      person,
      facing,
      handTip,
      span,
      ease,
      showFailure,
      caleb,
    });
    const animatedRoots = new Set([caleb.root, ...stageScene.animated]);
    // A child's local pose can be static while its animated ancestor still moves it.
    [...scene.transformNodes, ...scene.meshes].forEach((mesh) => {
      for (let ancestor = mesh; ancestor; ancestor = ancestor.parent) {
        if (animatedRoots.has(ancestor)) return;
      }
      mesh.freezeWorldMatrix();
    });
    scene.materials.forEach((mat) => mat.freeze());
    let targetX = sceneIds.indexOf(sceneIdFor(chapters[active])) * spacing;
    let positionX = targetX;
    let cameraX = targetX;
    let time = 0;
    let lastFrame = performance.now();
    const cameraTarget = new BABYLON.Vector3(0, worldView ? 1.2 : 1.1, 0.4);

    function resize() {
      // Narrow docks show a wider world, so render finer to keep faces about as legible as on desktop.
      const pixel = window.matchMedia('(max-width: 680px)').matches ? 1 : 1.5;
      const width = Math.max(1, Math.round(canvas.clientWidth / pixel));
      const height = Math.max(1, Math.round(canvas.clientHeight / pixel));
      engine.setSize(width, height);
      const aspect = width / height;
      const halfWidth = Math.max(5.8, 4.1 * aspect);
      camera.orthoLeft = -halfWidth;
      camera.orthoRight = halfWidth;
      camera.orthoTop = halfWidth / aspect;
      camera.orthoBottom = -halfWidth / aspect;
      if (paused) render(performance.now());
    }
    new ResizeObserver(resize).observe(canvas);
    resize();

    function pose(moving) {
      const activeId = sceneIdFor(chapters[active]);
      caleb.root.position.set(positionX, 0, 0.1);
      caleb.root.rotation.x = 0;
      caleb.root.rotation.z = 0;
      caleb.root.rotation.y = moving ? (targetX > positionX ? -Math.PI / 2 : Math.PI / 2) : -0.18;
      caleb.arms.forEach((arm) => arm.rotation.set(0, 0, 0));
      caleb.legs.forEach((leg) => leg.rotation.set(0, 0, 0));
      const sitting = stageScene.seated.includes(activeId) && !moving;
      seatedLegs.setEnabled(sitting);
      caleb.legs.forEach((leg) => leg.setEnabled(!sitting));
      stageScene.accessories(activeId, !moving);
      if (moving) {
        if (stage.walkZ !== undefined) caleb.root.position.z = stage.walkZ;
        const stride = Math.sin(time * 12) * 0.5;
        caleb.legs[0].rotation.x = stride;
        caleb.legs[1].rotation.x = -stride;
        caleb.arms[0].rotation.x = -stride;
        caleb.arms[1].rotation.x = stride;
        caleb.root.position.y = Math.abs(Math.sin(time * 12)) * 0.05;
        return;
      }
      stageScene.pose(activeId, time, positionX);
    }
    function render(now) {
      const dt = Math.min((now - lastFrame) / 1000, 0.05);
      lastFrame = now;
      if (!paused) time += dt;
      const snap = paused;
      const smoothing = 1 - Math.exp(-dt * 4.5);
      positionX = snap ? targetX : positionX + (targetX - positionX) * smoothing;
      cameraX = snap ? targetX : cameraX + (targetX - cameraX) * smoothing;
      const moving = Math.abs(targetX - positionX) > 0.08;
      pose(moving);
      camera.position.set(cameraX + 7, worldView ? 6.2 : 7.5, -10);
      cameraTarget.x = cameraX;
      camera.setTarget(cameraTarget);
      scene.render();
    }
    selectScene = (index) => {
      targetX = sceneIds.indexOf(sceneIdFor(chapters[index])) * spacing;
      if (paused) render(performance.now());
    };
    const renderLoop = () => render(performance.now());
    syncRendering = () => {
      engine.stopRenderLoop(renderLoop);
      if (!document.hidden) {
        lastFrame = performance.now();
        if (paused) render(lastFrame);
        else engine.runRenderLoop(renderLoop);
      }
    };
    motionToggle.addEventListener('click', () => {
      paused = !paused;
      updateToggleLabels();
      syncRendering();
    });
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      engine.stopRenderLoop(renderLoop);
      showFailure(
        'The graphics context was interrupted. Reload to restart the preview; all chapter text and links remain available.',
      );
    });
    fallback.hidden = true;
    motionToggle.hidden = false;
    updateToggleLabels();
    updateChapter();
    syncRendering();
    if (stage.renderWhenReady) {
      scene.executeWhenReady(() => {
        if (paused && !document.hidden) render(performance.now());
      });
    }
  } catch (error) {
    if (engine) engine.dispose();
    showFailure('The Babylon.js preview could not start. All chapter text and links remain available.', error);
    updateChapter();
  }
};
