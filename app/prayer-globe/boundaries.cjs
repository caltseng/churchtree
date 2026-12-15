// Planar Natural Earth coordinates for roster validation and country camera destinations.
function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function containsPlace(feature, lon, lat) {
  return feature.polygons.some(
    ([outer, ...holes]) => pointInRing(lon, lat, outer) && !holes.some((hole) => pointInRing(lon, lat, hole)),
  );
}

function featureCentre(feature) {
  let best = null;
  let bestArea = -1;
  for (const [ring] of feature.polygons) {
    let area = 0;
    let cx = 0;
    let cy = 0;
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

module.exports = { containsPlace, featureCentre };
