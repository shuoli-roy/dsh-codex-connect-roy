// OpenAI Platform (API key) model metadata and /v1/models normalization.
// Pure data and helpers: no network, credentials, ambient environment or UI state.
//
// The pinned pi-ai SDK remains the source of truth for models it already knows
// (gpt-5.x, o-series, ...), except where current OpenAI model pages document a
// newer capacity: the SDK reports 272k for gpt-5.4, gpt-5.5 and the gpt-5.6
// family, while the API docs list 1,050,000 context / 128,000 output. The curated
// overlays below add the gpt-6.1/6.2/6.3 family the SDK does not ship yet, the
// gpt-5.6 alias, those documented capacities, and snapshot fallbacks.
// Platform never inherits capabilities from subscription account discovery.
import { RESPONSE_EFFORTS, safeThinkingMap, supportsEffort } from './account-efforts.js';
const lowToMax = Object.freeze({
  off: null, minimal: null, low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh', max: 'max',
});
const noneLowToMax = Object.freeze({
  off: 'none', minimal: null, low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh', max: 'max',
});
const gpt6 = (name, thinkingLevelMap) => Object.freeze({
  name, reasoning: true, input: Object.freeze(['text', 'image']),
  contextWindow: 1_050_000, maxTokens: 128_000, thinkingLevelMap,
});

// Documented API defaults used by the DSH picker. Without an explicit default,
// DSH offers "Provider default"; pi-ai then serializes models that support Off
// as reasoning effort "none", which is wrong for models whose API default is
// Medium. Legacy gpt-5.1/5.2/5.4 default to Off/none and are intentionally left
// without an explicit default so the SDK's existing Off serialization applies.
export const API_MODEL_DEFAULT_EFFORTS = Object.freeze({
  'gpt-6.3-astra': 'medium', 'gpt-6.2-astra': 'medium', 'gpt-6.2-sol': 'medium',
  'gpt-6.1-sol': 'medium', 'gpt-6.1-terra': 'medium', 'gpt-6-astra': 'medium',
  'gpt-6-sol': 'medium', 'gpt-6-luna': 'medium',
  'gpt-5.6': 'medium', 'gpt-5.6-luna': 'medium', 'gpt-5.6-sol': 'medium', 'gpt-5.6-terra': 'medium',
  'gpt-5.5': 'medium',
});

// Current OpenAI model pages document these capacities for models that the
// pinned pi-ai 0.85.1 snapshot still lists as 272k. Apply only capacities here;
// the SDK's thinking-level metadata remains authoritative for these models.
export const API_MODEL_CAPACITY_OVERLAYS = Object.freeze({
  'gpt-5.4': { contextWindow: 1_050_000, maxTokens: 128_000 },
  'gpt-5.5': { contextWindow: 1_050_000, maxTokens: 128_000 },
  'gpt-5.6-luna': { contextWindow: 1_050_000, maxTokens: 128_000 },
  'gpt-5.6-sol': { contextWindow: 1_050_000, maxTokens: 128_000 },
  'gpt-5.6-terra': { contextWindow: 1_050_000, maxTokens: 128_000 },
});

// gpt-6.1-terra, gpt-6-sol and gpt-6-luna accept reasoning "none" (Off).
// The other new gpt-6 models document low..max only and reject Off. The
// unsuffixed gpt-5.6 alias routes to GPT-5.6 Sol and accepts none..max.
export const API_MODEL_OVERLAYS = Object.freeze({
  'gpt-6.3-astra': gpt6('GPT-6.3 Astra', lowToMax),
  'gpt-6.2-astra': gpt6('GPT-6.2 Astra', lowToMax),
  'gpt-6.2-sol': gpt6('GPT-6.2 Sol', lowToMax),
  'gpt-6.1-sol': gpt6('GPT-6.1 Sol', lowToMax),
  'gpt-6.1-terra': gpt6('GPT-6.1 Terra', noneLowToMax),
  'gpt-6-astra': gpt6('GPT-6 Astra', lowToMax),
  'gpt-6-sol': gpt6('GPT-6 Sol', noneLowToMax),
  'gpt-6-luna': gpt6('GPT-6 Luna', noneLowToMax),
  'gpt-5.6': gpt6('GPT-5.6', noneLowToMax),
});

// Same order and semantics as pi-ai's getSupportedThinkingLevels(): base levels
// default to supported unless pinned to null, while xhigh/max require an entry.
export const API_THINKING_LEVELS = RESPONSE_EFFORTS;
export const MAX_SELECTED_MODELS = 64;
export const MAX_LISTED_MODELS = 512;
export const MAX_MODELS_RESPONSE_BYTES = 1_048_576;
const FALLBACK_CONTEXT = 32768;
const FALLBACK_MAX_TOKENS = 4096;
const ZERO_COST = Object.freeze({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
const EXCLUDED_PARTS = Object.freeze([
  'embedding', 'moderation', 'tts', 'transcribe', 'transcription', 'translation',
  'audio', 'realtime', 'image', 'dall-e', 'whisper', 'search', 'deep-research',
]);

// Only explicit lowercase gpt-/o-series IDs are accepted. The API route keeps
// the key manual; model IDs are chosen from the fetched list or a saved record.
export const validModel = id => typeof id === 'string' && id.length <= 128
  && /^(?:gpt-[a-z0-9]|o[1-9])[a-z0-9._-]*$/.test(id) && !id.includes('sk-');

export function isListedApiModel(id) {
  return validModel(id) && !EXCLUDED_PARTS.some(part => id.includes(part));
}

export function supportedThinkingLevels(model) {
  if (!model?.reasoning) return ['off'];
  return API_THINKING_LEVELS.filter(level => supportsEffort(model, level));
}

export const getSupportedThinkingLevels = supportedThinkingLevels;

function sdkModelFor(id, sdkModels) {
  if (!Array.isArray(sdkModels)) return undefined;
  return sdkModels.find(model => model && model.id === id
    && (model.api === undefined || model.api === 'openai-responses'));
}

function fallbackModel(id) {
  return {
    id, name: id, reasoning: false, input: ['text'], contextWindow: FALLBACK_CONTEXT,
    maxTokens: FALLBACK_MAX_TOKENS, cost: { ...ZERO_COST },
  };
}

// Full pi-ai-shaped capability metadata for one valid model ID. Unknown IDs get
// conservative local limits with no reasoning capability (safe fallback). A
// dated snapshot of a known base model inherits the base's metadata (the model
// list may return both the alias and a snapshot such as gpt-5.5-2026-04-23).
export function resolveApiModel(id, sdkModels = []) {
  const overlay = Object.prototype.hasOwnProperty.call(API_MODEL_OVERLAYS, id) ? API_MODEL_OVERLAYS[id] : undefined;
  const sdk = sdkModelFor(id, sdkModels);
  if (!overlay && !sdk) {
    const snapshotBase = /^(.*)-(?:19|20)\d{2}-\d{2}-\d{2}$/.exec(id)?.[1];
    if (snapshotBase) {
      const base = resolveApiModel(snapshotBase, sdkModels);
      if (base.known) {
        const { known: _known, ...metadata } = base;
        return { ...metadata, id, known: true };
      }
    }
    return { ...fallbackModel(id), known: false };
  }
  const base = sdk ? { ...sdk } : fallbackModel(id);
  if (overlay) {
    Object.assign(base, {
      name: overlay.name, reasoning: overlay.reasoning, input: [...overlay.input],
      contextWindow: overlay.contextWindow, maxTokens: overlay.maxTokens,
      thinkingLevelMap: overlay.thinkingLevelMap,
    });
  }
  const capacity = API_MODEL_CAPACITY_OVERLAYS[id];
  if (capacity) Object.assign(base, capacity);
  if (base.thinkingLevelMap) base.thinkingLevelMap = safeThinkingMap(base.thinkingLevelMap);
  const defaultEffort = API_MODEL_DEFAULT_EFFORTS[id];
  if (defaultEffort && supportedThinkingLevels(base).includes(defaultEffort)) base.defaultEffort = defaultEffort;
  return { ...base, id, name: base.name || id, known: true };
}

// UI/catalog DTO. Metadata is omitted for unknown IDs so the panel cannot
// present conservative local limits or invented efforts as verified facts.
export function describeApiModel(id, sdkModels = []) {
  const meta = resolveApiModel(id, sdkModels);
  if (!meta.known) return { id, name: id, known: false, reasoning: false, reasoningEfforts: [] };
  const reasoning = meta.reasoning === true;
  return {
    id, name: meta.name, known: true, reasoning,
    reasoningEfforts: reasoning ? supportedThinkingLevels(meta) : [],
    input: [...meta.input], contextWindow: meta.contextWindow, maxTokens: meta.maxTokens,
  };
}

export function describeApiModels(ids, sdkModels = []) {
  return ids.map(id => describeApiModel(id, sdkModels));
}

// Read-side sanitization for records written by this or older versions.
export function normalizeSelection(value, max = MAX_SELECTED_MODELS) {
  if (!Array.isArray(value)) return [];
  const ids = [];
  const seen = new Set();
  for (const id of value) {
    if (ids.length >= max) break;
    if (!validModel(id) || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

// Write-side validation: reject invalid, duplicate or oversized selections.
export function strictSelection(value) {
  if (!Array.isArray(value) || value.length > MAX_SELECTED_MODELS) return undefined;
  const seen = new Set();
  for (const id of value) {
    if (!validModel(id) || seen.has(id)) return undefined;
    seen.add(id);
  }
  return [...value];
}

const compareIds = (a, b) => a < b ? -1 : a > b ? 1 : 0;

// Validate the full /v1/models envelope; reject malformed entries rather than
// trusting them. The returned IDs are filtered, deduped, sorted and bounded.
export function parseOpenAIModelList(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)
    || (payload.object !== undefined && payload.object !== 'list') || !Array.isArray(payload.data)) {
    throw new TypeError('Invalid OpenAI model list');
  }
  const ids = new Set();
  for (const item of payload.data) {
    if (!item || typeof item !== 'object' || Array.isArray(item) || typeof item.id !== 'string') {
      throw new TypeError('Invalid OpenAI model entry');
    }
    if (isListedApiModel(item.id)) ids.add(item.id);
  }
  return [...ids].sort(compareIds).slice(0, MAX_LISTED_MODELS);
}
