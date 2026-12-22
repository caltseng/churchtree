const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { inflateSync } = require('node:zlib');
const config = require('../../site.config.json');
const standalones = require('../../static/standalone/sites.json');
const { esc } = require('../shared/html-escape.js');
const { asset } = require('./page-shell.cjs');

const origin = `https://${config.domain}`;
const pages = [
  config.home,
  ...config.pages,
  ...config.countryHistories,
  ...config.westminsterDocuments,
  ...(config.optionalPages ?? []).map((page) => ({ ...page, optional: true })),
  ...standalones.flatMap((site) =>
    site.linkPreviews.map((page) => ({ touchIcon: site.touchIcon, ...page, path: `${site.path}/${page.path}` })),
  ),
];
const routes = new Map();
for (const page of pages) {
  assert.match(page.path, /^(?:[a-z0-9-]+\/)*(?:[a-z0-9-]+\.html)?$/, 'Invalid link preview route');
  assert(!routes.has(page.path), `Duplicate link preview route: ${page.path}`);
  routes.set(page.path, page);
}
for (const [alias, canonical] of Object.entries(config.shareAliases)) {
  assert.match(alias, /^(?:[a-z0-9-]+\/)+$/, 'Invalid link preview alias');
  assert(!routes.has(alias) && pages.some((page) => page.path === canonical), `Invalid link preview alias: ${alias}`);
  routes.set(alias, routes.get(canonical));
}
const byFile = new Map(
  [...routes].map(([route, page]) => [route.endsWith('.html') ? route : `${route}index.html`, page]),
);
const relative = (root, file) => path.relative(root, file).split(path.sep).join('/');

function jpegSize(bytes, filename) {
  assert(bytes[0] === 0xff && bytes[1] === 0xd8, `${filename}: expected JPEG bytes`);
  let dimensions, inScan, hasData;
  for (let offset = 2; offset < bytes.length; ) {
    if (inScan) {
      const next = bytes.indexOf(0xff, offset);
      if (next === -1) break;
      if (next > offset || bytes[next + 1] === 0x00) hasData = true;
      const marker = bytes[next + 1];
      if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset = next + 2;
        continue;
      }
      offset = next;
      inScan = false;
    }
    if (bytes[offset++] !== 0xff) break;
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xd9 && offset === bytes.length && dimensions && hasData) return dimensions;
    if (marker === 0xd9 || offset + 2 > bytes.length) break;
    const size = bytes.readUInt16BE(offset);
    if (size < 2 || offset + size > bytes.length) break;
    if ([0xc0, 0xc1, 0xc2].includes(marker) && size >= 8) {
      dimensions = { height: bytes.readUInt16BE(offset + 3), width: bytes.readUInt16BE(offset + 5) };
    }
    if (marker === 0xda) {
      const components = bytes[offset + 2];
      if (!dimensions || components < 1 || components > 4 || size !== 6 + 2 * components) break;
      inScan = true;
    }
    offset += size;
  }
  throw new Error(`${filename}: incomplete JPEG (expected dimensions, scan data and end marker)`);
}

function validateTouchIcon(bytes, filename) {
  assert(bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a', `${filename}: expected PNG bytes`);
  const data = [];
  for (let offset = 8; offset + 12 <= bytes.length; ) {
    const size = bytes.readUInt32BE(offset);
    const type = bytes.toString('ascii', offset + 4, offset + 8);
    const end = offset + 12 + size;
    if (end > bytes.length) break;
    if (offset === 8 && (type !== 'IHDR' || size !== 13 || !bytes.readUInt32BE(16) || !bytes.readUInt32BE(20))) break;
    if (type === 'IDAT' && size > 0) data.push(bytes.subarray(offset + 8, end - 4));
    if (type === 'IEND') {
      if (size === 0 && end === bytes.length && data.length) {
        let pixels;
        try {
          pixels = inflateSync(Buffer.concat(data), { maxOutputLength: 16 * 1024 * 1024 });
        } catch (error) {
          throw new Error(`${filename}: invalid PNG image data: ${error.message}`, { cause: error });
        }
        assert(pixels.length, `${filename}: empty PNG image data`);
        return;
      }
      break;
    }
    offset = end;
  }
  throw new Error(`${filename}: incomplete PNG (expected header, image data and end chunk)`);
}

function elements(root, filename, head) {
  const reading = /^(wcf|wsc|wlc)\/([1-9]\d*)\.html$/.exec(filename);
  const page = reading ? byFile.get(`${reading[1]}/index.html`) : byFile.get(filename);
  assert(page, `${filename}: no link preview in the site configuration`);
  for (const field of ['title', 'description', 'shareImageAlt'])
    assert(typeof page[field] === 'string' && page[field].trim(), `${filename}: missing ${field}`);
  assert.match(page.id, /^[a-z0-9-]+$/, `${filename}: invalid link preview image ID`);
  const image = `assets/link-previews/${page.id}.jpg`;
  const { width, height } = jpegSize(fs.readFileSync(path.join(root, image)), image);
  assert(width >= 1200 && height >= 630, `${image}: expected at least 1200x630, got ${width}x${height}`);
  const icon = page.touchIcon ?? 'assets/link-previews/apple-touch-icon.png';
  assert.match(icon, /^(?:[a-z0-9-]+\/)+[a-z0-9-]+\.png$/, `${filename}: expected a local PNG touch icon`);
  validateTouchIcon(fs.readFileSync(path.join(root, icon)), icon);
  let canonical = `${origin}/${page.path}`;
  let title = page.shareTitle ?? page.title;
  const siteName = page.shareSiteName ?? 'Main Branch';
  assert(typeof siteName === 'string' && siteName.trim(), `${filename}: invalid shareSiteName`);
  // Reader builders already distinguish actual pages from legacy question redirects.
  if (reading) {
    const [, book, number] = reading;
    canonical = /<link rel="canonical" href="([^"]+)">/.exec(head)?.[1];
    assert(
      canonical?.startsWith(`${origin}/${page.path}`) &&
        /^(?:[1-9]\d*\.html)?$/.test(canonical.slice(origin.length + 1 + page.path.length)),
      `${filename}: expected a canonical within its reader`,
    );
    const label = book === 'wcf' ? 'Chapter' : canonical.endsWith(`/${filename}`) ? 'Questions from' : 'Question';
    title += `: ${label} ${number}`;
  }
  const properties = {
    'og:type': 'website',
    'og:site_name': siteName,
    'og:title': title,
    'og:description': page.pageDescription ?? page.description,
    'og:url': canonical,
    'og:image': `${origin}/${image}`,
    'og:image:width': width,
    'og:image:height': height,
    'og:image:alt': page.shareImageAlt,
  };
  return [
    ['link', 'rel="canonical"', 'href', canonical],
    ...Object.entries(properties).map(([key, value]) => ['meta', `property="${key}"`, 'content', value]),
    ['meta', 'name="twitter:card"', 'content', 'summary_large_image'],
    ['link', 'rel="apple-touch-icon"', 'href', asset(`/${icon}`, root, root)],
  ];
}

const tag = ([name, key, attr, value]) => `<${name} ${key} ${attr}="${esc(value)}">`;
const headPattern = /(<head\b[^>]*>)([\s\S]*?)(<\/head>)/i;

function withPreview(root, filename, html) {
  const head = headPattern.exec(html);
  assert(head, `${filename}: no HTML head for link preview`);
  const [, ...preview] = elements(root, filename, head[2]);
  return html.replace(
    headPattern,
    (_, start, content, end) => `${start}${content}\n${preview.map(tag).join('\n')}\n${end}`,
  );
}

function verify(root, files) {
  for (const file of files) {
    const filename = relative(root, file);
    const html = fs.readFileSync(file, 'utf8');
    const head = headPattern.exec(html)?.[2];
    assert(head, `${filename}: missing HTML head`);
    for (const element of elements(root, filename, head)) {
      const [name, key] = element;
      const matches = [...head.matchAll(new RegExp(`<${name}\\s+[^>]*\\b${key}[^>]*>`, 'gi'))].map(([value]) => value);
      assert.deepEqual(matches, [tag(element)], `${filename}: expected one ${key} with its configured value`);
    }
  }
}

function publish(root, files) {
  const published = new Set(files.map((file) => relative(root, file)));
  for (const [filename, page] of byFile)
    if (!page.optional) assert(published.has(filename), `${filename}: registered link preview page missing`);
  for (const file of files)
    fs.writeFileSync(file, withPreview(root, relative(root, file), fs.readFileSync(file, 'utf8')));
  verify(root, files);
}

module.exports = { pages, withPreview, verify, publish };
