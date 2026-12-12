const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const path = require('node:path');
const { spawn } = require('node:child_process');

module.exports = async function browserTest(root, run, options = {}) {
  const repo = path.resolve(__dirname, '../..');
  const child = spawn(path.join(repo, '.tmp', 'main-branch.exe'), [], {
    cwd: repo,
    env: {
      ...process.env,
      SITE_ROOT: root,
      CONTENT_FILE: path.join(repo, '.tmp', 'content', 'release.json'),
      PORT: '0',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let browser, port;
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
        const match = /serving release \S+ on .*:(\d+)/.exec(output);
        if (match) {
          port = Number(match[1]);
          clearTimeout(timer);
          resolve();
        }
      });
    });
    const channel = process.env.PLAYWRIGHT_CHANNEL || 'msedge';
    browser = await chromium.launch({
      ...(channel === 'chromium' ? {} : { channel }),
      headless: true,
      ...options,
    });
    await run({ browser, server: { address: () => ({ port }) }, base: `http://127.0.0.1:${port}` });
  } finally {
    try {
      await browser?.close();
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill();
      await exited;
    }
  }
};
