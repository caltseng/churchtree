'use strict';
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const root = __dirname;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};
const server = http.createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end('Preview is read-only.');
    return;
  }
  let target;
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    target = path.resolve(root, '.' + pathname.replaceAll('/', path.sep), pathname.endsWith('/') ? 'index.html' : '');
  } catch {
    res.writeHead(400);
    res.end('Invalid request path.');
    return;
  }
  if (!target.startsWith(root + path.sep) || !types[path.extname(target)]) {
    res.writeHead(404);
    res.end('Preview page not found.');
    return;
  }
  try {
    const data = await fs.readFile(target);
    res.writeHead(200, {
      'Content-Type': types[path.extname(target)],
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'",
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EISDIR') {
      res.writeHead(404);
      res.end('Preview page not found.');
      return;
    }
    console.error('Preview request failed:', error);
    res.writeHead(500);
    res.end('Preview unavailable.');
  }
});
server.listen(4173, '0.0.0.0', () => console.log('Pink concepts ready: http://localhost:4173'));
server.on('error', (error) => {
  console.error(error);
  process.exitCode = 1;
});
