const http = require('http'),
  fs = require('fs'),
  path = require('path');
function createServer(root, apiOrigin = () => null) {
  return http.createServer((request, response) => {
    let url, pathname;
    try {
      url = new URL(request.url, 'http://localhost');
      pathname = decodeURIComponent(url.pathname);
    } catch {
      response.writeHead(400);
      response.end();
      return;
    }
    const origin = apiOrigin();
    if (pathname.startsWith('/api/v1/') && origin) {
      const target = new URL(origin);
      const fail = (error) => {
        if (response.destroyed) return;
        console.error('Local API request failed:', error.message);
        if (response.headersSent) {
          response.destroy();
        } else {
          response.writeHead(502);
          response.end('Content service unavailable');
        }
      };
      const upstream = http.request(
        {
          hostname: target.hostname,
          port: target.port,
          path: url.pathname + url.search,
          method: request.method,
          headers: request.headers,
        },
        (reply) => {
          reply.on('error', fail);
          response.writeHead(reply.statusCode, reply.headers);
          reply.pipe(response);
        },
      );
      upstream.on('error', fail);
      response.on('close', () => {
        if (!response.writableFinished) upstream.destroy();
      });
      request.pipe(upstream);
      return;
    }
    let file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + path.sep)) {
      response.writeHead(403);
      response.end();
      return;
    }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      if (!url.pathname.endsWith('/')) {
        response.writeHead(301, { Location: url.pathname + '/' + url.search });
        response.end();
        return;
      }
      file = path.join(file, 'index.html');
    }
    fs.readFile(file, (error, data) => {
      const contentType =
        {
          '.css': 'text/css',
          '.js': 'application/javascript',
          '.html': 'text/html',
          '.svg': 'image/svg+xml',
          '.png': 'image/png',
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.webp': 'image/webp',
          '.ico': 'image/x-icon',
          '.json': 'application/json',
          '.txt': 'text/plain',
          '.woff2': 'font/woff2',
        }[path.extname(file)] || 'application/octet-stream';
      response.writeHead(error ? 404 : 200, { 'Content-Type': contentType });
      response.end(error ? 'Not found' : data);
    });
  });
}

if (require.main === module) {
  createServer(path.resolve(__dirname, '../../dist'), () => 'http://127.0.0.1:8080').listen(8000, '127.0.0.1', () =>
    console.log('Serving the local Pages preview at http://127.0.0.1:8000/'),
  );
}

module.exports = createServer;
