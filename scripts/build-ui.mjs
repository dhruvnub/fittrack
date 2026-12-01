import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const output = new URL('dist/ui/', root);
await mkdir(output, { recursive: true });
const reactBitsLicense = await readFile(new URL('public/react-bits/LICENSE.md', root), 'utf8');

await Promise.all([
  build({
    entryPoints: [fileURLToPath(new URL('public/app.js', root))],
    outfile: fileURLToPath(new URL('app.js', output)),
    bundle: true,
    minify: true,
    format: 'esm',
    jsx: 'automatic',
    target: ['safari17', 'chrome115'],
    legalComments: 'inline',
    banner: { js: `/*! React Bits components\n${reactBitsLicense.trim()}\n*/` },
    define: { 'process.env.NODE_ENV': '"production"' },
  }),
  copyFile(
    new URL('node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2', root),
    new URL('geist.woff2', output),
  ),
  copyFile(
    new URL('node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-standard-normal.woff2', root),
    new URL('bricolage-grotesque.woff2', output),
  ),
]);
