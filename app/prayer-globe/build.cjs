const fs = require('node:fs');
const path = require('node:path');
const shell = require('../scripts/page-shell.cjs');
const { graphitiDirectory } = require('../scripts/build-graphiti.cjs');
const { featureCentre } = require('./boundaries.cjs');
const { loadData, validate } = require('./data.cjs');
const { renderPage } = require('./render.js');

const data = loadData();
const errors = validate(data);
if (errors.length) throw new Error('Prayer globe data is invalid:\n' + errors.join('\n'));

const features = data.world.features;
const places = {
  ...data.places,
  countries: data.places.countries.map((country) => {
    const featureId = country.naturalEarthId;
    const centre = featureCentre(features.find((feature) => feature.id === featureId));
    return { ...country, featureId, centre: centre.map((coordinate) => Math.round(coordinate * 100) / 100) };
  }),
};
const batches = data.batches.map(({ researchedOn, coverage, profiles, sources }) => ({
  researchedOn,
  coverage,
  profiles,
  sources,
}));
const contentDir = path.resolve(__dirname, '../../.tmp/content');
fs.mkdirSync(contentDir, { recursive: true });
fs.writeFileSync(
  path.join(contentDir, 'prayer-globe.json'),
  JSON.stringify({ schemaVersion: 2, places, features, batches }),
);
fs.writeFileSync(path.join(__dirname, 'index.html'), renderPage(shell, `../${graphitiDirectory}/adapter.js`));
console.log(`Built prayer globe: ${data.places.countries.length} country and city pairs.`);
