'use strict';
const fs = require('fs'),
  path = require('path');
const root = path.resolve(__dirname, '../..');

function list(folder) {
  return fs.readdirSync(folder).flatMap((name) => {
    const file = path.join(folder, name);
    return fs.statSync(file).isDirectory() ? list(file) : [file];
  });
}

function documentationFiles(base = root) {
  return [
    path.join(base, 'README.md'),
    path.join(base, 'AGENTS.md'),
    path.join(base, 'history/README.md'),
    path.join(base, 'research/README.md'),
    ...list(path.join(base, 'app')),
    ...list(path.join(base, 'static')),
    ...list(path.join(base, '.agents/skills')),
    ...list(path.join(base, 'docs')),
    ...list(path.join(base, 'plans')),
    ...list(path.join(base, 'research')),
  ].filter((file) => file.endsWith('.md'));
}

// Rendered heading text -> GitHub anchor, matching github-slugger (lowercase, drop punctuation, spaces to hyphens).
function slug(text) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '')
    .replace(/ /g, '-');
}

function headingText(raw) {
  return raw
    .replace(/<[^>]*>/g, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/!?\[([^\]]*)\]\[[^\]]*\]/g, '$1')
    .replace(/`+/g, '')
    .replace(/(^|[^\p{L}\p{N}_])_+(?=\S)/gu, '$1')
    .replace(/(?<=\S)_+(?=$|[^\p{L}\p{N}_])/gu, '')
    .trim();
}

// Anchors GitHub renders for a Markdown file: heading slugs (duplicates get -1, -2, ...) and explicit HTML id (any tag) or name (<a> only).
function anchors(markdown) {
  const ids = new Set(),
    counts = new Map();
  const add = (base) => {
    let id = base;
    if (counts.has(base)) {
      let n = counts.get(base);
      do id = `${base}-${++n}`;
      while (counts.has(id));
      counts.set(base, n);
    }
    counts.set(id, 0);
    ids.add(id);
  };
  const lines = markdown
    .replace(/\r\n?/g, '\n')
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    .split('\n');
  let fence = null,
    previous = '';
  const html = [];
  for (const line of lines) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (fence) {
      if (
        marker &&
        marker[1][0] === fence[0] &&
        marker[1].length >= fence.length &&
        !line.slice(marker[0].length).trim()
      )
        fence = null;
      previous = '';
      continue;
    }
    if (marker) {
      fence = marker[1];
      previous = '';
      continue;
    }
    html.push(line);
    const atx = line.match(/^ {0,3}#{1,6}(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/);
    if (atx) {
      add(slug(headingText(atx[1] || '')));
      previous = '';
      continue;
    }
    if (/^ {0,3}(?:=+|-+)[ \t]*$/.test(line) && previous.trim() && !/^ {0,3}(?:[-*+>|]|\d+[.)])/.test(previous))
      add(slug(headingText(previous)));
    previous = line;
  }
  // Browsers resolve fragments to any element's id, but to name only on <a>.
  const source = html.join('\n');
  for (const match of source.matchAll(/<[a-z][^>]*?\sid\s*=\s*(["'])(.*?)\1/gi)) ids.add(match[2]);
  for (const match of source.matchAll(/<a(?=[\s>])[^>]*?\sname\s*=\s*(["'])(.*?)\1/gi)) ids.add(match[2]);
  return ids;
}

function links(markdown) {
  const text = markdown.replace(/```[\s\S]*?```/g, '');
  return [...text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)].map((match) =>
    match[1]
      .trim()
      .split(/\s+["']/)[0]
      .replace(/^<|>$/g, ''),
  );
}

function checkDocs(files, base = root) {
  const result = { errors: [], destinations: 0, anchors: 0, untested: [], external: [] };
  const cache = new Map();
  const anchorsOf = (file) => {
    if (!cache.has(file)) cache.set(file, anchors(fs.readFileSync(file, 'utf8')));
    return cache.get(file);
  };
  for (const file of files) {
    const label = path.relative(base, file).replace(/\\/g, '/');
    for (const href of links(fs.readFileSync(file, 'utf8'))) {
      if (/^(?:[a-z][\w+.-]*:|\/\/)/i.test(href)) {
        result.external.push({ file: label, href });
        continue;
      }
      const hash = href.indexOf('#');
      let target = file;
      const local = (hash < 0 ? href : href.slice(0, hash)).split('?')[0];
      if (local) {
        let decoded;
        try {
          decoded = decodeURIComponent(local);
        } catch {
          result.errors.push(`${label}: ${href} (malformed path)`);
          continue;
        }
        target = decoded.startsWith('/') ? path.join(base, decoded) : path.resolve(path.dirname(file), decoded);
        result.destinations++;
        if (!fs.existsSync(target)) {
          result.errors.push(`${label}: ${decoded}`);
          continue;
        }
      }
      if (hash < 0) continue;
      let fragment;
      try {
        fragment = decodeURIComponent(href.slice(hash + 1));
      } catch {
        result.errors.push(`${label}: ${href} (malformed anchor)`);
        continue;
      }
      if (!fragment || fragment === 'top') continue;
      if (!target.endsWith('.md') || !fs.statSync(target).isFile()) {
        result.untested.push(`${label}: ${href}`);
        continue;
      }
      result.anchors++;
      const ids = anchorsOf(target);
      if (!ids.has(fragment) && !ids.has(fragment.replace(/^user-content-/, '')))
        result.errors.push(`${label}: ${href} (missing anchor #${fragment})`);
    }
  }
  return result;
}

const templated = /[{}<>$*]|\.\.\.|\b(?:example\.(?:com|org|net)|localhost|127\.0\.0\.1|0\.0\.0\.0)\b/i;

async function probe(url, timeout) {
  let last;
  for (const method of ['HEAD', 'GET']) {
    try {
      const response = await fetch(url, { method, redirect: 'manual', signal: AbortSignal.timeout(timeout) });
      response.body?.cancel().catch(() => {});
      last = { status: response.status, location: response.headers.get('location') };
      if (method === 'HEAD' && [403, 405, 501].includes(response.status)) continue;
      return last;
    } catch (error) {
      last = { error: error.name === 'TimeoutError' ? 'timeout' : error.cause?.code || error.message };
    }
  }
  return last;
}

function classify(outcome) {
  if (outcome.error) return 'transient';
  const { status } = outcome;
  if (status >= 200 && status < 300) return 'ok';
  if (status >= 300 && status < 400) return 'redirect';
  if (status === 404 || status === 410) return 'not found';
  if (status === 401 || status === 403 || status === 429 || status === 451) return 'blocked';
  if (status >= 500 || status === 408) return 'transient';
  return 'error';
}

// Non-gating live report: never fails the process, and never runs in CI.
async function externalReport(entries, { timeout = 15000, concurrency = 6, log = console.log } = {}) {
  const urls = new Map();
  const skipped = [];
  for (const { file, href } of entries) {
    if (!/^https?:\/\//i.test(href) || templated.test(href)) skipped.push(`${file}: ${href}`);
    else (urls.get(href.split('#')[0]) || urls.set(href.split('#')[0], []).get(href.split('#')[0])).push(file);
  }
  const queue = [...urls.keys()],
    groups = {};
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      for (let url; (url = queue.shift()); ) {
        const outcome = await probe(url, timeout);
        const detail = outcome.error || `${outcome.status}${outcome.location ? ` -> ${outcome.location}` : ''}`;
        (groups[classify(outcome)] ||= []).push(`${url} [${detail}] in ${[...new Set(urls.get(url))].join(', ')}`);
      }
    }),
  );
  log(`Tested ${urls.size} unique http(s) URLs (fragments not checked); ${skipped.length} not tested.`);
  for (const name of ['ok', 'redirect', 'not found', 'blocked', 'transient', 'error']) {
    const group = (groups[name] || []).sort();
    log(`\n${name}: ${group.length}`);
    if (name !== 'ok') group.forEach((line) => log(`  ${line}`));
  }
  log(`\nnot tested (template, local or non-http): ${skipped.length}`);
  skipped.forEach((line) => log(`  ${line}`));
  return groups;
}

module.exports = { anchors, slug, checkDocs, classify, externalReport, templated };

if (require.main === module) {
  const docs = documentationFiles();
  const result = checkDocs(docs);
  if (process.argv.includes('--external')) {
    externalReport(result.external);
  } else {
    if (result.errors.length) throw Error('Broken local documentation links:\n' + result.errors.join('\n'));
    console.log(
      `Checked ${result.destinations} local destinations and ${result.anchors} Markdown anchors in ${docs.length} documentation files.`,
    );
    console.log(
      `Not tested: ${result.external.length} external links (run with --external for a non-gating report) and ` +
        `${result.untested.length} fragments into non-Markdown targets.`,
    );
    result.untested.forEach((line) => console.log(`  ${line}`));
  }
}
