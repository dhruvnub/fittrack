import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import './build-ui.mjs';
import { routeFiles } from './web-assets.mjs';

const root = new URL('../', import.meta.url);
const output = new URL('dist/vercel/', root);
await mkdir(new URL('fonts/', output), { recursive: true });

await Promise.all(Object.entries(routeFiles).map(async ([route, [file]]) => {
  const source = new URL(file, root);
  if (route === '/') {
    const html = await readFile(source, 'utf8');
    await writeFile(new URL('index.html', output), html.replace('data-cloud="off"', 'data-cloud="on"'));
  } else {
    await copyFile(source, new URL(route.slice(1), output));
  }
}));
