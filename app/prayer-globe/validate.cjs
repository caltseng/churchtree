const { loadData, validate } = require('./data.cjs');
const data = loadData();
const errors = validate(data);
if (errors.length) {
  console.error('Prayer globe validation failed:\n' + errors.join('\n'));
  process.exit(1);
}
const profiles = data.batches.flatMap((batch) => batch.profiles);
const measures = profiles.flatMap((profile) => profile.measures);
const status = (s) => measures.filter((m) => m.status === s).length;
console.log(
  `Prayer globe data valid: ${data.places.countries.length} countries, ${data.places.cities.length} cities, ` +
    `${profiles.reduce((n, p) => n + p.items.length, 0)} briefing items, measures ${status('reported')} reported / ` +
    `${status('derived')} derived / ${status('unavailable')} unavailable.`,
);
