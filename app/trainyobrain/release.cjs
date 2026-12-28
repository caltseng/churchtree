// Selects, verifies and publishes a TrainYoBrain build released by caltseng/trainyobrain.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const repo = path.resolve(__dirname, '../..');
const source = 'caltseng/trainyobrain';
const deployedRecord = 'https://main-branch.com/trainyobrain/release.json';
const work = path.join(repo, '.tmp', 'trainyobrain');
const selectedFile = path.join(work, 'selected.json');
const buildDir = path.join(work, 'build');
const commitPattern = /^[0-9a-f]{40}$/;
const maxArchiveBytes = 20 * 1024 * 1024;
const maxUnpackedBytes = 50 * 1024 * 1024;
// The standalone metadata block runs through the first title, which must be nonempty plain text.
const standaloneHead = /<head>\s*<meta charset="utf-8">(?:(?!<title\b)[\s\S])*?<title>[^<]*[^<\s][^<]*<\/title>/;
const canonicalLink = /[ \t]*<link\b[^>]*\brel="canonical"[^>]*>[ \t]*\r?\n?/g;
const standaloneHeader = /<header id="standalone-header"[^>]*>[\s\S]*?<\/header>/;
const gameNavPattern = /<nav\b[^>]*\bclass="[^"]*\bgame-nav\b[^"]*"[^>]*>[\s\S]*?<\/nav>/;
const gameGuides = /<footer id="game-guides"[^>]*>[\s\S]*?<\/footer>/;
const standaloneFiles = new Set(['games', 'robots.txt', 'sitemap.xml']);

// Returns the release's game links, if it still has them, so the page can keep them hidden.
function shellParts(html) {
  const header = html.match(standaloneHeader)?.[0];
  if (!standaloneHead.test(html) || !header) throw new Error('TrainYoBrain page shell did not match');
  return header.match(gameNavPattern)?.[0];
}

// Releases update the current link in .game-nav as games start, so keep it in the page but never show it.
// The inline style outranks the release's own .game-nav display rule.
function hiddenGameNav(gameNav) {
  if (!gameNav) return '';
  const open = gameNav.match(/^<nav\b[^>]*>/)[0];
  let hidden = open.replace(/\sstyle="([^"]*)"/, (_, style) => ` style="display:none;${style}"`);
  if (hidden === open) hidden = open.replace(/^<nav\b/, '<nav style="display:none"');
  if (!/\shidden(?=[\s=>])/.test(hidden)) hidden = hidden.replace(/^<nav\b/, '<nav hidden');
  return '\n' + hidden + gameNav.slice(open.length);
}

// Swaps the standalone metadata and header for Main Branch's; the standalone canonical never survives.
function importPage(html, head, header) {
  const gameNav = shellParts(html);
  return html
    .replace(/<head>[\s\S]*?<\/head>/, (block) => block.replace(canonicalLink, ''))
    .replace(standaloneHead, () => '<head>\n' + head)
    .replace(standaloneHeader, () => header + hiddenGameNav(gameNav))
    .replace(gameGuides, (footer) => footer.replaceAll('href="./games/', 'href="https://trainyobrain.com/games/'));
}

async function request(url, { api = false, accept, limit = maxArchiveBytes } = {}) {
  const headers = { 'User-Agent': 'caltseng-churchtree-site-build' };
  if (api) {
    headers.Accept = 'application/vnd.github+json';
    headers['X-GitHub-Api-Version'] = '2022-11-28';
    const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
    if (token) headers.Authorization = `Bearer ${token}`;
  } else if (accept) headers.Accept = accept;
  const final = (message) => Object.assign(new Error(`${url}: ${message}`), { final: true });
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
      if (!response.ok) {
        if (response.status < 500 && response.status !== 429) throw final(`HTTP ${response.status}`);
        throw new Error(`${url}: HTTP ${response.status}`);
      }
      if (Number(response.headers.get('content-length')) > limit) throw final(`larger than ${limit} bytes`);
      const body = Buffer.from(await response.arrayBuffer());
      if (body.length > limit) throw final(`larger than ${limit} bytes`);
      return body;
    } catch (error) {
      lastError = error;
      if (error.final) break;
      // Network and server errors may succeed on a later run; they never mark a build as rejected.
      error.transient = true;
      if (attempt === 3) break;
      await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
    }
  }
  throw lastError;
}

const json = async (url, options) => JSON.parse((await request(url, { ...options, limit: 1024 * 1024 })).toString());

function safeName(name) {
  const clean = name.replace(/^\.\//, '').replace(/\/$/, '');
  if (
    name.startsWith('/') ||
    /[\\\0]/.test(clean) ||
    clean.split('/').some((part) => !part || part === '.' || part === '..')
  )
    throw new Error('Unsafe path in TrainYoBrain archive: ' + JSON.stringify(name));
  return clean;
}

// Unpacks regular files and directories only; links, devices and unsafe paths reject the archive.
function untar(gzip, destination) {
  const tar = zlib.gunzipSync(gzip, { maxOutputLength: maxUnpackedBytes });
  const text = (buffer, start, length) => buffer.toString('utf8', start, start + length).replace(/\0[\s\S]*$/, '');
  const seen = new Set();
  let offset = 0;
  let longName;
  let paxPath;
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const size = parseInt(text(header, 124, 12).trim() || '0', 8);
    if (!Number.isSafeInteger(size) || size < 0) throw new Error('Invalid size in TrainYoBrain archive');
    const type = String.fromCharCode(header[156] || 48);
    const body = tar.subarray(offset + 512, offset + 512 + size);
    if (body.length !== size) throw new Error('Truncated TrainYoBrain archive');
    offset += 512 + Math.ceil(size / 512) * 512;
    if (type === 'L') {
      longName = text(body, 0, body.length);
      continue;
    }
    if (type === 'x') {
      paxPath = body
        .toString('utf8')
        .split('\n')
        .map((line) => line.match(/^\d+ path=(.*)$/)?.[1])
        .find((value) => value !== undefined);
      continue;
    }
    if (type === 'g') continue;
    const prefix = text(header, 345, 155);
    const raw = paxPath ?? longName ?? (prefix ? prefix + '/' : '') + text(header, 0, 100);
    longName = paxPath = undefined;
    if (raw === './' || raw === '.') continue;
    const name = safeName(raw);
    if (seen.has(name)) throw new Error('Duplicate path in TrainYoBrain archive: ' + name);
    seen.add(name);
    const target = path.join(destination, ...name.split('/'));
    if (type === '5') fs.mkdirSync(target, { recursive: true });
    else if (type === '0') {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, body, { flag: 'wx' });
    } else throw new Error(`Unsupported entry type ${JSON.stringify(type)} in TrainYoBrain archive: ${name}`);
  }
  return seen;
}

async function install(commit, extra) {
  if (!commitPattern.test(commit)) throw new Error('Not a full commit SHA: ' + commit);
  const tag = `build-${commit}`;
  const release = await json(`https://api.github.com/repos/${source}/releases/tags/${tag}`, { api: true });
  if (release.tag_name !== tag || release.draft || release.prerelease)
    throw new Error(`${tag} is not a published release`);
  if (release.immutable !== true) throw new Error(`${tag} is not an immutable release`);
  const archiveName = `trainyobrain-${commit}.tar.gz`;
  const asset = (name) => {
    const match = release.assets.find((item) => item.name === name);
    if (!match) throw new Error(`${tag} has no ${name}`);
    return match;
  };
  const archiveAsset = asset(archiveName);
  const checksumText = (await request(asset(archiveName + '.sha256').browser_download_url, { limit: 4096 })).toString();
  const expected = checksumText.match(/^([0-9a-f]{64}) [ *](\S+)\n?$/);
  if (!expected || expected[2] !== archiveName) throw new Error(`${tag} has a malformed checksum file`);
  if (archiveAsset.digest !== `sha256:${expected[1]}`)
    throw new Error(`${tag}: release digest ${archiveAsset.digest} does not match its checksum file`);
  const archive = await request(archiveAsset.browser_download_url, { accept: 'application/octet-stream' });
  const actual = crypto.createHash('sha256').update(archive).digest('hex');
  if (actual !== expected[1]) throw new Error(`${archiveName}: SHA-256 ${actual}, expected ${expected[1]}`);

  fs.mkdirSync(work, { recursive: true });
  const stage = fs.mkdtempSync(path.join(work, 'stage-'));
  try {
    const entries = untar(archive, stage);
    if (!entries.has('index.html')) throw new Error(`${archiveName} has no index.html`);
    if (entries.has('release.json')) throw new Error(`${archiveName} must not contain release.json`);
    shellParts(fs.readFileSync(path.join(stage, 'index.html'), 'utf8'));
    fs.rmSync(buildDir, { recursive: true, force: true });
    fs.renameSync(stage, buildDir);
  } catch (error) {
    fs.rmSync(stage, { recursive: true, force: true });
    throw error;
  }
  const selected = {
    repository: source,
    commit,
    release: tag,
    releaseUrl: release.html_url,
    publishedAt: release.published_at,
    archive: archiveName,
    sha256: actual,
    ...extra,
  };
  fs.writeFileSync(selectedFile, JSON.stringify(selected, null, 2) + '\n');
  return selected;
}

// A pinned build (for rollback) is used exactly; otherwise the newest release falls back to the deployed one.
async function select({ pin, reject } = {}) {
  const warn = (message) =>
    console.warn(process.env.GITHUB_ACTIONS ? `::warning title=TrainYoBrain build::${message}` : message);
  fs.rmSync(selectedFile, { force: true });
  if (pin) return install(pin.trim().toLowerCase(), { source: 'pinned' });
  const candidates = [];
  try {
    const latest = await json(`https://api.github.com/repos/${source}/releases/latest`, { api: true });
    const commit = latest.tag_name?.match(/^build-([0-9a-f]{40})$/)?.[1];
    if (!commit) throw new Error(`unexpected latest release ${JSON.stringify(latest.tag_name)}`);
    candidates.push({ commit, source: 'latest' });
  } catch (error) {
    warn(`Could not find the newest TrainYoBrain release: ${error.message}`);
  }
  try {
    const deployed = await json(`${deployedRecord}?t=${Date.now()}`, { accept: 'application/json' });
    if (!commitPattern.test(deployed.commit)) throw new Error('no commit recorded');
    candidates.push({ commit: deployed.commit, source: 'deployed' });
  } catch (error) {
    warn(`Could not read the deployed TrainYoBrain build at ${deployedRecord}: ${error.message}`);
  }
  const tried = new Set();
  let rejected = reject;
  for (const { commit, source: from } of candidates) {
    if (tried.has(commit)) continue;
    tried.add(commit);
    if (commit === reject) {
      warn(`Skipping TrainYoBrain ${commit}: it failed this site's checks.`);
      continue;
    }
    try {
      const selected = await install(commit, { source: from, ...(rejected ? { rejected } : {}) });
      if (from !== 'latest') warn(`Using the deployed TrainYoBrain build ${commit}, not the newest release.`);
      return selected;
    } catch (error) {
      warn(`TrainYoBrain ${from} build ${commit} is unusable: ${error.message}`);
      // An immutable release that fails verification stays broken, so the sync workflow stops dispatching it.
      if (from === 'latest' && !error.transient) rejected = commit;
    }
  }
  throw new Error('No verified TrainYoBrain build is available.');
}

// Copies the selected build to /trainyobrain/ inside the Main Branch header and records which build it is.
function publish(output, shell, config) {
  if (!fs.existsSync(selectedFile) || !fs.existsSync(path.join(buildDir, 'index.html')))
    throw new Error('Select a TrainYoBrain build first: npm run trainyobrain:fetch');
  const selected = JSON.parse(fs.readFileSync(selectedFile, 'utf8'));
  const destination = path.join(output, 'trainyobrain');
  if (fs.existsSync(destination)) throw new Error('TrainYoBrain route already exists');
  fs.cpSync(buildDir, destination, {
    recursive: true,
    filter: (file) => path.dirname(file) !== buildDir || !standaloneFiles.has(path.basename(file)),
  });
  const index = path.join(destination, 'index.html');
  const html = fs.readFileSync(index, 'utf8');
  const head = shell.head({
    title: 'TrainYoBrain · Main Branch',
    description: 'Pick a number game and play at your own pace or take on an arcade run.',
    canonical: `https://${config.domain}/trainyobrain/`,
    icon: 'trainyobrain/brand/trainyobrain-icon.svg',
  });
  const header = shell.header({
    pageName: 'TrainYoBrain',
    skipTarget: 'play',
    skipLabel: 'Skip to game',
  });
  fs.writeFileSync(index, importPage(html, head, header));
  fs.writeFileSync(path.join(destination, 'release.json'), JSON.stringify(selected, null, 2) + '\n');
  console.log(`Published TrainYoBrain ${selected.commit} (${selected.source}) at /trainyobrain/.`);
}

module.exports = { importPage, publish, select, untar };

if (require.main === module) {
  const args = process.argv.slice(2);
  const option = (name) => {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : undefined;
  };
  if (args[0] !== 'fetch') {
    console.error('Usage: node app/trainyobrain/release.cjs fetch [--commit <sha>] [--reject <sha>]');
    process.exit(2);
  }
  select({ pin: option('--commit') || process.env.TRAINYOBRAIN_COMMIT || '', reject: option('--reject') })
    .then((selected) => console.log(`Selected TrainYoBrain ${selected.commit} (${selected.source}).`))
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}
