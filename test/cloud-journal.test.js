import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { handleApi } from '../api.js';
import { identifyUser } from '../cloud-journal.js';
import { requestAnalysis } from '../analysis-provider.js';

const origin = 'https://fittrack.test';
const issuer = 'https://auth.fittrack.test';
const jpeg = 'data:image/jpeg;base64,/9j/2Q==';

test('keeps accounts isolated and restricts training access to expressly shared items', async t => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(await readFile(new URL('../migrations/0001_journal.sql', import.meta.url), 'utf8'));
  const files = new Map();
  const env = {
    FITTRACK_CLOUD: '1',
    FITTRACK_OWNER_ID: 'owner',
    CLERK_JWT_KEY: publicKey.export({ type: 'spki', format: 'pem' }),
    CLERK_PUBLISHABLE_KEY: 'pk_test_fixture',
    CLERK_ISSUER: issuer,
    JOURNAL_DB: {
      prepare(query) {
        const statement = db.prepare(query);
        return { bind: (...values) => ({
          first: async () => statement.get(...values),
          all: async () => ({ results: statement.all(...values) }),
          run: async () => statement.run(...values),
        }) };
      },
    },
    JOURNAL_IMAGES: {
      put: async (key, value) => files.set(key, value),
      get: async key => files.has(key) ? { body: files.get(key) } : null,
      delete: async key => files.delete(key),
    },
  };
  function session(sub, azp) {
    const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const header = encode({ alg: 'RS256', typ: 'JWT', cat: 'cl_B7d4PD111AAA', kid: 'fixture' });
    const claims = encode({ sub, azp, iss: issuer, iat: now, exp: now + 120, nbf: now - 10, sid: 'fixture-session' });
    const unsigned = `${header}.${claims}`;
    return `${unsigned}.${sign('RSA-SHA256', Buffer.from(unsigned), privateKey).toString('base64url')}`;
  }
  function request(path, { user = 'alice', method = 'GET', body, requestOrigin = origin, authorizedOrigin = origin } = {}) {
    const headers = { Origin: requestOrigin, 'Content-Type': 'application/json' };
    if (user) headers.Authorization = `Bearer ${session(user, authorizedOrigin)}`;
    return handleApi(new Request(`${origin}/api/${path}`, { method, headers, body: JSON.stringify(body) }), env);
  }
  async function json(path, options) {
    const response = await request(path, options);
    return [response.status, await response.json()];
  }
  const journal = {
    food: [{ id: 'meal1', name: 'Rice', grams: 120, created: 1, date: '2026-11-24', nutrients: { calories: 150 } }],
    workout: [], tasks: [], profile: null,
  };
  const save = { method: 'PUT', body: { revision: 0, journal } };
  assert.equal((await request('account/journal', { user: null })).status, 401);
  assert.equal((await request('account/journal', { authorizedOrigin: 'https://other.test' })).status, 401);
  assert.equal((await request('account/journal', { ...save, requestOrigin: 'https://other.test' })).status, 403);
  assert.deepEqual(await json('account/journal', save), [200, { revision: 1 }]);
  assert.equal((await request('account/journal', save)).status, 409);
  const webOrigin = 'https://fittrack.example.vercel.app';
  env.FITTRACK_WEB_ORIGIN = webOrigin;
  const vercel = { requestOrigin: webOrigin, authorizedOrigin: webOrigin };
  assert.equal((await json('account/journal', vercel))[1].journal.food[0].name, 'Rice');
  assert.deepEqual(await json('account/journal', { ...save, ...vercel, body: { revision: 1, journal } }), [200, { revision: 2 }]);
  assert.equal((await request('account/journal', { ...save, requestOrigin: webOrigin })).status, 401);
  assert.equal((await request('account/journal', { ...vercel, requestOrigin: 'https://another.vercel.app' })).status, 401);
  assert.equal((await request('account/journal', {
    ...save, requestOrigin: 'https://another.vercel.app', authorizedOrigin: 'https://another.vercel.app',
  })).status, 403);
  for (const user of ['bob', 'owner']) assert.equal((await json('account/journal', { user }))[1].journal.food.length, 0);
  assert.equal((await request('account/journal/share', { method: 'POST', body: { trainingConsent: false } })).status, 400);
  assert.equal((await request('account/journal/share', { method: 'POST', body: { trainingConsent: true } })).status, 200);
  const [privateStatus, privatePhoto] = await json('account/photos', { method: 'POST', body: { image: jpeg } });
  assert.equal(privateStatus, 201);
  const [sharedStatus, sharedPhoto] = await json('account/photos', {
    method: 'POST', body: { image: jpeg, adult: true, trainingConsent: true },
  });
  assert.equal(sharedStatus, 201);
  assert.equal(sharedPhoto.shared, true);
  for (const user of ['bob', 'owner']) assert.equal((await request('account/photos/' + privatePhoto.id, { user })).status, 404);
  assert.equal((await request('account/photos/' + privatePhoto.id)).headers.get('Cache-Control'), 'private, no-store');
  assert.equal((await request('account/training?owner=1', { user: 'bob' })).status, 403);
  const { items } = (await json('account/training?owner=1', { user: 'owner' }))[1];
  assert.equal(items.length, 2);
  assert(!JSON.stringify(items).includes('alice'));
  const contribution = 'account/training/' + items.find(row => row.kind === 'progress-photo').id;
  assert.equal((await request(contribution, { user: 'owner' })).status, 200);
  assert.equal((await request(contribution, { user: 'bob' })).status, 404);
  assert.equal((await request(contribution, { user: 'bob', method: 'DELETE' })).status, 404);
  assert.equal((await request(contribution, { method: 'DELETE' })).status, 200);
  assert.equal((await request(contribution, { user: 'owner' })).status, 404);
  assert.equal((await request('account/photos/' + sharedPhoto.id)).status, 200);
  assert.equal((await request('account/photos/' + sharedPhoto.id, { method: 'DELETE' })).status, 200);
  assert.equal((await request('account/photos/' + sharedPhoto.id)).status, 404);

  assert.equal((await json('account/config'))[1].progressPhotos, true);
  delete env.JOURNAL_IMAGES;
  assert.equal((await json('account/config'))[1].progressPhotos, false);
  assert.equal((await json('account/journal'))[1].journal.food[0].name, 'Rice');
  assert.equal((await request('account/photos', { method: 'POST', body: { image: jpeg } })).status, 404);
  assert.equal((await request('account/photos/' + privatePhoto.id)).status, 404);

  env.GROQ_API_KEY = 'fixture';
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const system = JSON.parse(options.body).messages[0].content;
    const content = system.startsWith('Transcribe')
      ? { name: 'Test label', basis: { amount: 100, unit: 'g' }, nutrients: { calories: { amount: 100, unit: 'kcal' } } }
      : { foods: [{ name: 'Rice', grams: 100 }] };
    return Response.json({ choices: [{ message: { content: JSON.stringify(content) } }] });
  });
  for (const [path, body] of [['meal', { description: 'Rice' }], ['photo', { image: jpeg }], ['label', { image: jpeg }]]) {
    const [status, result] = await json(path, { method: 'POST', body: { ...body, trainingConsent: true } });
    assert.equal(status, 200);
    assert.equal(result.trainingShared, undefined);
  }
  assert.equal(db.prepare('SELECT count(*) AS count FROM contributions').get().count, 1);
  assert.equal(files.size, 1);
});

test('falls back once on provider failure and honors cancellation', async t => {
  const env = {
    FITTRACK_PRIMARY_PROVIDER: 'groq', GROQ_API_KEY: 'fixture',
    GROQ_TEXT_MODEL: 'text-fixture', OPENROUTER_API_KEY: 'fixture', VISION_MODEL: 'vision-fixture',
  };
  const calls = [];
  const abort = new AbortController();
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, model: JSON.parse(options.body).model });
    if (url.includes('groq.com')) return new Response(null, { status: 429 });
    return Response.json({ choices: [{ message: { content: '{"foods":[]}' } }] });
  });
  assert.deepEqual(await requestAnalysis([], env, 'text', abort.signal), { status: 200, data: { foods: [] } });
  assert.deepEqual(calls.map(call => call.model), ['text-fixture', 'vision-fixture']);
  abort.abort();
  assert.deepEqual(await requestAnalysis([], env, 'image', abort.signal), { status: 499 });
  assert.equal(calls.length, 2);
});

test('accepts a small clock difference in the local test app only', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const env = {
    FITTRACK_CLOUD: '1', JOURNAL_DB: {}, JOURNAL_IMAGES: {},
    CLERK_PUBLISHABLE_KEY: 'pk_test_fixture', CLERK_ISSUER: issuer,
    CLERK_JWT_KEY: publicKey.export({ type: 'spki', format: 'pem' }),
  };
  function check(base, delay) {
    const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
    const issue = Math.floor(Date.now() / 1000) + delay;
    const header = encode({ alg: 'RS256', typ: 'JWT', cat: 'cl_B7d4PD111AAA', kid: 'fixture' });
    const claims = encode({
      sub: 'user_fixture', azp: base, iss: issuer, iat: issue, nbf: issue - 5, exp: issue + 60, sid: 'fixture-session',
    });
    const unsigned = `${header}.${claims}`;
    const token = `${unsigned}.${sign('RSA-SHA256', Buffer.from(unsigned), privateKey).toString('base64url')}`;
    return identifyUser(new Request(base + '/api/account/journal', { headers: { Authorization: 'Bearer ' + token } }), env);
  }
  assert.equal((await check('http://127.0.0.1:8787', 8)).id, 'user_fixture');
  await assert.rejects(check(origin, 8), { status: 401 });
  await assert.rejects(check('http://127.0.0.1:8787', 30), { status: 401 });
  await assert.rejects(check('http://127.0.0.1:8787', -90), { status: 401 });
});
