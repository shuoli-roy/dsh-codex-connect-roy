import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import test from 'node:test';
import { fixSettings } from '../scripts/settings-compat.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const original = read('baseline/client.roy10.js'); // same config form as roy.16
const host = read('lib/index.js');
const client = read('lib/client.js');
const fixed = fixSettings({ host, client });
const ns = 'llm-openai-codex';
const section = (code, start, end) => {
  const i = code.indexOf(start), j = code.indexOf(end, i + start.length);
  assert.ok(i >= 0 && j > i, start);
  return code.slice(i, j);
};
function formClass(code) {
  return new Function(section(code, '//#region src/settings-contract.ts', '//#endregion') +
    section(code, 'const CONFIG_FIELDS = [', '];') + '];\n' +
    section(code, '//#region src/client/config-form.ts', '//#endregion') +
    '\nreturn OpenAICodexConfigForm')();
}
const ConfigForm = formClass(fixed.client);
const OldForm = formClass(original);
const defaults = {
  enableSearch: false, enableImageTool: false, searchModel: 'gpt-5.6-sol',
  searchMode: 'cached', searchContextSize: 'medium', searchMaxOutputTokens: 10000
};
const row = { ns, revision: 7, value: defaults };
const ready = (rows, writable = true) => ({ status: 'ready', view: { namespaces: rows, writable } });
const set = (key, value) => ({ op: 'set', path: [key], value });
function createSnapshotStore(state) {
  const listeners = new Set();
  const set = next => { state = next; for (const fn of listeners) fn(); };
  return {
    getSnapshot: () => state, set,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    update(fn) { const draft = { ...state }; fn(draft); set(draft); }
  };
}

test('preserve Host validators and the shared namespace/queue binding', () => {
  assert.equal(fixed.host, host);
  assert.deepEqual(fixSettings(fixed), fixed);
  assert.throws(() => fixSettings({ host, client: '' }));
  assert.match(fixed.client, /new OpenAICodexConfigForm\(ctx\.configForms\.get\(OPENAI_CODEX_SETTINGS_NAMESPACE\), ctx\.configForms\.describe\(\)\)/);
  new Function(fixed.client);
});

test('recover a previously absent namespace, ignore stale projected values, notify and dispose', () => {
  const mirror = createSnapshotStore({ status: 'loading' });
  const form = createSnapshotStore({ status: 'loading' });
  const old = new OldForm(form, mirror);
  const scope = new ConfigForm(form, mirror);
  let notified = 0;
  const off = scope.subscribe(() => ++notified);
  assert.equal(scope.getSnapshot().status, 'loading');
  mirror.set(ready([]));
  form.set({ status: 'unavailable', writable: true });
  assert.equal(scope.getSnapshot().status, 'unavailable');
  mirror.set(ready([row]));
  assert.equal(old.getSnapshot().status, 'unavailable');
  assert.equal(scope.getSnapshot().status, 'ready');
  assert.equal(scope.getSnapshot(), scope.getSnapshot());
  assert.equal(scope.getSnapshot().value.proxyUrl, 'http://127.0.0.1:7890');
  form.set({ status: 'ready', revision: 6, value: defaults });
  mirror.set(ready([{ ...row, value: { ...defaults, models: ['gpt-5.4'], contextWindowOverrides: { legacy: null } } }]));
  assert.deepEqual(scope.getSnapshot().value.models, ['gpt-5.4']);
  assert.deepEqual(scope.getSnapshot().value.contextWindowOverrides, {});
  assert.equal(notified, 3);
  off();
  mirror.set(ready([]));
  assert.equal(notified, 3);
  assert.equal(scope.getSnapshot().value, undefined);
});

test('reject missing, malformed, stale, foreign, read-only and refused writes', async () => {
  const mirror = createSnapshotStore({ status: 'idle' });
  let writes = 0;
  const scope = new ConfigForm({ mutate: async () => { writes++; return false; } }, mirror);
  const ops = [set('enableSearch', true)];
  for (const next of [ready([{ ...row, ns: 'include:' + ns }]), ready([{ ...row, value: {} }]),
    ready([{ ...row, revision: undefined }]), ready([row], false), { status: 'idle', error: 'failed' }]) {
    mirror.set(next);
    assert.equal(scope.getSnapshot().writable, false);
    await assert.rejects(scope.mutate(ops, 7));
  }
  mirror.set(ready([row]));
  await assert.rejects(scope.mutate(ops, 6));
  await assert.rejects(scope.mutate([set('requestMetricsDirectory', 'ignored')], 7));
  await assert.rejects(scope.mutate([{ op: 'unset', path: ['models', '0'] }], 7));
  assert.equal(writes, 0);
  await assert.rejects(scope.mutate(ops, 7), /refused/);
  assert.equal(writes, 1);
});

// Run this file directly under Desktop Electron in Node mode to additionally
// exercise the shipped implementation. No profile, server, UI or disk editor.
if (process.versions.electron && process.env.DSH_INSTALL_DIR) test('desktop runtime: cold start, hot replace, actual ordered form mutations and re-read', async () => {
  const root = process.env.DSH_INSTALL_DIR;
  const load = createRequire(resolve(root, 'package.json'));
  const { SettingsForms } = load('@deepseek-ai/dsh-settings');
  const { resolveConfig } = load('@deepseek-ai/cordis');
  const z = load(process.env.CONNECT_TEST_SCHEMA_DIR || '@deepseek-ai/schemastery');
  const Config = new Function('z', 'const OPENAI_CODEX_AUTHORIZATION_TIMEOUT_MS = 600000;\n' +
    section(host, '//#region src/settings-contract.ts', 'function decodeOpenAICodexSettings') +
    section(host, 'function parseSettingsContextWindowOverrides', '/**') + '\nreturn Config')(z);
  const runtime = { Config };
  const entry = { id: 'include:' + ns, options: { id: ns }, fiber: { uid: 1, state: 2, runtime, ctx: { fiber: {} } } };
  function accept(config) {
    entry.fiber.effectiveConfig = resolveConfig(runtime, structuredClone(config));
    entry.options.config = config;
  }
  accept({ enableProxy: false, enableSearch: false, enableImageTool: false });
  const configEditor = {
    entries: () => [entry],
    configuration: () => [{ entry, inherited: {}, override: entry.options.config }],
    async edit(target, change) { assert.equal(target, entry); accept(change(entry.options.config, {})); }
  };
  // Avoid the service constructor: its boot hook would look for a legacy file.
  const settings = Object.assign(Object.create(SettingsForms.prototype), {
    ownerContext: { configEditor, emit() {} }, revisions: new Map(), presentations: new Map()
  });
  const describe = () => JSON.parse(JSON.stringify(settings.describe({ redactSecrets: true })));
  const ctx = { remote: { settings: {
    async describe() { return { ok: true, value: { writable: true, namespaces: describe() } }; },
    async mutate(id, ops, revision) {
      assert.equal(id, ns);
      await settings.mutate(id, ops, revision);
      return { ok: true, value: describe()[0] };
    }
  } } };
  const bundle = readFileSync(resolve(root, '../dsh-client-ui-settings/lib/client.js'), 'utf8');
  let classes;
  new Function('window', bundle.replace('return module.exports',
    'return { ConfigFormController, SettingsSchemaService, SettingsDescribeMirror }'))({
    __ModuleLoader__: { load({ factory }) {
      classes = factory(key => key === '@deepseek-ai/dsh-client-store' ? { createSnapshotStore } : load(key));
    } }
  });
  const schema = Object.create(classes.SettingsSchemaService.prototype);
  const mirror = new classes.SettingsDescribeMirror(ctx);
  const form = new classes.ConfigFormController(ctx, { namespace: ns }, mirror, schema);
  const scope = new ConfigForm(form, mirror);
  await mirror.ensure();
  const initial = describe()[0];
  assert.equal(initial.ns, ns);
  assert.match(schema.validate(schema.rehydrate(initial.schema), initial.value), /callback/);
  assert.equal(scope.getSnapshot().value.searchMode, 'cached');
  assert.equal(scope.getSnapshot().value.models, undefined);
  await scope.mutate([set('enableSearch', true)], scope.getSnapshot().revision);
  assert.equal(scope.getSnapshot().value.enableSearch, true);
  entry.fiber.state = 0;
  await mirror.load();
  assert.equal(scope.getSnapshot().status, 'unavailable');
  entry.fiber.state = 2;
  accept({ models: ['old'], contextWindowOverrides: { old: null }, oauthTimeoutMs: 3000 });
  await mirror.load();
  assert.equal(new OldForm(form, mirror).getSnapshot().status, 'unavailable');
  assert.deepEqual(scope.getSnapshot().value.models, ['old']);
  const before = scope.getSnapshot().revision;
  await scope.mutate([set('models', ['gpt-5.4']), set('contextWindowOverrides', { old: null, 'gpt-5.4': 64000 }),
    set('enableProxy', true), set('proxyUrl', 'http://127.0.0.1:8080'), set('enableImageTool', true)], before);
  const saved = scope.getSnapshot();
  assert.ok(saved.revision > before);
  assert.deepEqual(saved.value.models, ['gpt-5.4']);
  assert.deepEqual(saved.value.contextWindowOverrides, { 'gpt-5.4': 64000 });
  assert.equal(saved.value.enableProxy, true);
  assert.equal(saved.value.proxyUrl, 'http://127.0.0.1:8080');
  assert.equal(saved.value.enableImageTool, true);
  assert.equal(entry.options.config.oauthTimeoutMs, 3000);
  assert.equal(saved.value.oauthTimeoutMs, undefined);
  await mirror.load();
  assert.deepEqual(scope.getSnapshot(), saved);
  await assert.rejects(scope.mutate([set('imageModelHint', 'bad hint')], saved.revision));
  await scope.mutate([{ op: 'unset', path: ['models'] }], saved.revision);
  assert.equal(scope.getSnapshot().value.models, undefined);
  await form.dispose();
});
