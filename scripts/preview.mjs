// Local preview: serves the site/ directory exactly as the host will.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'site');
const port = Number(process.env.PORT) || 8791;
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.ics': 'text/calendar; charset=utf-8',
};

http.createServer((request, response) => {
  const parsed = new URL(request.url, 'http://localhost');
  const pathname = decodeURIComponent(parsed.pathname);
  let file = path.join(root, pathname.endsWith('/') ? pathname + 'index.html' : pathname);
  if (file.startsWith(root) && fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    response.writeHead(301, { Location: pathname + '/' + parsed.search }).end();
    return;
  }
  if (!file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    response.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
    return;
  }
  response.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(response);
}).listen(port, () => console.log(`Preview: http://localhost:${port}/`));
