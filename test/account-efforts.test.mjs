import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeRoster, liveProviderModels, liveModelCatalog, decodeStoredRoster, describeAccountEfforts, ownRoster, rosterOwner, guardCodexPayload } from '../lib/model-refresh.js';
import { validWireEffort } from '../lib/account-efforts.js';

const id = 'future-model', provider = 'openai-codex';
const rosterFor = (efforts, extras = {}) => normalizeRoster({models:[{slug:id,visibility:'list',supported_reasoning_levels:efforts,...extras}]},1,'0.177.1');
const modelFor = (...args) => liveProviderModels([],rosterFor(...args))[0];
const caps = model => describeAccountEfforts({id,provider}, model).reasoning?.efforts.map(e => e.id);
const invalid = ['ultra','persistent','Ultra','unknown','high ','__proto__','constructor'];

test('live account levels, old cache and upstream DTOs always intersect the exact Responses vocabulary', () => {
  const wire = ['none','minimal','low','medium','high','xhigh','max'];
  const levels = ['off', ...wire.slice(1)];
  const current = rosterFor([...wire.map(effort => ({effort})),{reasoningEffort:'persistent'},'off',...invalid], {default_reasoning_level:'ultra'});
  const stale = {checkedAt:1, ids:[id], models:[{id, reasoningLevels:[...wire,...invalid], defaultReasoningLevel:'persistent'}]};
  const before = structuredClone(stale);
  for (const roster of [current, decodeStoredRoster(stale)]) {
    assert.deepEqual(roster.models[0].reasoningLevels, wire);
    assert.equal(roster.models[0].defaultReasoningLevel, undefined);
    assert.deepEqual(caps(liveProviderModels([],roster)[0]), levels);
  }
  const [dto] = liveModelCatalog([],stale);
  assert.deepEqual(dto.reasoningEfforts.map(e => e.id), levels);
  assert.deepEqual(dto.upstream.reasoningLevels, wire);
  assert.equal(dto.upstream.defaultReasoningLevel, undefined);
  assert.deepEqual(stale, before);
  assert.equal(dto.defaultSelected, false);
  assert.deepEqual(caps(modelFor(['high','max','ultra'])), ['high','max']);
  assert.deepEqual(caps(modelFor([{reasoningEffort:'high'},'none','high'])), ['high','off']);
  assert.equal(caps(modelFor(invalid)), undefined);
  for (const flags of [{visibility:'hide'},{available:false},{disabled:true},{show_in_picker:false},{minimal_client_version:[9,9,9]}]) {
    assert.equal(caps(modelFor(levels,flags)), undefined);
    assert.equal(liveModelCatalog([],rosterFor(levels,flags))[0].reasoningEfforts, undefined);
  }
  assert.equal(caps(liveProviderModels([],{ids:[id],checkedAt:10})[0]), undefined);
});

test('do not synthesize efforts or pick a replacement default if a list becomes empty', () => {
  const info = {provider,id,reasoning:{efforts:[{id:'high'},{id:'ultra'}],defaultEffort:'high'}};
  assert.equal(describeAccountEfforts(info,modelFor(['ultra'])).reasoning, undefined);
  assert.equal(describeAccountEfforts(info,modelFor(['max'])).reasoning.defaultEffort, undefined);
  assert.equal(describeAccountEfforts(info,modelFor(['high','max'])).reasoning.defaultEffort, 'high');
  assert.equal(rosterFor(['high'],{default_reasoning_level:'high'}).models[0].defaultReasoningLevel, 'high');
  const sdk = [{id, reasoning:true, thinkingLevelMap:{max:'ultra', high:'high', minimal:'low', ultra:'ultra'}}];
  const [filtered] = liveProviderModels(sdk,undefined);
  assert.deepEqual(filtered.thinkingLevelMap, {max:null,high:'high',minimal:null});
  assert.equal(describeAccountEfforts(info,filtered).reasoning.efforts.length, 1);
  const [disabled] = liveProviderModels(sdk,rosterFor(invalid));
  assert.equal(disabled.reasoning,false);
  assert.equal(describeAccountEfforts(info,disabled).reasoning,undefined);
  assert.equal(Reflect.has(disabled.thinkingLevelMap,'ultra'),false);
});

test('roster owner is request-local and not included in serialized metadata',()=>{
  const first=ownRoster(rosterFor(['high']),'alice'), second=ownRoster(rosterFor(['max']),'bob');
  assert.equal(rosterOwner(first),'alice'); assert.equal(rosterOwner(second),'bob');
  assert.equal(rosterOwner(structuredClone(first)),undefined);
  assert.doesNotMatch(JSON.stringify([first,second,liveModelCatalog([],first)]),/alice|bob/);
});

const reject=()=>Object.assign(Error('unsupported'),{code:'UNSUPPORTED_REASONING_EFFORT'});
test('wire guard refuses skipped hooks, stale levels and unexpected serializer aliases, including on fallback', async () => {
  const model = modelFor(['high','max','none',...invalid]);
  const sent = [];
  const opts = (requested, reasoning=requested) => guardCodexPayload(model, {reasoning, fetch:(_, init) => sent.push(init.body)}, requested, reject);
  const code = {code:'UNSUPPORTED_REASONING_EFFORT'};
  for (const effort of [...invalid,'low','none',null]) assert.throws(() => opts(effort), code);
  assert.throws(() => opts('high','max'),code);
  const high = opts('high');
  assert.throws(() => high.fetch('mock',{}),code);
  for (const reasoning of [undefined,{},null,[],{effort:'ultra'},{effort:'persistent'},{effort:'max'},{effort:'low'}]) {
    await assert.rejects(high.onPayload({model:id,reasoning},model),code);
    assert.throws(() => high.fetch('mock',{}),code);
  }
  const valid = {model:id,reasoning:{effort:'high'}, service_tier:'priority'};
  high.fetch('mock',{body:await high.onPayload(valid,model)});
  assert.throws(() => high.fetch('mock',{body:valid}),code);
  const off = guardCodexPayload(model, {fetch:(_, init) => sent.push(init.body)}, 'off', reject);
  off.fetch('mock',{body:await off.onPayload({model:id},model)});
  assert.deepEqual(sent,[valid,{model:id,reasoning:{effort:'none'}}]);
  assert.equal(validWireEffort({effort:'off'},'off',model),false);
  assert.equal(validWireEffort({effort:'max'},undefined,model),false);
  assert.equal(validWireEffort({effort:'none'},'off',modelFor(['high'])),false);
  assert.equal(validWireEffort(undefined,undefined,model),true);
});

test('installed entry notifies the same DSH catalog on account transitions, refresh and clear',()=>{
  const code=readFileSync(new URL('../lib/index.js',import.meta.url),'utf8');
  assert.equal(code.match(/if \(!this.disposed\) this.onAccountChange\?\.\(\);/g)?.length,3);
  assert.match(code,/onAccountChange: \(\) => ctx.emit\("llm\/models-updated", OPENAI_CODEX_PROVIDER\)/);
  assert.match(code,/updated: \(\) => ctx.emit\("llm\/models-updated", OPENAI_CODEX_PROVIDER\)/);
  assert.doesNotMatch(code,/isExtendedEffort|exactEffortProvider/);
});
