import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { GET as getAttempts } from '../api/attempts.mjs';
import { GET as getEnrollments } from '../api/enrollments.mjs';
import { paginationMetadata } from '../api/_pagination.mjs';

const clientSource = readFileSync(new URL('../src/api/client.js', import.meta.url), 'utf8');

test('attempt and enrollment endpoints page their complete history with deterministic order', async () => {
  const originalFetch = globalThis.fetch;
  const keys = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'TOKEN_SIGNING_SECRET'];
  const originalEnv = keys.map(key => process.env[key]);
  process.env.SUPABASE_URL = 'https://pagination-test.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
  process.env.TOKEN_SIGNING_SECRET = 'test-signing-secret';
  const encoded = Buffer.from(JSON.stringify({ sub: 'admin', user: 'reviewer', exp: '2099-01-01T00:00:00Z' })).toString('base64url');
  const token = `adm.${encoded}.${crypto.createHmac('sha256', process.env.TOKEN_SIGNING_SECRET).update(encoded).digest('hex')}`;
  const rows = Array.from({ length: 230 }, (_, index) => ({ id: `record-${index}`, created_date: '2026-11-29T12:00:00Z', payload: { learner_id: 'learner' } }));
  const calls = [];
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(init.method, 'GET');
    assert.equal(url.searchParams.get('order'), 'created_date.desc,id.desc');
    assert.equal(url.searchParams.get('payload->>learner_id'), 'eq.learner');
    assert.equal(Number(url.searchParams.get('limit')), 201);
    const offset = Number(url.searchParams.get('offset'));
    calls.push(offset);
    return Response.json(rows.slice(offset, offset + 201));
  };
  try {
    for (const [handler, collection] of [[getAttempts, 'attempts'], [getEnrollments, 'enrollments']]) {
      const request = offset => new Request(`https://app.test/api/${collection}?learner_id=learner&batch=200&offset=${offset}`, { headers: { Authorization: `Bearer ${token}` } });
      const first = await handler(request(0));
      assert.equal(first.status, 200);
      const firstBody = await first.json();
      assert.equal(firstBody[collection].length, 200);
      assert.equal(firstBody.has_more, true);
      assert.equal(firstBody.next_offset, 200);
      const finalBody = await (await handler(request(firstBody.next_offset))).json();
      assert.equal(finalBody[collection].length, 30);
      assert.equal(finalBody.has_more, false);
      assert.equal(finalBody.next_offset, null);
      assert.equal((await handler(request(-1))).status, 400);
      assert.notEqual((await handler(new Request(request(0).url))).status, 200);
    }
    assert.deepEqual(calls, [0, 200, 0, 200]);
  } finally {
    globalThis.fetch = originalFetch;
    keys.forEach((key, index) => { if (originalEnv[index] === undefined) delete process.env[key]; else process.env[key] = originalEnv[index]; });
  }
});

test('an exact final page does not request an out-of-bounds empty page', () => {
  assert.deepEqual(paginationMetadata(200, { batch: 200, offset: 200 }), { has_more: false, next_offset: null });
  assert.deepEqual(paginationMetadata(201, { batch: 200, offset: 200 }), { has_more: true, next_offset: 400 });
});

function loadPagingClient(requestJson) {
  const context = vm.createContext({ requestJson, URLSearchParams, flushPendingSync: async () => {} });
  vm.runInContext(clientSource.slice(clientSource.indexOf('const buildRemoteQuery ='), clientSource.indexOf('const fetchRemoteAccessCodes =')), context);
  return vm.runInContext('({ attempts: fetchRemoteAttempts, enrollments: fetchRemoteEnrollments })', context);
}

test('client fetches every page and preserves identity filters instead of truncating at one response', async () => {
  const offsets = [];
  const client = loadPagingClient(async address => {
    const url = new URL(address, 'https://app.test');
    assert.equal(url.searchParams.get('learner_id'), 'person & 1');
    assert.equal(url.searchParams.get('batch'), '200');
    const offset = Number(url.searchParams.get('offset'));
    offsets.push(offset);
    return { attempts: [{ id: offset ? 'older' : 'recent' }], has_more: offset === 0, next_offset: offset ? null : 200 };
  });
  const attempts = await client.attempts({ learner_id: 'person & 1' });
  assert.deepEqual(Array.from(attempts, item => item.id), ['recent', 'older']);
  assert.deepEqual(offsets, [0, 200]);
});

test('a failed later page, malformed collection, or stalled cursor cannot silently return a partial history', async () => {
  const failsLater = loadPagingClient(async url => {
    if (url.includes('offset=200')) throw new Error('unavailable');
    return { attempts: [{ id: 'first' }], has_more: true, next_offset: 200 };
  });
  await assert.rejects(failsLater.attempts(), /unavailable/);
  await assert.rejects(loadPagingClient(async () => ({})).attempts(), /lista válida/);
  await assert.rejects(loadPagingClient(async () => ({ attempts: [{ id: 'first' }], has_more: true, next_offset: 0 })).attempts(), /completar/);
  assert.equal((await loadPagingClient(async () => ({ enrollments: [{ id: 'assigned-course' }] })).enrollments()).length, 1);
});

test('administrator reports reject remote failures and do not resurrect stale cached students', async () => {
  let fail = true;
  const saved = [];
  const context = vm.createContext({
    CATALOG_ENTITIES: [],
    mockClient: { auth: { me: async () => ({ role: 'admin' }) } },
    getItems: () => [{ id: 'stale' }, { id: 'pending', _sync_status: 'pending' }],
    saveItems: (...args) => saved.push(args), sortByField: values => values,
    mergeById: (remote, pending) => [...remote, ...pending],
    fetchRemoteAttempts: async () => { if (fail) throw new Error('remote failed'); return [{ id: 'verified' }]; }
  });
  const fragment = clientSource.slice(clientSource.indexOf('        list: async (orderBy)'), clientSource.indexOf('        filter: async (criteria'));
  const entity = vm.runInContext(`(() => { const entityName = 'QuizAttempt'; return { ${fragment} }; })()`, context);
  await assert.rejects(entity.list(), /remote failed/);
  assert.equal(saved.length, 0);
  fail = false;
  assert.deepEqual(Array.from(await entity.list(), item => item.id), ['verified']);
  assert.deepEqual(Array.from(saved[0][1], item => item.id), ['verified', 'pending']);
});
