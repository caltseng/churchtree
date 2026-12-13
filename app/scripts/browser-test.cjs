const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const path = require('node:path');
const { spawn } = require('node:child_process');

const repo = path.resolve(__dirname, '../..');

module.exports = async function browserTest(
  root,
  run,
  { contentFile = path.join(repo, '.tmp', 'content', 'release.json'), allowedOrigins, ...options } = {},
) {
  const listenHost = '127.0.0.1';
  const child = spawn(path.join(repo, '.tmp', 'main-branch.exe'), [], {
    cwd: repo,
    env: {
      ...process.env,
      SITE_ROOT: root,
      CONTENT_FILE: contentFile,
      LISTEN_HOST: listenHost,
      PORT: '0',
      ...(allowedOrigins ? { ALLOWED_ORIGINS: allowedOrigins } : {}),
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
    const channel = process.env.PLAYWRIGHT_CHANNEL || 'msedge';
    browser = await chromium.launch({
      ...(channel === 'chromium' ? {} : { channel }),
      headless: true,
      ...options,
    });
    await run({
      browser,
      server: { address: () => ({ address, family: 'IPv4', port }) },
      base: `http://${listenHost}:${port}`,
    });
  } finally {
    try {
      await browser?.close();
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill();
      await exited;
    }
  }
};
