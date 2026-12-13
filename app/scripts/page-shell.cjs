const { esc } = require('../shared/html-escape.js');
const { domain } = require('../../site.config.json');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

// Pages reference the same files many times; hash each unchanged file once.
const versions = new Map();

function asset(url, directory, root) {
  if (/^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(url)) return url;
  const [pathname, fragment] = url.split('#');
  const [filename, query = ''] = pathname.split('?');
  if (!/\.(?:css|js|json|svg|png|jpe?g|webp|gif|ico|avif|woff2?)$/i.test(filename)) return url;
  const file = filename.startsWith('/')
    ? path.join(root, decodeURIComponent(filename))
    : path.resolve(directory, decodeURIComponent(filename));
  if (!file.startsWith(root + path.sep)) throw new Error('Asset escapes site: ' + url);
  const { mtimeMs, size } = fs.statSync(file);
  const stamp = mtimeMs + ':' + size;
  let cached = versions.get(file);
  if (cached?.stamp !== stamp) {
    cached = { stamp, version: createHash('sha256').update(fs.readFileSync(file)).digest('hex') };
    versions.set(file, cached);
  }
  const { version } = cached;
  const params = new URLSearchParams(query);
  params.set('v', version);
  return filename + '?' + params.toString() + (fragment === undefined ? '' : '#' + fragment);
}

function head({
  title,
  description,
  canonical,
  prefix = '../',
  themeScript = true,
  siteName = 'Main Branch',
  icon = 'assets/brand/main-branch.svg',
  brandStyles = true,
}) {
  return `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}">
<meta name="application-name" content="${esc(siteName)}"><meta property="og:site_name" content="${esc(siteName)}">
<link rel="canonical" href="${esc(canonical)}">
<link rel="icon" href="${esc(prefix)}${esc(icon)}">
<link rel="stylesheet" href="${esc(prefix)}shared/theme.css">${themeScript ? `<script src="${esc(prefix)}shared/theme.js"></script>` : ''}
${brandStyles ? `<link rel="stylesheet" href="${esc(prefix)}shared/brand.css">` : ''}`;
}

function brand({ prefix = '../', tagline = false } = {}) {
  return `<a class="main-branch-brand" href="${esc(prefix)}" aria-label="Main Branch home"><img class="main-branch-symbol" src="${esc(prefix)}assets/brand/main-branch.svg" width="44" height="44" alt=""><span class="main-branch-copy">Main Branch${tagline ? '<small>HISTORY · IDEAS · SOURCES</small>' : ''}</span></a>`;
}

function skipLink(target, label) {
  return `<a class="skip-link" href="#${esc(target)}">${esc(label)}</a>`;
}

// Content is trusted page-template markup; text and URLs use the escaping helper.
function header({ className, content = '', prefix, tagline, brandHeading = false, skipTarget, skipLabel }) {
  const lockup = brand({ prefix, tagline });
  return `${skipLink(skipTarget, skipLabel)}
<header class="${esc(className)}">${brandHeading ? `<h1>${lockup}</h1>` : lockup}${content}</header>`;
}

function footer({ className, content, prefix, showBrand = false, id, tag = 'footer' }) {
  if (!['footer', 'div'].includes(tag)) throw new Error('Invalid footer element');
  return `<${tag}${className ? ` class="${esc(className)}"` : ''}${id ? ` id="${esc(id)}"` : ''}>${showBrand ? brand({ prefix }) : ''}${content}</${tag}>`;
}

module.exports = { head, header, brand, footer, skipLink, domain, asset };
