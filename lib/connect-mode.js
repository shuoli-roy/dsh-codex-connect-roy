// The only public route is openai-codex. The mode is not inferred from a key,
// from an OAuth login or from a saved DSH default. Identical upstream slugs use
// distinct internal IDs so old sessions cannot silently change billing systems.
import { randomUUID } from 'node:crypto';
import { effortError, isResponseEffort } from './account-efforts.js';
import { projectHistory } from './continuity.js';
import { API_PROVIDER, createApiAdapter } from './openai-api.js';
export const CONNECT = 'openai-codex';
// Persisted connection-mode compatibility key: never rename this prefix with
// the dsh-codex-connect package; existing profiles must keep their saved mode.
export const MODE_RECORD = 'dsh-codex-connect-roy/connection-mode';
const prefix = 'api.';
export const isApiModel = id => typeof id === 'string' && id.startsWith(prefix);
const label = model => ({ ...model, id:prefix + model.id, provider:CONNECT,
  name:model.name + ' · API' });

export function createModeSwitch(getCredentials) {
  let changing = false, active = 0;
  function decode(row) {
    if (row === undefined) return {mode:'account',revision:'initial'};
    const p = row?.payload;
    if (row?.kind !== 'grant' || !['account','api'].includes(p?.mode) || typeof p.revision !== 'string'
      || !/^[a-f0-9-]{36}$/.test(p.revision)) throw Error('Connect mode unavailable');
    return {mode:p.mode,revision:p.revision};
  }
  const read = async () => decode(await getCredentials()?.readRecord(MODE_RECORD));
  return {
    read,
    async inApiMode() { return (await read()).mode === 'api'; },
    async enter(mode,revision) {
      if (changing) return;
      const state = await read();
      if (changing || state.mode !== mode || state.revision !== revision) return;
      active++;
      return () => { active--; };
    },
    // The owner action and credential mutations are exclusive with dispatch.
    // Use a random revision rather than a hash of either credential.
    async change(expected, target, mutate) {
      if (active || changing) return { error:'BUSY' };
      changing = true;
      try {
        const store = getCredentials();
        const before = await read();
        if (!store || before.revision !== expected || (mutate && before.mode !== 'api')) return {error:'CHANGED'};
        if (mutate && !(await mutate())) return {error:'NO_KEY'};
        const next = {mode:target, revision:randomUUID()};
        await store.modifyRecord(MODE_RECORD, async current => {
          if (decode(current).revision !== expected) throw Error('Mode changed');
          return {kind:'grant',payload:next};
        });
        const check = await read();
        return check.revision === next.revision ? check : {error:'CHANGED'};
      } finally { changing = false; }
    },
  };
}

export function unifiedAdapter(account, modes, dependencies) {
  const { LlmError } = dependencies;
  const api = createApiAdapter(dependencies);
  const mismatch = () => new LlmError('Connect mode or selection changed. Select the model again in DSH-Codex Connect.', 'CONNECT_MODE_CHANGED');
  const state = async () => { try { return await modes.read(); } catch { throw mismatch(); } };
  const target = (model, s) => {
    if ((s.mode === 'api') !== isApiModel(model)) throw mismatch();
    return s.mode === 'api' ? [api,API_PROVIDER,model.slice(prefix.length)] : [account,CONNECT,model];
  };
  async function prepare(provider, model, signal) {
    if (provider !== CONNECT) throw mismatch();
    const s = await state();
    const [adapter,route,id] = target(model,s);
    const frozen = await adapter.prepareCall(route,id,signal);
    if ((await state()).revision !== s.revision) throw mismatch();
    const allowed = new Set(frozen.model.reasoning?.efforts?.map(item => item.id));
    return {
      model:s.mode === 'api' ? label(frozen.model) : frozen.model,
      async *stream(options) {
        if (options.provider !== CONNECT || options.model !== model) throw mismatch();
        if (options.reasoningEffort !== undefined && (!isResponseEffort(options.reasoningEffort) || !allowed.has(options.reasoningEffort))) throw effortError(LlmError);
        const leave = await modes.enter(s.mode,s.revision);
        if (!leave) throw mismatch();
        try {
          const messages = projectHistory(options.messages, {provider, model, route, id, api:s.mode === 'api'}, LlmError);
          yield* frozen.stream({...options, provider:route, model:id, messages});
        } finally { leave(); }
      }
    };
  }
  return {
    providerInfo: () => ({id:CONNECT,name:'DSH-Codex Connect'}),
    providerRetryPolicy: () => account.providerRetryPolicy(CONNECT),
    imageRequestTarget(provider,model,image) {
      return isApiModel(model) ? api.imageRequestTarget(API_PROVIDER,model.slice(prefix.length),image) : account.imageRequestTarget(provider,model,image);
    },
    imageRequestPricing(provider,model) { return isApiModel(model) ? undefined : account.imageRequestPricing?.(provider,model); },
    async listModels(provider) {
      if (provider !== CONNECT) return [];
      const s = await state();
      const rows = s.mode === 'api' ? (await api.listModels(API_PROVIDER)).map(label) : await account.listModels(CONNECT);
      return (await state()).revision === s.revision ? rows : [];
    },
    async resolveModel(provider, model, signal) {
      if (provider !== CONNECT) throw mismatch();
      const s = await state();
      const [adapter,route,id] = target(model,s);
      const info = await adapter.resolveModel(route,id,signal);
      if ((await state()).revision !== s.revision) throw mismatch();
      return s.mode === 'api' ? label(info) : info;
    },
    prepareCall:prepare,
    async *stream(options) { yield* (await prepare(options.provider,options.model,options.signal)).stream(options); },
  };
}
