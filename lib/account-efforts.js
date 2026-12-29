/** DSH IDs for the Responses transport used by both Connect modes. The
 * account discovery endpoint can describe capabilities of other clients;
 * it cannot expand this transport's vocabulary. Only Off has a wire alias. */
export const RESPONSE_EFFORTS = Object.freeze(['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']);
export const isResponseEffort = id => RESPONSE_EFFORTS.includes(id);
export const wireEffort = id => id === 'off' ? 'none' : id;
const pickerId = level => level === 'none' ? 'off' : level;
export const effortError = LlmError => new LlmError(
  'Unsupported Connect reasoning effort. Reselect an available effort for this model in the conversation and check the saved default.',
  'UNSUPPORTED_REASONING_EFFORT',
);

const owner = new WeakMap();
export function ownRoster(roster, key) {
  // A local equality token, never part of the cached or public metadata.
  if (roster && key !== undefined) owner.set(roster, key);
  return roster;
}
export const rosterOwner = roster => owner.get(roster);

export function accountEfforts(levels) {
  if (!Array.isArray(levels)) return undefined;
  return [...new Set(levels.map(pickerId))].filter(isResponseEffort)
    .map(id => ({ id, name: id.charAt(0).toUpperCase() + id.slice(1) }));
}

/** Retain an explicit empty list: it must not fall back to bundled efforts. */
export function projectRosterEfforts(model) {
  const { reasoningLevels, defaultReasoningLevel, ...rest } = model;
  const efforts = accountEfforts(reasoningLevels);
  if (efforts) rest.reasoningLevels = efforts.map(({ id }) => wireEffort(id));
  const candidate = pickerId(defaultReasoningLevel);
  if (isResponseEffort(candidate) && (!efforts || efforts.some(e => e.id === candidate))) {
    rest.defaultReasoningLevel = wireEffort(candidate);
  }
  return rest;
}

/** pi-ai assumes base levels unless explicitly null. Do not expose a future
 * SDK extension or a mapping that would charge for a different level. */
export function safeThinkingMap(map) {
  if (!map) return undefined;
  const result = {};
  for (const id of RESPONSE_EFFORTS) {
    if (map[id] !== undefined) result[id] = map[id] === wireEffort(id) ? map[id] : null;
  }
  return result;
}

export function supportsEffort(model, id) {
  if (!model?.reasoning || !isResponseEffort(id)) return false;
  const mapped = model.thinkingLevelMap?.[id];
  if (mapped === undefined) return id !== 'xhigh' && id !== 'max';
  return mapped === wireEffort(id);
}

export function describeAccountEfforts(resolved, descriptor) {
  const { reasoning, ...rest } = resolved;
  const levels = descriptor?.codexEfforts ?? reasoning?.efforts;
  if (!levels) return resolved;
  const efforts = levels.filter(level => isResponseEffort(level.id)).map(level => ({ ...level }));
  if (!efforts.length || descriptor?.reasoning === false) return rest;
  // Preserve only an existing adapter default. A refresh never selects one.
  const defaultEffort = reasoning?.defaultEffort;
  return { ...rest, reasoning: { efforts,
    ...(efforts.some(item => item.id === defaultEffort) ? { defaultEffort } : {}),
  } };
}

/** Validate the serializer output, not only its inputs. An explicit request
 * cannot become an omitted, clamped, or otherwise substituted effort. */
export function validWireEffort(reasoning, requested, model) {
  if (reasoning !== undefined && (!reasoning || typeof reasoning !== 'object' || Array.isArray(reasoning))) return false;
  const value = reasoning?.effort;
  if (value === undefined) return requested === undefined;
  const id = pickerId(value);
  return isResponseEffort(id) && value === wireEffort(id) && (!model || supportsEffort(model, id))
    && (requested === undefined ? id === 'off' : requested === id);
}

/** Installed DSH strips `off` before pi-ai. Codex streamSimple omits it too,
 * unlike Platform, so restore explicit Off as `none` on a capable model only.
 * This hook also covers native compaction and its ordinary SSE fallback. */
export function guardCodexPayload(model, options, requested, reject) {
  if (requested !== undefined && !supportsEffort(model, requested)) throw reject();
  if (options.reasoning !== (requested === 'off' ? undefined : requested)) throw reject();
  let checked = false;
  return {
    ...options,
    async onPayload(payload, target) {
      checked = false;
      let body = await options.onPayload?.(payload, target) ?? payload;
      if (target?.id !== model.id || body?.model !== model.id) throw reject();
      if (requested === 'off' && body.reasoning === undefined) body = { ...body, reasoning: { effort: 'none' } };
      if (!validWireEffort(body.reasoning, requested, model)) throw reject();
      checked = true;
      return body;
    },
    fetch(input, init) {
      if (!checked) throw reject();
      checked = false;
      return (options.fetch ?? globalThis.fetch)(input, init);
    },
  };
}
