// Owner-enabled Platform transport, separate from the Codex credentials.
import { effortError, isResponseEffort, supportsEffort, validWireEffort } from './account-efforts.js';
import {
  API_MODEL_OVERLAYS, MAX_MODELS_RESPONSE_BYTES, describeApiModels, normalizeSelection,
  parseOpenAIModelList, resolveApiModel, strictSelection, validModel,
} from './openai-api-models.js';

export const API_PROVIDER = 'roy-openai-api';
// Persisted credentials compatibility key: keep the historical
// dsh-codex-connect-roy/ prefix after the package rename to dsh-codex-connect
// so existing API keys and model selections stay readable without migration.
export const API_RECORD = 'dsh-codex-connect-roy/' + API_PROVIDER;
export const API_PATH = '/plugins/dsh-codex-connect/openai-api';
const BASE = 'https://api.openai.com/v1';
const ENDPOINT = BASE + '/responses';
export const API_RESPONSES_ENDPOINT = ENDPOINT;
export const API_MODELS_ENDPOINT = BASE + '/models';
const NAME = 'DSH-Codex Connect';
const MAX_BODY_BYTES = 8192;
// save/remove/status/models keep the original 2 KiB bound; only a multi-model
// selection may use the full 8 KiB envelope.
const LEGACY_BODY_BYTES = 2048;
const MODEL_FETCH_TIMEOUT_MS = 15000;
const validKey = key => typeof key === 'string' && /^sk-[A-Za-z0-9_-]{12,509}$/.test(key);
const hasKey = row => row?.kind === 'api-key' && validKey(row.key);

// Reads both the current MODEL_IDS JSON record and the legacy single MODEL_ID.
// A corrupt/absent MODEL_IDS falls back to the legacy field; invalid entries are
// dropped. Selection order is preserved for the model picker.
function selectedModelIds(row) {
  if (row?.kind !== 'api-key') return [];
  const env = row.env && typeof row.env === 'object' && !Array.isArray(row.env) ? row.env : {};
  if (typeof env.MODEL_IDS === 'string') {
    try {
      const parsed = JSON.parse(env.MODEL_IDS);
      if (Array.isArray(parsed)) return normalizeSelection(parsed);
    } catch { /* fall through to the legacy single-model field */ }
  }
  return validModel(env.MODEL_ID) ? [env.MODEL_ID] : [];
}

// Keep MODEL_ID for single selections so older Connect builds can still read the
// record; multi/empty selections are represented only by MODEL_IDS.
function selectionEnv(ids) {
  const env = { MODEL_IDS: JSON.stringify(ids) };
  if (ids.length === 1) env.MODEL_ID = ids[0];
  return env;
}

function describeState(row, sdkModels) {
  const configured = hasKey(row);
  return { configured, models: configured ? describeApiModels(selectedModelIds(row), sdkModels) : [] };
}

function owner(req, connection, webServer, peer) {
  const h = req.headers;
  const local = new URL(webServer.getOrigin());
  if (!['127.0.0.1', '[::1]'].includes(local.hostname) || !['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
    || h.host !== local.host || connection.allowsRemoteAuthorities !== false
    || !h.cookie || req.aborted || req.socket.destroyed
    || Object.keys(h).some(k => /^(?:forwarded$|x-forwarded-|x-real-ip$|authorization$|proxy-authorization$|via$)/i.test(k))) return false;
  // rc.1 WebServer already authenticated this request. Do not call admit a
  // second time: it accesses a separate Connection authentication service.
  if (peer?.principal?.kind !== 'owner' || peer.interactions !== 'answer' || !(peer.signal instanceof AbortSignal) || peer.signal.aborted) return false;
  // Desktop strips both headers before attaching its private cookie.
  return h.origin === local.origin && h['sec-fetch-site'] === 'same-origin'
    || h.origin === undefined && h['sec-fetch-site'] === undefined;
}

// Read a bounded JSON body. Returns { value, size } or undefined; never echoes it.
async function body(req, limit) {
  if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type']) || req.headers['content-encoding']) return;
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += Buffer.byteLength(chunk);
    if (size > limit) return;
    chunks.push(Buffer.from(chunk));
  }
  let value;
  try { value = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return; }
  return { value, size };
}

function sdkCatalog(openaiProvider) {
  if (typeof openaiProvider !== 'function') return [];
  try {
    const models = openaiProvider()?.getModels?.();
    return Array.isArray(models) ? models : [];
  } catch { return []; }
}

async function discard(response) {
  try { await response?.body?.cancel?.(); } catch { /* best effort; body is never read */ }
}

// Read at most `limit` bytes from a Response before parsing. Web streams are
// consumed incrementally; a text()-only test double is size-checked as well.
async function readLimitedJson(response, limit) {
  let text;
  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = Buffer.from(value);
        size += chunk.byteLength;
        if (size > limit) throw new Error('response too large');
        chunks.push(chunk);
      }
    } finally {
      try { await reader.cancel(); } catch { /* already closed */ }
    }
    text = Buffer.concat(chunks).toString('utf8');
  } else if (typeof response.text === 'function') {
    text = await response.text();
    if (typeof text !== 'string' || Buffer.byteLength(text) > limit) throw new Error('response too large');
  } else {
    throw new Error('invalid response');
  }
  if (typeof text !== 'string' || text.length === 0) throw new Error('empty response');
  return JSON.parse(text);
}

// Fetch the official model catalog. Only safe, fixed error codes cross the
// route boundary; the key, raw upstream bodies and transport errors never do.
async function fetchModelCatalog(key, { request, timeoutMs, sdkModels }) {
  const unavailable = { status: 502, body: { error: 'MODELS_UNAVAILABLE' } };
  if (!validKey(key) || typeof request !== 'function') return unavailable;
  const ms = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : MODEL_FETCH_TIMEOUT_MS;
  const controller = new AbortController();
  let timer;
  // Race the transport and body reads against a hard deadline as well as the
  // abort signal, so an injected request that ignores its signal still times out.
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new Error('timeout')); }, ms);
  });
  deadline.catch(() => {});
  try {
    const response = await Promise.race([
      Promise.resolve().then(() => request(API_MODELS_ENDPOINT, {
        method: 'GET', redirect: 'error', credentials: 'omit', signal: controller.signal,
        headers: { authorization: 'Bearer ' + key, accept: 'application/json' },
      })),
      deadline,
    ]);
    if (!response || typeof response !== 'object') return unavailable;
    const status = Number(response.status);
    if (status === 401 || status === 403) { await discard(response); return { status: 401, body: { error: 'API_KEY_REJECTED' } }; }
    if (status === 429) { await discard(response); return { status: 429, body: { error: 'RATE_LIMITED' } }; }
    const finalUrl = typeof response.url === 'string' && response.url.length > 0 ? response.url : undefined;
    if (!response.ok || response.redirected || (finalUrl !== undefined && finalUrl !== API_MODELS_ENDPOINT)) {
      await discard(response);
      return unavailable;
    }
    const payload = await Promise.race([readLimitedJson(response, MAX_MODELS_RESPONSE_BYTES), deadline]);
    const ids = parseOpenAIModelList(payload);
    return { status: 200, body: { models: describeApiModels(ids, sdkModels) } };
  } catch {
    return unavailable;
  } finally {
    clearTimeout(timer);
  }
}

export function createApiHandler({ connection, webServer, credentials, updated, openaiProvider, modes,
  request = globalThis.fetch, modelTimeoutMs = MODEL_FETCH_TIMEOUT_MS }) {
  return async (req, res, peer) => {
    function reply(code, result = { error: 'unavailable' }) {
      res.writeHead(code, { 'content-type':'application/json', 'cache-control':'no-store', 'x-content-type-options':'nosniff' });
      res.end(JSON.stringify(result));
    }
    try {
      if (req.method !== 'POST' || req.url !== API_PATH) return reply(405);
      if (!owner(req, connection, webServer, peer)) return reply(403);
      const parsed = await body(req, MAX_BODY_BYTES).catch(() => undefined);
      if (!parsed || !parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) return reply(400);
      if (!owner(req, connection, webServer, peer)) return reply(403);
      const { revision, ...data } = parsed.value;
      const count = Object.keys(data).length;
      if (data.action !== 'select' && parsed.size > LEGACY_BODY_BYTES) return reply(400);
      const sdkModels = () => sdkCatalog(openaiProvider);
      const state = async () => ({
        ...describeState(await credentials.readRecord(API_RECORD), sdkModels()),
        ...await modes?.read(),
      });
      const commit = async (mutate, target = 'api') => {
        const result = modes ? await modes.change(revision,target,mutate)
          : (await mutate()) ? {} : {error:'NO_KEY'};
        if (result.error) return reply(409, {error: result.error === 'NO_KEY' ? 'API_KEY_REQUIRED' : result.error});
        updated?.();
        return reply(200, await state());
      };
      if (data.action === 'status' && count === 1 && revision === undefined) return reply(200, await state());
      if (modes) {
        const current = await modes.read();
        if (current.revision !== revision) return reply(409,{error:'CHANGED'});
        if (data.action === 'mode' && count === 2 && ['account','api'].includes(data.mode)) {
          return await commit(undefined,data.mode);
        }
        if (current.mode !== 'api') return reply(409,{error:'CHANGED'});
        // Dedicated, explicitly requested owner read. Never return the key on
        // a status, model list, mutation or error. No caller-supplied record id.
        if (data.action === 'reveal') {
          if (count !== 2 || data.confirm !== true || req.headers['x-connect-reveal'] !== '1') return reply(400);
          const release = await modes.enter('api',revision);
          if (!release) return reply(409,{error:'CHANGED'});
          try {
            const row = await credentials.readRecord(API_RECORD);
            const latest = await modes.read();
            if (!hasKey(row) || latest.mode !== 'api' || latest.revision !== revision) return reply(409,{error:'CHANGED'});
            if (!owner(req,connection,webServer,peer) || req.aborted || res.destroyed) return reply(403);
            return reply(200, {key:row.key});
          } finally { release(); }
        }
      } else if (revision !== undefined) return reply(400);
      if (data.action === 'save') {
        const legacy = count === 3;
        if (!(count === 2 || legacy) || !validKey(data.key) || (legacy && !validModel(data.model))) return reply(400);
        return await commit(async () => {
          await credentials.modifyRecord(API_RECORD, async current => ({ kind:'api-key', key:data.key,
            env:selectionEnv(legacy ? [data.model] : selectedModelIds(current)) }));
          return true;
        });
      }
      if (data.action === 'select' && count === 2) {
        const selection = strictSelection(data.models);
        if (selection === undefined) return reply(400);
        return await commit(async () => {
          if (!hasKey(await credentials.readRecord(API_RECORD))) return false;
          let saved = false;
          await credentials.modifyRecord(API_RECORD, async latest => {
            if (!hasKey(latest)) return undefined;
            saved = true;
            return { kind:'api-key', key:latest.key, env:selectionEnv(selection) };
          });
          return saved;
        });
      }
      if (data.action === 'models' && count === 1) {
        const current = await credentials.readRecord(API_RECORD);
        if (!hasKey(current)) return reply(409, { error:'API_KEY_REQUIRED' });
        const result = await fetchModelCatalog(current.key, { request, timeoutMs:modelTimeoutMs, sdkModels:sdkModels() });
        if (modes && ((await modes.read()).revision !== revision || current.key !== (await credentials.readRecord(API_RECORD))?.key)) {
          return reply(409,{error:'CHANGED'});
        }
        return reply(result.status,result.body);
      }
      if (data.action === 'remove' && count === 1) {
        return await commit(async () => { await credentials.deleteRecord(API_RECORD); return true; });
      }
      return reply(400);
    } catch { return reply(503); }
  };
}

// Reduce an error to fixed categories. Never return the response text, header,
// model ID, provider message, tool contents or inner exception to the client.
async function readFailureKind(response) {
  if (!response.body?.getReader) return;
  let timer;
  try {
    const stopped = new Promise(resolve=>{timer=setTimeout(()=>resolve(null),1500);});
    const error = (await Promise.race([readLimitedJson(response,16384),stopped]))?.error;
    if (!error || typeof error !== 'object') return;
    if (['context_length_exceeded','context_window_exceeded'].includes(error.code)) return 'context';
    if (['model_not_found','model_not_supported'].includes(error.code)) return 'model';
    if (['insufficient_quota','api_key_spend_limit_exceeded','project_spend_limit_exceeded','organization_spend_limit_exceeded','credit_balance_exhausted'].includes(error.code)) return 'billing';
    if (typeof error.param === 'string') {
      if (/^input(?:$|\[|\.)/.test(error.param)) return 'history';
      if (/^tools(?:$|\[|\.)/.test(error.param)) return 'tools';
      if (/^reasoning(?:$|\[|\.)/.test(error.param)) return 'effort';
      if (error.param === 'model') return 'model';
    }
  } catch { /* safe HTTP status only */ } finally {clearTimeout(timer);}
}
function failureMessage(status, reason) {
  const label = Number.isInteger(status) && status >= 300 && status <= 599 ? `OpenAI API · HTTP ${status}` : 'OpenAI API';
  let help;
  if (status === 401) help='密钥验证失败，请在 Connect 检查当前 API Key。';
  else if (status === 403) help='项目或密钥没有调用权限，请核对项目、模型和地区限制。';
  else if (reason === 'context') help='当前会话超出模型上下文，请压缩历史后重试。';
  else if (reason === 'billing') help='项目计费限制已触发，请查看 OpenAI 平台的账单或支出上限。';
  else if (reason === 'effort') help='模型不接受当前推理设置，请重新选择支持的档位。';
  else if (reason === 'model' || status === 404) help='模型不可用，请核对项目权限并重新获取模型。';
  else if (reason === 'tools') help='上游拒绝了当前工具定义，请检查会话启用的工具。';
  else if (reason === 'history') help='上游拒绝了会话历史，请检查附件或工具记录；若需原订阅上下文，请切回订阅。';
  else if (status === 429) help='请求被限制，请稍后再试并检查项目限制。';
  else if (status === 413) help='请求过大，请精简附件或压缩会话。';
  else if (status === 'network') help='连接失败，请检查本机到 api.openai.com 的网络和证书。';
  else if (status === 'stream') help='已连接，但响应流未正常结束。请检查网络和请求状态。';
  else if (status === 400 || status === 422) help='请求格式或参数被拒绝，请检查模型档位、历史消息及工具定义。';
  else if (status >= 500) help='上游服务异常，请稍后重试。';
  else if (status >= 300 && status < 400) help='为保护密钥已拒绝重定向，请检查网络。';
  else help='请求准备失败，未确认发送。请检查会话历史、工具和附件。';
  return `${label}：${help}`;
}

// Do not let the SDK see the actual key (including its debug and error paths).
// Its request serializer receives a non-secret placeholder; the network boundary
// replaces headers wholesale after checking the final URL, method and body.
export function responsesFetch(credentials, model, request, onStatus, requested, descriptor) {
  return async (url, init) => {
    if (String(url) !== ENDPOINT || init?.method !== 'POST' || typeof init.body !== 'string') throw Error('Invalid OpenAI request');
    const payload = JSON.parse(init.body);
    if (payload.model !== model || payload.stream !== true || payload.store !== false) throw Error('Invalid OpenAI payload');
    if (!validWireEffort(payload.reasoning, requested, descriptor)) {
      onStatus?.('unsupported-effort');
      throw Error('Invalid OpenAI reasoning effort');
    }
    const record = await credentials.readRecord(API_RECORD).catch(() => undefined);
    if (!hasKey(record) || !selectedModelIds(record).includes(model) || init.signal?.aborted) throw Error('OpenAI configuration changed');
    let response;
    try {
      response = await request(ENDPOINT, {
        method:'POST', redirect:'error', credentials:'omit', signal:init.signal, body:init.body,
        headers:{ authorization:'Bearer ' + record.key, 'content-type':'application/json', accept:'text/event-stream' }
      });
    } catch { onStatus?.('network'); throw Error('OpenAI request failed'); }
    if (!response.ok || response.redirected || response.url && response.url !== ENDPOINT) {
      const status = Number(response.status);
      const reason = status >= 400 && status < 500 && !response.redirected && (!response.url || response.url === ENDPOINT)
        ? await readFailureKind(response) : undefined;
      onStatus?.(status, reason);
      await discard(response);
      throw Error('OpenAI request rejected');
    }
    onStatus?.('stream');
    return response;
  };
}

// DSH rc.5 can retain developer updates as typed system events anywhere in a
// transcript. pi-ai 0.85 reads instructions and active tools only from Context.
// Fold only host system events; never promote user or tool output. Retain the
// original order of all conversation messages and do not mutate the transcript.
export function providerContext(context) {
  if (!context.messages.some(m => m.role === 'system')) return context;
  const prompts = [], messages = [], tools = new Map();
  const invalid = () => { throw Error('Unsupported system context'); };
  const add = items => {
    if (items === undefined) return;
    if (!Array.isArray(items)) invalid();
    for (const item of items) {
      if (typeof item?.name !== 'string' || !item.name) invalid();
      tools.set(item.name,item);
    }
  };
  if (context.systemPrompt !== undefined && typeof context.systemPrompt !== 'string') invalid();
  if (context.systemPrompt) prompts.push(context.systemPrompt);
  add(context.tools);
  for (const message of context.messages) {
    if (message.role !== 'system') { messages.push(message); continue; }
    if (message.sections !== undefined) invalid();
    const parts = message.content;
    if (typeof parts === 'string') { if (parts) prompts.push(parts); }
    else if (Array.isArray(parts) && parts.every(p => p?.type === 'text' && typeof p.text === 'string')) {
      const text = parts.map(p=>p.text).join(''); if (text) prompts.push(text);
    } else invalid();
    if (message.toolsRemoved !== undefined) {
      if (!Array.isArray(message.toolsRemoved)) invalid();
      for (const item of message.toolsRemoved) {
        if (!item || typeof item.name !== 'string') invalid();
        tools.delete(item.name);
      }
    }
    add(message.toolsAdded);
  }
  return {...context, systemPrompt:prompts.join('\n\n'), tools:tools.size ? [...tools.values()] : undefined, messages};
}

export function createApiAdapter({ credentials, PiAiAdapter, LlmError, resolveRetryPolicy, InMemoryCredentialStore, openaiProvider, resolveAttachments, request = globalThis.fetch }) {
  const retryPolicy = resolveRetryPolicy({ mode:'normal', maxRetries:0 }, 'Connect OpenAI API');
  const missing = () => new LlmError('Save an OpenAI API key and select at least one API model in Connect.', 'MISSING_CREDENTIAL');
  const notSelected = () => new LlmError('This API model is not enabled. Select it in Connect > Models, then try again.', 'MISSING_CREDENTIAL');

  // Configured selection, or throw MISSING_CREDENTIAL for unavailable routes.
  async function selection() {
    let record;
    try { record = await credentials.readRecord(API_RECORD); } catch { throw missing(); }
    if (!hasKey(record)) throw missing();
    const ids = selectedModelIds(record);
    if (ids.length === 0) throw missing();
    return ids;
  }

  function toPiModel(id, sdkModels) {
    const { known: _known, ...metadata } = resolveApiModel(id, sdkModels);
    return {
      ...metadata, id, provider:API_PROVIDER, api:'openai-responses', baseUrl:BASE, headers:undefined,
    };
  }

  // One request-local provider for every selected model. The placeholder key is
  // replaced only at responsesFetch after the final payload/URL checks.
  function scoped(ids, onStatus, selection) {
    const official = openaiProvider();
    const sdkModels = typeof official.getModels === 'function' ? official.getModels() : [];
    const descriptors = ids.map(id => toPiModel(id, sdkModels));
    const requested = selection?.reasoningEffort;
    if (requested !== undefined && !supportsEffort(descriptors.find(m => m.id === selection.model), requested)) throw effortError(LlmError);
    const piProvider = {
      id:API_PROVIDER, name:NAME, baseUrl:BASE, getModels:() => descriptors,
      auth:{apiKey:{name:NAME, async resolve({credential}) {
        if (credential?.key === 'connect-placeholder') return {auth:{apiKey:credential.key},source:'Connect'};
      }}},
      streamSimple(model, context, options) {
        const id = model?.id;
        if (typeof id !== 'string' || !descriptors.some(item => item.id === id)) throw Error('Invalid OpenAI model');
        return official.streamSimple(model, providerContext(context), { ...options, apiKey:'connect-placeholder', env:{}, headers:{},
          maxRetries:0, cacheRetention:'short', fetch: responsesFetch(credentials, id, request, onStatus, requested, model) });
      }
    };
    const profiles = new Map([[API_PROVIDER, { provider:API_PROVIDER, displayName:NAME, transport:'sse', streamIdleTimeoutMs:180000,
      // Mirror DSH's image request policy for prior screenshots and tool results.
      requestImagePixelBudget:4194304, requestImageMaxBytes:1048576, maxImageBytes:1048576,
      maxRequestImageBytes:20971520, maxRequestImages:50, imageOffloadCountQuantum:10, requestImageBudgetCount:20,
      retryPolicy, configuredMaxTokens: new Map(), modelErrors: new Map(), piProvider }]]);
    return new PiAiAdapter({ profiles:() => profiles, resolveApiKey:async () => 'connect-placeholder',
      auth:{credentials:new InMemoryCredentialStore(), authContext:{env:{}}}, resolveAttachments });
  }

  function defaultEffortFor(id) {
    try {
      const official = openaiProvider();
      const sdkModels = typeof official?.getModels === 'function' ? official.getModels() : [];
      return resolveApiModel(id, sdkModels).defaultEffort;
    } catch { return undefined; }
  }

  async function resolve(provider, model, signal) {
    if (provider !== API_PROVIDER || !validModel(model)) throw notSelected();
    const ids = await selection();
    if (!ids.includes(model)) throw notSelected();
    const info = await scoped(ids).resolveModel(provider, model, signal);
    const defaultEffort = defaultEffortFor(model);
    return info?.reasoning && defaultEffort && info.reasoning.efforts.some(effort => effort.id === defaultEffort)
      ? { ...info, reasoning: { ...info.reasoning, defaultEffort } }
      : info;
  }

  async function* stream(options) {
    if (options.provider !== API_PROVIDER || !validModel(options.model)) throw notSelected();
    if (options.reasoningEffort !== undefined && !isResponseEffort(options.reasoningEffort)) throw effortError(LlmError);
    const ids = await selection();
    if (!ids.includes(options.model)) throw notSelected();
    let statusCode, reason;
    try {
      const adapter = scoped(ids, (code,kind) => { statusCode = code; reason = kind; }, options);
      for await (const chunk of adapter.stream(options)) {
        if (chunk.type === 'finish' && ['error','aborted'].includes(chunk.reason.kind)) {
          if (statusCode === 'stream' && chunk.reason.failure?.code === 'CONTEXT_WINDOW_EXCEEDED') reason='context';
          throw Error('Stream failed');
        }
        yield chunk;
      }
    } catch (error) {
      if (options.signal?.aborted) throw new LlmError('OpenAI API request cancelled.', 'ABORTED');
      // Do not downgrade a failed serializer guard to a retryable transport error.
      if (statusCode === 'unsupported-effort') throw effortError(LlmError);
      if (error instanceof LlmError && error.code === 'UNSUPPORTED_REASONING_EFFORT') throw error;
      // Let DSH reproject oversized image history, without resending a failed
      // network request or losing its bounded offload count.
      if (statusCode === undefined && error instanceof LlmError && error.code === 'IMAGE_OFFLOAD_REQUIRED') throw error;
      throw new LlmError(failureMessage(statusCode,reason), reason==='context' ? 'CONTEXT_WINDOW_EXCEEDED' : 'OPENAI_API_FAILED');
    }
  }

  // Keep the DSH adapter defaults (image targeting etc.) but expose no model until explicitly enabled.
  return new class extends PiAiAdapter {
    providerInfo() { return {id:API_PROVIDER, name:NAME}; }
    providerRetryPolicy() { return retryPolicy; }
    imageRequestTarget(provider,id,image) { return scoped([id]).imageRequestTarget(provider,id,image); }
    async listModels(provider) {
      if (provider !== API_PROVIDER) return [];
      let ids;
      try { ids = await selection(); } catch { return []; }
      return scoped(ids).listModels(provider);
    }
    resolveModel(...args) { return resolve(...args); }
    async prepareCall(provider, model, signal) {
      const resolved = await resolve(provider, model, signal);
      return { model: resolved, stream: async function* (options) {
        if (options.provider !== provider || options.model !== model) throw notSelected();
        yield* stream(options);
      }};
    }
    stream(options) { return stream(options); }
  }({profiles:() => new Map(), auth:{credentials:new InMemoryCredentialStore(), authContext:{env:{}}}});
}

export { API_MODEL_OVERLAYS };
