const fs = require('fs'),
  path = require('path'),
  assert = require('node:assert/strict');
const root = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, '../../dist');
const { graphitiDirectory } = require('./build-graphiti.cjs');
const { countryHistories } = require('../../site.config.json');
function files(folder) {
  return fs.readdirSync(folder).flatMap((name) => {
    const file = path.join(folder, name);
    return fs.statSync(file).isDirectory() ? files(file) : [file];
  });
}
const errors = [];
// Inspect generated data and comments as well as visible links. Historical
// citations and license notices for unrelated projects remain allowed.
require('./verify-public-privacy.cjs')(root);
const publicFiles = files(root)
  .filter((name) => name.endsWith('.html') || name.endsWith('.css'))
  .map((file) => ({ file, directory: path.dirname(file) }));
if (!process.argv[2]) {
  const content = path.resolve(__dirname, '../../.tmp/content');
  require('./verify-public-privacy.cjs')(content);
}
for (const { file, directory } of publicFiles) {
  const text = fs.readFileSync(file, 'utf8');
  const refs = file.endsWith('.html')
    ? [...text.matchAll(/\b(?:src|data-src|href)\s*=\s*["']([^"']+)["']/g)].map((m) => m[1])
    : [...text.matchAll(/url\(\s*["']?([^\s"')]+)["']?\s*\)/g)].map((m) => m[1]);
  for (const ref of refs) {
    if (/^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(ref)) continue;
    const clean = decodeURIComponent(ref.split(/[?#]/)[0]);
    const target = clean.startsWith('/') ? path.join(root, clean) : path.resolve(directory, clean);
    if (!target.startsWith(root + path.sep) && target !== root) {
      errors.push('Path escapes site: ' + ref);
      continue;
    }
    if (!process.argv[2]) {
      for (const country of countryHistories) {
        const file = path.join(root, country.path, 'index.html');
        const scripts = fs.readFileSync(file, 'utf8').match(/<script\b[^>]*>/g) ?? [];
        const controller = scripts.find((tag) => /\ssrc=["']\.\.\/country-history\/controller\.js\?/.test(tag));
        const loader = controller?.match(/\sdata-src=["']([^"']+)["']/)?.[1];
        assert(
          loader?.startsWith(`../${graphitiDirectory}/loader.js?`) && /\?v=[a-f0-9]{64}$/.test(loader),
          `${country.path}: missing versioned lazy Graphiti loader`,
        );
        assert(
          !scripts.some((tag) => /\ssrc=["'][^"']*\/graphiti\/[^"']*\/loader\.js(?:[?"'])/.test(tag)),
          `${country.path}: Graphiti loader must not be an eager script`,
        );
      }
    }
    if (!fs.existsSync(target)) errors.push(path.relative(root, file) + ': missing ' + ref);
  }
}
assert(
  !fs.existsSync(path.join(root, 'app')) &&
    !fs.existsSync(path.join(root, 'docs')) &&
    !fs.existsSync(path.join(root, 'history')) &&
    !fs.existsSync(path.join(root, 'research')) &&
    !fs.existsSync(path.join(root, 'static')) &&
    !fs.existsSync(path.join(root, '.git')),
  'Development files must not be published',
);
assert.equal(fs.readFileSync(path.join(root, 'CNAME'), 'utf8').trim(), 'main-branch.com');
const graphiti = path.join(root, graphitiDirectory);
assert.deepEqual(
  fs.readdirSync(path.dirname(graphiti)),
  [path.basename(graphiti)],
  'Graphiti assets must share one revision directory',
);
if (errors.length) throw new Error(errors.join('\n'));
console.log('Published asset references and artifact boundaries pass.');
