const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const path = require('node:path');
const { spawn } = require('node:child_process');
const createServer = require('./test-server.cjs');
const { graphitiDirectory } = require('./build-graphiti.cjs');

const repo = path.resolve(__dirname, '../..');
const graphitiAsset =
  (name) =>
  ({ pathname }) =>
    pathname.endsWith(`/${graphitiDirectory}/${name}`);

module.exports = async function browserTest(
  root,
  run,
  {
    contentFile = path.join(repo, '.tmp', 'content', 'release.json'),
    allowedOrigins,
    rendererFallback = false,
    ...options
  } = {},
) {
  const listenHost = '127.0.0.1';
  let apiBase;
  const site = createServer(root, () => apiBase);
  await new Promise((resolve, reject) => {
    site.once('error', reject);
    site.listen(0, listenHost, resolve);
  });
  const base = `http://${listenHost}:${site.address().port}`;
  const child = spawn(path.join(repo, '.tmp', 'main-branch.exe'), [], {
    cwd: repo,
    env: {
      ...process.env,
      CONTENT_FILE: contentFile,
      LISTEN_HOST: listenHost,
      PORT: '0',
      ALLOWED_ORIGINS: [base, allowedOrigins, process.env.ALLOWED_ORIGINS].filter(Boolean).join(','),
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let browser, address, port;
  const exited = new Promise((resolve) => child.once('close', resolve));
  try {
    await new Promise((resolve, reject) => {
      let output = '';
      const timer = setTimeout(() => reject(new Error('Go test server did not start')), 120000);
      child.once('error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
      child.once('exit', (code) => {
        clearTimeout(timer);
        if (!port) reject(new Error(`Go test server exited (${code}): ${output}`));
      });
      child.stderr.on('data', (chunk) => {
        output += chunk;
        const match = /serving release \S+ on (\S*):(\d+)/.exec(output);
        if (match) {
          address = match[1];
          port = Number(match[2]);
          clearTimeout(timer);
          if (address !== listenHost) {
            reject(new Error(`Go test server listened on ${address}, expected ${listenHost}`));
          } else {
            resolve();
          }
        }
      });
    });
    apiBase = `http://${listenHost}:${port}`;
    const channel = process.env.PLAYWRIGHT_CHANNEL || 'msedge';
    browser = await chromium.launch({
      ...(channel === 'chromium' ? {} : { channel }),
      headless: true,
      ...options,
    });
    // Keep legacy geometry/animation contracts on the actual asset-failure path.
    // Graphiti suites cover the default renderers.
    const testedBrowser = rendererFallback
      ? new Proxy(browser, {
          get(target, key) {
            if (key === 'newPage' || key === 'newContext')
              return async (...args) => {
                const result = await target[key](...args);
                const context = key === 'newPage' ? result.context() : result;
                for (const name of ['affiliation-pie.js', 'affiliation-bars.js', 'timeline-adapter.js'])
                  await context.route(graphitiAsset(name), (route) => route.abort());
                return result;
              };
            module.exports.graphitiAsset = graphitiAsset;
            const value = Reflect.get(target, key);
            return typeof value === 'function' ? value.bind(target) : value;
          },
        })
      : browser;
    await run({
      browser: testedBrowser,
      server: site,
      base,
      apiBase,
    });
  } finally {
    try {
      await browser?.close();
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill();
      await exited;
      await new Promise((resolve, reject) => site.close((error) => (error ? reject(error) : resolve())));
    }
  }
};
