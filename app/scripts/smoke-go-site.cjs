const assert = require('node:assert/strict');

// The same probes run against the staged inputs and the deployed Cloud Run revision.
async function smokeGoSite(origin, release) {
  assert.match(release, /^[0-9a-f]{64}$/);
  const probes = [
    [`/api/v1/${release}/nodes/pca`, /application\/json/, /"id":"pca"/],
    [`/api/v1/${release}/prayer-globe`, /application\/json/, /"schemaVersion":2/],
  ];
  await Promise.all(
    probes.map(async ([path, type, content]) => {
      const response = await fetch(new URL(path, origin), {
        redirect: 'manual',
        signal: AbortSignal.timeout(15000),
      });
      assert.equal(response.status, 200, path);
      assert.match(response.headers.get('content-type') || '', type, path);
      assert.match(await response.text(), content, path);
    }),
  );
  const globe = await fetch(new URL(`/api/v1/${release}/prayer-globe`, origin), {
    method: 'HEAD',
    headers: { 'Accept-Encoding': 'gzip' },
    redirect: 'manual',
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(globe.status, 200);
  assert.equal(globe.headers.get('content-encoding'), 'gzip');
  const length = Number(globe.headers.get('content-length'));
  assert(length > 0 && length <= 400_000, `Gzip Prayer Globe payload is ${length} bytes (limit: 400,000)`);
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
}

if (require.main === module) {
  const [, , origin, release] = process.argv;
  smokeGoSite(origin, release)
    .then(() => console.log(`API-only routes and matching content verified at ${origin}`))
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}

module.exports = smokeGoSite;
