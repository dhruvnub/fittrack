import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import './build-ui.mjs';
import { routeFiles } from './web-assets.mjs';

const root = new URL('../', import.meta.url);
const indianRecipes = process.argv.includes('--local-indian-recipes')
  ? JSON.parse(await readFile(new URL('.wrangler/indb/catalog.json', root), 'utf8'))
  : [];
const assets = {};
for (const [route, [file, type]] of Object.entries(routeFiles)) {
  const binary = type === 'image/png' || type === 'font/woff2';
  const content = await readFile(new URL(file, root), binary ? 'base64' : 'utf8');
  assets[route] = { type, content, binary };
}

const worker = `
import { handleApi } from './api.js';
import { createIndianFoodSearch } from './indian-food.js';

const assets = ${JSON.stringify(assets)};
const indianFoods = createIndianFoodSearch(${JSON.stringify(indianRecipes)});

export default {
  async fetch(request, env) {
    const apiResponse = await handleApi(request, env, indianFoods);
    if (apiResponse) return apiResponse;
    const path = new URL(request.url).pathname;
    const asset = Object.hasOwn(assets, path) && assets[path];
    if (!asset || (request.method !== 'GET' && request.method !== 'HEAD')) {
      return new Response('Page not found.', { status: 404 });
    }
    const body = request.method === 'HEAD' ? null : asset.binary
      ? Uint8Array.from(atob(asset.content), char => char.charCodeAt(0))
      : path === '/' && env.FITTRACK_CLOUD === '1'
        ? asset.content.replace('data-cloud="off"', 'data-cloud="on"')
        : asset.content;
    return new Response(body, {
      headers: {
        'Content-Type': asset.type,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  },
};
`;

await mkdir(new URL('dist/server/', root), { recursive: true });
await mkdir(new URL('dist/.openai/', root), { recursive: true });
const manifest = await readFile(new URL('.openai/hosting.json', root), 'utf8');
if (!JSON.parse(manifest).project_id) throw new Error('Sites project ID is missing.');
await writeFile(new URL('dist/.openai/hosting.json', root), manifest);
await build({
  stdin: { contents: worker, resolveDir: fileURLToPath(root) },
  outfile: fileURLToPath(new URL('dist/server/index.js', root)),
  bundle: true,
  format: 'esm',
});
