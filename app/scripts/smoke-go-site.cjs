const assert = require('node:assert/strict');
const http = require('node:http');
const https = require('node:https');
const { gunzipSync } = require('node:zlib');
const { renderContent } = require('../prayer-globe/render.js');

const gzipLimit = 400_000;

function nonemptyArray(values, predicate) {
  return Array.isArray(values) && values.length > 0 && values.every(predicate);
}

function validGeometry(globe) {
  return (
    nonemptyArray(globe.features, (feature) =>
      nonemptyArray(feature?.polygons, (polygon) =>
        nonemptyArray(polygon, (ring) =>
          nonemptyArray(ring, (point) => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)),
        ),
      ),
    ) &&
    nonemptyArray(globe.places?.cities, (city) => Number.isFinite(city?.longitude) && Number.isFinite(city.latitude))
  );
}

async function checkGzipGlobe(url, browserOrigin) {
  const headers = { 'Accept-Encoding': 'gzip' };
  if (browserOrigin) headers.Origin = browserOrigin;
  // Unlike fetch, the core HTTP clients do not decompress the response body.
  const client = url.protocol === 'https:' ? https : http;
  const response = await new Promise((resolve, reject) => {
    client.get(url, { headers, signal: AbortSignal.timeout(15000) }, resolve).once('error', reject);
  });
  const label = `${url.pathname} (${browserOrigin || 'no Origin header'})`;
  try {
    assert.equal(response.statusCode, 200, label);
    assert.match(response.headers['content-type'] || '', /application\/json/, label);
    assert.deepEqual(response.headersDistinct['content-encoding'], ['gzip'], `${label}: expected gzip`);
    if (browserOrigin) {
      assert.deepEqual(response.headersDistinct['access-control-allow-origin'], [browserOrigin], `${label}: CORS`);
    }

    const chunks = [];
    let bytes = 0;
    for await (const chunk of response) {
      bytes += chunk.length;
      assert(bytes <= gzipLimit, `${label}: gzip body exceeds 400,000 encoded bytes`);
      chunks.push(chunk);
    }
    const { buffer, engine } = gunzipSync(Buffer.concat(chunks, bytes), { info: true });
    assert.equal(engine.bytesWritten, bytes, `${label}: trailing data after gzip`);
    const globe = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer));
    assert.equal(globe?.schemaVersion, 2, `${label}: expected schemaVersion 2`);
    assert(validGeometry(globe), `${label}: invalid Globe geometry`);
    assert(
      globe.places.countries?.length && globe.batches?.[0]?.profiles?.length,
      `${label}: missing Globe countries or profiles`,
    );
    const { profile } = renderContent(globe);
    for (const [kind, places] of [
      ['country', globe.places.countries],
      ['city', globe.places.cities],
    ]) {
      for (const place of places) {
        assert.doesNotThrow(() => profile(place, kind), `${label}: Globe briefing cannot render for ${place.id}`);
      }
    }
    return { browserOrigin, bytes };
  } finally {
    response.destroy();
  }
}

// The same probes run against the staged inputs and the deployed Cloud Run revision.
async function smokeGoSite(origin, release, ...browserOrigins) {
  assert.match(release, /^[0-9a-f]{64}$/);
  const nodePath = `/api/v1/${release}/nodes/pca`;
  const node = await fetch(new URL(nodePath, origin), {
    redirect: 'manual',
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(node.status, 200, nodePath);
  assert.match(node.headers.get('content-type') || '', /application\/json/, nodePath);
  assert.match(await node.text(), /"id":"pca"/, nodePath);
  const globeURL = new URL(`/api/v1/${release}/prayer-globe`, origin);
  const measurements = await Promise.all(
    (browserOrigins.length ? browserOrigins : [undefined]).map((browserOrigin) =>
      checkGzipGlobe(globeURL, browserOrigin),
    ),
  );
  for (const path of [
    '/',
    '/church-history/',
    '/wcf/?chapter=2',
    '/wcf/2.html',
    '/wsc/3.html',
    '/wlc/4.html',
    '/shared/backend-config.js',
    '/assets/brand/main-branch.svg',
    '/content/release.json',
    '/prayer-globe/',
    '/prayer-globe/globe.css',
    `/api/v1/${release}/readers/wcf/2`,
  ]) {
    const response = await fetch(new URL(path, origin), { redirect: 'manual', signal: AbortSignal.timeout(15000) });
    assert.equal(response.status, 404, path);
    assert.match(response.headers.get('content-type') || '', /^text\/plain/, path);
  }
  return measurements;
}

if (require.main === module) {
  const [, , origin, release, ...browserOrigins] = process.argv;
  smokeGoSite(origin, release, ...browserOrigins)
    .then((measurements) => {
      for (const { browserOrigin, bytes } of measurements) {
        console.log(`Verified gzip schema 2: ${bytes} encoded bytes (${browserOrigin || 'no Origin header'})`);
      }
      console.log(`API-only routes and matching content verified at ${origin}`);
    })
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}

module.exports = smokeGoSite;
