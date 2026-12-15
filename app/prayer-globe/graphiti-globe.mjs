import { mountGlobe } from './globe-browser.js';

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

export function createGraphitiGlobe(legacyCanvas, options) {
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

  function reportSpin(value) {
    if (spinning === value) return;
    spinning = value;
    options.onSpinChange(value);
  }

  const handle = mountGlobe(host, {
    features,
    view: { longitude: options.lambda, latitude: options.phi, zoom: options.scale },
    labelMinZoom: 2.2,
    onPick: (pick) => options.onSelect(place(pick)),
    onAutoRotateChange: (value) => {
      if (visible) reportSpin(value);
    },
  });
  const root = host.firstElementChild;
  const canvas = root.querySelector('canvas');
  for (const attr of ['id', 'role', 'aria-label', 'aria-describedby'])
    canvas.setAttribute(attr, legacyCanvas.getAttribute(attr));
  legacyCanvas.replaceWith(root);

  canvas.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = place(handle.hitTest({ x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 }, 14));
    if (target) {
      event.preventDefault();
      options.onSelect(target);
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' || event.buttons) return;
    const { left, top } = canvas.getBoundingClientRect();
    const target = place(handle.hitTest({ x: event.clientX - left, y: event.clientY - top }, 14));
    canvas.style.cursor = target ? 'pointer' : '';
    options.onHover(target, event);
  });
  for (const type of ['pointerleave', 'pointerdown']) canvas.addEventListener(type, () => options.onHover(null));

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

  function getView() {
    const { longitude: lambda, latitude: phi, zoom: scale } = handle.getView();
    return { lambda, phi, scale };
  }

  function animateTo(next, instant) {
    const { lambda, phi, scale } = { ...getView(), ...next };
    handle.flyTo({ longitude: lambda, latitude: phi, zoom: scale }, instant ? 0 : 650);
  }

  return {
    getView,
    animateTo,
    setView: (next) => animateTo(next, true),
    zoomBy: (factor) => animateTo({ scale: getView().scale * factor }, true),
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
