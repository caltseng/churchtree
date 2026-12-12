const fs = require('node:fs');
const path = require('node:path');
const sites = require('../../static/standalone/sites.json');

module.exports = function publishStandalone(repo, output) {
  for (const site of sites) {
    if (!/^[a-z][a-z-]+$/.test(site.path)) throw new Error('Invalid standalone path');
    const source = path.join(repo, 'static/standalone', site.path);
    for (const name of Object.keys(site.files)) {
      if (!/^(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.(?:html|css|js|jpg|png|svg|txt)$/i.test(name))
        throw new Error('Invalid standalone file: ' + name);
      const file = path.join(source, name);
      if (!fs.lstatSync(file).isFile() || fs.lstatSync(file).isSymbolicLink())
        throw new Error('Standalone publication requires regular files: ' + file);
      const target = path.join(output, site.path, name);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      if (name.endsWith('.html')) {
        const html = fs.readFileSync(file, 'utf8');
        if (/<meta\b[^>]*name=["']robots["']/i.test(html) || /rel=["']canonical["']/i.test(html))
          throw new Error('Standalone metadata is owned by the publisher: ' + file);
        const canonical = `https://main-branch.com/${site.path}/${name === 'index.html' ? '' : name}`;
        fs.writeFileSync(
          target,
          html.replace(
            '</head>',
            `  <meta name="robots" content="noindex, nofollow">\n  <link rel="canonical" href="${canonical}">\n</head>`,
          ),
        );
      } else if (site.path === 'pink' && name === 'site-content.js') {
        fs.writeFileSync(target, fs.readFileSync(file, 'utf8').replaceAll('futures.html', './'));
      } else {
        fs.copyFileSync(file, target);
      }
    }
  }
};
