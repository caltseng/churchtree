const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const root = path.resolve(__dirname, '../..');
function files(folder) {
  return fs.readdirSync(folder).flatMap((name) => {
    const file = path.join(folder, name);
    return fs.statSync(file).isDirectory() ? files(file) : [file];
  });
}
const tracked = spawnSync('git', ['ls-files', '-z', '--', '*.js', '*.cjs', '*.mjs'], { cwd: root, encoding: 'utf8' });
if (tracked.status !== 0) throw new Error('git ls-files failed: ' + tracked.stderr);
const scripts = tracked.stdout
  .split('\0')
  .filter(Boolean)
  .map((name) => path.join(root, name));
for (const script of scripts) {
  const check = spawnSync(process.execPath, ['--check', script], { encoding: 'utf8' });
  if (check.status !== 0) {
    process.stderr.write(check.stderr);
    process.exit(1);
  }
}
for (const file of files(path.join(root, 'history')).filter((n) => n.endsWith('.json')))
  JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
console.log(`Syntax checked ${scripts.length} scripts and all source JSON.`);
