/** Editable, dependency-free live model discovery for the roy.10 packaged baseline.
 * Protocol: openai/codex codex-rs/codex-api/src/endpoint/models.rs appends
 * client_version; protocol/src/openai_models.rs defines the descriptor fields.
 * No model-name allowlist, profile mutation, CLI execution, or credential reads.
 */
import { RESPONSE_EFFORTS, accountEfforts, projectRosterEfforts, safeThinkingMap, wireEffort } from './account-efforts.js';
export { ownRoster, rosterOwner, describeAccountEfforts, guardCodexPayload, isResponseEffort, supportsEffort, effortError } from './account-efforts.js';
export const CODEX_LATEST_RELEASE_URL = 'https://registry.npmjs.org/@openai%2fcodex/latest';
export const CODEX_MODELS_URL = 'https://chatgpt.com/backend-api/codex/models';
export const MAX_DISCOVERED_MODELS = 4096;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const positive = value => Number.isSafeInteger(value) && value > 0;
const text = (value, limit = 256) => typeof value === 'string' && value.length > 0 && value.length <= limit && !/[\u0000-\u001f\u007f]/u.test(value);
export const validModelId = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u.test(value) && value !== 'gpt-reserve';
export const validClientVersion = value => typeof value === 'string' && /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/u.test(value);

/** Every explicit refresh resolves the current official stable release anew.
 * This public request deliberately has no account headers and follows no redirects.
 * Failure is NOT silently downgraded to a stale installed/bundled version.
 */
export async function latestCodexClientVersion(request = fetch, callerSignal) {
  const deadline = AbortSignal.timeout(10000);
  const signal = callerSignal === undefined ? deadline : AbortSignal.any([callerSignal, deadline]);
  const response = await request(CODEX_LATEST_RELEASE_URL, {
    method: 'GET', redirect: 'error', cache: 'no-store', credentials: 'omit', signal,
    headers: { accept: 'application/json', 'cache-control': 'no-cache', 'user-agent': 'dsh-codex-connect-roy' },
  });
  try {
    if (!response.ok) throw new Error('LATEST_CODEX_VERSION_UNAVAILABLE');
    if (Number(response.headers.get('content-length')) > 65536) throw new Error('LATEST_CODEX_VERSION_UNAVAILABLE');
    const reader = response.body?.getReader();
    if (!reader) throw new Error('LATEST_CODEX_VERSION_UNAVAILABLE');
    let bytes = 0;
    const chunks = [];
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 65536) throw new Error('LATEST_CODEX_VERSION_UNAVAILABLE');
        chunks.push(value);
      }
    } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
    const all = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) { all.set(chunk, offset); offset += chunk.byteLength; }
    const body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(all));
    if (!record(body) || body.name !== '@openai/codex' || !validClientVersion(body.version)) throw new Error('LATEST_CODEX_VERSION_UNAVAILABLE');
    return body.version;
  } finally { await response.body?.cancel().catch(() => {}); }
}

/** Bounded projection: never persist executable model instructions or raw response bodies. */
export function normalizeModel(entry) {
  if (!record(entry)) return undefined;
  const id = entry.slug ?? entry.id ?? entry.model;
  if (!validModelId(id)) return undefined;
  const model = { id };
  const aliases = {
    name: entry.display_name ?? entry.name,
    description: entry.description,
    visibility: entry.visibility,
    availability: entry.availability,
    defaultReasoningLevel: entry.default_reasoning_level ?? entry.default_reasoning_effort,
  };
  for (const [key, value] of Object.entries(aliases)) if (text(value, key === 'description' ? 2048 : 256)) model[key] = value;
  for (const [key, value] of Object.entries({
    contextWindow: entry.context_window ?? entry.contextWindow,
    maxContextWindow: entry.max_context_window ?? entry.maxContextWindow,
    maxTokens: entry.max_output_tokens ?? entry.max_tokens ?? entry.maxTokens,
  })) if (positive(value)) model[key] = value;
  if (typeof entry.priority === 'number' && Number.isFinite(entry.priority)) model.priority = entry.priority;
  for (const key of ['available', 'disabled', 'show_in_picker', 'supported_in_api']) if (typeof entry[key] === 'boolean') model[key] = entry[key];
  if (Array.isArray(entry.minimal_client_version) && entry.minimal_client_version.length === 3 && entry.minimal_client_version.every(value => Number.isSafeInteger(value) && value >= 0)) model.minimumClientVersion = [...entry.minimal_client_version];
  const modalities = entry.input_modalities ?? entry.input;
  if (Array.isArray(modalities)) model.input = [...new Set(modalities.filter(value => text(value, 32)))].slice(0, 16);
  const efforts = entry.supported_reasoning_levels ?? entry.supported_reasoning_efforts;
  if (Array.isArray(efforts)) model.reasoningLevels = [...new Set(efforts.map(value => typeof value === 'string' ? value : record(value) ? value.effort ?? value.reasoningEffort : undefined).filter(value => text(value, 64)))].slice(0, 32);
  // Preserve caller-specific access restrictions and availability UX as inert JSON.
  for (const key of ['available_access_programs', 'availability_nux']) {
    if (record(entry[key]) && JSON.stringify(entry[key]).length <= 8192) model[key] = JSON.parse(JSON.stringify(entry[key]));
  }
  return projectRosterEfforts(model);
}

/** A malformed or nonempty all-invalid response is a failure, not a fresh empty roster.
 * A genuinely empty models array is authoritative. No valid future IDs are truncated.
 */
export function normalizeRoster(payload, checkedAt, clientVersion) {
  if (!record(payload) || !Array.isArray(payload.models) || payload.models.length > MAX_DISCOVERED_MODELS || !positive(checkedAt)) return undefined;
  const models = new Map();
  for (const entry of payload.models) {
    const model = normalizeModel(entry);
    if (!model) continue;
    // Merge duplicate metadata; restrictive flags remain restrictive.
    const previous = models.get(model.id);
    const merged = { ...previous, ...model };
    if (previous?.available === false || model.available === false) merged.available = false;
    if (previous?.disabled === true || model.disabled === true) merged.disabled = true;
    if (previous?.show_in_picker === false || model.show_in_picker === false) merged.show_in_picker = false;
    if ([previous?.visibility, model.visibility].some(value => ['hide', 'hidden', 'none'].includes(value?.toLowerCase()))) merged.visibility = 'hide';
    models.set(model.id, projectRosterEfforts(merged));
  }
  if (payload.models.length > 0 && models.size === 0) return undefined;
  const ranked = [...models.values()].sort((a, b) => (a.priority ?? Infinity) - (b.priority ?? Infinity) || a.id.localeCompare(b.id, 'en'));
  return { checkedAt, ids: ranked.map(model => model.id), models: ranked, ...(validClientVersion(clientVersion) ? { clientVersion } : {}) };
}

/** Validate both legacy ID-only caches and the normalized metadata extension. */
export function decodeStoredRoster(value) {
  if (!record(value) || !positive(value.checkedAt) || !Array.isArray(value.ids) || value.ids.length > MAX_DISCOVERED_MODELS || value.ids.some(id => !validModelId(id))) return undefined;
  const ids = [...new Set(value.ids)];
  if (value.models !== undefined && (!Array.isArray(value.models) || value.models.length !== ids.length)) return undefined;
  const models = value.models?.map(model => {
    if (!record(model)) return undefined;
    // Re-enter the same allowlist, including renamed normalized fields.
    const normalized = normalizeModel({ ...model, display_name: model.name, context_window: model.contextWindow,
      max_context_window: model.maxContextWindow, max_output_tokens: model.maxTokens,
      input_modalities: model.input, supported_reasoning_levels: model.reasoningLevels,
      default_reasoning_level: model.defaultReasoningLevel, minimal_client_version: model.minimumClientVersion });
    return normalized;
  });
  if (models && (models.some(model => !model) || models.some((model, index) => model.id !== ids[index]))) return undefined;
  return { checkedAt: value.checkedAt, ids, ...(models ? { models } : {}), ...(validClientVersion(value.clientVersion) ? { clientVersion: value.clientVersion } : {}) };
}

export function rosterModelAvailable(model, version) {
  if (!model) return false;
  if (model.available === false || model.disabled === true || model.show_in_picker === false) return false;
  if (['hide', 'hidden', 'none'].includes(model.visibility?.trim().toLowerCase())) return false;
  if (['unavailable', 'disabled', 'blocked', 'retired'].includes(model.availability?.trim().toLowerCase())) return false;
  if (model.minimumClientVersion && validClientVersion(version)) {
    const current = version.split('.').map(Number);
    for (let i = 0; i < 3; i++) {
      if (current[i] !== model.minimumClientVersion[i]) return current[i] > model.minimumClientVersion[i];
    }
  }
  // supported_in_api is API-key support, NOT a ChatGPT subscription access flag.
  return true;
}

/** Translate server descriptors, not family-name guesses, into provider models.
 * Missing limits use clearly marked conservative local budgets, never a made-up large capacity.
 */
export function liveProviderModels(baseline, roster, configured = []) {
  const result = new Map(baseline.map(model => [model.id, {
    ...model, ...(model.thinkingLevelMap ? { thinkingLevelMap: safeThinkingMap(model.thinkingLevelMap) } : {}),
  }]));
  const descriptors = roster?.models ?? roster?.ids.map(id => ({ id })) ?? [];
  for (const entry of descriptors) {
    const old = result.get(entry.id);
    const contextWindow = entry.contextWindow ?? entry.maxContextWindow ?? old?.contextWindow ?? 8192;
    const maxTokens = Math.min(entry.maxTokens ?? old?.maxTokens ?? 4096, contextWindow);
    const model = {
      ...old, id: entry.id, name: entry.name ?? old?.name ?? entry.id,
      api: 'openai-codex-responses', provider: 'openai-codex', baseUrl: 'https://chatgpt.com/backend-api',
      cost: old?.cost ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow, maxTokens,
      ...(entry.maxContextWindow !== undefined || old === undefined ? { maxContextWindow: Math.max(contextWindow, entry.maxContextWindow ?? contextWindow) } : {}),
      input: entry.input ? entry.input.filter(value => value === 'text' || value === 'image') : old?.input ?? ['text'],
      reasoning: old?.reasoning ?? false,
      metadataFallback: entry.contextWindow === undefined && entry.maxContextWindow === undefined,
      contextMetadataSource: entry.contextWindow !== undefined || entry.maxContextWindow !== undefined ? 'upstream' : old === undefined ? 'conservative' : 'bundled',
    };
    const available = rosterModelAvailable(entry, roster.clientVersion);
    if (entry.reasoningLevels !== undefined || !available) {
      const efforts = available ? accountEfforts(entry.reasoningLevels) ?? [] : [];
      const thinkingLevelMap = Object.fromEntries(RESPONSE_EFFORTS.map(id => [id, null]));
      for (const { id } of efforts) thinkingLevelMap[id] = wireEffort(id);
      model.thinkingLevelMap = thinkingLevelMap;
      model.reasoning = efforts.length > 0;
      model.codexEfforts = efforts;
    }
    result.set(entry.id, model);
  }
  for (const id of configured ?? []) if (validModelId(id) && !result.has(id)) result.set(id, {
    id, name: id, api: 'openai-codex-responses', provider: 'openai-codex', baseUrl: 'https://chatgpt.com/backend-api',
    reasoning: false, input: ['text'], cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 8192, maxTokens: 4096, metadataFallback: true, contextMetadataSource: 'conservative',
  });
  return [...result.values()];
}

export function liveModelCatalog(baseline, roster, configured) {
  const bundled = new Set(baseline.map(model => model.id));
  const descriptors = new Map((roster?.models ?? roster?.ids.map(id => ({ id })) ?? []).map(model => [model.id, model]));
  return liveProviderModels(baseline, roster, configured).map(model => ({
    id: model.id, name: model.name, contextWindow: model.contextWindow,
    maxContextWindow: Math.max(model.contextWindow, model.maxContextWindow ?? model.contextWindow), contextLimitSource: 'catalog-default',
    defaultSelected: bundled.has(model.id), metadataFallback: model.metadataFallback === true,
    contextMetadataSource: model.contextMetadataSource ?? 'bundled',
    source: descriptors.has(model.id) ? 'account-cache' : 'bundled',
    ...(roster ? { accountAvailable: descriptors.has(model.id) && rosterModelAvailable(descriptors.get(model.id), roster.clientVersion) } : {}),
    ...(!bundled.has(model.id) && !descriptors.has(model.id) ? { accountAvailable: false } : {}),
    ...(model.codexEfforts?.length ? { reasoningEfforts: structuredClone(model.codexEfforts) } : {}),
    ...(descriptors.has(model.id) ? { upstream: structuredClone(projectRosterEfforts(descriptors.get(model.id))) } : {}),
  }));
}

/** Shared Host operation for UI routes and the optional agent tool. No selected/default
 * model settings are written. Dependencies are injected so tests never touch real accounts.
 */
export function createModelRosterOperations(options) {
  const gate = new ModelRefreshGate();
  const changed = () => ({ status: 409, body: { error: 'ACCOUNT_CHANGED_OR_SUPERSEDED' } });
  const failure = error => ({ status: error?.code === 'REAUTH_REQUIRED' ? 401 : 502,
    body: { error: error?.code === 'REAUTH_REQUIRED' ? 'REAUTH_REQUIRED' : 'MODEL_ROSTER_UNAVAILABLE' } });
  const active = () => options.activeAccountKey().catch(() => undefined);
  return {
    async read(signal) {
      try {
        signal?.throwIfAborted();
        const key = await active();
        const cached = key === undefined ? undefined : options.store.readWithStatus ? await options.store.readWithStatus(key) : { roster: await options.store.read(key) };
        if (cached?.unavailable) throw new Error('MODEL_CACHE_UNAVAILABLE');
        const roster = cached?.roster;
        if (key !== await active()) return changed();
        return { status: 200, body: roster ? { ...roster, source: 'account-cache' } : { checkedAt: null, ids: [], source: 'bundled' } };
      } catch (error) { return failure(error); }
    },
    async check(signal) {
      const key = await active();
      if (key === undefined) return { status: 401, body: { error: 'REAUTH_REQUIRED' } };
      const token = gate.begin(key);
      try {
        signal?.throwIfAborted();
        const clientVersion = await options.latestVersion(signal);
        if (!validClientVersion(clientVersion)) throw new Error('LATEST_CODEX_VERSION_UNAVAILABLE');
        if (!gate.current(token) || key !== await active()) return changed();
        const auth = await options.auth(signal);
        if (options.authAccountKey(auth) !== key) return changed();
        const payload = await options.payload(auth, clientVersion, signal);
        const roster = normalizeRoster(payload, options.now?.() ?? Date.now(), clientVersion);
        if (!roster) throw new Error('MODEL_ROSTER_UNAVAILABLE');
        signal?.throwIfAborted();
        const committed = await gate.commit(token, async () => {
          if (key !== await active()) throw new Error('ACCOUNT_CHANGED');
          signal?.throwIfAborted();
          await options.store.write(key, roster);
        });
        if (!committed || key !== await active()) return changed();
        options.updated?.();
        await options.catalog?.();
        return { status: 200, body: { ...roster, source: 'live', missing: [] } };
      } catch (error) { return failure(error); }
    },
    async clear(signal) {
      const key = await active();
      if (key === undefined) return { status: 200, body: { cleared: true } };
      const token = gate.begin(key);
      try {
        const committed = await gate.commit(token, async () => { signal?.throwIfAborted(); await options.store.clear(key); });
        if (!committed || key !== await active()) return changed();
        options.updated?.();
        await options.catalog?.();
        return { status: 200, body: { cleared: true } };
      } catch (error) { return failure(error); }
    },
  };
}

/** Latest-started refresh/clear wins, including writes that await file locks. */
export class ModelRefreshGate {
  revisions = new Map();
  tails = new Map();
  begin(accountKey) {
    const revision = (this.revisions.get(accountKey) ?? 0) + 1;
    this.revisions.set(accountKey, revision);
    return { accountKey, revision };
  }
  current(token) { return this.revisions.get(token.accountKey) === token.revision; }
  async commit(token, operation) {
    const previous = this.tails.get(token.accountKey) ?? Promise.resolve();
    const task = previous.catch(() => {}).then(async () => {
      if (!this.current(token)) return false;
      await operation();
      return this.current(token);
    });
    this.tails.set(token.accountKey, task);
    try { return await task; }
    finally { if (this.tails.get(token.accountKey) === task) this.tails.delete(token.accountKey); }
  }
}
