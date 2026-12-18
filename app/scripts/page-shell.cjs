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
<meta name="application-name" content="${esc(siteName)}">
<link rel="canonical" href="${esc(canonical)}">
<link rel="icon" href="${esc(prefix)}${esc(icon)}">
<link rel="stylesheet" href="${esc(prefix)}shared/theme.css">${themeScript ? `<script src="${esc(prefix)}shared/theme.js"></script>` : ''}
${brandStyles ? `<link rel="stylesheet" href="${esc(prefix)}shared/brand.css">` : ''}`;
}

function brand({ prefix = '../' } = {}) {
  return `<a class="main-branch-brand" href="${esc(prefix)}" aria-label="Main Branch home"><img class="main-branch-symbol" src="${esc(prefix)}assets/brand/main-branch.svg" width="44" height="44" alt=""><span class="main-branch-copy">Main Branch</span></a>`;
}

function skipLink(target, label) {
  return `<a class="skip-link" href="#${esc(target)}">${esc(label)}</a>`;
}

// The landing page keeps its own header without a page name.
function siteHeader({ className, content = '', prefix, skipTarget, skipLabel }) {
  return `${skipLink(skipTarget, skipLabel)}
<header class="${esc(className)}">${brand({ prefix })}${content}</header>`;
}

// Every other page: Main Branch › page name (the only h1) in one row, then at most one L2 toolbar.
// `content` (header-row actions) and `toolbar` are trusted page-template markup; `pageNameHtml` is
// trusted markup for names that change with the page mode.
function header({
  className = '',
  pageName,
  pageNameHtml,
  content = '',
  toolbar = '',
  toolbarLabel,
  prefix,
  skipTarget,
  skipLabel,
}) {
  if (!pageName) throw new Error('A page header needs a page name');
  return `${skipLink(skipTarget, skipLabel)}
<header class="page-header${className ? ` ${esc(className)}` : ''}"><div class="page-bar">${brand({ prefix })}<span class="page-crumb" aria-hidden="true">›</span><h1 class="page-name">${pageNameHtml || esc(pageName)}</h1>${content}</div>${toolbar ? `\n<div class="page-toolbar" role="group" aria-label="${esc(toolbarLabel || `${pageName} controls`)}">${toolbar}</div>` : ''}</header>`;
}

// L2 toolbar parts. On phones `.toolbar-text` is visually hidden so the control shows only its icon.
const icons = {
  info: '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/></svg>',
  search:
    '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/></svg>',
  filters:
    '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-6 0v6"/></svg>',
  list: '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg>',
};

function iconLabel(icon, text) {
  return `${icons[icon]}<span class="toolbar-text">${esc(text)}</span>`;
}

function infoLink(href, { modal = false } = {}) {
  return `<a class="toolbar-link" href="${esc(href)}"${modal ? ' data-page-info' : ''}>${iconLabel('info', 'Info')}</a>`;
}

function footer({ className, content, prefix, showBrand = false, id, tag = 'footer' }) {
  if (!['footer', 'div'].includes(tag)) throw new Error('Invalid footer element');
  return `<${tag}${className ? ` class="${esc(className)}"` : ''}${id ? ` id="${esc(id)}"` : ''}>${showBrand ? brand({ prefix }) : ''}${content}</${tag}>`;
}

module.exports = { head, header, siteHeader, brand, footer, skipLink, iconLabel, infoLink, domain, asset };
