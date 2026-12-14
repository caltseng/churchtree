const browserTest = require('../scripts/browser-test.cjs');
const { createHash } = require('node:crypto');
const fixtures = require('./test-browser-fixtures.cjs');
const { checkViewport } = require('./test-browser-viewport.cjs');
const { checkAccessibilityAndMotion } = require('./test-browser-access.cjs');
const {
  data,
  root,
  rootId,
  religionId,
  affiliationId,
  familyId,
  numericLeafId,
  thresholdId,
  alternateFamilyId,
  alternateLeafId,
  traditionId,
  intersectionId,
  smallTraditionId,
  largeChildId,
  smallChildId,
} = fixtures;

browserTest(
  root,
  async ({ browser, base }) => {
    const started = performance.now();
    await Promise.all([
      ...[
        { width: 320, height: 568 },
        { width: 667, height: 375 },
        { width: 1440, height: 1000 },
      ].map((size) => checkViewport(browser, base, size)),
      checkAccessibilityAndMotion(browser, base),
    ]);
    const manifest = {
      records: Object.keys(data.records),
      attendance: data.attendance.records.map((row) => row.id),
      populations: data.demographics.populations.map((row) => row.id),
      selected: [
        rootId,
        religionId,
        affiliationId,
        familyId,
        numericLeafId,
        thresholdId,
        alternateFamilyId,
        alternateLeafId,
        traditionId,
        intersectionId,
        smallTraditionId,
        largeChildId,
        smallChildId,
      ],
      viewports: ['320x568', '667x375', '1440x1000', '1280x960', '390x844', '640x480'],
    };
    console.log(
      JSON.stringify({
        suite: 'us-denominations',
        browser: browser.version(),
        records: manifest.records.length,
        attendance: manifest.attendance.length,
        populations: manifest.populations.length,
        manifestSha256: createHash('sha256').update(JSON.stringify(manifest)).digest('hex'),
        seconds: (performance.now() - started) / 1000,
      }),
    );
  },
  { rendererFallback: true },
).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
