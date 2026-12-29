// Request-only projection. Neither frozen DSH messages nor saved checkpoints are edited.
import { createHash } from 'node:crypto';

const OPEN = '<dsh-codex-connect-native-compaction-v1>';
const CLOSE = '</dsh-codex-connect-native-compaction-v1>';
const LIMIT = 2 * 1024 * 1024;
const text = value => ({type:'text', text:value});
const user = content => ({role:'user', content});

// Native checkpoints contain *user* input items followed by one account-bound
// encrypted summary, not a portable transcript. Never send that blob as text,
// fetch an embedded URL, or elevate retained text into provider instructions.
function checkpoint(message, LlmError) {
  const invalid = () => { throw new LlmError(
    'Connect cannot read this Codex checkpoint. Switch back to ChatGPT to continue with the original history.',
    'CONNECT_CHECKPOINT_UNREADABLE'); };
  const marks = message.content.filter(block => block.type === 'text' &&
    (block.text.includes(OPEN) || block.text.includes(CLOSE)));
  if (!marks.length) return [message]; // ordinary DSH summary
  const marker = marks[0].text;
  if (marks.length !== 1 || !marker.startsWith(OPEN) || !marker.endsWith(CLOSE)) invalid();
  const encoded = marker.slice(OPEN.length, -CLOSE.length);
  if (!encoded || encoded.length > Math.ceil(LIMIT * 4 / 3)) invalid();
  const bytes = Buffer.from(encoded, 'base64url');
  if (bytes.length > LIMIT || bytes.toString('base64url') !== encoded) invalid();
  let data;
  try { data = JSON.parse(bytes.toString('utf8')); } catch { invalid(); }
  const items = data?.items;
  if (data?.version !== 1 || !Array.isArray(items) || !items.length || items.length > 1024) invalid();
  const summary = items.at(-1);
  if (summary?.type !== 'compaction' || typeof summary.encrypted_content !== 'string' || !summary.encrypted_content.trim()) invalid();
  const index = message.content.indexOf(marks[0]);
  const result = [];
  if (index) result.push(user(message.content.slice(0,index)));
  for (const item of items.slice(0,-1)) {
    if (item?.role !== 'user' || (item.type !== undefined && item.type !== 'message') || !Array.isArray(item.content)) invalid();
    result.push(user(item.content.map(part => {
      if (part?.type === 'input_text' && typeof part.text === 'string') return text(part.text);
      // No DSH attachment reference survives in this legacy item. Replaying
      // bytes here would bypass the active route's image/offload policy.
      if (part?.type === 'input_image') return text('\n[Codex checkpoint image unavailable in API mode; please reattach if needed.]\n');
      invalid();
    })));
  }
  result.push(user([text('[Connect: the encrypted ChatGPT summary cannot be read in API mode. Only retained user inputs and later history are available. Switch back to ChatGPT if the earlier context is needed.]'), ...message.content.slice(index+1)]));
  return result;
}

// DSH retains replay between models owned by ONE adapter. The real boundary
// here is narrower: exact mode, model and Responses protocol. In particular,
// rc.5 falls back to dsh-foreign on stale metadata, then pi-ai 0.85 turns
// nonempty foreign thinking into ordinary assistant answers. Never do that.
function nativeSource(message, target) {
  const {source, content} = message;
  if (source.kind !== 'model' || source.provider !== target.provider || source.model !== target.model) return;
  const {response:r, blocks} = source.replayState ?? {};
  if (r?.kind !== 'pi-ai' || r.version !== 2 || r.provider !== target.route || r.model !== target.id ||
      r.api !== (target.api ? 'openai-responses' : 'openai-codex-responses') ||
      !['stop','length','toolUse'].includes(r.stopReason) || !Array.isArray(blocks) || blocks.length !== content.length) return;
  const optionalString = x => x === undefined || typeof x === 'string';
  if (![r.responseModel,r.responseId,r.providerThinkingLevel,r.prefixDigest].every(optionalString)) return;
  for (const [index, block] of blocks.entries()) {
    if (block?.type !== content[index].type || !['text','reasoning','tool-call'].includes(block.type) ||
        ![block.textSignature,block.thinkingSignature,block.thoughtSignature,block.namespace].every(optionalString) ||
        (block.redacted !== undefined && typeof block.redacted !== 'boolean')) return;
    if (block.type === 'reasoning' && block.thinkingSignature) {
      // pi-ai JSON.parse's this field directly into a Responses input item.
      try { if (JSON.parse(block.thinkingSignature)?.type !== 'reasoning') return; } catch { return; }
    }
  }
  return target.api ? {...source, provider:target.route, model:target.id} : source;
}

// pi-ai 0.85 normalizes the *entire* foreign `call_id|fc_id` on a custom
// provider and clips it to 64 characters. Remove private item ids ourselves
// and bind each result to the same collision-free portable call id.
function portableId(raw, used) {
  const candidate = raw.split('|',1)[0];
  if (/^[a-zA-Z0-9_-]{1,64}$/.test(candidate) && !candidate.endsWith('_') && !used.has(candidate)) return candidate;
  let id, salt = 0;
  do { id = 'call_' + createHash('sha256').update(`${salt++}:${raw}`).digest('hex').slice(0,40); } while (used.has(id));
  return id;
}

export function projectHistory(messages, target, LlmError) {
  if (!messages?.length) return messages;
  const native = new Map(), used = new Set(), calls = new Map();
  // Reserve native ids first even when a portable call precedes them.
  for (const message of messages) {
    if (message.role !== 'assistant') continue;
    const source = nativeSource(message, target);
    if (!source) continue;
    native.set(message,source);
    for (const block of message.content) if (block.type === 'tool-call') used.add(block.id.split('|',1)[0]);
  }
  const result = [];
  for (const message of messages) {
    if (target.api && message.role === 'user' && message.id !== undefined && message.source?.kind === 'compact-checkpoint') {
      result.push(...checkpoint(message,LlmError));
    } else if (message.role === 'assistant') {
      const source = native.get(message);
      const content = [];
      for (const block of message.content) {
        if (!source && block.type === 'reasoning') continue;
        if (block.type !== 'tool-call') { content.push(block); continue; }
        const id = source ? block.id : portableId(block.id,used);
        if (calls.has(block.id)) throw new LlmError('Connect found ambiguous tool calls in the conversation history.', 'CONNECT_TOOL_HISTORY');
        calls.set(block.id,id);
        if (!source) used.add(id);
        content.push(id === block.id ? block : {...block,id});
      }
      const {replayState, ...plain} = message.source;
      if (content.length) result.push({...message, source:source ?? plain, content});
    } else if (message.role === 'tool') {
      const id = calls.get(message.toolCallId);
      calls.delete(message.toolCallId);
      result.push(!id || id === message.toolCallId ? message : {...message, toolCallId:id, source:{...message.source,callId:id}});
    } else result.push(message);
  }
  return result;
}
