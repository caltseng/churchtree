// Published beside the pinned Graphiti globe module, not the legacy globe.js.
import { globeAreaContains, hitTestGlobe, projectGlobePoint, projectGlobePolygon } from './globe.js';

function geoRing(ring) {
  const first = ring[0];
  const last = ring.at(-1);
  const closed = first && first[0] === last[0] && first[1] === last[1];
  const length = closed ? ring.length - 1 : ring.length;
  // The reduced boundaries include a one-point polygon; it has no fill or clickable interior.
  return length < 3 ? null : ring.slice(0, length).map(([longitude, latitude]) => ({ longitude, latitude }));
}

export function createGlobeGeometry(features, cities) {
  const polygons = new Map(
    features.map((feature) => [
      feature,
      feature.polygons.flatMap(([outer, ...inner]) => {
        const exterior = geoRing(outer);
        return exterior ? [{ exterior, holes: inner.map(geoRing).filter(Boolean) }] : [];
      }),
    ]),
  );
  const areas = new Map();
  let camera;
  let markers;

  function cameraAt({ lambda, phi }) {
    if (!camera || camera.longitude !== lambda || camera.latitude !== phi) {
      camera = { longitude: lambda, latitude: phi };
      areas.clear();
      markers = undefined;
    }
    return camera;
  }

  function areasOf(feature, camera) {
    if (!areas.has(feature)) {
      areas.set(
        feature,
        polygons.get(feature).map((polygon) => projectGlobePolygon(polygon, camera)),
      );
    }
    return areas.get(feature);
  }

  return {
    project(longitude, latitude, view) {
      const point = projectGlobePoint({ longitude, latitude }, cameraAt(view));
      if (!point) return { x: 0, y: 0, z: 0, visible: false };
      const { x, y } = point;
      return { x, y, z: Math.sqrt(Math.max(0, 1 - x * x - y * y)), visible: true };
    },
    traceFeature(feature, view, path) {
      let drawn = false;
      for (const polygon of areasOf(feature, cameraAt(view))) {
        for (const ring of polygon) {
          if (!ring.length) continue;
          path.moveTo(ring[0].x, ring[0].y);
          for (let i = 1; i < ring.length - 1; i++) path.lineTo(ring[i].x, ring[i].y);
          path.closePath();
          drawn = true;
        }
      }
      return drawn;
    },
    targetAt(x, y, view, tolerance) {
      const camera = cameraAt(view);
      markers ??= cities.flatMap(({ id, longitude, latitude }) => {
        const point = projectGlobePoint({ longitude, latitude }, camera);
        return point ? [{ id, paths: [[point]] }] : [];
      });
      const point = { x, y };
      const id = hitTestGlobe(markers, point, tolerance);
      if (id !== null) return { type: 'city', id };
      const feature = features.find((feature) =>
        areasOf(feature, camera).some((area) => globeAreaContains(area, point)),
      );
      return feature ? { type: 'country', id: feature.id, name: feature.name } : null;
    },
  };
}
