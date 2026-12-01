import { writeFile } from 'node:fs/promises';

const {
  CLOUDFLARE_D1_ID: databaseId, CLOUDFLARE_R2_BUCKET: bucketName,
  CLERK_PUBLISHABLE_KEY: publishableKey, CLERK_ISSUER: issuer,
  FITTRACK_WORKER_NAME: name = 'fittrack',
  FITTRACK_WEB_ORIGIN: webOrigin,
} = process.env;

if (!databaseId || !publishableKey || !issuer) {
  throw new Error('Set CLOUDFLARE_D1_ID, CLERK_PUBLISHABLE_KEY, and CLERK_ISSUER.');
}
if (webOrigin) {
  const url = new URL(webOrigin);
  if (url.protocol !== 'https:' || url.origin !== webOrigin) {
    throw new Error('FITTRACK_WEB_ORIGIN must be an HTTPS origin with no path or trailing slash.');
  }
}

const config = {
  name, main: 'dist/server/index.js', compatibility_date: '2026-11-24',
  compatibility_flags: ['nodejs_compat'], workers_dev: true, preview_urls: false,
  vars: {
    FITTRACK_CLOUD: '1', CLERK_PUBLISHABLE_KEY: publishableKey, CLERK_ISSUER: issuer,
    ...(webOrigin && { FITTRACK_WEB_ORIGIN: webOrigin }),
    FITTRACK_PRIMARY_PROVIDER: process.env.FITTRACK_PRIMARY_PROVIDER || 'openrouter',
    VISION_MODEL: process.env.VISION_MODEL || 'particle-ai/particle-1:free',
    GROQ_TEXT_MODEL: process.env.GROQ_TEXT_MODEL || 'qwen/qwen3.8-27b',
    GROQ_VISION_MODEL: process.env.GROQ_VISION_MODEL || 'qwen/qwen3.8-27b',
  },
  d1_databases: [{ binding: 'JOURNAL_DB', database_name: 'fittrack-journal', database_id: databaseId, migrations_dir: 'migrations' }],
  ...(bucketName?.trim() && { r2_buckets: [{ binding: 'JOURNAL_IMAGES', bucket_name: bucketName.trim() }] }),
};
await writeFile('wrangler.generated.json', JSON.stringify(config, null, 2) + '\n');
console.log('Created wrangler.generated.json.');
