import { mountGlobe } from './globe-browser.js';

const PICK_TOLERANCE = 14;

// Every applicable Graphiti motion capability is set explicitly; see docs/prayer-globe.md#motion.
// `autoRotate` keeps its default (on): an explicit value would add Graphiti's own rotation
// control beside the host's Automatic rotation button.
export const globeMotion = Object.freeze({
  level: 'full',
  entrance: true,
  feedback: true,
  dataChanges: true,
  trace: true,
  glide: true,
  transitions: true,
  // The roster has no ordered itineraries or story steps; the timeline-only keys don't apply.
  journeys: false,
  stories: false,
  playback: false,
  compactPlayback: false,
  stillGoing: false,
  networkTime: false,
});

function geoRing(ring) {
  const first = ring[0];
  const last = ring.at(-1);
  const closed = first && first[0] === last[0] && first[1] === last[1];
  const length = closed ? ring.length - 1 : ring.length;
  // The reduced boundaries include a one-point polygon; it has no fill or clickable interior.
  return length < 3 ? null : ring.slice(0, length).map(([longitude, latitude]) => ({ longitude, latitude }));
}

export function globeFeatures(features, cities, coveredFeatureIds = []) {
  const covered = new Set(coveredFeatureIds);
  return [
    ...features.flatMap(({ id, name, polygons }) =>
      polygons.flatMap(([outer, ...inner], index) => {
        const exterior = geoRing(outer);
        if (!exterior) return [];
        return {
          id: `area:${id}:${index}`,
          featureId: id,
          label: name,
          geometry: { type: 'polygon', exterior, holes: inner.map(geoRing).filter(Boolean) },
          fill: covered.has(id) ? 'covered' : 'base',
        };
      }),
    ),
    ...cities.map(({ id, name: label, longitude, latitude }) => ({
      id,
      label,
      geometry: { type: 'point', point: { longitude, latitude } },
    })),
  ];
}

export function createGraphitiGlobe(viewport, options) {
  const features = globeFeatures(options.features, options.cities, options.coveredFeatureIds);
  const countries = new Map(
    features
      .filter(({ geometry }) => geometry.type === 'polygon')
      .map(({ id, featureId, label }) => [id, { type: 'country', id: featureId, name: label }]),
  );
  const place = (pick) => (pick?.kind === 'marker' ? { type: 'city', id: pick.id } : countries.get(pick?.id));
  const host = document.createElement('div');
  let visible = false;
  let spinning = false;
  let selection = null;
  let styledFeatures = features;
  const pointers = new Set();
  let tap;
  let paddedPick;

  function reportSpin(value) {
    if (spinning === value) return;
    spinning = value;
    options.onSpinChange(value);
  }

  const handle = mountGlobe(host, {
    features,
    view: options.view,
    labelMinZoom: 2.2,
    motion: globeMotion,
    onPick(pick) {
      const target = place(paddedPick ?? pick);
      paddedPick = undefined;
      options.onSelect(target);
    },
    onAutoRotateChange: (value) => {
      if (visible) reportSpin(value);
    },
  });
  const root = host.firstElementChild;
  const canvas = root.querySelector('canvas');
  canvas.id = viewport.dataset.canvasId;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', viewport.dataset.canvasLabel);
  canvas.setAttribute('aria-describedby', 'globe-help');

  function hitAt(event) {
    const { left, top } = canvas.getBoundingClientRect();
    return handle.hitTest({ x: event.clientX - left, y: event.clientY - top }, PICK_TOLERANCE);
  }

  const isTap = (event) =>
    tap?.pointerId === event.pointerId && Math.hypot(event.clientX - tap.clientX, event.clientY - tap.clientY) < 5;

  // Enlarge city tap targets without taking over Graphiti's drag, pinch or pick handling.
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || pointers.size >= 2) return;
    pointers.add(event.pointerId);
    // Different pointer types can both be primary during the same pinch.
    tap = pointers.size === 1 && event.isPrimary ? event : undefined;
    // The compatibility mouse event after a touch tap would steal the briefing's focus.
    if (tap && event.pointerType === 'touch') event.preventDefault();
    options.onHover(null);
  });
  canvas.addEventListener(
    'pointerup',
    (event) => {
      pointers.delete(event.pointerId);
      const pick = isTap(event) && hitAt(event);
      if (pick?.kind === 'marker') paddedPick = pick;
      tap = undefined;
    },
    true,
  );
  canvas.addEventListener('pointerup', () => {
    // On water Graphiti may not emit a pick at its smaller native radius.
    if (!paddedPick) return;
    const target = place(paddedPick);
    paddedPick = undefined;
    options.onSelect(target);
  });
  for (const type of ['pointercancel', 'lostpointercapture'])
    canvas.addEventListener(type, (event) => {
      pointers.delete(event.pointerId);
      if (tap?.pointerId === event.pointerId) tap = undefined;
    });

  canvas.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = place(handle.hitTest({ x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 }, PICK_TOLERANCE));
    if (target) {
      event.preventDefault();
      options.onSelect(target);
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    if (tap?.pointerId === event.pointerId && !isTap(event)) tap = undefined;
    if (event.pointerType === 'touch' || event.buttons) return;
    const target = place(hitAt(event));
    canvas.style.cursor = target ? 'pointer' : '';
    options.onHover(target, event);
  });
  canvas.addEventListener('pointerleave', () => options.onHover(null));

  // Preserve the toolbar's rotation preference while pausing actual work offscreen.
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    handle.setAutoRotate(visible && spinning);
  }).observe(canvas);

  const redraw = () => handle.update(styledFeatures, selection);
  new MutationObserver(redraw).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  function animateTo(next, instant) {
    handle.flyTo(next, instant ? 0 : 650);
  }

  viewport.append(root);
  return {
    getView: () => handle.getView(),
    animateTo,
    setView: (next) => animateTo(next, true),
    zoomBy(factor) {
      const current = handle.getView();
      animateTo({ ...current, zoom: current.zoom * factor }, true);
    },
    isSpinning: () => spinning,
    setSpinning(value) {
      reportSpin(value && !options.reducedMotion());
      handle.setAutoRotate(visible && spinning);
    },
    setSelection(featureId, cityId) {
      selection = cityId;
      styledFeatures = featureId
        ? features.map((feature) => (feature.featureId === featureId ? { ...feature, fill: 'selected' } : feature))
        : features;
      redraw();
    },
  };
}
