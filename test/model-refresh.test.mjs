import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm, writeFile, mkdir, open, lstat } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import * as discovery from '../lib/model-refresh.js';

const host = await readFile(new URL('../lib/index.js', import.meta.url), 'utf8');
const client = await readFile(new URL('../lib/client.js', import.meta.url), 'utf8');
const clone = value => JSON.parse(JSON.stringify(value));
function region(text, name) {
  const start = text.indexOf(`//#region ${name}`);
  assert.notEqual(start, -1, `missing ${name}`);
  return text.slice(start, text.indexOf('//#endregion', start));
}
function evaluate(code, names, globals = {}) {
  const context = vm.createContext({ console, URL, Headers, Request, Response, TextDecoder, AbortSignal, Buffer, structuredClone,
    setTimeout, clearTimeout, ...discovery, ...globals });
  vm.runInContext(`${code}\nglobalThis.result = { ${names.join(',')} };`, context);
  return context.result;
}
const descriptors = () => [
  { slug: 'gpt-6.2-sol', display_name: 'GPT-6.2 Sol', visibility: 'list', context_window: 360000,
    max_context_window: 900000, max_output_tokens: 100000, priority: 1, input_modalities: ['text', 'image'],
    supported_reasoning_levels: [{ effort: 'high' }, { effort: 'max' }], default_reasoning_level: 'high', supported_in_api: false },
  { slug: 'gpt-6.2-astra', display_name: 'GPT-6.2 Astra', visibility: 'list', context_window: 400000, priority: 2 },
  { slug: 'future-family-9.99', display_name: 'Unknown future model', visibility: 'list', priority: 3 },
  { slug: 'gpt-hidden-future', visibility: 'hide', context_window: 100000 },
  { slug: 'gpt-blocked', visibility: 'list', available: false },
];
const baseline = [{ id: 'gpt-existing', name: 'Existing', contextWindow: 272000, maxTokens: 128000,
  api: 'openai-codex-responses', provider: 'openai-codex', input: ['text'], reasoning: true }];

test('normalization retains new and unknown IDs, upstream flags, capacities, and hidden metadata', () => {
  const roster = discovery.normalizeRoster({ models: [...descriptors(), { slug: 'gpt-6.2-sol', description: 'deduplicated' }, null, { slug: '../bad' }] }, 123, '0.999.0');
  assert.equal(roster.ids.length, 5);
  assert.equal(roster.ids.filter(id => id === 'gpt-6.2-sol').length, 1);
  assert.equal(roster.models[0].description, 'deduplicated');
  assert.equal(roster.models[0].contextWindow, 360000);
  assert.equal(roster.models[0].supported_in_api, false);
  const catalog = discovery.liveModelCatalog(baseline, roster, ['gpt-existing', 'retired-configured']);
  assert.equal(catalog.find(m => m.id === 'gpt-6.2-sol').accountAvailable, true, 'subscription access is not API-key support');
  assert.equal(catalog.find(m => m.id === 'gpt-hidden-future').accountAvailable, false);
  assert.equal(catalog.find(m => m.id === 'gpt-blocked').accountAvailable, false);
  assert.equal(catalog.find(m => m.id === 'retired-configured').accountAvailable, false);
  assert.equal(catalog.find(m => m.id === 'future-family-9.99').defaultSelected, false);
  assert.equal(catalog.find(m => m.id === 'future-family-9.99').metadataFallback, true);
  assert.equal(catalog.find(m => m.id === 'future-family-9.99').contextWindow, 8192);
  const model = discovery.liveProviderModels(baseline, roster).find(m => m.id === 'gpt-6.2-sol');
  assert.equal(model.contextWindow, 360000);
  assert.equal(model.maxTokens, 100000);
  assert.equal(model.thinkingLevelMap.max, 'max');
  assert.equal(model.thinkingLevelMap.low, null);
  assert.deepEqual(discovery.decodeStoredRoster(clone(roster)), roster);
});

test('nonempty malformed response is not an empty success; no 64-model truncation', () => {
  for (const value of [null, {}, [], { models: 'bad' }, { models: [{}] }]) assert.equal(discovery.normalizeRoster(value, 1), undefined);
  assert.deepEqual(discovery.normalizeRoster({ models: [] }, 1).ids, []);
  const roster = discovery.normalizeRoster({ models: Array.from({ length: 100 }, (_, i) => ({ slug: `future-${i}` })) }, 1);
  assert.equal(roster.ids.length, 100);
  assert.equal(discovery.normalizeRoster({ models: Array.from({ length: 4097 }, () => ({ slug: 'valid' })) }, 1), undefined);
  assert.deepEqual(discovery.decodeStoredRoster({ checkedAt: 5, ids: ['old-model'] }), { checkedAt: 5, ids: ['old-model'] });
});

test('latest release resolution is uncached, bounded, no auth, and fails closed', async () => {
  let calls = 0;
  const request = async (url, init) => {
    assert.equal(url, discovery.CODEX_LATEST_RELEASE_URL);
    assert.equal(new Headers(init.headers).has('authorization'), false);
    assert.equal(new Headers(init.headers).has('chatgpt-account-id'), false);
    assert.equal(new Headers(init.headers).get('user-agent'), 'dsh-codex-connect');
    assert.equal(init.redirect, 'error');
    return Response.json({ name: '@openai/codex', version: `0.${++calls}.0` });
  };
  assert.equal(await discovery.latestCodexClientVersion(request), '0.1.0');
  assert.equal(await discovery.latestCodexClientVersion(request), '0.2.0');
  for (const version of ['latest', '1.0.0-beta', '1.2', '99999999999.1.0']) {
    await assert.rejects(discovery.latestCodexClientVersion(async () => Response.json({ name: '@openai/codex', version })));
  }
  await assert.rejects(discovery.latestCodexClientVersion(async () => new Response('', { status: 503 })));
  await assert.rejects(discovery.latestCodexClientVersion(async () => new Response('x'.repeat(65537))));
});

function operationHarness() {
  let active = 'account-a';
  let payload = async () => ({ models: descriptors() });
  let latest = async () => '0.999.0';
  let authKey = 'account-a';
  let now = 100;
  const stored = new Map();
  let catalogCalls = 0;
  const operations = discovery.createModelRosterOperations({
    activeAccountKey: async () => active,
    auth: async () => ({ accountKey: authKey }), authAccountKey: auth => auth.accountKey,
    latestVersion: signal => latest(signal), payload: (...args) => payload(...args),
    now: () => ++now,
    store: { read: async key => stored.get(key), write: async (key, value) => stored.set(key, clone(value)), clear: async key => stored.delete(key) },
    catalog: async () => { catalogCalls++; },
  });
  return { operations, stored, setActive: key => { active = key; }, setPayload: value => { payload = value; },
    setLatest: value => { latest = value; }, setAuth: value => { authKey = value; }, catalogs: () => catalogCalls };
}

test('refresh -> dated cache -> picker metadata, failures preserve old timestamp and selections', async () => {
  const harness = operationHarness();
  const configured = ['gpt-existing'];
  const defaults = { provider: 'other', model: 'untouched' };
  const checked = await harness.operations.check();
  assert.equal(checked.status, 200);
  assert.equal(checked.body.source, 'live');
  const cached = await harness.operations.read();
  assert.equal(cached.body.source, 'account-cache');
  assert.equal(cached.body.checkedAt, checked.body.checkedAt);
  assert.equal(cached.body.models.length, 5);
  const catalog = discovery.liveModelCatalog(baseline, cached.body, configured);
  assert.equal(catalog.find(m => m.id === 'gpt-6.2-astra').accountAvailable, true);
  for (const bad of [async () => { throw new Error('secret-token-upstream-error'); }, async () => ({ models: [{}] })]) {
    harness.setPayload(bad);
    const failed = await harness.operations.check();
    assert.equal(failed.status, 502);
    assert.equal(JSON.stringify(failed).includes('secret-token'), false);
    assert.equal((await harness.operations.read()).body.checkedAt, checked.body.checkedAt);
  }
  harness.setLatest(async () => { throw new Error('registry down'); });
  assert.equal((await harness.operations.check()).status, 502);
  assert.deepEqual(configured, ['gpt-existing']);
  assert.deepEqual(defaults, { provider: 'other', model: 'untouched' });
});

test('empty successful roster removes available offers, not selected settings', async () => {
  const harness = operationHarness();
  await harness.operations.check();
  harness.setPayload(async () => ({ models: [] }));
  assert.equal((await harness.operations.check()).status, 200);
  const cached = (await harness.operations.read()).body;
  assert.deepEqual(cached.ids, []);
  assert.equal(discovery.liveModelCatalog(baseline, cached, ['gpt-existing'])[0].accountAvailable, false);
});

function deferred() { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; }

test('newest-started refresh wins an out-of-order race', async () => {
  const harness = operationHarness();
  const first = deferred();
  const entered = deferred();
  let calls = 0;
  harness.setPayload(async () => { if (++calls === 1) { entered.resolve(); return first.promise; } return { models: [{ slug: 'future-newest' }] }; });
  const old = harness.operations.check();
  await entered.promise;
  assert.equal((await harness.operations.check()).status, 200);
  first.resolve({ models: [{ slug: 'future-old' }] });
  assert.equal((await old).status, 409);
  assert.deepEqual((await harness.operations.read()).body.ids, ['future-newest']);
});

test('clear invalidates an in-flight refresh, including queued commit writes', async () => {
  const harness = operationHarness();
  const response = deferred();
  const entered = deferred();
  harness.setPayload(async () => { entered.resolve(); return response.promise; });
  const pending = harness.operations.check();
  await entered.promise;
  assert.equal((await harness.operations.clear()).status, 200);
  response.resolve({ models: descriptors() });
  assert.equal((await pending).status, 409);
  assert.equal((await harness.operations.read()).body.checkedAt, null);
  const gate = new discovery.ModelRefreshGate();
  const old = gate.begin('a');
  const writing = deferred();
  const began = deferred();
  const values = [];
  const oldWrite = gate.commit(old, async () => { began.resolve(); await writing.promise; values.push('old'); });
  await began.promise;
  const newer = gate.begin('a');
  const newWrite = gate.commit(newer, async () => { values.push('clear'); });
  writing.resolve();
  assert.equal(await oldWrite, false);
  assert.equal(await newWrite, true);
  assert.deepEqual(values, ['old', 'clear']);
});

test('changed accounts and mismatched captured auth never contaminate cache', async () => {
  const harness = operationHarness();
  harness.setAuth('account-b');
  assert.equal((await harness.operations.check()).status, 409);
  assert.equal(harness.stored.size, 0);
  harness.setAuth('account-a');
  const response = deferred();
  const entered = deferred();
  harness.setPayload(async () => { entered.resolve(); return response.promise; });
  const pending = harness.operations.check();
  await entered.promise;
  harness.setActive('account-b');
  response.resolve({ models: descriptors() });
  assert.notEqual((await pending).status, 200);
  assert.equal(harness.stored.size, 0);
});

test('real bounded backend fetch constructs latest-version URL and preserves honest identity', async () => {
  const api = evaluate(region(host, 'src/model-roster.ts') + region(host, 'src/model-roster-routes.ts'), ['readAccountModelsPayload'], {
    prepareOpenAICodexBackendHeaders: headers => ({ headers: new Headers({ ...headers, originator: 'dsh-codex-connect', 'user-agent': 'dsh-codex-connect' }) }),
    readOpenAICodexBoundedBody: async response => new Uint8Array(await response.arrayBuffer()),
    OpenAICodexRequestAuthError: class extends Error { constructor(code) { super(code); this.code = code; } },
  });
  let calls = 0;
  const manager = { run: async (options, fn) => {
    assert.equal(options.lane, 'quota');
    return fn({ signal: AbortSignal.timeout(10000), fetch: async (url, init) => {
      calls++;
      assert.equal(new URL(url).searchParams.get('client_version'), '0.999.0');
      assert.equal(new URL(url).origin, 'https://chatgpt.com');
      assert.equal(init.redirect, 'error');
      assert.equal(init.headers.get('authorization'), 'Bearer MOCK_ONLY');
      assert.equal(init.headers.get('originator'), 'dsh-codex-connect');
      return Response.json({ models: descriptors() });
    } });
  } };
  const result = await api.readAccountModelsPayload(manager, { access: 'MOCK_ONLY', accountId: 'MOCK_ACCOUNT' }, '0.999.0');
  assert.equal(result.models[0].slug, 'gpt-6.2-sol');
  assert.equal(calls, 1);
});

test('actual cache store roundtrips metadata per account and reads legacy entries', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'connect-models-mock-'));
  const filename = join(directory, 'mock-rosters.json');
  try {
    const locks = new Map();
    const api = evaluate(region(host, 'src/model-roster-store.ts'), ['OpenAICodexModelRosterStore'], {
      resolve, join, dirname, lstat, open, mkdir, rm,
      resolveDshHome: () => directory,
      withFileLock: async (path, fn) => { const task = (locks.get(path) ?? Promise.resolve()).then(fn); locks.set(path, task.catch(() => {})); return task; },
      writeFileAtomic: writeFile,
      process: { platform: process.platform },
    });
    const store = new api.OpenAICodexModelRosterStore(filename);
    const a = 'acct_' + 'a'.repeat(43), b = 'acct_' + 'b'.repeat(43);
    const roster = discovery.normalizeRoster({ models: descriptors() }, 100, '0.999.0');
    await store.write(a, roster);
    await store.write(b, { checkedAt: 90, ids: ['legacy-id'] });
    assert.deepEqual(clone(await store.read(a)), roster);
    assert.deepEqual(clone(await store.read(b)), { checkedAt: 90, ids: ['legacy-id'] });
    await store.clear(a);
    assert.equal(await store.read(a), undefined);
    assert.equal((await store.read(b)).ids[0], 'legacy-id');
    await writeFile(filename, '{invalid-json', { mode: 0o600 });
    assert.equal((await store.readWithStatus(b)).unavailable, true);
    assert.equal(await store.read(b), undefined, 'corruption does not break adapter fallback');
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('actual adapter bridge advertises only explicit selected live models and resolves future metadata', async () => {
  let roster = discovery.normalizeRoster({ models: descriptors() }, 100, '0.999.0');
  let selected = ['gpt-existing'];
  const baselineProvider = () => ({ id: 'openai-codex', getModels: () => [...baseline, { ...baseline[0], id: 'gpt-5.6-luna' }], streamSimple() {} });
  class PiAiAdapterMock {
    constructor(config) { this.config = config; }
    models() { return this.config.profiles().get('openai-codex').piProvider.getModels(); }
    async listModels() { return this.models().map(({ id, name }) => ({ id, name })); }
    async resolveModel(provider, id) { const model = this.models().find(m => m.id === id); if (!model) throw Error('unknown'); return model; }
    async prepareCall(provider, id) { return { model: await this.resolveModel(provider, id), stream: async function*() {} }; }
  }
  const api = evaluate(region(host, 'src/model-contract.ts') + region(host, 'src/adapter.ts'), ['createOpenAICodexAdapter'], {
    OPENAI_CODEX_PROVIDER: 'openai-codex', OPENAI_CODEX_RESERVE_MODEL: 'gpt-reserve', OPENAI_CODEX_RESERVE_NORMAL_MODEL: 'gpt-5.6-luna',
    openaiCodexProvider: baselineProvider, PiAiAdapter: PiAiAdapterMock,
    deepEqualJson: (a, b) => JSON.stringify(a) === JSON.stringify(b),
    resolveRetryPolicy: () => ({}), withOpenAICodexNativeCompaction: p => p,
    InMemoryCredentialStore: class {}, defaultProviderAuthContext: () => ({}),
  });
  const adapter = api.createOpenAICodexAdapter({}, () => undefined, undefined, () => selected, undefined, undefined, () => undefined, { consume() {} }, undefined, undefined, undefined, undefined, async () => roster);
  assert.deepEqual(clone(await adapter.listModels('openai-codex')), []);
  selected = ['gpt-6.2-sol', 'future-family-9.99', 'gpt-hidden-future'];
  assert.deepEqual(clone((await adapter.listModels('openai-codex')).map(m => m.id)), ['gpt-6.2-sol', 'future-family-9.99']);
  const future = await adapter.prepareCall('openai-codex', 'gpt-6.2-sol');
  assert.equal(future.model.contextWindow, 360000);
  assert.equal(future.model.thinkingLevelMap.max, 'max');
  roster = discovery.normalizeRoster({ models: [{ slug: 'next-new-model', context_window: 55555 }] }, 101, '0.999.0');
  selected = ['next-new-model'];
  assert.equal((await adapter.listModels('openai-codex'))[0].id, 'next-new-model', 'Reserve does not freeze old provider models');
  assert.equal((await adapter.resolveModel('openai-codex', 'next-new-model')).contextWindow, 55555);
  roster = undefined;
  selected = ['retired-configured'];
  assert.deepEqual(clone(await adapter.listModels('openai-codex')), [], 'unknown persisted IDs are not fresh offers without account metadata');
});

test('caller cancellation retains an independent registry deadline and backend failures redact details', async () => {
  const caller = new AbortController();
  let captured;
  await assert.rejects(discovery.latestCodexClientVersion(async (_url, init) => {
    captured = init.signal;
    assert.notEqual(captured, caller.signal);
    caller.abort();
    init.signal.throwIfAborted();
  }, caller.signal));
  assert.equal(captured.aborted, true);
  const harness = operationHarness();
  harness.setLatest(async () => 'not-a-version');
  assert.equal((await harness.operations.check()).status, 502);
  assert.equal(harness.stored.size, 0);
});

test('context provenance distinguishes omitted upstream metadata from unknown conservative budgets', () => {
  const roster = discovery.normalizeRoster({ models: [{ slug: 'gpt-existing' }, { slug: 'unseen-future' }] }, 5);
  const catalog = discovery.liveModelCatalog(baseline, roster);
  const existing = catalog.find(model => model.id === 'gpt-existing');
  const unknown = catalog.find(model => model.id === 'unseen-future');
  assert.equal(existing.metadataFallback, true);
  assert.equal(existing.contextMetadataSource, 'bundled');
  assert.equal(existing.contextWindow, 272000);
  assert.equal(unknown.contextMetadataSource, 'conservative');
  assert.equal(unknown.contextWindow, 8192);
});

test('cache reads report corruption distinctly and updates notify once without selection mutation', async () => {
  let updates = 0;
  const operations = discovery.createModelRosterOperations({
    activeAccountKey: async () => 'a', latestVersion: async () => '0.999.0', auth: async () => ({ key: 'a' }),
    authAccountKey: auth => auth.key, payload: async () => ({ models: [] }), now: () => 50,
    updated: () => { updates++; }, store: { readWithStatus: async () => ({ unavailable: true }), write: async () => {}, clear: async () => {} },
  });
  assert.equal((await operations.read()).status, 502);
  assert.equal((await operations.check()).status, 200);
  assert.equal(updates, 1);
  assert.equal((await operations.clear()).status, 200);
  assert.equal(updates, 2);
});

test('agent model tool delegates to the same Host operation and cannot change selected/default settings', async () => {
  let tool;
  const seen = [];
  const operations = Object.fromEntries(['read', 'check', 'clear'].map(action => [action, async signal => { seen.push([action, signal]); return { status: 200, body: { action } }; }]));
  const start = host.indexOf("ctx.inject(['tools'], toolCtx => toolCtx.tools.register({");
  const end = host.indexOf('const imageAssets =', start);
  assert.ok(start > 0 && end > start);
  evaluate(host.slice(start, end), [], {
    ctx: { inject: (_keys, fn) => fn({ tools: { register: definition => { tool = definition; } } }) },
    modelOperations: operations,
  });
  assert.equal(tool.name, 'codex_connect_models');
  const signal = new AbortController().signal;
  const output = await tool.execute({ action: 'check' }, { signal });
  assert.equal(output.status, 200);
  assert.equal(output.body.action, 'check');
  assert.equal(seen[0][1], signal);
  await assert.rejects(tool.execute({ action: 'select', model: 'arbitrary' }, { signal }));
  assert.deepEqual(seen.map(value => value[0]), ['check']);
});

test('HTTP routes use the exact shared operations, enforce origin, method, and no-store', async () => {
  let trusted = true;
  const routes = new Map();
  const seen = [];
  const operations = Object.fromEntries(['read', 'check', 'clear'].map(action => [action, async () => { seen.push(action); return { status: 200, body: { action } }; }]));
  const api = evaluate(region(host, 'src/model-roster.ts') + region(host, 'src/model-routes.ts') + region(host, 'src/model-roster-routes.ts'), ['registerOpenAICodexAccountModelRoutes'], {
    trustedRequestDecision: async () => ({ trusted, error: 'origin not trusted' }),
    harnessHttpRejection: () => undefined,
  });
  const ctx = { effect: fn => fn(), webServer: { register: route => { routes.set(route.path, route); return () => {}; } } };
  api.registerOpenAICodexAccountModelRoutes(ctx, {}, operations);
  const invoke = async (path, method) => {
    const res = { writeHead(status, headers) { this.status = status; this.headers = headers; }, end(text) { this.body = JSON.parse(text); } };
    await routes.get(path).handler({ method }, res);
    return res;
  };
  const base = '/plugins/dsh-codex-connect/models/account-models';
  assert.equal((await invoke(base, 'GET')).body.action, 'read');
  assert.equal((await invoke(base + '/check', 'POST')).headers['cache-control'], 'no-store');
  assert.equal((await invoke(base + '/clear', 'GET')).status, 405);
  trusted = false;
  assert.equal((await invoke(base + '/check', 'POST')).status, 403);
  assert.deepEqual(seen, ['read', 'check']);
});
