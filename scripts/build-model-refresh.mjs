// Reproducible targeted reconstruction from the unmodified roy.10 packaged JS.
// No upstream tsdown suite or installed/profile artifact is overwritten.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { RESPONSE_EFFORTS } from '../lib/account-efforts.js';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let host = await readFile(resolve(root, 'baseline/index.roy10.js'), 'utf8');
let client = await readFile(resolve(root, 'baseline/client.roy10.js'), 'utf8');
const manifest = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
// The shared GitHub updater is inlined into the generated client factory on
// every rebuild. github-updater.js remains the single editable source.
const updaterSource = await readFile(resolve(root, 'github-updater.js'), 'utf8');
const updaterExport = /\n?export \{ createGithubUpdaterToolkit \};\s*$/;
if (!updaterSource.includes('function createGithubUpdaterToolkit(React)') || !updaterExport.test(updaterSource)) {
	throw new Error('Unexpected github-updater.js module shape');
}
const updaterFactory = updaterSource.replace(updaterExport, '\n').trimEnd() + '\n';
function patch(which, old, next) {
  const text = which === 'host' ? host : client;
  if (text.split(old).length !== 2) throw new Error(`Expected exactly one ${which} baseline match: ${old.slice(0, 100)}`);
  if (which === 'host') host = text.replace(old, next); else client = text.replace(old, next);
}
function region(which, name, next) {
  const text = which === 'host' ? host : client;
  const start = text.indexOf(`//#region ${name}`);
  const end = text.indexOf('//#endregion', start);
  if (start < 0 || end < 0) throw new Error(`Missing region ${name}`);
  patch(which, text.slice(start, end), `//#region ${name}\n${next}\n`);
}
patch('host', 'import { a as setGlobalDispatcher', `import { latestCodexClientVersion, CODEX_MODELS_URL, decodeStoredRoster, liveProviderModels, liveModelCatalog, rosterModelAvailable, createModelRosterOperations } from './model-refresh.js';\nimport { a as setGlobalDispatcher`);
// Provider metadata is re-snapshotted after an account/cache/config change.
patch('host', 'imageEditingEnabled, hiddenModelIds) {\n\tconst baseline = withOpenAICodexModels(openaiCodexProvider());', `imageEditingEnabled, hiddenModelIds, activeRoster) {
	const staticProvider = withOpenAICodexModels(openaiCodexProvider());
	const bundledIds = new Set(staticProvider.getModels().map(model => model.id));
	let activeModels = staticProvider.getModels();
	let activeModelsKey = '';
	let previousModelsKey;
	let currentRoster;
	const syncModels = async () => {
		currentRoster = await activeRoster?.();
		const models = liveProviderModels(staticProvider.getModels(), currentRoster, visibleModelIds?.());
		const key = JSON.stringify(models);
		if (key !== activeModelsKey) { activeModels = models; activeModelsKey = key; }
	};
	const baseline = { ...staticProvider, getModels: () => activeModels };`);
patch('host', 'if (profiles === void 0 || !deepEqualJson(previousOverrides, overrides)) {', 'if (profiles === void 0 || previousModelsKey !== activeModelsKey || !deepEqualJson(previousOverrides, overrides)) {\n\t\t\tpreviousModelsKey = activeModelsKey;');
patch('host', '\t\tasync prepareCall(providerId, model, signal) {\n\t\t\tconst prepared', '\t\tasync resolveModel(providerId, model, signal) {\n\t\t\tawait syncModels();\n\t\t\treturn super.resolveModel(providerId, model, signal);\n\t\t}\n\t\tasync prepareCall(providerId, model, signal) {\n\t\t\tawait syncModels();\n\t\t\tconst prepared');
patch('host', '\t\tstream(options) {\n\t\t\treturn this.streamPrepared((next) => super.stream(next), options);\n\t\t}', '\t\tasync *stream(options) {\n\t\t\tawait syncModels();\n\t\t\tyield* this.streamPrepared((next) => super.stream(next), options);\n\t\t}');
patch('host', '\t\tasync listModels(providerId) {\n\t\t\tconst catalog', '\t\tasync listModels(providerId) {\n\t\t\tawait syncModels();\n\t\t\tconst catalog');
patch('host', 'const visible = configured === void 0 ? catalog : catalog.filter((model) => new Set(configured).has(model.id));', `const selected = new Set(configured ?? bundledIds);
			const available = currentRoster === undefined ? undefined : new Set((currentRoster.models ?? currentRoster.ids.map(id => ({ id }))).filter(model => rosterModelAvailable(model, currentRoster.clientVersion)).map(model => model.id));
			const visible = catalog.filter(model => selected.has(model.id) && (available === undefined || available.has(model.id)));`);
patch('host', 'function assertOpenAICodexContextWindowOverrides(overrides, catalog) {', 'function assertOpenAICodexContextWindowOverrides(overrides, catalog, allowUnknown = false) {');
patch('host', '\t\tif (model === void 0) throw new TypeError(`OpenAI Codex contextWindowOverrides contains unknown model id "${id}"`);', '\t\tif (model === void 0 && allowUnknown) continue;\n\t\tif (model === void 0) throw new TypeError(`OpenAI Codex contextWindowOverrides contains unknown model id "${id}"`);');
patch('host', 'const { maxContextWindow } = openAICodexContextLimit(id, model.contextWindow);', 'const maxContextWindow = model.maxContextWindow ?? openAICodexContextLimit(id, model.contextWindow).maxContextWindow;');
patch('host', '\tassertOpenAICodexContextWindowOverrides(parsed, openAICodexModelCatalog());\n\treturn parsed;', '\t// Account-discovered descriptors are loaded asynchronously by the adapter.\n\treturn parsed;');
patch('host', '\tconst catalog = openAICodexModelCatalog();\n\tconst current', '\tlet catalog = openAICodexModelCatalog();\n\tconst current');
patch('host', 'assertOpenAICodexContextWindowOverrides(value.contextWindowOverrides ?? void 0, catalog);', 'assertOpenAICodexContextWindowOverrides(value.contextWindowOverrides ?? void 0, catalog, true);');
// Existing cache format remains readable; metadata is an additive extension.
region('host', 'src/model-roster.ts', `const OPENAI_CODEX_ACCOUNT_MODELS_PATH = '/plugins/dsh-codex-connect/models/account-models';
const OPENAI_CODEX_ACCOUNT_MODELS_CHECK_PATH = OPENAI_CODEX_ACCOUNT_MODELS_PATH + '/check';
const OPENAI_CODEX_ACCOUNT_MODELS_CLEAR_PATH = OPENAI_CODEX_ACCOUNT_MODELS_PATH + '/clear';
const OPENAI_CODEX_ACCOUNT_MODELS_TIMEOUT_MS = 10000;
const OPENAI_CODEX_ACCOUNT_MODELS_MAX_BYTES = 4194304;
const OPENAI_CODEX_MODEL_ROSTER_UNAVAILABLE_CODE = 'MODEL_ROSTER_UNAVAILABLE';
const OPENAI_CODEX_MODEL_ROSTER_REAUTH_CODE = 'REAUTH_REQUIRED';
function openAICodexAccountUnavailableIds(catalogIds, roster) {
  if (!roster) return new Set();
  const available = new Set((roster.models ?? roster.ids.map(id => ({ id }))).filter(model => rosterModelAvailable(model, roster.clientVersion)).map(model => model.id));
  return new Set(catalogIds.filter(id => !available.has(id)));
}`);
patch('host', 'const catalog = resolveCatalog();\n\t\t\tif (accountModels', 'const catalog = await resolveCatalog();\n\t\t\tif (accountModels');
// resolveCatalog now already uses the same account-scoped metadata/availability snapshot.
patch('host', 'registerOpenAICodexModelCatalogRoute(webCtx, openAICodexModelCatalog, trustedOrigins, { activeRoster });', `registerOpenAICodexModelCatalogRoute(webCtx, openAICodexModelCatalog, trustedOrigins);
		registerOpenAICodexModelCatalogRoute(webCtx, resolveCatalog, trustedOrigins, true);`);
patch('client', 'fetch(OPENAI_CODEX_MODEL_CATALOG_PATH, {', 'fetch(OPENAI_CODEX_MODEL_CATALOG_PATH + "/account-models/catalog", {');
patch('host', '\t\t\treturn accountKey === void 0 ? void 0 : await rosters.read(accountKey);', '\t\t\tconst roster = accountKey === void 0 ? void 0 : await rosters.read(accountKey);\n\t\t\tif (accountKey !== await resolveOpenAICodexActiveAccountKey(credentials)) return;\n\t\t\treturn roster;');
patch('host', '\tconst imageAssets = new OpenAICodexImageAssetStore();', `	const resolveCatalog = async () => {
		const roster = await activeRoster();
		const base = withOpenAICodexModels(openaiCodexProvider()).getModels();
		const baselineLimits = new Map(openAICodexModelCatalog().map(model => [model.id, model]));
		catalog = liveModelCatalog(base, roster, resolveOpenAICodexSettings(current()).models).map(model => {
			const limits = baselineLimits.get(model.id);
			return model.source === 'bundled' && limits ? { ...model, maxContextWindow: limits.maxContextWindow, contextLimitSource: limits.contextLimitSource } : model;
		});
		return catalog;
	};
	const imageAssets = new OpenAICodexImageAssetStore();`);
patch('host', 'async () => openAICodexAccountUnavailableIds(catalog.map((entry) => entry.id), await activeRoster())));', 'undefined, activeRoster));');
patch('host', 'async function readAccountModelsPayload(backendRequests, auth) {', 'async function readAccountModelsPayload(backendRequests, auth, clientVersion) {');
patch('host', 'await request(OPENAI_CODEX_ACCOUNT_MODELS_URL, {', 'await request(`${CODEX_MODELS_URL}?client_version=${encodeURIComponent(clientVersion)}`, {');
// Raise cache bound for metadata; fail instead of truncating any valid model.
patch('host', 'const OPENAI_CODEX_MODEL_ROSTER_DOCUMENT_LIMIT = 262144;', 'const OPENAI_CODEX_MODEL_ROSTER_DOCUMENT_LIMIT = 16777216;');
const storedStart = host.indexOf('function parseStoredRoster(value) {');
const storedEnd = host.indexOf('/**\n* Read one document.', storedStart);
patch('host', host.slice(storedStart, storedEnd), 'function parseStoredRoster(value) { return decodeStoredRoster(value); }\n');
const saveStart = host.indexOf('function storedRoster(roster) {');
const saveEnd = host.indexOf('/**\n* Resolve the default account roster path.', saveStart);
patch('host', host.slice(saveStart, saveEnd), `function storedRoster(roster) {
  const decoded = decodeStoredRoster(roster);
  if (!decoded) throw new TypeError('Invalid account model roster');
  return decoded;
}
`);
patch('host', 'info.size > 262144', 'info.size > OPENAI_CODEX_MODEL_ROSTER_DOCUMENT_LIMIT');
patch('host', 'Buffer.byteLength(text) > 262144', 'Buffer.byteLength(text) > OPENAI_CODEX_MODEL_ROSTER_DOCUMENT_LIMIT');
patch('host', `		return stored === void 0 ? void 0 : {
			checkedAt: stored.checkedAt,
			ids: [...stored.ids]
		};`, '\t\treturn stored === undefined ? undefined : structuredClone(stored);');
// Browser keeps explicit selection independent of discovery and preserves unavailable IDs.
patch('client', 'function OpenAICodexConfiguration({ scope, t, activeModule, panelIdPrefix, onSaved, onCancel, onBusyChange })', 'function OpenAICodexConfiguration({ scope, t, activeModule, panelIdPrefix, onSaved, onCancel, onBusyChange, activeAccountKey })');
patch('client', '\t\t\tconst rosterRequest = (0, react.useRef)(0);', '\t\t\tconst rosterRequest = (0, react.useRef)(0);\n\t\t\tconst catalogLoadRequest = (0, react.useRef)(0);\n\t\t\tconst rosterLoadRequest = (0, react.useRef)(0);');
patch('client', 'const loadModelCatalog = (0, react.useCallback)(async (signal) => {', 'const loadModelCatalog = (0, react.useCallback)(async (signal) => {\n\t\t\t\tconst request = ++catalogLoadRequest.current;');
patch('client', '\t\t\t\tsetModelCatalog(catalog);\n\t\t\t\tsetModelCatalogError(false);', '\t\t\t\tif (signal.aborted || request !== catalogLoadRequest.current) return;\n\t\t\t\tsetModelCatalog(catalog);\n\t\t\t\tsetModelCatalogError(false);');
patch('client', 'const loadAccountRoster = (0, react.useCallback)(async (signal) => {', 'const loadAccountRoster = (0, react.useCallback)(async (signal) => {\n\t\t\t\tconst request = ++rosterLoadRequest.current;');
patch('client', '\t\t\t\tsetRoster(decodeOpenAICodexModelRoster(await response.json()));', '\t\t\t\tconst roster = decodeOpenAICodexModelRoster(await response.json());\n\t\t\t\tif (!signal.aborted && request === rosterLoadRequest.current) setRoster(roster);');
patch('client', '\t\t\t\tconst controller = new AbortController();\n\t\t\t\tloadModelCatalog', '\t\t\t\trosterRequest.current += 1;\n\t\t\t\tsetRoster(undefined);\n\t\t\t\tsetModelCatalog(undefined);\n\t\t\t\tsetRosterBusy(false);\n\t\t\t\tsetRosterFeedback("idle");\n\t\t\t\tconst controller = new AbortController();\n\t\t\t\tloadModelCatalog');
patch('client', '\t\t\t\tloadModelCatalog,\n\t\t\t\tscope\n', '\t\t\t\tloadModelCatalog,\n\t\t\t\tscope,\n\t\t\t\tactiveAccountKey\n');
patch('client', '\t\t\t\t\tcontroller.abort();\n\t\t\t\t};\n\t\t\t}, [\n\t\t\t\tloadAccountRoster', '\t\t\t\t\tcontroller.abort();\n\t\t\t\t\trosterRequest.current += 1;\n\t\t\t\t\tcatalogLoadRequest.current += 1;\n\t\t\t\t\trosterLoadRequest.current += 1;\n\t\t\t\t};\n\t\t\t}, [\n\t\t\t\tloadAccountRoster');
patch('client', 'ids.length > 64', 'ids.length > 4096');
patch('client', '{0,63}', '{0,127}');
patch('client', '\t\t\t\t\t...accountAvailable === void 0 ? {} : { accountAvailable }', '\t\t\t\t\tdefaultSelected: record.defaultSelected !== false, metadataFallback: record.metadataFallback === true, source: record.source, upstream: record.upstream,\n\t\t\t\t\t...accountAvailable === void 0 ? {} : { accountAvailable }');
patch('client', 'children: modelCatalog.filter((model) => model.accountAvailable !== false).map((model) => {\n\t\t\t\t\t\t\t\t\t\t\tconst selected = draft.models === void 0 || draft.models.includes(model.id);', 'children: modelCatalog.filter((model) => model.accountAvailable !== false || draft.models?.includes(model.id)).map((model) => {\n\t\t\t\t\t\t\t\t\t\t\tconst selected = draft.models === undefined ? model.defaultSelected !== false : draft.models.includes(model.id);');
patch('client', 'const visible = new Set(draft.models ?? modelCatalog.map((entry) => entry.id));', 'const visible = new Set(draft.models ?? modelCatalog.filter(entry => entry.defaultSelected !== false).map((entry) => entry.id));');
patch('client', 'update("models", modelCatalog.filter((entry) => visible.has(entry.id)).map((entry) => entry.id));', 'update("models", [...visible]);');
patch('client', '\t\t\t\t\t\t\t\t\t\t\t\t\t\t\tchecked: selected,', '\t\t\t\t\t\t\t\t\t\t\t\t\t\t\tchecked: selected,\n\t\t\t\t\t\t\t\t\t\t\t\t\t\t\tdisabled: model.accountAvailable === false && !selected,');
patch('client', 'jsx)("span", { children: model.name }), model.name === model.id', 'jsx)("span", { children: model.name }), model.accountAvailable === false ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: modelIdStyle, children: ` · ${t("accountModelsUnavailable")}` }) : null, model.name === model.id');
patch('client', 't("contextDefault")}` : ""}`', 't(model.metadataFallback ? "accountModelsConservativeContext" : "contextDefault")}` : ""}`');
patch('client', '\t\t\t\t\t\t\tactiveModule,\n\t\t\t\t\t\t\tpanelIdPrefix,', '\t\t\t\t\t\t\tactiveModule,\n\t\t\t\t\t\t\tactiveAccountKey: snapshot.accounts.find(account => account.active)?.accountKey,\n\t\t\t\t\t\t\tpanelIdPrefix,');
patch('client', '\t\t\t\t\t\t\tonBusyChange: setEditorBusy,', '\t\t\t\t\t\t\tactiveAccountKey: snapshot.accounts.find(account => account.active)?.accountKey,\n\t\t\t\t\t\t\tonBusyChange: setEditorBusy,');
patch('client', 'accountModelsChecked: "Last checked {time} · {count} model(s) available to this account",', 'accountModelsChecked: "Last successful account fetch {time} · {count} model descriptor(s)",\n\t\t\taccountModelsUnavailable: "Selected — unavailable in the last fetched account roster",\n\t\t\taccountModelsConservativeContext: "Upstream limit unknown; conservative local budget",');
patch('client', 'accountModelsNone: "Not checked yet. The check asks the Codex backend which models this account may use.",', 'accountModelsNone: "Bundled metadata, not a live account result. Check account models to fetch the current catalog; select new models and Save to enable them.",');
patch('client', 'accountModelsEmpty: "The last check returned no model from this plugin catalog. Clear the result to see every catalog model again.",', 'accountModelsEmpty: "The last successful fetch returned no available model. Selected models are preserved. Clearing restores bundled metadata, not a fresh result.",');
patch('client', 'accountModelsChecked: "上次查询 {time} · 本账号可用 {count} 个模型",', 'accountModelsChecked: "上次成功获取：{time} · {count} 个模型描述",\n\t\t\taccountModelsUnavailable: "已选择 — 上次获取的账号列表中不可用",\n\t\t\taccountModelsConservativeContext: "上游未提供容量；使用保守本地预算",');
patch('host', 'const CODEX_CONNECT_VERSION = "0.2.1-roy.5";', `const CODEX_CONNECT_VERSION = ${JSON.stringify(manifest.version)};`);
// Final integrations: one operation shared by routes and the optional agent tool.
patch('host', 'const provider = reservePermits === void 0 ? baseline : withOpenAICodexReserve(baseline, reservePermits);\n\tlet profiles;', 'let profiles;');
patch('host', '\t\t\tconst profile = createOpenAICodexProfile(provider, fastMode, proxyManager, resolveProxyUrl, overrides, backendRequests);', '\t\t\tconst models = activeModels;\n\t\t\tconst snapshotProvider = { ...baseline, getModels: () => models };\n\t\t\tconst provider = reservePermits === undefined ? snapshotProvider : withOpenAICodexReserve(snapshotProvider, reservePermits);\n\t\t\tconst effectiveOverrides = overrides === undefined ? undefined : Object.fromEntries(Object.entries(overrides).filter(([id]) => models.some(model => model.id === id && !model.metadataFallback)));\n\t\t\tconst profile = createOpenAICodexProfile(provider, fastMode, proxyManager, resolveProxyUrl, effectiveOverrides, backendRequests);');
patch('host', '\t\tif (model === void 0 && allowUnknown) continue;', '\t\tif (allowUnknown && (model === undefined || model.accountAvailable === false)) continue;');
patch('host', 'async function readAccountModelsPayload(backendRequests, auth, clientVersion) {', 'async function readAccountModelsPayload(backendRequests, auth, clientVersion, signal) {');
patch('host', 'return read(fetch, AbortSignal.timeout(OPENAI_CODEX_ACCOUNT_MODELS_TIMEOUT_MS));', 'return read(fetch, signal === undefined ? AbortSignal.timeout(OPENAI_CODEX_ACCOUNT_MODELS_TIMEOUT_MS) : AbortSignal.any([signal, AbortSignal.timeout(OPENAI_CODEX_ACCOUNT_MODELS_TIMEOUT_MS)]));');
patch('host', '\t\tlane: OPENAI_CODEX_ACCOUNT_MODELS_LANE,\n\t\ttimeoutMs:', '\t\tlane: OPENAI_CODEX_ACCOUNT_MODELS_LANE,\n\t\tsignal,\n\t\ttimeoutMs:');
const routesStart = host.indexOf('function registerOpenAICodexAccountModelRoutes(');
const routesEnd = host.indexOf('//#endregion', routesStart);
patch('host', host.slice(routesStart, routesEnd), `function registerOpenAICodexAccountModelRoutes(ctx, trustedOrigins, operations) {
  ctx.effect(() => {
    const routes = [[OPENAI_CODEX_ACCOUNT_MODELS_PATH, 'GET', 'read'],
      [OPENAI_CODEX_ACCOUNT_MODELS_CHECK_PATH, 'POST', 'check'],
      [OPENAI_CODEX_ACCOUNT_MODELS_CLEAR_PATH, 'POST', 'clear']].map(([path, method, action]) => ctx.webServer.register({
        kind: 'exact', path, handler: async (req, res) => {
          if (req.method !== method) return json$1(res, 405, { error: 'method not allowed' });
          const decision = await trustedRequestDecision(req, trustedOrigins);
          if (!decision.trusted) return json$1(res, 403, { error: decision.error });
          const result = await operations[action]();
          return json$1(res, result.status, result.body);
        }
      }));
    return () => routes.forEach(dispose => dispose());
  }, 'dsh-codex-connect-roy: account model roster routes');
}
`);
patch('host', `\t\tregisterOpenAICodexAccountModelRoutes(webCtx, trustedOrigins, {
\t\t\tresolveCatalog: openAICodexModelCatalog,
\t\t\tcredentials,
\t\t\trosters,
\t\t\tbackendRequests
\t\t});`, '\t\tregisterOpenAICodexAccountModelRoutes(webCtx, trustedOrigins, modelOperations);');
patch('host', '\tconst imageAssets = new OpenAICodexImageAssetStore();', `\tconst modelOperations = createModelRosterOperations({
\t\tactiveAccountKey: () => resolveOpenAICodexActiveAccountKey(credentials),
\t\tstore: rosters,
\t\tlatestVersion: signal => proxyManager.run(resolveProviderProxyUrl(), () => latestCodexClientVersion(fetch, signal === undefined ? AbortSignal.timeout(10000) : AbortSignal.any([signal, AbortSignal.timeout(10000)]))),
\t\tauth: signal => readOpenAICodexRequestAuth(credentials, signal),
\t\tauthAccountKey: auth => accountKey$1(auth.accountId),
\t\tpayload: (auth, version, signal) => readAccountModelsPayload(backendRequests, auth, version, signal),
\t\tcatalog: resolveCatalog,
\t});
\tctx.inject(['tools'], toolCtx => toolCtx.tools.register({
\t\tname: 'codex_connect_models',
\t\tdescription: 'Read, refresh, or clear the active Codex Connect account model catalog cache. Check resolves the latest official Codex release and fetches this account catalog. Never selects/enables models, changes default models, or changes accounts.',
\t\tparameters: { type: 'object', properties: { action: { type: 'string', enum: ['read', 'check', 'clear'] } }, required: ['action'], additionalProperties: false },
\t\toutput: { schema: { type: 'object', additionalProperties: true }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
\t\ttimeoutMs: 40000,
\t\texecute: async (args, exec) => {
\t\t\tif (!args || !['read', 'check', 'clear'].includes(args.action)) throw new Error('Invalid model catalog action');
\t\t\treturn modelOperations[args.action](exec.signal);
\t\t},
\t}));
\tconst imageAssets = new OpenAICodexImageAssetStore();`);
patch('client', 'return model !== void 0 && isValidOpenAICodexContextBudget(budget, model.maxContextWindow);', 'return model !== undefined && (model.accountAvailable === false || isValidOpenAICodexContextBudget(budget, model.maxContextWindow));');
patch('client', 'accountModelsNone: "尚未查询。查询会让 Codex 后端返回本账号可用的模型。",', 'accountModelsNone: "当前为插件内置资料，并非实时账号结果。查询最新模型后，勾选新模型并保存才会启用。",');
patch('client', 'accountModelsEmpty: "上次查询没有返回本插件目录中的任何模型。可清除查询结果以重新显示全部目录模型。",', 'accountModelsEmpty: "上次成功获取没有返回可用模型；已选模型仍会保留。清除结果仅恢复内置资料，并非重新获取。",');
patch('host', "return model.source === 'bundled' && limits ? { ...model, maxContextWindow: limits.maxContextWindow, contextLimitSource: limits.contextLimitSource } : model;", "return limits && model.upstream?.maxContextWindow === undefined ? { ...model, maxContextWindow: Math.max(model.contextWindow, limits.maxContextWindow), contextLimitSource: limits.contextLimitSource } : model;");
patch('client', 'metadataFallback: record.metadataFallback === true, source: record.source', 'metadataFallback: record.metadataFallback === true, contextMetadataSource: record.contextMetadataSource, source: record.source');
patch('client', 't(model.metadataFallback ? "accountModelsConservativeContext" : "contextDefault")', 't(model.metadataFallback ? model.contextMetadataSource === "bundled" ? "accountModelsBundledContext" : "accountModelsConservativeContext" : "contextDefault")');
patch('client', '\t\t\tconst [rosterBusy, setRosterBusy]', '\t\t\tconst [rosterLoadError, setRosterLoadError] = (0, react.useState)(false);\n\t\t\tconst [rosterBusy, setRosterBusy]');
const rosterLoaderStart = client.indexOf('const loadAccountRoster = (0, react.useCallback)');
const rosterLoaderEnd = client.indexOf('}, []);', rosterLoaderStart) + '}, []);'.length;
patch('client', client.slice(rosterLoaderStart, rosterLoaderEnd), `const loadAccountRoster = (0, react.useCallback)(async (signal) => {
  const request = ++rosterLoadRequest.current;
  try {
    const response = await fetch(OPENAI_CODEX_ACCOUNT_MODELS_PATH, { method: 'GET', credentials: 'same-origin', headers: { accept: 'application/json' }, signal });
    if (!response.ok) throw new Error('Account cache read failed');
    const value = await response.json();
    const roster = decodeOpenAICodexModelRoster(value);
    if (roster === undefined && !(value?.checkedAt === null && Array.isArray(value?.ids) && value.ids.length === 0)) throw new Error('Account cache payload invalid');
    if (signal.aborted || request !== rosterLoadRequest.current) return;
    setRoster(roster);
    setRosterLoadError(false);
  } catch (error) {
    if (!signal.aborted && request === rosterLoadRequest.current) setRosterLoadError(true);
    throw error;
  }
}, []);`);
const rosterStatusStart = client.lastIndexOf('/* @__PURE__ */', client.indexOf('style: rosterFeedback === "idle"'));
const rosterStatusEnd = client.indexOf('rosterMissing > 0', rosterStatusStart);
patch('client', client.slice(rosterStatusStart, rosterStatusEnd), `/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
  style: bodyStyle$1, role: "status",
  children: roster === undefined ? t(rosterLoadError ? 'accountModelsCacheUnavailable' : 'accountModelsNone') : t('accountModelsChecked', { time: new Date(roster.checkedAt).toLocaleString(), count: roster.ids.length }) + ' · ' + t('accountModelsCached')
}), rosterFeedback === 'idle' ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
  style: errorStyle$2, role: 'alert', children: t(rosterFeedback === 'reauth' ? 'accountModelsReauth' : 'accountModelsFailed')
}), rosterLoadError && roster !== undefined ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
  style: errorStyle$2, role: 'alert', children: t('accountModelsCacheUnavailable')
}) : null,
`);
patch('client', 'accountModelsCheck: "Check account models",', 'accountModelsCheck: "Fetch models",');
patch('client', 'accountModelsChecking: "Checking…",', 'accountModelsChecking: "Fetching…",');
patch('client', 'accountModelsCheck: "查询账号可用模型",', 'accountModelsCheck: "获取最新账号模型",');
patch('client', 'accountModelsChecking: "正在查询…",', 'accountModelsChecking: "正在获取…",');
patch('client', 'accountModelsUnavailable: "Selected — unavailable in the last fetched account roster",', 'accountModelsUnavailable: "Selected — unavailable in the last fetched account roster",\n\t\t\taccountModelsBundledContext: "Upstream limit omitted; using bundled metadata",\n\t\t\taccountModelsCached: "Saved account roster, not revalidated automatically",\n\t\t\taccountModelsCacheUnavailable: "The saved account roster could not be read; availability is unknown. Fetch models to retry.",');
patch('client', 'accountModelsUnavailable: "已选择 — 上次获取的账号列表中不可用",', 'accountModelsUnavailable: "已选择 — 上次获取的账号列表中不可用",\n\t\t\taccountModelsBundledContext: "上游未提供容量；使用内置资料",\n\t\t\taccountModelsCached: "已保存的账号列表，不会自动重新验证",\n\t\t\taccountModelsCacheUnavailable: "无法读取已保存的账号列表，当前可用性未知；请重新获取模型。",');
patch('host', 'const available = currentRoster === undefined ? undefined : new Set(', 'const available = currentRoster === undefined ? bundledIds : new Set(');
patch('host', '\t\tcatalog: resolveCatalog,', '\t\tcatalog: resolveCatalog,\n\t\tupdated: () => ctx.emit("llm/models-updated", OPENAI_CODEX_PROVIDER),');
// Make unreadable/corrupt cache distinguishable from an actually absent cache for UI feedback.
const parseDocStart = host.indexOf('function parseDocument$1(text)');
const parseDocEnd = host.indexOf('/** Reject roster input', parseDocStart);
const parseDoc = host.slice(parseDocStart, parseDocEnd);
patch('host', parseDoc, parseDoc.replaceAll('return emptyDocument();', 'return { ...emptyDocument(), unavailable: true };'));
patch('host', 'if (!info.isFile() || info.size > OPENAI_CODEX_MODEL_ROSTER_DOCUMENT_LIMIT) return emptyDocument();', 'if (!info.isFile() || info.size > OPENAI_CODEX_MODEL_ROSTER_DOCUMENT_LIMIT) return { ...emptyDocument(), unavailable: true };');
patch('host', '\t\t} catch {\n\t\t\treturn emptyDocument();\n\t\t}\n\t}\n\tserialize(document)', '\t\t} catch (error) {\n\t\t\treturn isENOENT(error) ? emptyDocument() : { ...emptyDocument(), unavailable: true };\n\t\t}\n\t}\n\tserialize(document)');
patch('host', '\t/** Persist one successful roster without touching other accounts\' entries. */', '\tasync readWithStatus(accountKey) {\n\t\tconst document = await this.readCurrent();\n\t\treturn { unavailable: document.unavailable === true, roster: structuredClone(document.accounts[accountKey]) };\n\t}\n\t/** Persist one successful roster without touching other accounts\' entries. */');
patch('client', 'Check account models to fetch the current catalog; select new models and Save to enable them.', 'Use Fetch models to get the current catalog; select new models and Save changes to enable them.');
patch('client', 'accountModelsFailed: "The account model check failed. Nothing was changed; the previous list still applies.",', 'accountModelsFailed: "The account catalog could not be fetched or reloaded. Your model selections were not changed. Shown data may be cached; retry.",');
patch('client', 'accountModelsFailed: "查询账号可用模型失败，未改动任何设置，仍按上次的列表生效。",', 'accountModelsFailed: "无法获取或重新加载账号模型目录。已选模型未改变；当前显示的资料可能来自缓存，请重试。",');
patch('client', '\t\t\t\tsetRoster(undefined);\n\t\t\t\tsetModelCatalog(undefined);', '\t\t\t\tsetRoster(undefined);\n\t\t\t\tsetRosterLoadError(false);\n\t\t\t\tsetModelCatalogError(false);\n\t\t\t\tsetModelCatalog(undefined);');
patch('host', 'Object.entries(overrides).filter(([id]) => models.some(model => model.id === id && !model.metadataFallback))', 'Object.entries(overrides).filter(([id, budget]) => models.some(model => model.id === id && (model.contextMetadataSource !== "conservative" || budget === null || budget <= model.contextWindow)))');
// roy.14: preserve the released roy.13 spelling across rebuilds. The earlier
// package updated only the generated files, not these reconstruction rules.
host = host.replaceAll('DSH-Codex connect', 'DSH-Codex Connect');
client = client.replaceAll('DSH-Codex connect', 'DSH-Codex Connect');
patch('host', 'import { QUOTA_EXCEEDED_CODE, ReasoningEffortId,', 'import { LlmError, QUOTA_EXCEEDED_CODE, ReasoningEffortId,');
patch('host', 'import { latestCodexClientVersion,', 'import { ownRoster, rosterOwner, describeAccountEfforts, guardCodexPayload, isResponseEffort, supportsEffort, effortError, latestCodexClientVersion,');
patch('host', 'if (accountKey !== await resolveOpenAICodexActiveAccountKey(credentials)) return;\n\t\t\treturn roster;', 'if (accountKey !== await resolveOpenAICodexActiveAccountKey(credentials)) return;\n\t\t\treturn ownRoster(roster, accountKey);');
patch('host', `\tlet currentRoster;
\tconst syncModels = async () => {
\t\tcurrentRoster = await activeRoster?.();`, `\tlet lastProfiles, lastOwner, adapter;
\tconst syncModels = async () => {
\t\tconst currentRoster = await activeRoster?.();`);
patch('host', `if (key !== activeModelsKey) { activeModels = models; activeModelsKey = key; }`, `if (key !== activeModelsKey) { activeModels = models; activeModelsKey = key; }
		// Capture BEFORE the first asynchronous model operation. Generic resolveModel
		// itself may defer snapshot acquisition to a later microtask.
		const profiles = currentProfiles();
		const owner = rosterOwner(currentRoster);
		if (lastProfiles !== profiles || lastOwner !== owner) {
			adapter = new PiAiAdapter({ ...adapterOptions, profiles: () => profiles, resolveApiKey: () => accessFor(owner) });
			lastProfiles = profiles;
			lastOwner = owner;
		}
		return { adapter, currentRoster, models: activeModels };`);
const bridgeStart = host.indexOf('\t\tasync resolveModel(providerId, model, signal) {');
const bridgeEnd = host.indexOf('\t\t\tconst configured = visibleModelIds?.();', bridgeStart);
if (bridgeStart < 0 || bridgeEnd < 0) throw Error('Missing original Codex model bridge');
patch('host', host.slice(bridgeStart, bridgeEnd), `		async resolveModel(providerId, model, signal) {
			const snapshot = await syncModels();
			const info = await snapshot.adapter.resolveModel(providerId, model, signal);
			return describeAccountEfforts(info, snapshot.models.find(m => m.id === model));
		}
		async prepareCall(providerId, model, signal) {
			const snapshot = await syncModels();
			const prepared = await snapshot.adapter.prepareCall(providerId, model, signal);
			const descriptor = snapshot.models.find(m => m.id === model);
			return {
				...prepared,
				model: describeAccountEfforts(prepared.model, descriptor),
				stream: options => this.streamPrepared(next => dispatchEffort(snapshot, providerId, model, prepared.stream, next), options)
			};
		}
		async *stream(options) {
			const snapshot = await syncModels();
			yield* this.streamPrepared(next => dispatchEffort(snapshot, options.provider, options.model, request => snapshot.adapter.stream(request), next), options);
		}
		async listModels(providerId) {
			const { adapter, currentRoster } = await syncModels();
			const catalog = (await adapter.listModels(providerId)).filter((model) => model.id !== OPENAI_CODEX_RESERVE_MODEL);
`);
patch('host', '\treturn new OpenAICodexAdapter({\n\t\tprofiles: currentProfiles,', `	async function* dispatchEffort(snapshot, providerId, id, standardStream, options) {
		if (options.model !== id || options.provider !== providerId || providerId !== OPENAI_CODEX_PROVIDER) throw effortError(LlmError);
		const effort = options.reasoningEffort;
		if (effort !== undefined) {
			const reserve = id === OPENAI_CODEX_RESERVE_MODEL;
			const sourceId = reserve ? OPENAI_CODEX_RESERVE_NORMAL_MODEL : id;
			const supports = models => supportsEffort(models.find(m => m.id === sourceId), effort);
			if (!supports(snapshot.models)) throw effortError(LlmError);
			// A prepared call may outlive a change of owner, selection, or cached capabilities.
			options.signal?.throwIfAborted();
			const roster = await activeRoster?.();
			const selected = new Set(visibleModelIds?.() ?? bundledIds);
			const entry = roster?.models?.find(m => m.id === sourceId);
			if (rosterOwner(roster) !== rosterOwner(snapshot.currentRoster)
				|| !supports(liveProviderModels(staticProvider.getModels(), roster))
				|| !reserve && (!selected.has(id) || (await hiddenModelIds?.())?.has(id)
					|| (roster ? !roster.ids.includes(id) || entry && !rosterModelAvailable(entry, roster.clientVersion) : !bundledIds.has(id)))) throw effortError(LlmError);
		}
		yield* standardStream(options);
	}
	const accessFor = async key => {
		const operation = async () => {
			const auth = await readOpenAICodexRequestAuth(credentials);
			if (key !== undefined && accountKey$1(auth.accountId) !== key) throw effortError(LlmError);
			return auth.access;
		};
		return proxyManager?.run(resolveProxyUrl?.(), operation) ?? operation();
	};
	const adapterOptions = {
		profiles: currentProfiles,`);
patch('host', `\t\tresolveApiKey: async () => {
\t\t\tconst operation = async () => (await readOpenAICodexRequestAuth(credentials)).access;
\t\t\treturn proxyManager?.run(resolveProxyUrl?.(), operation) ?? operation();
\t\t},`, `\t\tresolveApiKey: () => accessFor(),`);
patch('host', '\t\tresolveAttachments\n\t});\n}\n//#endregion\n//#region src/settings-contract.ts', '\t\tresolveAttachments\n\t};\n\treturn new OpenAICodexAdapter(adapterOptions);\n}\n//#endregion\n//#region src/settings-contract.ts');
// Reuse the request-local scope through DSH's lazy stream. pi-ai normally
// discards Off and clamps unknown inputs; validate BEFORE any transport.
patch('host', 'useNativeCompaction: enabled && instructionVerified,', 'useNativeCompaction: enabled && instructionVerified,\n\t\t\treasoningEffort: options.reasoningEffort,');
patch('host', 'withCodexDiagnosticFetch(options, backendRequests));', `guardCodexPayload(model, withCodexDiagnosticFetch(options, backendRequests), nativeCompactionScope.getStore()?.reasoningEffort, () => effortError(LlmError)));`);
patch('host', 'source = options?.signal?.aborted === true ? failedStream(model, error, options.signal) : standardStream(provider, model, context, options, scope);', `if (error?.code === 'UNSUPPORTED_REASONING_EFFORT') throw error;
			source = options?.signal?.aborted === true ? failedStream(model, error, options.signal) : standardStream(provider, model, context, options, scope);`);
// Connect owns a separate account store. Its sign-in/account transitions do
// not inherently produce a DSH credentials event, unlike registry providers.
patch('host', 'this.quotaState = options.quotaState;', 'this.quotaState = options.quotaState;\n\t\tthis.onAccountChange = options.onAccountChange;');
patch('host', 'const auth = new OpenAICodexWebAuth(store, {', 'const auth = new OpenAICodexWebAuth(store, {\n\t\tonAccountChange: () => ctx.emit("llm/models-updated", OPENAI_CODEX_PROVIDER),');
if (host.split('this.quotaState?.invalidate();').length !== 4) throw Error('Unexpected login/account transitions');
host = host.replace(/^(\s*)this\.quotaState\?\.invalidate\(\);/gm, '$&\n$1if (!this.disposed) this.onAccountChange?.();');
// Effort selection belongs to DSH's model menu, not a second per-model default.
patch('client', 'const OPENAI_CODEX_MODEL_CATALOG_PATH =', `const CONNECT_RESPONSE_EFFORTS = ${JSON.stringify(RESPONSE_EFFORTS)};
		const OPENAI_CODEX_MODEL_CATALOG_PATH =`);
patch('client', 'source: record.source, upstream: record.upstream,', `source: record.source, upstream: record.upstream,
					reasoningEfforts: accountAvailable === true && Array.isArray(record.reasoningEfforts)
						? record.reasoningEfforts.filter(item => item && CONNECT_RESPONSE_EFFORTS.includes(item.id))
							.map(({ id }) => ({ id, name: id.charAt(0).toUpperCase() + id.slice(1) }))
						: [],`);
patch('client', '}), expandedModels[model.id] === true ? /* @__PURE__ */', `}), model.reasoningEfforts.length ? (0, react_jsx_runtime.jsx)('p', {
													style: { ...bodyStyle$1, margin: '6px 0 0', overflowWrap: 'anywhere' },
													children: t('accountModelsEfforts', { levels: model.reasoningEfforts.map(item => item.name).join(' · ') })
												}) : null, expandedModels[model.id] === true ? /* @__PURE__ */`);
patch('client', 'accountModelsCheck: "Fetch models",', 'accountModelsCheck: "Fetch models",\n\t\t\taccountModelsEfforts: "Reasoning levels: {levels}",');
patch('client', 'accountModelsCheck: "获取最新账号模型",', 'accountModelsCheck: "获取最新账号模型",\n\t\t\taccountModelsEfforts: "推理强度：{levels}",');
// roy.17: both billing modes share one public provider and one Models tab.
import { addUnifiedConnection } from './unified-build.mjs';
import { fixSettings } from './settings-compat.mjs';
addUnifiedConnection({patch,host,client});
({host,client} = fixSettings({host,client}));

// ---- DSH 0.4.0-rc.1 migrations ----

// Reject stale saved selections before Reserve checks can drop an unsupported
// effort while substituting a route. The ordinary request keeps its own controls.
patch('host', 'const usingReserve = config.model === OPENAI_CODEX_RESERVE_MODEL;', `if (config.reasoningEffort !== undefined) {
			if (!isResponseEffort(config.reasoningEffort)) throw effortError(LlmError);
			if (options.enabled()) await ctx.llm.resolveCallConfig(config, requestSignal);
		}
		const usingReserve = config.model === OPENAI_CODEX_RESERVE_MODEL;`);

// The plugin's own compatibility self-check names the verified rc.1 API target.
{
	const compatPattern = /const SUPPORTED_DSH_PLUGIN_API_VERSION = "0\.1\.7-rc\.1";\nconst SUPPORTED_DSH_PLUGIN_API_VERSIONS = \[[\s\S]*?\n\];/;
	if (!compatPattern.test(host)) throw new Error('Missing Connect compatibility contract');
	host = host.replace(compatPattern, 'const SUPPORTED_DSH_PLUGIN_API_VERSION = "0.4.0-rc.1";\nconst SUPPORTED_DSH_PLUGIN_API_VERSIONS = [\n\tSUPPORTED_DSH_PLUGIN_API_VERSION\n];');
}

// DSH 0.3.0-rc.4 replaced agent/request-error with agent/request-finish. Run
// Reserve recovery only for failed attempts of this provider and read the
// provider/model from the logged call config the finish payload carries.
{
	const requestErrorMarker = 'ctx.on("agent/request-error", async ({ agent, turn, provider, failure, signal }, next) => {';
	const requestErrorStart = host.indexOf(requestErrorMarker);
	if (requestErrorStart < 0 || host.indexOf(requestErrorMarker, requestErrorStart + 1) >= 0) throw new Error('Expected one Reserve request-error listener');
	const requestErrorLineStart = host.lastIndexOf('\n', requestErrorStart) + 1;
	const requestErrorEndMarker = '}, { prepend: true });';
	const requestErrorEnd = host.indexOf(requestErrorEndMarker, requestErrorStart);
	if (requestErrorEnd < 0) throw new Error('Missing Reserve request-error listener end');
	const requestErrorLineEnd = host.indexOf('\n', requestErrorEnd);
	const requestFinishBlock = `\tctx.on("agent/request-finish", async ({ agent, turn, config, reason, signal }, next) => {
		if (reason.kind !== "error" && reason.kind !== "aborted") return next();
		if (config.provider !== "openai-codex" || isApiModel(config.model) || !options.enabled() || reason.failure.code !== QUOTA_EXCEEDED_CODE) return next();
		const sessionId = String(agent.session.id);
		options.permits.revoke(sessionId);
		const previous = config;
		const account = requestAccounts.get(sessionId);
		options.quota.invalidate();
		if (previous === void 0 || isApiModel(previous.model) || await options.apiMode() || account === void 0 || recoveryAttempts.get(sessionId) === turn) return next();
		recoveryAttempts.set(sessionId, turn);
		const requestSignal = AbortSignal.any([signal, lifetime.signal]);
		const result = await options.quota.read(void 0, requestSignal, previous.model).catch(() => void 0);
		requestSignal.throwIfAborted();
		if (result?.identity?.key !== account) return next();
		result.authoritySignal.throwIfAborted();
		const decision = result.decision;
		const entering = previous.model !== "gpt-reserve" && decision.kind === "reserve" && decision.normalModel === "gpt-5.6-luna" && (decision.blockedModel === void 0 || decision.blockedModel === previous.model);
		const recovering = previous.model === "gpt-reserve" && decision.kind === "ordinary";
		return entering || recovering ? { kind: "retry" } : next();
	}, { prepend: true });`;
	host = host.slice(0, requestErrorLineStart) + requestFinishBlock + host.slice(requestErrorLineEnd);
}

// rc.1 WebServer owns admission. Keep trusted-origin checks and never
// re-authenticate a request or read an undeclared Connection sub-service.
{
	const helperInsert = [
		'function harnessHttpRejection(peer) {',
		'\tif (!(peer?.signal instanceof AbortSignal) || peer.signal.aborted) return { status: 401, error: "DSH_BROWSER_AUTH_REQUIRED" };',
		'\tif (peer.principal?.kind !== "owner" || peer.interactions !== "answer") return { status: 403, error: "forbidden" };',
		'}',
		''
	].join('\n');
	const helperAnchor = host.indexOf('function json$3(res, status, value) {');
	if (helperAnchor < 0) throw new Error('Missing Connect auth route helpers');
	host = host.slice(0, helperAnchor) + helperInsert + host.slice(helperAnchor);

	// Plugin-owned OAuth / Fast Mode routes.
	const authStart = host.indexOf('function registerOpenAICodexAuthRoutes(');
	const authEnd = host.indexOf('//#endregion', authStart);
	if (authStart < 0 || authEnd < 0) throw new Error('Missing Connect OAuth route region');
	let authRegion = host.slice(authStart, authEnd);
	authRegion = authRegion.replace(/(\t*)const authorize = async \(req, res\) => \{\n(\t*)const decision = await trustedRequestDecision\(req, trustedOrigins\);\n\t*if \(decision\.trusted\) return true;/, (match, outer, inner) => `${outer}const authorize = async (req, res, peer) => {\n${inner}const rejection = harnessHttpRejection(peer);\n${inner}if (rejection !== void 0) {\n${inner}\tjson$3(res, rejection.status, { error: rejection.error });\n${inner}\treturn false;\n${inner}}\n${inner}const decision = await trustedRequestDecision(req, trustedOrigins);\n${inner}if (decision.trusted) return true;`);
	const authHandlers = (authRegion.match(/handler: async \(req, res\) => \{/g) ?? []).length;
	const authAuthorizeCalls = (authRegion.match(/if \(!await authorize\(req, res\)\) return;/g) ?? []).length;
	if (authHandlers !== 7 || authAuthorizeCalls !== 7 || !authRegion.includes('async (req, res, peer) => {')) throw new Error('Unexpected Connect OAuth route handlers');
	authRegion = authRegion.replaceAll('handler: async (req, res) => {', 'handler: async (req, res, peer) => {');
	authRegion = authRegion.replaceAll('if (!await authorize(req, res)) return;', 'if (!await authorize(req, res, peer)) return;');
	host = host.slice(0, authStart) + authRegion + host.slice(authEnd);

	// Bounded proxy detection / draft probe routes.
	const proxyStart = host.indexOf('function registerOpenAICodexProxyRoutes(');
	const proxyEnd = host.indexOf('//#endregion', proxyStart);
	if (proxyStart < 0 || proxyEnd < 0) throw new Error('Missing Connect proxy route region');
	let proxyRegion = host.slice(proxyStart, proxyEnd);
	proxyRegion = proxyRegion.replace(/(\t*)const authorize = async \(req, res\) => \{\n(\t*)const decision = await trustedRequestDecision\(req, trustedOrigins\);\n\t*if \(decision\.trusted\) return true;/, (match, outer, inner) => `${outer}const authorize = async (req, res, peer) => {\n${inner}const rejection = harnessHttpRejection(peer);\n${inner}if (rejection !== void 0) {\n${inner}\tjson$2(res, rejection.status, { error: rejection.error });\n${inner}\treturn false;\n${inner}}\n${inner}const decision = await trustedRequestDecision(req, trustedOrigins);\n${inner}if (decision.trusted) return true;`);
	const proxyHandlers = (proxyRegion.match(/handler: async \(req, res\) => \{/g) ?? []).length;
	const proxyAuthorizeCalls = (proxyRegion.match(/if \(!await authorize\(req, res\)\) return;/g) ?? []).length;
	if (proxyHandlers !== 2 || proxyAuthorizeCalls !== 2) throw new Error('Unexpected Connect proxy route handlers');
	proxyRegion = proxyRegion.replaceAll('handler: async (req, res) => {', 'handler: async (req, res, peer) => {');
	proxyRegion = proxyRegion.replaceAll('if (!await authorize(req, res)) return;', 'if (!await authorize(req, res, peer)) return;');
	host = host.slice(0, proxyStart) + proxyRegion + host.slice(proxyEnd);

	// The public route must never resolve an account roster or custom selection.
	patch('host', '* @param accountModels - optional stored-roster source; its omission reproduces\n* exactly the payload this route served before account checks existed.', '* @param accountModels - choose the private account catalog instead of public bundled metadata.');
	const catalogStart = host.indexOf('function registerOpenAICodexModelCatalogRoute(');
	const catalogEnd = host.indexOf('//#endregion', catalogStart);
	if (catalogStart < 0 || catalogEnd < 0) throw new Error('Missing model catalog route');
	patch('host', host.slice(catalogStart, catalogEnd), `function registerOpenAICodexModelCatalogRoute(ctx, resolveCatalog, trustedOrigins, accountModels = false) {
	ctx.effect(() => ctx.webServer.register({
		kind: 'exact', path: accountModels ? OPENAI_CODEX_ACCOUNT_MODELS_PATH + '/catalog' : OPENAI_CODEX_MODEL_CATALOG_PATH,
		auth: accountModels ? 'required' : 'anonymous',
		handler: async (req, res, peer) => {
			if (req.method !== 'GET') return json$1(res, 405, { error: 'method not allowed' });
			const rejection = accountModels ? harnessHttpRejection(peer) : undefined;
			if (rejection) return json$1(res, rejection.status, { error: rejection.error });
			const decision = await trustedRequestDecision(req, trustedOrigins);
			if (!decision.trusted) return json$1(res, 403, { error: decision.error });
			return json$1(res, 200, await resolveCatalog());
		}
	}), 'dsh-codex-connect-roy: model catalog route');
}
`);

	// Per-account model roster read / fetch / clear routes.
	const rosterStart = host.indexOf('function registerOpenAICodexAccountModelRoutes(');
	const rosterEnd = host.indexOf('//#endregion', rosterStart);
	if (rosterStart < 0 || rosterEnd < 0) throw new Error('Missing Connect account roster route region');
	let rosterRegion = host.slice(rosterStart, rosterEnd);
	let rosterGuards = 0;
	rosterRegion = rosterRegion.replace(/^([ \t]*)const decision = await trustedRequestDecision\(req, trustedOrigins\);\n[ \t]*if \(!decision\.trusted\) return json\$1\(res, 403, \{ error: decision\.error \}\);/gm, (match, indent) => {
		rosterGuards += 1;
		return `${indent}const rejection = harnessHttpRejection(peer);\n${indent}if (rejection !== void 0) return json$1(res, rejection.status, { error: rejection.error });\n${indent}const decision = await trustedRequestDecision(req, trustedOrigins);\n${indent}if (!decision.trusted) return json$1(res, 403, { error: decision.error });`;
	});
	const rosterHandlers = (rosterRegion.match(/handler: async \(req, res\) => \{/g) ?? []).length;
	if (rosterHandlers !== 1 || rosterGuards !== 1) throw new Error('Unexpected Connect account roster route handlers');
	rosterRegion = rosterRegion.replaceAll('handler: async (req, res) => {', 'handler: async (req, res, peer) => {');
	host = host.slice(0, rosterStart) + rosterRegion + host.slice(rosterEnd);

	// Original image download route.
	const imageStart = host.indexOf('function registerOpenAICodexOriginalImageRoute(');
	const imageEnd = host.indexOf('//#endregion', imageStart);
	if (imageStart < 0 || imageEnd < 0) throw new Error('Missing Connect original image route region');
	let imageRegion = host.slice(imageStart, imageEnd);
	const imageHandlers = (imageRegion.match(/handler: async \(req, res\) => \{/g) ?? []).length;
	let imageGuards = 0;
	imageRegion = imageRegion.replace(/^([ \t]*)const decision = await trustedRequestDecision\(req, trustedOrigins\);\n/m, (match, indent) => {
		imageGuards += 1;
		return `${indent}const rejection = harnessHttpRejection(peer);\n${indent}if (rejection !== void 0) return json(res, rejection.status, { error: rejection.error });\n${indent}const decision = await trustedRequestDecision(req, trustedOrigins);\n`;
	});
	if (imageHandlers !== 1 || imageGuards !== 1) throw new Error('Unexpected Connect original image route handler');
	imageRegion = imageRegion.replace('handler: async (req, res) => {', 'handler: async (req, res, peer) => {');
	host = host.slice(0, imageStart) + imageRegion + host.slice(imageEnd);
}

// DSH 0.2.2-rc.2 moved the search route from the mutable web.searchProviderId
// field to the Host-owned volatile web.config.searchProvider reference. Select
// the route through a request-visible config facade so a later committed user
// choice is never overwritten, while older hosts keep the legacy field path.
{
	region('host', 'src/search-route-override.ts', `const SEARCH_PROVIDER_FIELD = "searchProviderId";
function readSearchProvider(web) {
	if (!Object.prototype.hasOwnProperty.call(web, SEARCH_PROVIDER_FIELD)) throw new Error("The installed DeepSeek Harness does not expose the supported search route field");
	const value = Reflect.get(web, SEARCH_PROVIDER_FIELD);
	if (value !== void 0 && typeof value !== "string") throw new Error("The installed DeepSeek Harness returned an invalid search route");
	return value;
}
function writeSearchProvider(web, provider) {
	if (!Reflect.set(web, SEARCH_PROVIDER_FIELD, provider) || readSearchProvider(web) !== provider) throw new Error("The installed DeepSeek Harness refused the search route change");
}
/** Current hosts read a readonly volatile route reference on each search. */
function selectVolatileSearchRoute(web, provider) {
	const slot = Object.getOwnPropertyDescriptor(web, "config");
	const config = Reflect.get(web, "config");
	if (slot?.writable !== true || !("value" in slot) || typeof config !== "object" || config === null) throw new Error("The installed DeepSeek Harness does not expose the supported search route field");
	const field = Object.getOwnPropertyDescriptor(config, "searchProvider");
	const reference = Reflect.get(config, "searchProvider");
	if (field === void 0 || !("value" in field) || !(field.configurable || field.writable)
		|| typeof reference !== "object" || reference === null || !("get" in reference) || typeof reference.get !== "function") throw new Error("The installed DeepSeek Harness does not expose the supported volatile search route");
	const get = reference.get;
	const read = () => {
		const value = get.call(reference);
		if (value !== void 0 && typeof value !== "string") throw new Error("The installed DeepSeek Harness returned an invalid search route");
		return value;
	};
	read();
	const owner = Object.getOwnPropertyDescriptor(web, "ctx")?.value;
	const ownerConfig = owner === void 0 ? void 0 : "effectiveConfig" in owner.fiber ? Reflect.get(owner.fiber, "effectiveConfig") : owner.fiber.config;
	if (owner === void 0 || typeof owner.on !== "function" || ownerConfig !== config) throw new Error("The installed DeepSeek Harness does not expose the supported search route owner");
	let selectedByPlugin = true;
	const stop = owner.on("loader/volatile-update", (paths) => {
		if (paths.some((path) => path.length === 0 || path[0] === "searchProvider")) selectedByPlugin = false;
	});
	const selected = Object.freeze({ get: () => selectedByPlugin ? provider : read() });
	const facade = new Proxy(config, { get(target, key, receiver) {
		const current = Reflect.get(target, key, receiver);
		return key === "searchProvider" && current === reference ? selected : current;
	} });
	if (!Reflect.set(web, "config", facade) || Reflect.get(web, "config") !== facade) {
		stop();
		throw new Error("The installed DeepSeek Harness refused the search route change");
	}
	let active = true;
	return () => {
		if (!active) return;
		active = false;
		stop();
		if (Reflect.get(web, "config") === facade && !Reflect.set(web, "config", config)) throw new Error("The installed DeepSeek Harness refused search route restoration");
	};
}
/**
* Select one provider in the supported DSH runtime and return an idempotent restore operation.
* The restore preserves a newer third-party route change instead of overwriting it.
* @param web - active DSH web runtime.
* @param provider - registered provider id selected while the capability is enabled.
* @returns disposer that restores the route observed before selection.
*/
function selectOpenAICodexSearchRoute(web, provider) {
	if (!Object.prototype.hasOwnProperty.call(web, SEARCH_PROVIDER_FIELD)) return selectVolatileSearchRoute(web, provider);
	const previous = readSearchProvider(web);
	writeSearchProvider(web, provider);
	let active = true;
	return () => {
		if (!active) return;
		active = false;
		if (readSearchProvider(web) === provider) writeSearchProvider(web, previous);
	};
}`);
}

// DSH 0.4 pi-ai adapter profiles allocate per-image request budgets from these
// normalized fields. Add the rc.1 defaults without dropping the legacy names.
{
	const profilePattern = /(maxRequestImageBytes: OPENAI_CODEX_MAX_REQUEST_IMAGE_BYTES,\n)(\s*)(requestImagePixelBudget: OPENAI_CODEX_REQUEST_IMAGE_PIXEL_BUDGET,\n)(\s*)(requestImageMaxBytes: OPENAI_CODEX_REQUEST_IMAGE_MAX_BYTES,)/;
	if (!profilePattern.test(host)) throw new Error('Missing Connect adapter image profile');
	host = host.replace(profilePattern, (match, head, gap, pixel, gap2, legacy) => `${head}${gap}requestImageBudgetCount: 20,\n${gap}maxImageBytes: OPENAI_CODEX_REQUEST_IMAGE_MAX_BYTES,\n${gap}maxRequestImages: 50,\n${gap}imageOffloadCountQuantum: 10,\n${gap}${pixel}${gap2}${legacy}`);
}

// The Plugins page is the sole Connect editor. The shared namespace gate stays
// in place; both the bundle page and the llm-openai-codex row page render the
// existing embedded OpenAICodexPluginCard. No settings.section is registered.
{
	const settingsStartMarker = 'ctx.effect(() => ctx.configForms.whileServed([OPENAI_CODEX_SETTINGS_NAMESPACE], () => {';
	const settingsStart = client.indexOf(settingsStartMarker);
	if (settingsStart < 0 || client.indexOf(settingsStartMarker, settingsStart + 1) >= 0) throw new Error('Expected one settings page registration');
	const settingsLineStart = client.lastIndexOf('\n', settingsStart) + 1;
	const settingsEndMarker = '}), "dsh-codex-connect-roy: settings page while served");';
	const settingsEnd = client.indexOf(settingsEndMarker, settingsStart);
	if (settingsEnd < 0) throw new Error('Missing settings page registration end');
	const settingsLineEnd = client.indexOf('\n', settingsEnd);
	const settingsReplacement = [
		'\t\t\t/** Plugins page configuration for the bundle and its llm-openai-codex row. */',
		'\t\t\tfunction ConnectSettingsPage({ view = "page", t, configScope, account }) {',
		'\t\t\t\tif (view === "summary") return t("settingsSummary");',
		'\t\t\t\treturn react.createElement(OpenAICodexPluginCard, { t, configScope, account, embedded: true });',
		'\t\t\t}',
		'\t\t\tctx.effect(() => ctx.configForms.whileServed([OPENAI_CODEX_SETTINGS_NAMESPACE], () => {',
		'\t\t\t\tconst injectConnectSettings = () => ({ t, configScope, account });',
		'\t\t\t\tconst disposeBundle = ctx.slots.inject("plugins.bundle.config", () => ctx.slots.register({',
		'\t\t\t\t\tname: "plugins.bundle.config",',
		'\t\t\t\t\tkey: "dsh-codex-connect",',
		'\t\t\t\t\tlocale: namespace,',
		'\t\t\t\t\tinject: injectConnectSettings',
		'\t\t\t\t}, ConnectSettingsPage));',
		'\t\t\t\tconst disposeRow = ctx.slots.inject("plugins.row.config", () => ctx.slots.register({',
		'\t\t\t\t\tname: "plugins.row.config",',
		'\t\t\t\t\tkey: "dsh-codex-connect#llm-openai-codex",',
		'\t\t\t\t\tlocale: namespace,',
		'\t\t\t\t\tinject: injectConnectSettings',
		'\t\t\t\t}, ConnectSettingsPage));',
		'\t\t\t\treturn () => {',
		'\t\t\t\t\tdisposeBundle();',
		'\t\t\t\t\tdisposeRow();',
		'\t\t\t\t};',
		'\t\t\t}), "dsh-codex-connect: settings pages while served");'
	].join('\n');
	client = client.slice(0, settingsLineStart) + settingsReplacement + client.slice(settingsLineEnd);
}

// The summary view is used only as a fallback where the Plugins page has no
// package description. Add the short bilingual copy next to the existing card.
patch('client', '\t\t\tsettingsSaveFailed: "The settings could not be saved. Your unsaved changes are still available; retry or discard them."\n\t\t};', '\t\t\tsettingsSaveFailed: "The settings could not be saved. Your unsaved changes are still available; retry or discard them.",\n\t\t\tsettingsSummary: "Manage the ChatGPT account, OpenAI API key, models, network and optional capabilities for DSH-Codex Connect."\n\t\t};');
patch('client', '\t\t\tsettingsSaveFailed: "无法保存设置。未保存的修改仍然保留，可以重试或放弃。"\n\t\t};', '\t\t\tsettingsSaveFailed: "无法保存设置。未保存的修改仍然保留，可以重试或放弃。",\n\t\t\tsettingsSummary: "管理 DSH-Codex Connect 的 ChatGPT 账户、OpenAI API 密钥、模型、网络和可选功能。"\n\t\t};');

// 0.3.0 package rename. The generated bundles carry only identity labels
// (loader id, client name, CLI/doctor identity, user agent, log and effect
// labels). The persisted credential/mode record prefixes are intentionally
// defined in lib/openai-api.js and lib/connect-mode.js, not here. Guard that
// before changing every old package name, then keep those modules untouched.
const persistentIdentity = /roy-openai-api|connection-mode/;
if (persistentIdentity.test(host) || persistentIdentity.test(client)) throw new Error('Persistent credential/mode keys must not be renamed in generated bundle code');
host = host.replaceAll('dsh-codex-connect-roy', 'dsh-codex-connect');
client = client.replaceAll('dsh-codex-connect-roy', 'dsh-codex-connect');

// Inline the shared updater helper into the client factory (minus its module
// export line) and install it at the top of apply(). The legacy repository
// name stays in the accepted repo list so existing pinned installs can update.
{
	const factoryHead = 'let react_jsx_runtime = require("react/jsx-runtime");\n';
	const factoryIndex = client.indexOf(factoryHead);
	if (factoryIndex < 0 || client.indexOf(factoryHead, factoryIndex + 1) >= 0) throw new Error('Missing client factory head');
	client = client.slice(0, factoryIndex + factoryHead.length)
		+ '\t\t//#region github-updater.js (inlined shared helper; source of truth: github-updater.js)\n'
		+ updaterFactory
		+ '\t\t//#endregion\n'
		+ client.slice(factoryIndex + factoryHead.length);
	const applyHead = '\t\tfunction apply(ctx) {\n\t\t\tconst namespace = "settings.openai-codex";';
	const applyIndex = client.indexOf(applyHead);
	if (applyIndex < 0 || client.indexOf(applyHead, applyIndex + 1) >= 0) throw new Error('Missing client apply head');
	const updaterCall = [
		'\t\tfunction apply(ctx) {',
		'\t\t\ttry {',
		"\t\t\t\tcreateGithubUpdaterToolkit(react).installGithubUpdater(ctx, react, { packageName: 'dsh-codex-connect', repo: 'dsh-codex-connect', repos: ['dsh-codex-connect-roy'] });",
		'\t\t\t} catch (error) {',
		'\t\t\t\tctx.logger?.warn?.("dsh-codex-connect: update controls unavailable", error);',
		'\t\t\t}',
		'\t\t\tconst namespace = "settings.openai-codex";'
	].join('\n');
	client = client.slice(0, applyIndex) + updaterCall + client.slice(applyIndex + applyHead.length);
}

await writeFile(resolve(root, 'lib/index.js'), host);
await writeFile(resolve(root, 'lib/client.js'), client);
// lib/bin.js is a packaged companion built outside this reconstruction. Keep
// its reported version pinned to package.json and its visible CLI identity in
// step with the renamed package so releases stay deterministic.
const binPath = resolve(root, 'lib/bin.js');
let bin = await readFile(binPath, 'utf8');
if (persistentIdentity.test(bin)) throw new Error('Persistent credential/mode keys must not appear in lib/bin.js');
bin = bin.replaceAll('dsh-codex-connect-roy', 'dsh-codex-connect');
bin = bin.replaceAll('DSH-Codex connect', 'DSH-Codex Connect');
if (!/const SUPPORTED_DSH_PLUGIN_API_VERSIONS = \[[\s\S]*?\];/.test(bin)) throw new Error('Missing compatibility versions in lib/bin.js');
bin = bin.replace(/const SUPPORTED_DSH_PLUGIN_API_VERSIONS = \[[\s\S]*?\];/, 'const SUPPORTED_DSH_PLUGIN_API_VERSIONS = ["0.4.0-rc.1"];');
bin = bin.replace('Use DSH plugin API 0.1.7-rc.1 or 0.1.7-rc.2 with pi-ai 0.85.1', 'Use DSH plugin API 0.4.0-rc.1 with pi-ai 0.85.1');
const versionLine = /const CODEX_CONNECT_VERSION = "[^"]+";/;
if (!versionLine.test(bin)) throw new Error('Missing packaged version constant in lib/bin.js');
await writeFile(binPath, bin.replace(versionLine, `const CODEX_CONNECT_VERSION = ${JSON.stringify(manifest.version)};`));
// DSH 0.4 declares LLM map entries on the browser-safe /types entry.
const declarationPath = resolve(root, 'lib/index.d.ts');
const declaration = await readFile(declarationPath, 'utf8');
const legacyModule = "declare module '@deepseek-ai/dsh-llm' {";
const typesModule = "declare module '@deepseek-ai/dsh-llm/types' {";
if (!declaration.includes(typesModule)) {
	if (declaration.split(legacyModule).length !== 2) throw new Error('Expected exactly one legacy LLM module augmentation');
	await writeFile(declarationPath, declaration.replace(legacyModule, typesModule));
}
console.log('Rebuilt targeted live-model integrations from roy.10 baselines.');
