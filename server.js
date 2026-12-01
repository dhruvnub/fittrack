import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { Readable } from 'node:stream';
import { handleApi } from './api.js';
import { createIndianFoodSearch } from './indian-food.js';

const localRecipes = await readFile(new URL('.wrangler/indb/catalog.json', import.meta.url), 'utf8').catch(error => {
  if (error.code !== 'ENOENT') throw error;
  return '[]';
});
const indianFoods = createIndianFoodSearch(JSON.parse(localRecipes));

const files = new Map([
  ['/', ['public/index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['dist/ui/app.js', 'text/javascript; charset=utf-8']],
  ['/app.css', ['public/app.css', 'text/css; charset=utf-8']],
  ['/account-entry.css', ['public/account-entry.css', 'text/css; charset=utf-8']],
  ['/manifest.webmanifest', ['public/manifest.webmanifest', 'application/manifest+json']],
  ['/sw.js', ['public/sw.js', 'text/javascript; charset=utf-8']],
  ['/icon.png', ['public/icon.png', 'image/png']],
  ['/fonts/geist.woff2', ['dist/ui/geist.woff2', 'font/woff2']],
  ['/fonts/bricolage-grotesque.woff2', ['dist/ui/bricolage-grotesque.woff2', 'font/woff2']],
]);

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://' + (request.headers.host || 'localhost'));
    if (url.pathname.startsWith('/api/')) {
      const controller = new AbortController();
      response.on('close', () => { if (!response.writableFinished) controller.abort(); });
      const init = { method: request.method, headers: request.headers, signal: controller.signal };
      if (request.method === 'POST' || request.method === 'PUT') {
        init.body = Readable.toWeb(request);
        init.duplex = 'half';
      }
      const result = await handleApi(new Request(url, init), process.env, indianFoods);
      request.resume();
      response.writeHead(result.status, Object.fromEntries(result.headers));
      return response.end(Buffer.from(await result.arrayBuffer()));
    }
    const file = request.method === 'GET' && files.get(url.pathname);
    if (!file) {
      response.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return response.end(JSON.stringify({ error: 'Page not found.' }));
    }
    const content = await readFile(new URL(file[0], import.meta.url));
    response.writeHead(200, {
      'Content-Type': file[1], 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff',
    });
    response.end(content);
  } catch {
    response.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify({ error: 'This request could not be completed. Try again.' }));
  }
});

server.listen(process.env.PORT || 3000, '0.0.0.0', () => {
  const { port } = server.address();
  console.log(`FitTrack on this PC: http://localhost:${port}`);
  for (const address of Object.values(networkInterfaces()).flat()) {
    if (!address.internal && address.family === 'IPv4') console.log(`Network: http://${address.address}:${port}`);
  }
});
