const assert = require('node:assert/strict');

// The same probes run against the staged inputs and the deployed Cloud Run revision.
async function smokeGoSite(origin, release) {
  assert.match(release, /^[0-9a-f]{64}$/);
  const probes = [
    ['/', /text\/html/, /id="home-items"/],
    ['/church-history/', /text\/html/, /id="graph"/],
    ['/us-denominations/', /text\/html/, /id="affiliation-view"/],
    ['/global-church/', /text\/html/, /id="thailand-history"/],
    ['/china-history/', /text\/html/, /<noscript>/],
    ['/cambodia-history/', /text\/html/, /<noscript>/],
    ['/thailand-history/', /text\/html/, /<noscript>/],
    ['/westminster-standards/', /text\/html/, /id="wlc"/],
    ['/westminster/', /text\/html/, /href="\.\.\/wcf\/"/],
    ['/wcf/?chapter=2', /text\/html/, /id="chapter-2"/],
    ['/wsc/?question=3', /text\/html/, /id="q-3"/],
    ['/wlc/?question=4', /text\/html/, /id="q-4"/],
    ['/word-made-fire/', /text\/html/, /https:\/\/storage\.googleapis\.com\/[^"]+\.mp3/],
    ['/pink/', /text\/html/, /id="hero-photos"/],
    ['/pink/explore.html', /text\/html/, /id="reader-main"/],
    ['/missions/', /text\/html/, /id="scene-fallback"/],
    ['/shared/backend-config.js', /javascript/, new RegExp(`release: "${release}", origin: ''`)],
    ['/shared/theme-controls.css', /text\/css/, /--/],
    ['/data/data.js', /javascript/, new RegExp(release)],
    ['/china-history/public-data.js', /javascript/, /COUNTRY_HISTORY_DATA/],
    ['/us-denominations/public-data.js', /javascript/, /window\./],
    ['/assets/brand/main-branch.svg', /image\/svg\+xml/, /<svg/],
    ['/wcf/scripture-proofs.json', /application\/json/, /\S/],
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
  for (const path of [
    '/assets/',
    '/CNAME',
    '/.nojekyll',
    '/research/',
    '/content/release.json',
    '/prayer-globe/',
    '/prayer-globe/globe.css',
    '/prayer-globe/render.js',
  ]) {
    const response = await fetch(new URL(path, origin), { redirect: 'manual', signal: AbortSignal.timeout(15000) });
    assert.equal(response.status, 404, path);
  }
}

if (require.main === module) {
  const [, , origin, release] = process.argv;
  smokeGoSite(origin, release)
    .then(() => console.log(`Go site routes, assets and matching content verified at ${origin}`))
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}

module.exports = smokeGoSite;
