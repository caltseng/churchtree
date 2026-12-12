const fs = require('node:fs');
const path = require('node:path');
const sites = require('../../static/standalone/sites.json');
const extensions = new Set(['.html', '.css', '.js', '.jpg', '.png', '.svg', '.txt']);

module.exports = function publishStandalone(repo, output) {
  for (const { path: route } of sites) {
    if (
      typeof route !== 'string' ||
      route.length < 2 ||
      route.startsWith('-') ||
      [...route].some((letter) => !'abcdefghijklmnopqrstuvwxyz-'.includes(letter))
    )
      throw new Error('Invalid standalone route: ' + route);
    fs.cpSync(path.join(repo, 'static/standalone', route), path.join(output, route), {
      recursive: true,
      filter(file) {
        const stat = fs.lstatSync(file);
        if (
          !path.basename(file).startsWith('.') &&
          (stat.isDirectory() || (stat.isFile() && extensions.has(path.extname(file).toLowerCase())))
        )
          return true;
        throw new Error('Invalid standalone runtime entry: ' + file);
      },
    });
  }
};
