// Optional offline payload test: drives the real pinned pi-ai Responses
// serializer through the Connect adapter with synthetic credentials and an
// intercepted transport. Skipped unless pi-ai is locatable (CONNECT_TEST_PI_DIR
// or node_modules/@earendil-works/pi-ai). Never contacts OpenAI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { API_PROVIDER, API_RECORD, API_RESPONSES_ENDPOINT, createApiAdapter } from '../lib/openai-api.js';

const piDir = process.env.CONNECT_TEST_PI_DIR || fileURLToPath(new URL('../node_modules/@earendil-works/pi-ai', import.meta.url));
const available = existsSync(join(piDir, 'dist/providers/openai.js')) && existsSync(join(piDir, 'dist/models.js'));
let openaiProvider, getSupportedThinkingLevels;
if (available) {
  ({ openaiProvider } = await import(pathToFileURL(join(piDir, 'dist/providers/openai.js')).href));
  ({ getSupportedThinkingLevels } = await import(pathToFileURL(join(piDir, 'dist/models.js')).href));
}

const key = 'sk-proj-payload-test-synthetic';
class FakeLlmError extends Error { constructor(message, code) { super(message); this.code = code; } }

// Mirrors the small part of DSH's PiAiAdapter this wrapper depends on: model
// metadata from the request-local piProvider, reasoning validation via pi-ai's
// getSupportedThinkingLevels, and streamSimple dispatch with Off omitted.
const createFakePiAiAdapter = () => class {
  constructor(config) { this.config = config; }
  async resolveModel(provider, id) {
    const model = this.config.profiles().get(provider)?.piProvider.getModels().find(item => item.id === id);
    if (!model) throw new FakeLlmError('Unknown model', 'UNKNOWN_MODEL');
    return { provider, id, name: model.name, inputModalities: [...model.input], context: { contextWindow: model.contextWindow },
      ...(model.reasoning ? { reasoning: { efforts: getSupportedThinkingLevels(model).map(level => ({ id: level, name: level.charAt(0).toUpperCase() + level.slice(1) })) } } : {}) };
  }
  async listModels(provider) {
    return this.config.profiles().get(provider).piProvider.getModels().map(model => ({ provider, id: model.id, name: model.name, inputModalities: [...model.input] }));
  }
  async *stream(options) {
    const profile = this.config.profiles().get(options.provider);
    const model = profile.piProvider.getModels().find(item => item.id === options.model);
    if (!model) throw new FakeLlmError('Unknown model', 'UNKNOWN_MODEL');
    if (options.reasoningEffort !== undefined && !getSupportedThinkingLevels(model).includes(options.reasoningEffort)) {
      throw new FakeLlmError('Unsupported effort', 'UNSUPPORTED_REASONING_EFFORT');
    }
    const { reasoningEffort: _requested, ...rest } = options;
    const reasoning = options.reasoningEffort === 'off' ? undefined : options.reasoningEffort;
    const stream = profile.piProvider.streamSimple(model, { messages: options.messages ?? [], tools: options.tools ?? [] }, { ...rest, reasoning });
    for await (const chunk of stream) {
      // Minimally mirror DSH's toStreamChunks finish/error projection.
      if (chunk.type === 'done') { yield { type: 'finish', reason: { kind: chunk.reason === 'toolUse' ? 'tool-calls' : 'stop' } }; continue; }
      if (chunk.type === 'error') throw new FakeLlmError('Stream failed', 'STREAM_ERROR');
      yield chunk;
    }
  }
};

test('real pi-ai Responses payloads use the selected model and its advertised effort', { skip: !available }, async () => {
  const tool = { name: 'lookup', description: 'offline fixture', parameters: { type: 'object', properties: { x: { type: 'number' } } } };
  const messages = [{ role: 'user', content: [{ type: 'text', text: 'use lookup' }] }];
  const item = { type: 'function_call', id: 'fc_123', call_id: 'call_123', name: 'lookup', arguments: '{"x":1}', status: 'completed' };
  const events = [
    { type: 'response.output_item.added', output_index: 0, item: { ...item, status: 'in_progress', arguments: '' } },
    { type: 'response.function_call_arguments.delta', output_index: 0, item_id: item.id, delta: item.arguments },
    { type: 'response.output_item.done', output_index: 0, item },
    { type: 'response.completed', response: { status: 'completed', output: [item], usage: { input_tokens: 5, output_tokens: 2, total_tokens: 7 } } },
  ];
  let mode = 'tools';
  const posts = [];
  const request = async (url, init) => {
    posts.push({ url, init });
    if (mode === 'http') return new Response('incorrect key ' + key, { status: 401 });
    if (mode === 'redirect') return new Response('', { status: 307, headers: { location: 'https://invalid.example' } });
    return new Response(events.map(event => 'data: ' + JSON.stringify(event) + '\n\n').join(''), { headers: { 'content-type': 'text/event-stream' } });
  };
  let row = { kind: 'api-key', key, env: { MODEL_IDS: JSON.stringify(['gpt-6.3-astra', 'gpt-6.1-terra', 'gpt-future-custom']) } };
  const credentials = { async readRecord(k) { assert.equal(k, API_RECORD); return row; } };
  const adapter = createApiAdapter({ credentials, PiAiAdapter: createFakePiAiAdapter(), LlmError: FakeLlmError, resolveRetryPolicy: () => ({}),
    InMemoryCredentialStore: class {}, openaiProvider, request });
  const run = (id, extra = {}) => Array.fromAsync(adapter.stream({ provider: API_PROVIDER, model: id, messages, tools: [tool], ...extra }));
  const sent = () => JSON.parse(posts.at(-1).init.body);

  assert.deepEqual((await adapter.listModels(API_PROVIDER)).map(model => model.id), ['gpt-6.3-astra', 'gpt-6.1-terra', 'gpt-future-custom']);
  const astra = await adapter.resolveModel(API_PROVIDER, 'gpt-6.3-astra');
  assert.deepEqual(astra.reasoning.efforts.map(effort => effort.id), ['low', 'medium', 'high', 'xhigh', 'max']);
  assert.equal(astra.reasoning.defaultEffort, 'medium');
  assert.equal(astra.context.contextWindow, 1050000);
  const terra = await adapter.resolveModel(API_PROVIDER, 'gpt-6.1-terra');
  assert.equal(terra.reasoning.efforts[0].id, 'off');
  assert.equal(terra.reasoning.defaultEffort, 'medium');
  assert.equal((await adapter.resolveModel(API_PROVIDER, 'gpt-future-custom')).reasoning, undefined);

  for (const effort of ['high', 'max', 'xhigh']) {
    const chunks = await run('gpt-6.3-astra', { reasoningEffort: effort });
    assert.equal(chunks.at(-1).reason.kind, 'tool-calls');
    assert.equal(sent().reasoning.effort, effort);
    assert.equal(sent().reasoning.summary, 'auto');
    assert.equal(sent().model, 'gpt-6.3-astra');
    assert.equal(sent().stream, true);
    assert.equal(sent().store, false);
    assert.equal(posts.at(-1).url, API_RESPONSES_ENDPOINT);
    assert.equal(posts.at(-1).init.redirect, 'error');
    assert.equal(posts.at(-1).init.credentials, 'omit');
    assert.equal(posts.at(-1).init.headers.authorization, 'Bearer ' + key);
    assert.ok(!posts.at(-1).init.body.includes(key));
  }
  // Off is serialized as reasoning effort "none" only where documented.
  await run('gpt-6.1-terra', { reasoningEffort: 'off' });
  assert.deepEqual(sent().reasoning, { effort: 'none' });
  await run('gpt-6.1-terra', { reasoningEffort: 'max' });
  assert.equal(sent().reasoning.effort, 'max');
  // Unknown models remain streamable with conservative metadata and no effort.
  const unknown = await run('gpt-future-custom');
  assert.equal(unknown.at(-1).reason.kind, 'tool-calls');
  assert.equal(sent().model, 'gpt-future-custom');
  assert.equal(sent().reasoning, undefined);
  // Unsupported levels are refused before transport; Ultra/Persistent never exist here.
  const before = posts.length;
  for (const effort of ['off', 'minimal', 'ultra', 'persistent']) {
    await assert.rejects(run('gpt-6.3-astra', { reasoningEffort: effort }), e => e instanceof FakeLlmError && e.code === 'UNSUPPORTED_REASONING_EFFORT');
  }
  assert.equal(posts.length, before);
  // Unselected models are refused; removing the key disables the route.
  await assert.rejects(run('gpt-5-mini'), e => e.code === 'MISSING_CREDENTIAL');
  row = { kind: 'api-key', key, env: { MODEL_IDS: JSON.stringify(['gpt-5-mini']) } };
  await assert.rejects(run('gpt-6.3-astra'), e => e.code === 'MISSING_CREDENTIAL');
  const mini = await run('gpt-5-mini', { reasoningEffort: 'high' });
  assert.equal(mini.at(-1).reason.kind, 'tool-calls');
  assert.equal(sent().model, 'gpt-5-mini');
  assert.equal(sent().reasoning.effort, 'high');
  // HTTP failures are redacted and never carry the key or a cause.
  for (mode of ['http', 'redirect']) {
    await assert.rejects(run('gpt-5-mini'), e => e.code === 'OPENAI_API_FAILED' && !String(e).includes(key) && !e.cause);
  }
  assert.equal(posts.length, before + 3);
  row = undefined;
  assert.deepEqual(await adapter.listModels(API_PROVIDER), []);
  await assert.rejects(run('gpt-5-mini'), e => e.code === 'MISSING_CREDENTIAL');
});
