/* Dependency-free orthographic globe on a 2D canvas. Pure projection helpers are exported for tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PrayerGlobe = factory();
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const RAD = Math.PI / 180;
  const MIN_SCALE = 1;
  const MAX_SCALE = 8;
  const CITY_LABEL_SCALE = 2.2;

  function clamp(value, low, high) {
    return Math.max(low, Math.min(high, value));
  }

  // View: lambda = longitude at centre, phi = latitude at centre (degrees).
  function rotate(lon, lat, view, point = []) {
    const l = (lon - view.lambda) * RAD,
      p = lat * RAD,
      p0 = view.phi * RAD;
    const cosP = Math.cos(p),
      sinP = Math.sin(p),
      cosL = Math.cos(l),
      cosP0 = Math.cos(p0),
      sinP0 = Math.sin(p0);
    point[0] = cosP * Math.sin(l);
    point[1] = cosP0 * sinP - sinP0 * cosP * cosL;
    point[2] = sinP0 * sinP + cosP0 * cosP * cosL;
    return point;
  }

  // Unit-sphere coordinates; z < 0 is the far hemisphere.
  function project(lon, lat, view) {
    const [x, y, z] = rotate(lon, lat, view);
    return { x, y: -y, visible: z >= 0, z };
  }

  // Clips a ring of rotated unit vectors [x, y, z] to the visible hemisphere (z >= 0).
  // Returns [x, y] points (y up) or null; hidden runs follow the horizon between exact crossings.
  function clipRing(points) {
    const out = [];
    return traceClippedRing(points, points.length, (x, y) => out.push([x, y])) ? out : null;
  }

  function traceClippedRing(points, count, emit) {
    let visible = 0;
    for (let i = 0; i < count; i++) if (points[i][2] >= 0) visible++;
    if (!visible) return false;
    if (visible === count) {
      for (let i = 0; i < count; i++) emit(points[i][0], points[i][1]);
      return true;
    }
    const angle = (p) => Math.atan2(p[1], p[0]);
    let limb = null;
    const toLimb = (a) => {
      if (limb !== null) {
        let delta = a - limb;
        delta = ((((delta + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
        const steps = Math.ceil(Math.abs(delta) / 0.15);
        for (let s = 1; s < steps; s++) {
          const t = limb + (delta * s) / steps;
          emit(Math.cos(t), Math.sin(t));
        }
      }
      emit(Math.cos(a), Math.sin(a));
      limb = a;
    };
    for (let i = 0; i < count; i++) {
      const p = points[i],
        q = points[(i + 1) % count];
      const pv = p[2] >= 0,
        qv = q[2] >= 0;
      if (pv) {
        emit(p[0], p[1]);
        limb = null;
      } else if (Math.hypot(p[0], p[1]) > 1e-9) toLimb(angle(p));
      if (pv !== qv) {
        // The great-circle edge crosses the horizon where the chord does, normalized.
        const t = p[2] / (p[2] - q[2]);
        const x = p[0] + (q[0] - p[0]) * t,
          y = p[1] + (q[1] - p[1]) * t;
        const a = Math.atan2(y, x);
        if (pv) {
          limb = null;
          toLimb(a);
        } else {
          toLimb(a);
          limb = null;
        }
      }
    }
    return true;
  }

  function invert(x, y, view) {
    const yy = -y;
    const rho = Math.hypot(x, yy);
    if (rho > 1) return null;
    const c = Math.asin(rho);
    const p0 = view.phi * RAD;
    const sinc = Math.sin(c),
      cosc = Math.cos(c);
    const lat = rho === 0 ? view.phi : Math.asin(cosc * Math.sin(p0) + (yy * sinc * Math.cos(p0)) / rho) / RAD;
    const lon = view.lambda + Math.atan2(x * sinc, rho * Math.cos(p0) * cosc - yy * Math.sin(p0) * sinc) / RAD;
    return [((((lon + 180) % 360) + 360) % 360) - 180, lat];
  }

  function pointInRing(lon, lat, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i],
        [xj, yj] = ring[j];
      if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  function featureAt(features, lon, lat) {
    for (const feature of features)
      for (const polygon of feature.polygons) {
        if (!pointInRing(lon, lat, polygon[0])) continue;
        if (polygon.slice(1).some((hole) => pointInRing(lon, lat, hole))) continue;
        return feature;
      }
    return null;
  }

  // Area-weighted centre of a feature's largest polygon, used to turn the globe toward a country.
  function featureCentre(feature) {
    let best = null,
      bestArea = -1;
    for (const polygon of feature.polygons) {
      const ring = polygon[0];
      let area = 0,
        cx = 0,
        cy = 0;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const cross = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
        area += cross;
        cx += (ring[j][0] + ring[i][0]) * cross;
        cy += (ring[j][1] + ring[i][1]) * cross;
      }
      if (Math.abs(area) > bestArea) {
        bestArea = Math.abs(area);
        best = area ? [cx / (3 * area), cy / (3 * area)] : ring[0];
      }
    }
    return best;
  }

  function shortestLongitude(from, to) {
    return from + ((((to - from + 180) % 360) + 360) % 360) - 180;
  }

  function legacyGeometry(features, cities) {
    const projectedRing = [];

    return {
      project,
      traceFeature(feature, view, path) {
        let any = false;
        for (const polygon of feature.polygons) {
          for (const ring of polygon) {
            for (let i = 0; i < ring.length; i++) {
              const [lon, lat] = ring[i];
              rotate(lon, lat, view, (projectedRing[i] ??= []));
            }
            let started = false;
            if (
              !traceClippedRing(projectedRing, ring.length, (x, y) => {
                if (started) path.lineTo(x, -y);
                else path.moveTo(x, -y);
                started = true;
              })
            )
              continue;
            any = true;
            path.closePath();
          }
        }
        return any;
      },
      targetAt(x, y, view, tolerance) {
        let best = null;
        let bestDistance = tolerance;
        for (const city of cities) {
          const p = project(city.longitude, city.latitude, view);
          if (!p.visible) continue;
          const distance = Math.hypot(p.x - x, p.y - y);
          if (distance < bestDistance) {
            best = { type: 'city', id: city.id };
            bestDistance = distance;
          }
        }
        if (best) return best;
        const lonLat = invert(x, y, view);
        if (!lonLat) return null;
        const feature = featureAt(features, lonLat[0], lonLat[1]);
        return feature ? { type: 'country', id: feature.id, name: feature.name } : null;
      },
    };
  }

  function create(canvas, options) {
    const ctx = canvas.getContext('2d');
    const features = options.features;
    const covered = new Set(options.coveredFeatureIds);
    const cities = options.cities;
    const geometry = options.geometry ?? legacyGeometry(features, cities);
    const view = { lambda: options.lambda ?? 20, phi: options.phi ?? 15, scale: 1 };
    let selectedFeature = null,
      selectedCity = null,
      hoverId = null,
      spinning = false,
      visible = false,
      animation = null,
      frame = 0,
      last = 0,
      palette,
      size = { width: 0, height: 0, radius: 0, cx: 0, cy: 0 };
    const pointers = new Map();
    let drag = null,
      pinch = null,
      moved = false;

    function refreshColors() {
      const style = getComputedStyle(canvas);
      const v = (name) => style.getPropertyValue(name).trim();
      palette = {
        ocean: v('--globe-ocean') || '#dfe9ee',
        land: v('--globe-land') || '#e6e2d3',
        covered: v('--globe-covered') || '#a8c79a',
        selected: v('--globe-selected') || '#315b43',
        border: v('--globe-border') || '#ffffff',
        graticule: v('--globe-graticule') || '#0000001a',
        city: v('--globe-city') || '#9b3e2b',
        text: v('--ct-text') || '#253b36',
        halo: v('--ct-surface') || '#fffdf7',
      };
      request();
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(rect.width * ratio));
      canvas.height = Math.max(1, Math.round(rect.height * ratio));
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      size = {
        width: rect.width,
        height: rect.height,
        cx: rect.width / 2,
        cy: rect.height / 2,
        radius: (Math.min(rect.width, rect.height) / 2) * 0.9,
      };
      refreshColors();
    }

    const radius = () => size.radius * view.scale;
    function screen(lon, lat) {
      const p = geometry.project(lon, lat, view);
      return { x: size.cx + p.x * radius(), y: size.cy + p.y * radius(), visible: p.visible, z: p.z };
    }

    function draw() {
      const c = palette;
      const r = radius();
      ctx.clearRect(0, 0, size.width, size.height);
      ctx.beginPath();
      ctx.arc(size.cx, size.cy, r, 0, 2 * Math.PI);
      ctx.fillStyle = c.ocean;
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.arc(size.cx, size.cy, r, 0, 2 * Math.PI);
      ctx.clip();
      ctx.strokeStyle = c.graticule;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let lon = -180; lon < 180; lon += 30) {
        let pen = false;
        for (let lat = -90; lat <= 90; lat += 3) {
          const p = screen(lon, lat);
          if (p.visible) pen ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
          pen = p.visible;
        }
      }
      for (let lat = -60; lat <= 60; lat += 30) {
        let pen = false;
        for (let lon = -180; lon <= 180; lon += 3) {
          const p = screen(lon, lat);
          if (p.visible) pen ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
          pen = p.visible;
        }
      }
      ctx.stroke();
      const path = {
        moveTo: (x, y) => ctx.moveTo(size.cx + x * r, size.cy + y * r),
        lineTo: (x, y) => ctx.lineTo(size.cx + x * r, size.cy + y * r),
        closePath: () => ctx.closePath(),
      };
      for (const feature of features) {
        ctx.beginPath();
        if (!geometry.traceFeature(feature, view, path)) continue;
        ctx.fillStyle = feature.id === selectedFeature ? c.selected : covered.has(feature.id) ? c.covered : c.land;
        ctx.fill('evenodd');
        ctx.strokeStyle = feature.id === hoverId ? c.text : c.border;
        ctx.lineWidth = feature.id === hoverId || feature.id === selectedFeature ? 1.5 : 0.6;
        ctx.stroke();
      }
      ctx.restore();
      ctx.beginPath();
      ctx.arc(size.cx, size.cy, r, 0, 2 * Math.PI);
      ctx.strokeStyle = c.graticule;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      const labels = [];
      const showLabels = view.scale >= CITY_LABEL_SCALE;
      ctx.font = '600 12px system-ui, sans-serif';
      const ordered = [...cities].sort((a, b) => (a.id === selectedCity) - (b.id === selectedCity));
      for (const city of ordered) {
        const p = screen(city.longitude, city.latitude);
        if (!p.visible || p.z < 0.08) continue;
        const active = city.id === selectedCity || city.id === hoverId;
        const markerRadius = active ? 7 : 5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, markerRadius, 0, 2 * Math.PI);
        ctx.fillStyle = c.city;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = c.halo;
        ctx.stroke();
        if (!(showLabels || active)) continue;
        const width = ctx.measureText(city.name).width;
        const box = { x: p.x + 9, y: p.y - 8, w: width + 4, h: 16 };
        // Skip overlapping labels so nearby cities stay readable; the selected city always wins.
        if (
          !active &&
          labels.some((b) => b.x < box.x + box.w && box.x < b.x + b.w && b.y < box.y + box.h && box.y < b.y + b.h)
        )
          continue;
        labels.push(box);
        ctx.lineWidth = 3;
        ctx.strokeStyle = c.halo;
        ctx.strokeText(city.name, box.x + 2, p.y + 4);
        ctx.fillStyle = c.text;
        ctx.fillText(city.name, box.x + 2, p.y + 4);
      }
    }

    function request() {
      if (!frame) frame = requestAnimationFrame(tick);
    }

    function tick(time) {
      frame = 0;
      const dt = last ? Math.min(100, time - last) : 16;
      last = time;
      let again = false;
      if (animation) {
        const t = clamp((time - animation.start) / animation.duration, 0, 1);
        const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
        view.lambda = animation.from.lambda + (animation.to.lambda - animation.from.lambda) * e;
        view.phi = animation.from.phi + (animation.to.phi - animation.from.phi) * e;
        view.scale = animation.from.scale + (animation.to.scale - animation.from.scale) * e;
        if (t < 1) again = true;
        else animation = null;
      } else if (spinning && visible) {
        view.lambda -= dt * 0.006;
        again = true;
      }
      draw();
      if (again) request();
      else last = 0;
    }

    function getView() {
      return {
        lambda: Math.round((((((view.lambda + 180) % 360) + 360) % 360) - 180) * 100) / 100,
        phi: Math.round(view.phi * 100) / 100,
        scale: Math.round(view.scale * 100) / 100,
      };
    }

    function setSpinning(value) {
      spinning = Boolean(value);
      if (spinning) animation = null;
      options.onSpinChange?.(spinning);
      request();
    }

    function animateTo(target, instant) {
      const to = {
        lambda: shortestLongitude(view.lambda, target.lambda ?? view.lambda),
        phi: clamp(target.phi ?? view.phi, -80, 80),
        scale: clamp(target.scale ?? view.scale, MIN_SCALE, MAX_SCALE),
      };
      if (instant || options.reducedMotion()) {
        animation = null;
        Object.assign(view, to);
      } else animation = { from: { ...view }, to, start: performance.now(), duration: 650 };
      request();
    }

    function zoomBy(factor) {
      animateTo({ scale: view.scale * factor }, true);
    }

    function hit(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const r = radius();
      if (!r) return null;
      return geometry.targetAt((clientX - rect.left - size.cx) / r, (clientY - rect.top - size.cy) / r, view, 14 / r);
    }

    function userInteracted() {
      if (spinning) setSpinning(false);
      animation = null;
    }

    canvas.addEventListener('pointerdown', (event) => {
      canvas.setPointerCapture?.(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      moved = false;
      userInteracted();
      if (pointers.size === 1) drag = { x: event.clientX, y: event.clientY, lambda: view.lambda, phi: view.phi };
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y), scale: view.scale };
        drag = null;
      }
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!pointers.has(event.pointerId)) {
        const target = hit(event.clientX, event.clientY);
        const id = target ? target.id : null;
        if (id !== hoverId) {
          hoverId = id;
          canvas.style.cursor = target ? 'pointer' : 'grab';
          options.onHover?.(target, event);
          request();
        } else if (target) options.onHover?.(target, event);
        return;
      }
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pinch && pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        view.scale = clamp(
          (pinch.scale * Math.hypot(a.x - b.x, a.y - b.y)) / (pinch.distance || 1),
          MIN_SCALE,
          MAX_SCALE,
        );
        moved = true;
        request();
      } else if (drag) {
        const dx = event.clientX - drag.x,
          dy = event.clientY - drag.y;
        if (Math.hypot(dx, dy) > 4) moved = true;
        const degrees = 180 / Math.PI / radius();
        view.lambda = drag.lambda - dx * degrees;
        view.phi = clamp(drag.phi + dy * degrees, -80, 80);
        request();
      }
    });
    function release(event) {
      if (!pointers.has(event.pointerId)) return;
      pointers.delete(event.pointerId);
      if (pointers.size < 2) pinch = null;
      if (event.type === 'pointerup' && !moved && pointers.size === 0) {
        const target = hit(event.clientX, event.clientY);
        if (target) options.onSelect(target);
      }
      if (pointers.size === 0) drag = null;
    }
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('pointerleave', () => {
      if (hoverId) {
        hoverId = null;
        options.onHover?.(null);
        request();
      }
    });
    canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        userInteracted();
        view.scale = clamp(view.scale * Math.exp(-event.deltaY * 0.0015), MIN_SCALE, MAX_SCALE);
        request();
      },
      { passive: false },
    );
    canvas.addEventListener('keydown', (event) => {
      const step = 10 / view.scale;
      const actions = {
        ArrowLeft: () => (view.lambda -= step),
        ArrowRight: () => (view.lambda += step),
        ArrowUp: () => (view.phi = clamp(view.phi + step, -80, 80)),
        ArrowDown: () => (view.phi = clamp(view.phi - step, -80, 80)),
        '+': () => (view.scale = clamp(view.scale * 1.4, MIN_SCALE, MAX_SCALE)),
        '=': () => (view.scale = clamp(view.scale * 1.4, MIN_SCALE, MAX_SCALE)),
        '-': () => (view.scale = clamp(view.scale / 1.4, MIN_SCALE, MAX_SCALE)),
      };
      if (actions[event.key]) {
        event.preventDefault();
        userInteracted();
        actions[event.key]();
        request();
      } else if (event.key === 'Enter') {
        const target = hit(...centreClient());
        if (target) {
          event.preventDefault();
          options.onSelect(target);
        }
      }
    });
    function centreClient() {
      const rect = canvas.getBoundingClientRect();
      return [rect.left + size.cx, rect.top + size.cy];
    }
    new ResizeObserver(resize).observe(canvas);
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      last = 0;
      if (visible && spinning) request();
    }).observe(canvas);
    new MutationObserver(refreshColors).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', refreshColors);
    resize();

    return {
      getView,
      isAnimating: () => animation !== null,
      setView(next) {
        animateTo(next, true);
      },
      animateTo,
      zoomBy,
      setSpinning,
      isSpinning: () => spinning,
      setSelection(featureId, cityId) {
        selectedFeature = featureId || null;
        selectedCity = cityId || null;
        request();
      },
      centreTarget: () => hit(...centreClient()),
      screenPoint: (lon, lat) => {
        const p = screen(lon, lat);
        const rect = canvas.getBoundingClientRect();
        return { x: rect.left + p.x, y: rect.top + p.y, visible: p.visible };
      },
    };
  }

  return {
    project,
    invert,
    clipRing,
    pointInRing,
    featureAt,
    featureCentre,
    shortestLongitude,
    create,
    CITY_LABEL_SCALE,
  };
});
