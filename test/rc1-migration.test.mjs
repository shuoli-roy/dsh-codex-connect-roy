// DSH 0.4.0-rc.1 migration regressions. All fixtures are synthetic; no Host,
// profile, credential store, browser or network is started.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { Readable } from 'node:stream';
import { createApiHandler, API_PATH, API_RECORD } from '../lib/openai-api.js';
import { MODE_RECORD } from '../lib/connect-mode.js';
import { isResponseEffort, effortError } from '../lib/account-efforts.js';

const read = file => readFile(new URL('../' + file, import.meta.url), 'utf8');
const host = await read('lib/index.js');
const client = await read('lib/client.js');
const pkg = JSON.parse(await read('package.json'));
const compatibility = JSON.parse(await read('compatibility.json'));
function region(text, name) {
  const start = text.indexOf(`//#region ${name}`);
  assert.notEqual(start, -1, `missing ${name}`);
  return text.slice(start, text.indexOf('//#endregion', start));
}

test('manifest, compatibility data and declarations target DSH 0.4.0-rc.1', async () => {
  assert.equal(pkg.name, 'dsh-codex-connect');
  assert.equal(pkg.displayName, 'DSH-Codex Connect');
  assert.equal(pkg.version, '0.3.0');
  assert.equal(pkg.author, 'shuoli-roy');
  assert.deepEqual(pkg.contributors, ['Frank Song', 'Yan-Zero (original dsh-codex author)']);
  assert.deepEqual(Object.keys(pkg.bin), ['dsh-codex-connect']);
  assert.equal(pkg.bin['dsh-codex-connect'], 'lib/bin.js');
  assert.ok(pkg.files.includes('github-updater.js'));
  assert.ok(pkg.files.includes('docs/DETAIL*.md'));
  assert.ok(pkg.files.includes('docs/licenses'));
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-plugin-manager'));
  const patchYml = await read('cordis.patch.yml');
  assert.match(patchYml, /- id: llm-openai-codex\n\s+name: dsh-codex-connect\n/);
  assert.doesNotMatch(patchYml, /dsh-codex-connect-roy/);
  assert.equal(pkg.engines.dsh, '^0.4.0-rc.1');
  for (const [name, range] of Object.entries(pkg.peerDependencies)) {
    if (name.startsWith('@deepseek-ai/dsh')) assert.equal(range, '^0.4.0-rc.1', name);
  }
  assert.equal(pkg.peerDependencies.react, '^19.3.1');
  assert.ok(!pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-settings-plugins'));
  assert.ok(!Object.hasOwn(pkg.devDependencies, '@deepseek-ai/dsh-client-ui-settings-plugins'));
  assert.equal(pkg.exports['./invariant'], undefined);
  assert.equal(pkg.devDependencies.react, '^19.3.1');
  assert.deepEqual(compatibility.runtimeCompatibility.verifiedRuntimeVersions, ['0.4.0-rc.1']);
  assert.equal(compatibility.dshPluginApi.version, '0.4.0-rc.1');
  assert.deepEqual(compatibility.dshPluginApi.versions, ['0.4.0-rc.1']);
  assert.match(host, /const SUPPORTED_DSH_PLUGIN_API_VERSION = "0\.4\.0-rc\.1";/);
  assert.ok(host.includes(`const CODEX_CONNECT_VERSION = "${pkg.version}";`));
  assert.match(host, /const OPENAI_CODEX_PLUGIN_USER_AGENT = "dsh-codex-connect";/);
  assert.match(host, /package: "dsh-codex-connect",/);
  assert.doesNotMatch(host, /dsh-codex-connect-roy/);
  const bin = await read('lib/bin.js');
  assert.ok(bin.includes(`const CODEX_CONNECT_VERSION = "${pkg.version}";`));
  assert.match(bin, /const SUPPORTED_DSH_PLUGIN_API_VERSIONS = \["0\.4\.0-rc\.1"\];/);
  assert.match(bin, /Usage: dsh-codex-connect </);
  assert.match(bin, /OPENAI_CODEX_PLUGIN_USER_AGENT = "dsh-codex-connect";/);
  assert.doesNotMatch(bin, /dsh-codex-connect-roy/);
  assert.doesNotMatch(bin, /DSH-Codex connect/);
  const dts = await read('lib/index.d.ts');
  assert.match(dts, /declare module '@deepseek-ai\/dsh-llm\/types' \{/);
  assert.doesNotMatch(dts, /declare module '@deepseek-ai\/dsh-llm' \{/);
  assert.match(dts, /package: 'dsh-codex-connect';/);
  assert.ok((await read('README.md')).startsWith(`# DSH-Codex Connect — ${pkg.version}`));
});

test('package identity rename leaves all persisted credential and connection-mode keys untouched', async () => {
  assert.equal(API_RECORD, 'dsh-codex-connect-roy/roy-openai-api');
  assert.equal(MODE_RECORD, 'dsh-codex-connect-roy/connection-mode');
  const apiSource = await read('lib/openai-api.js');
  const modeSource = await read('lib/connect-mode.js');
  assert.match(apiSource, /export const API_PROVIDER = 'roy-openai-api';/);
  assert.match(apiSource, /export const API_RECORD = 'dsh-codex-connect-roy\/' \+ API_PROVIDER;/);
  assert.match(modeSource, /export const MODE_RECORD = 'dsh-codex-connect-roy\/connection-mode';/);
  // Generated bundles never own these keys, so the package-identity rename
  // cannot rewrite them. The only old-name token allowed in the generated
  // client is the accepted legacy GitHub repository name for the updater.
  assert.doesNotMatch(host, /roy-openai-api|connection-mode/);
  assert.doesNotMatch(client, /roy-openai-api|connection-mode/);
  assert.doesNotMatch(await read('lib/bin.js'), /roy-openai-api|connection-mode/);
  assert.equal((client.match(/dsh-codex-connect-roy/g) ?? []).length, 1);
  assert.match(client, /repos: \['dsh-codex-connect-roy'\]/);
});

test('generated client inlines github-updater.js and calls it at the top of apply()', async () => {
  const helper = await read('github-updater.js');
  const inlined = helper.replace(/\n?export \{ createGithubUpdaterToolkit \};\s*$/, '\n').trimEnd();
  assert.ok(inlined.includes('function createGithubUpdaterToolkit(React)'));
  assert.ok(client.includes(inlined), 'inline helper must equal github-updater.js minus its export line');
  assert.ok(!client.includes('export { createGithubUpdaterToolkit };'));
  assert.match(client, /createGithubUpdaterToolkit\(react\)\.installGithubUpdater\(ctx, react, \{ packageName: 'dsh-codex-connect', repo: 'dsh-codex-connect', repos: \['dsh-codex-connect-roy'\] \}\);/);
  assert.match(client, /function apply\(ctx\) \{\n\t\t\ttry \{\n\t\t\t\tcreateGithubUpdaterToolkit\(react\)/);
});

test('Reserve fallback uses agent/request-finish, gates on failure/config/mode and retries the same turn once', async () => {
  const context = vm.createContext({
    console, AbortSignal, AbortController, isResponseEffort, effortError,
    LlmError: class extends Error { constructor(message, code) { super(message); this.code = code; } },
    isApiModel: id => typeof id === 'string' && id.startsWith('api.'),
    OPENAI_CODEX_PROVIDER: 'openai-codex', OPENAI_CODEX_RESERVE_MODEL: 'gpt-reserve',
    isAgentLoopRequest: () => true, QUOTA_EXCEEDED_CODE: 'QUOTA',
  });
  vm.runInContext(region(host, 'src/reserve-routing.ts') + '\nglobalThis.result = { registerReserveRouting };', context);
  const { registerReserveRouting } = context.result;
  const listeners = new Map();
  const effects = [];
  const ctx = {
    on(event, handler, options) { listeners.set(event, { handler, options }); },
    effect(fn) { effects.push(fn()); },
  };
  let readings = 0;
  let enabled = true;
  let apiMode = false;
  const results = [];
  const quota = { read: async () => { readings++; return results.shift(); }, invalidate() {} };
  registerReserveRouting(ctx, {
    quota,
    returns: { read: async () => undefined, write: async () => {}, clear: async () => {} },
    permits: { revoke() {}, clear() {}, issue() {} },
    enabled: () => enabled,
    apiMode: async () => apiMode,
  });
  assert.deepEqual([...listeners.keys()], ['llm/stream', 'agent/request', 'agent/request-finish', 'agent/error', 'agent/turn-stopping']);
  assert.equal(listeners.get('agent/request-finish').options.prepend, true);
  assert.equal(host.includes('agent/request-error'), false);

  const agent = { session: { id: 's1' } };
  const signal = new AbortController().signal;
  const config = { provider: 'openai-codex', model: 'gpt-5.6-sol' };
  for (const reasoningEffort of ['ultra','persistent','unsupported']) {
    await assert.rejects(listeners.get('agent/request').handler({agent,signal},async () => ({...config,reasoningEffort})), {code:'UNSUPPORTED_REASONING_EFFORT'});
  }
  assert.equal(readings, 0, 'unsupported efforts must not trigger quota requests or Reserve');
  results.push({ identity: { key: 'acct' }, authoritySignal: signal, decision: { kind: 'ordinary' } });
  assert.equal(await listeners.get('agent/request').handler({ agent, signal }, async () => config), config);
  assert.equal(readings, 1);
  const finish = (reason, overrides = {}) => listeners.get('agent/request-finish').handler({
    agent, turn: 1, config, reason, signal: overrides.signal ?? signal, ...overrides.payload,
  }, async () => 'next');

  // Every non-failure finish reason, unrelated failures, another provider and
  // an API-mode model return next() without reading quota.
  assert.equal(await finish({ kind: 'stop' }), 'next');
  assert.equal(await finish({ kind: 'tool-calls' }), 'next');
  assert.equal(await finish({ kind: 'error', failure: { code: 'RATE_LIMIT' } }), 'next');
  assert.equal(await finish({ kind: 'aborted', failure: { code: 'ABORTED' } }), 'next');
  assert.equal(await finish({ kind: 'error', failure: { code: 'QUOTA' } }, { payload: { config: { provider: 'other', model: 'gpt-5.6-sol' } } }), 'next');
  assert.equal(await finish({ kind: 'error', failure: { code: 'QUOTA' } }, { payload: { config: { provider: 'openai-codex', model: 'api.gpt-5.6-sol' } } }), 'next');
  assert.equal(readings, 1);

  // A quota failure with a reserve decision for the same account retries.
  results.push({ identity: { key: 'acct' }, authoritySignal: new AbortController().signal, decision: { kind: 'reserve', normalModel: 'gpt-5.6-luna' } });
  assert.equal((await finish({ kind: 'error', failure: { code: 'QUOTA' } }))?.kind, 'retry');
  assert.equal(readings, 2);
  // The same turn is retried at most once, even if the account still reports reserve.
  results.push({ identity: { key: 'acct' }, authoritySignal: new AbortController().signal, decision: { kind: 'reserve', normalModel: 'gpt-5.6-luna' } });
  assert.equal(await finish({ kind: 'error', failure: { code: 'QUOTA' } }), 'next');
  assert.equal(readings, 2);
  results.length = 0;
  // API mode and a disabled Reserve fallback never enter recovery.
  apiMode = true;
  assert.equal(await finish({ kind: 'error', failure: { code: 'QUOTA' } }, { payload: { turn: 2 } }), 'next');
  apiMode = false;
  enabled = false;
  assert.equal(await finish({ kind: 'error', failure: { code: 'QUOTA' } }, { payload: { turn: 3 } }), 'next');
  assert.equal(readings, 2);
  await effects[0]();
});

// Exercise apply() of the generated browser bundle with a recording slot
// registry. The UI itself is covered by the React/jsdom suites.
test('Connect registers its editor on the Plugins page and keeps the updater optional', () => {
  let loaded;
  const sandbox = {
    window: { __ModuleLoader__: { load(definition) { loaded = definition; } } },
    console, URL, TextEncoder, TextDecoder, setTimeout, clearTimeout,
    AbortController, AbortSignal, fetch: async () => { throw new Error('network disabled'); },
    crypto: globalThis.crypto, Response, Headers, Request,
  };
  vm.runInNewContext(client, sandbox);
  assert.equal(loaded?.id, 'dsh-codex-connect');
  const react = new Proxy({}, {
    get(_target, property) {
      if (property === 'createElement') return (type, props) => ({ type, props });
      if (property === 'useState') return value => [value, () => {}];
      if (property === 'useRef') return value => ({ current: value });
      if (property === 'useCallback') return fn => fn;
      if (property === 'useMemo') return fn => fn();
      if (property === 'useId') return () => 'id';
      if (property === 'useSyncExternalStore') return (_subscribe, get) => get();
      if (property === 'useEffect') return () => {};
      if (property === 'Fragment') return 'fragment';
      return () => null;
    },
  });
  const exports = loaded.factory(name => {
    if (name === 'react') return react;
    if (name === 'react/jsx-runtime') return { jsx: () => null, jsxs: () => null, Fragment: 'fragment' };
    if (name === '@deepseek-ai/dsh-client-ui-primitives') return new Proxy({}, { get: () => () => null });
    throw new Error(`unexpected client require: ${name}`);
  });
  assert.equal(exports.name, 'dsh-codex-connect-client');
  assert.deepEqual(Array.from(exports.inject), ['slots', 'locale', 'connection', 'remote', 'remote.session', 'configForms', 'sessions']);

  const applied = ({ failUpdater = false } = {}) => {
    const registrations = [];
    const injected = [];
    const cleanups = [];
    const slots = {
      register(definition, component) { registrations.push({ definition, component }); return () => {}; },
      inject(name, callback) { injected.push(name); const dispose = callback(); if (typeof dispose === 'function') cleanups.push(dispose); return () => {}; },
    };
    const form = { getSnapshot: () => ({ status: 'loading' }), subscribe: () => () => {}, mutate: async () => true };
    const mirror = { getSnapshot: () => ({ status: 'loading', view: undefined, error: null }), subscribe: () => () => {} };
    const locale = { register() { return () => {}; }, bind() { return key => key; } };
    const remote = { pluginManager: { listBundles: async () => ({ ok: true, value: [] }) } };
    const effect = fn => { const dispose = fn(); if (typeof dispose === 'function') cleanups.push(dispose); return dispose; };
    const ctx = {
      effect, locale, slots,
      configForms: {
        get: () => form, describe: () => mirror,
        whileServed(namespaces, callback) { const dispose = callback(new Set(namespaces)); return () => { if (typeof dispose === 'function') dispose(); }; },
      },
      sessions: {}, connection: {}, remote,
      inject(deps, callback) {
        if (deps.includes('remote:pluginManager')) {
          if (failUpdater) throw new Error('plugin manager services unavailable');
          callback({ slots, locale, remote, effect });
          return () => {};
        }
        callback({ slots, modelDirectories: { directoryFor: () => ({ store: {} }) } });
      },
    };
    exports.apply(ctx);
    return { registrations, injected, cleanups };
  };

  const first = applied();
  const names = first.registrations.map(entry => entry.definition.name);
  assert.ok(!names.some(name => name.startsWith('settings.')), 'no Settings slot may be registered');
  assert.deepEqual(names, [
    'plugins.detail.actions', 'plugins.bundle.settings',
    'plugins.bundle.config', 'plugins.row.config',
    'tool.call.toolview', 'conversation.chat.turnTail',
    'conversation.input.right', 'conversation.input.right',
  ]);
  assert.deepEqual(first.injected, names);
  assert.doesNotMatch(client, /settings\.section|settings\.models\.footer|dsh-codex-connect-roy-account|ConnectFooter|OpenAICodexModelsCard/);

  // The shared updater registers its own detail action and settings panel,
  // keyed to the current package so another bundle's page never shows them.
  const action = first.registrations.find(entry => entry.definition.name === 'plugins.detail.actions');
  const panel = first.registrations.find(entry => entry.definition.name === 'plugins.bundle.settings');
  assert.equal(action.definition.id, 'dsh-codex-connect-github-update-action');
  assert.equal(action.definition.order, 35);
  assert.equal(panel.definition.id, 'dsh-codex-connect-github-update-panel');
  assert.equal(panel.definition.order, 5);

  const bundleEntry = first.registrations.find(entry => entry.definition.name === 'plugins.bundle.config');
  const rowEntry = first.registrations.find(entry => entry.definition.name === 'plugins.row.config');
  assert.equal(bundleEntry.definition.key, 'dsh-codex-connect');
  assert.equal(rowEntry.definition.key, 'dsh-codex-connect#llm-openai-codex');
  assert.equal(bundleEntry.definition.locale, 'settings.openai-codex');
  assert.equal(rowEntry.definition.locale, 'settings.openai-codex');
  assert.equal(bundleEntry.component, rowEntry.component);
  assert.equal(bundleEntry.component.name, 'ConnectSettingsPage');
  const settingsProps = bundleEntry.definition.inject();
  assert.deepEqual(Object.keys(settingsProps).sort(), ['account', 'configScope', 't']);
  assert.equal(typeof settingsProps.t, 'function');
  assert.ok(settingsProps.configScope);
  assert.ok(settingsProps.account);
  assert.equal(bundleEntry.component({ view: 'summary', ...settingsProps }), 'settingsSummary');
  for (const view of ['page', undefined]) {
    const element = bundleEntry.component({ ...(view === undefined ? {} : { view }), ...settingsProps });
    assert.equal(element.type.name, 'OpenAICodexPluginCard');
    assert.equal(element.props.embedded, true);
    assert.equal(element.props.t, settingsProps.t);
    assert.equal(element.props.configScope, settingsProps.configScope);
    assert.equal(element.props.account, settingsProps.account);
  }
  assert.equal(first.registrations.find(entry => entry.definition.name === 'conversation.chat.turnTail').definition.id, 'dsh-codex-connect-generated-images');
  assert.equal(first.registrations.find(entry => entry.definition.name === 'tool.call.toolview').definition.key, 'codex_connect_image_generate');
  assert.deepEqual(first.registrations.filter(entry => entry.definition.name === 'conversation.input.right').map(entry => entry.definition.id),
    ['openai-codex-fast-mode', 'openai-codex-quota']);

  // An unavailable updater service must not block the provider or its editor.
  const degraded = applied({ failUpdater: true });
  const degradedNames = degraded.registrations.map(entry => entry.definition.name);
  assert.ok(!degradedNames.includes('plugins.detail.actions'));
  assert.ok(!degradedNames.includes('plugins.bundle.settings'));
  assert.ok(degradedNames.includes('plugins.bundle.config'));
  assert.ok(degradedNames.includes('plugins.row.config'));
  assert.ok(degradedNames.includes('tool.call.toolview'));
});

test('search route selection supports the rc.1 volatile config and preserves later committed choices', () => {
  const context = vm.createContext({});
  vm.runInContext(region(host, 'src/search-route-override.ts') + '\nglobalThis.result = { selectOpenAICodexSearchRoute };', context);
  const { selectOpenAICodexSearchRoute } = context.result;

  // Older hosts with the mutable route field keep the previous behavior.
  const legacy = { searchProviderId: 'old-provider' };
  const restoreLegacy = selectOpenAICodexSearchRoute(legacy, 'openai-codex');
  assert.equal(legacy.searchProviderId, 'openai-codex');
  restoreLegacy();
  assert.equal(legacy.searchProviderId, 'old-provider');

  // rc.1 exposes the route as a Host-owned readonly volatile reference under
  // web.config.searchProvider. The plugin wraps config without writing it.
  let configuredRoute = 'deepseek-search-api';
  const reference = { get: () => configuredRoute };
  const config = { searchProvider: reference };
  const handlers = new Map();
  const owner = {
    fiber: { effectiveConfig: config },
    on(event, handler) { handlers.set(event, handler); return () => handlers.delete(event); },
  };
  const web = { config, ctx: owner };
  const restore = selectOpenAICodexSearchRoute(web, 'openai-codex');
  assert.equal(web.config.searchProvider.get(), 'openai-codex');
  assert.equal(config.searchProvider.get(), 'deepseek-search-api');

  // A committed user selection takes control and survives restoration.
  configuredRoute = 'other-provider';
  handlers.get('loader/volatile-update')([['searchProvider']]);
  assert.equal(web.config.searchProvider.get(), 'other-provider');
  restore();
  assert.equal(web.config, config);
  assert.equal(configuredRoute, 'other-provider');
  assert.equal(web.config.searchProvider.get(), 'other-provider');
});

test('plugin routes rely on rc.1 WebServer owner Peer admission only', () => {
  const start = host.indexOf('function harnessHttpRejection(');
  const end = host.indexOf('function json$3', start);
  assert.ok(start > 0 && end > start);
  const context = vm.createContext({ AbortSignal });
  vm.runInContext(host.slice(start, end) + '\nglobalThis.result = { harnessHttpRejection };', context);
  const { harnessHttpRejection } = context.result;
  const liveSignal = new AbortController().signal;
  const abortedController = new AbortController();
  abortedController.abort();
  const owner = { principal: { kind: 'owner' }, interactions:'answer', signal: liveSignal };
  const guest = { principal: { kind: 'guest' }, signal: liveSignal };
  const aborted = { principal: { kind: 'owner' }, signal: abortedController.signal };
  assert.equal(harnessHttpRejection(owner), undefined);
  assert.equal(harnessHttpRejection({...owner, interactions:'none'}).status,403);
  assert.deepEqual({ ...harnessHttpRejection(guest) }, { status: 403, error: 'forbidden' });
  for (const rejected of [aborted,undefined,{principal:owner.principal,signal:{aborted:false}}]) {
    assert.deepEqual({ ...harnessHttpRejection(rejected) }, { status: 401, error: 'DSH_BROWSER_AUTH_REQUIRED' });
  }
  assert.doesNotMatch(host, /connection\.(?:admit|requestRejection)\(/);
});

test('OpenAI API route requires the WebServer owner Peer on rc.1, never a legacy header alone', async () => {
  const origin = 'http://127.0.0.1:31111';
  const ownerSignal = new AbortController().signal;
  const ownerPeer = { principal: { kind: 'owner' }, interactions:'answer', signal: ownerSignal };
  const credentials = { async readRecord() { return undefined; } };
  const webServer = { getOrigin: () => origin };
  const connection = {
    allowsRemoteAuthorities: false,
    admit() { throw new Error('the rc.1 Peer path must not call connection.admit'); },
  };
  const handler = createApiHandler({ connection, webServer, credentials, openaiProvider: undefined });
  const request = (headers = {}) => {
    const req = Readable.from([Buffer.from(JSON.stringify({ action: 'status' }))]);
    return Object.assign(req, {
      method: 'POST', url: API_PATH, aborted: false,
      socket: { remoteAddress: '127.0.0.1', destroyed: false },
      headers: { host: '127.0.0.1:31111', cookie: 'synthetic', 'content-type': 'application/json', ...headers },
    });
  };
  const response = () => ({
    status: 0, body: '',
    writeHead(status) { this.status = status; },
    end(value) { this.body = value; },
  });

  // Same-origin browser request with the WebServer-admitted owner Peer.
  let res = response();
  await handler(request({ origin, 'sec-fetch-site': 'same-origin' }), res, ownerPeer);
  assert.equal(res.status, 200);
  assert.deepEqual(JSON.parse(res.body), { configured: false, models: [] });

  // DSH 0.4's Desktop forwarder strips Origin and Sec-Fetch-Site and sends its
  // private cookie; it no longer sends the legacy x-connect-desktop marker.
  res = response();
  await handler(request(), res, ownerPeer);
  assert.equal(res.status, 200);

  // A non-owner authenticated Peer and cross-origin markers are refused.
  res = response();
  await handler(request({ origin, 'sec-fetch-site': 'same-origin' }), res, { principal: { kind: 'guest' }, signal: ownerSignal });
  assert.equal(res.status, 403);
  res = response();
  await handler(request({ origin: 'http://evil.example', 'sec-fetch-site': 'same-origin' }), res, ownerPeer);
  assert.equal(res.status, 403);
  res = response();
  await handler(request({ 'sec-fetch-site': 'cross-site' }), res, ownerPeer);
  assert.equal(res.status, 403);

  // Missing Peer cannot be replaced by a header or a second admit() call.
  const legacyPeer = { principal: { kind: 'owner' }, signal: ownerSignal };
  const legacyHandler = createApiHandler({
    connection: { allowsRemoteAuthorities: false, browserPeer: legacyPeer, admit: () => ({ peer: legacyPeer }) },
    webServer, credentials, openaiProvider: undefined,
  });
  res = response();
  await legacyHandler(request({ 'x-connect-desktop': '1' }), res);
  assert.equal(res.status, 403);
});
