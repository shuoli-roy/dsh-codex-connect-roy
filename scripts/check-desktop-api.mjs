/** Offline only. Desktop Electron in Node mode, no server, no profile and no real HTTP. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Readable } from 'node:stream';
import vm from 'node:vm';
import { createApiAdapter, createApiHandler, API_PROVIDER as provider, API_PATH, API_RECORD, API_MODELS_ENDPOINT, API_RESPONSES_ENDPOINT } from '../lib/openai-api.js';
import { API_MODEL_OVERLAYS, supportedThinkingLevels } from '../lib/openai-api-models.js';
assert.ok(process.versions.electron && process.env.DSH_INSTALL_DIR && process.env.CONNECT_TEST_PI_DIR);
globalThis.fetch = async () => { throw Error('network disabled'); };
process.env.OPENAI_API_KEY = 'sk-ambient-should-never-appear';
process.env.OPENAI_BASE_URL = 'https://invalid.example';
process.env.OPENAI_ORG_ID = 'unrelated';
const root = resolve(process.env.DSH_INSTALL_DIR, '..');
const pi = process.env.CONNECT_TEST_PI_DIR;
const load = path => import(pathToFileURL(path).href);
const { PiAiAdapter } = await load(join(root,'dsh-llm-pi-ai/lib/index.js'));
const { LlmError, resolveRetryPolicy } = await load(join(root,'dsh-llm/lib/index.js'));
const { credentialKey } = await load(join(root,'dsh-credentials/lib/index.js'));
assert.equal(credentialKey('dsh-codex-connect-roy',provider),API_RECORD);
assert.equal(JSON.parse(readFileSync(join(pi,'package.json'))).version,'0.85.1');
const { openaiProvider } = await load(join(pi,'dist/providers/openai.js'));
const { InMemoryCredentialStore } = await load(join(pi,'dist/index.js'));
const sdkModels = openaiProvider().getModels();
const model = 'gpt-5-mini';
const key = 'sk-proj-synthetic-not-a-key';
const key2 = 'sk-proj-synthetic-replacement-only';
assert.ok(!API_MODEL_OVERLAYS['gpt-6.3-astra'].thinkingLevelMap.ultra && !API_MODEL_OVERLAYS['gpt-6.3-astra'].thinkingLevelMap.persistent);
assert.ok(!API_MODEL_OVERLAYS['gpt-6.1-terra'].thinkingLevelMap.ultra && !API_MODEL_OVERLAYS['gpt-6.1-terra'].thinkingLevelMap.persistent);
assert.deepEqual(supportedThinkingLevels(API_MODEL_OVERLAYS['gpt-6.3-astra']), ['low','medium','high','xhigh','max']);
assert.deepEqual(supportedThinkingLevels(API_MODEL_OVERLAYS['gpt-6.1-terra']), ['off','low','medium','high','xhigh','max']);

let row, changes=0;
const credentials = {
  async readRecord(k){assert.equal(k,API_RECORD);return row;},
  async modifyRecord(k,fn){assert.equal(k,API_RECORD);return row = await fn(row);},
  async deleteRecord(k){assert.equal(k,API_RECORD);row=undefined;}
};
const origin = 'http://127.0.0.1:31111';
const browserPeer = {principal:{kind:'owner'},interactions:'answer',signal:new AbortController().signal};
let modelsMode = 'ok';
const modelCalls = [];
const modelsRequest = async (url, init) => {
  modelCalls.push({url, init});
  if (modelsMode === '401') return new Response('incorrect key '+key, {status:401});
  if (modelsMode === '403') return new Response('forbidden '+key, {status:403});
  if (modelsMode === '429') return new Response('limited '+key, {status:429});
  if (modelsMode === 'redirect') return new Response('', {status:307, headers:{location:'https://invalid.example'}});
  if (modelsMode === 'html') return new Response('<html>'+key+'</html>', {status:200});
  return new Response(JSON.stringify({object:'list', data:[
    {id:'gpt-6.3-astra'}, {id:'gpt-5.6-sol'}, {id:'gpt-4o-mini-tts'}, {id:'text-embedding-3-small'}, {id:'gpt-future-custom'},
  ]}), {status:200, headers:{'content-type':'application/json'}});
};
let server = createApiHandler({credentials,updated:()=>changes++,webServer:{getOrigin:()=>origin},openaiProvider,
  request:modelsRequest, modelTimeoutMs:1000,
  connection:{allowsRemoteAuthorities:false,admit(){throw Error('Unexpected re-authentication');}}});
// Reuse DSH's actual Desktop forwarding function. Intercept only its final host fetch.
const shell = readFileSync(resolve(root,'../../../lib/main.js'),'utf8');
const from = shell.indexOf('async function forwardWebRequest(');
assert.ok(from>0);
const forward = vm.runInNewContext(shell.slice(from,shell.indexOf('\n}',from)+2)+'\n;forwardWebRequest',{
  URL,Headers,Response,WITHHELD_RESPONSE_HEADERS:[],PLUGIN_BUNDLE_PATH:/^never$/,
  async fetch(url,init){
    assert.equal(url.origin,origin);
    assert.equal(init.headers.has('origin'),false);
    assert.equal(init.headers.has('sec-fetch-site'),false);
    assert.equal(init.headers.get('cookie'),'synthetic');
    let response;
    await server(Object.assign(Readable.from(init.body), {headers:{...Object.fromEntries(init.headers),host:url.host},url:url.pathname,method:init.method,socket:{remoteAddress:'127.0.0.1'}}),{
      writeHead(status,headers){response={status,headers};},end(body){response=new Response(body,response);}
    },browserPeer);
    return response;
  }
});
const local = async (data, expected=200) => {
  const reveal = data.action === 'reveal' && !!data.confirm;
  const response = await forward(new Request('dsh-app://app'+API_PATH,{method:'POST',body:JSON.stringify(data),headers:{origin:'dsh-app://app','content-type':'application/json','x-connect-desktop':'1','sec-fetch-site':'same-origin',...(reveal?{'x-connect-reveal':'1'}:{})}}),origin,'synthetic');
  assert.equal(response.status,expected);
  const text=await response.text();
  if (reveal && response.ok) {
    assert.ok(JSON.parse(text).key === key && Object.keys(JSON.parse(text)).length===1);
    return 'revealed';
  }
  assert.ok(!text.includes(key) && !text.includes(key2) && !text.includes('ambient'), 'non-reveal response must not echo a secret');
  return text ? JSON.parse(text) : undefined;
};
let mode='tools';
const posts=[];
const request = async (url,init) => {
  posts.push({url,init});
  if(mode==='http')return new Response('incorrect key '+key,{status:401});
  if(mode==='redirect')return new Response('',{status:307,headers:{location:'https://invalid.example'}});
  const item={type:'function_call',id:'fc_123',call_id:'call_123',name:'lookup',arguments:'{"x":1}',status:'completed'};
  const events=mode==='error'?[{type:'error',message:key,code:'invalid'}]:[
    {type:'response.output_item.added',output_index:0,item:{...item,status:'in_progress',arguments:''}},
    {type:'response.function_call_arguments.delta',output_index:0,item_id:item.id,delta:item.arguments},
    {type:'response.output_item.done',output_index:0,item},
    {type:'response.completed',response:{status:'completed',output:[item],usage:{input_tokens:5,output_tokens:2,total_tokens:7}}}
  ];
  return new Response(events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''),{headers:{'content-type':'text/event-stream'}});
};
const adapter=createApiAdapter({credentials,PiAiAdapter,LlmError,resolveRetryPolicy,openaiProvider,InMemoryCredentialStore,request});
const messages = [{role:'system',id:'initial',source:{kind:'system-prompt'},content:[{type:'text',text:'offline system fixture'}]},{role:'user',content:[{type:'text',text:'use lookup'}]}];
const tools = [{name:'lookup',description:'offline fixture',parameters:{type:'object',properties:{x:{type:'number'}}}}];
const run=(a, id=model, extra={})=>Array.fromAsync(a.stream({provider,model:id,messages,tools,...extra}));

assert.deepEqual(await adapter.listModels(provider),[]);
await assert.rejects(run(adapter),{code:'MISSING_CREDENTIAL'});
assert.deepEqual(await local({action:'status'}),{configured:false,models:[]});

// Key-only save, then explicit model selection. The models endpoint is not called.
await local({action:'save',key});
assert.deepEqual(row.env,{MODEL_IDS:'[]'});
assert.equal(modelCalls.length,0);
const selectedSingle = await local({action:'select',models:[model]});
assert.equal(selectedSingle.configured,true);
assert.equal(selectedSingle.models.length,1);
assert.equal(selectedSingle.models[0].id,model);
assert.equal(selectedSingle.models[0].known,true);
assert.equal(selectedSingle.models[0].contextWindow,400000);
assert.deepEqual(selectedSingle.models[0].reasoningEfforts,['minimal','low','medium','high']);
assert.equal((await adapter.listModels(provider))[0].id,model);
const prepared=await adapter.prepareCall(provider,model);
assert.equal(posts.length,0);
const chunks=await run(prepared);
assert.ok(chunks.some(c=>c.block?.type==='tool-call'&&c.block.name==='lookup'&&JSON.parse(c.block.arguments).x===1));
assert.equal(chunks.at(-1).reason.kind,'tool-calls');
assert.equal(posts.length,1);
{
  const {url,init}=posts[0];
  assert.equal(url,API_RESPONSES_ENDPOINT);
  assert.equal(init.redirect,'error');
  assert.equal(init.headers.authorization,'Bearer '+key);
  assert.ok(!JSON.stringify(init).includes('ambient') && !JSON.stringify(init).includes('unrelated'));
  const body=JSON.parse(init.body);
  assert.equal(body.model,model);
  assert.equal(body.store,false);
  assert.equal(body.stream,true);
  assert.equal(body.reasoning,undefined);
  assert.ok(init.body.includes('use lookup') && init.body.includes('offline system fixture'));
  assert.equal(body.tools[0].name,'lookup');
  assert.ok(!init.body.includes(key));
}
for(mode of ['http','redirect','error']) await assert.rejects(run(adapter),e=>e.code==='OPENAI_API_FAILED'&&!String(e).includes(key)&&!e.cause);
assert.equal(posts.length,4);
mode='tools';

// Replacing the key preserves the saved selection; selecting multiple models
// exposes all of them and their capability overrides.
const replaced = await local({action:'save',key:key2});
assert.equal(row.key,key2);
assert.deepEqual(replaced.models.map(m=>m.id),[model]);
const multi = await local({action:'select',models:['gpt-6.3-astra','gpt-6.1-terra','gpt-future-custom']});
assert.deepEqual(multi.models.map(m=>m.id),['gpt-6.3-astra','gpt-6.1-terra','gpt-future-custom']);
const astraMeta=multi.models[0];
assert.deepEqual(astraMeta,{id:'gpt-6.3-astra',name:'GPT-6.3 Astra',known:true,reasoning:true,
  reasoningEfforts:['low','medium','high','xhigh','max'],input:['text','image'],contextWindow:1050000,maxTokens:128000});
assert.deepEqual(multi.models[1].reasoningEfforts,['off','low','medium','high','xhigh','max']);
assert.deepEqual(multi.models[2],{id:'gpt-future-custom',name:'gpt-future-custom',known:false,reasoning:false,reasoningEfforts:[]});
assert.deepEqual(await adapter.listModels(provider),[
  {provider,id:'gpt-6.3-astra',name:'GPT-6.3 Astra',inputModalities:['text','image']},
  {provider,id:'gpt-6.1-terra',name:'GPT-6.1 Terra',inputModalities:['text','image']},
  {provider,id:'gpt-future-custom',name:'gpt-future-custom',inputModalities:['text']},
]);
const astraResolved=await adapter.resolveModel(provider,'gpt-6.3-astra');
assert.deepEqual(astraResolved.reasoning.efforts.map(e=>e.id),['low','medium','high','xhigh','max']);
assert.equal(astraResolved.reasoning.defaultEffort,'medium');
assert.equal(astraResolved.context.contextWindow,1050000);
const terraResolved=await adapter.resolveModel(provider,'gpt-6.1-terra');
assert.deepEqual(terraResolved.reasoning.efforts.map(e=>e.id),['off','low','medium','high','xhigh','max']);
assert.equal(terraResolved.reasoning.defaultEffort,'medium');
const customResolved=await adapter.resolveModel(provider,'gpt-future-custom');
assert.equal(customResolved.reasoning,undefined);
assert.equal(customResolved.context.contextWindow,32768);
for (const meta of multi.models) {
  for (const effort of meta.reasoningEfforts ?? []) assert.ok(!['ultra','persistent'].includes(effort), 'API route must not expose extended account efforts');
}
await assert.rejects(run(prepared),{code:'MISSING_CREDENTIAL'});
await assert.rejects(run(adapter,'gpt-not-selected'),{code:'MISSING_CREDENTIAL'});
assert.equal(posts.length,4);

// Elevated reasoning is serialized explicitly; xhigh/max are not clamped; Off
// maps to the wire value "none" where supported and is refused elsewhere.
const highPostsBefore=posts.length;
const highChunks=await run(adapter,'gpt-6.3-astra',{reasoningEffort:'high'});
assert.equal(highChunks.at(-1).reason.kind,'tool-calls');
assert.equal(posts.length,highPostsBefore+1);
assert.equal(JSON.parse(posts.at(-1).init.body).reasoning.effort,'high');
await run(adapter,'gpt-6.3-astra',{reasoningEffort:'max'});
assert.equal(JSON.parse(posts.at(-1).init.body).reasoning.effort,'max');
await run(adapter,'gpt-6.3-astra',{reasoningEffort:'xhigh'});
assert.equal(JSON.parse(posts.at(-1).init.body).reasoning.effort,'xhigh');
for (const unsupported of ['off','minimal','ultra','persistent']) {
  await assert.rejects(run(adapter,'gpt-6.3-astra',{reasoningEffort:unsupported}),
    e=>e.code==='UNSUPPORTED_REASONING_EFFORT'&&!String(e).includes(key2));
}
assert.equal(posts.length,highPostsBefore+3);
await run(adapter,'gpt-6.1-terra',{reasoningEffort:'off'});
assert.equal(JSON.parse(posts.at(-1).init.body).reasoning.effort,'none');
await run(adapter,'gpt-6.1-terra',{reasoningEffort:'max'});
assert.equal(JSON.parse(posts.at(-1).init.body).reasoning.effort,'max');
const unknownChunks=await run(adapter,'gpt-future-custom');
assert.equal(unknownChunks.at(-1).reason.kind,'tool-calls');
assert.equal(JSON.parse(posts.at(-1).init.body).reasoning,undefined);
assert.equal(JSON.parse(posts.at(-1).init.body).model,'gpt-future-custom');

// Explicit model-list action: official GET, filtered metadata, safe errors, no
// selection mutation and no key echo. Status never triggers this endpoint.
const beforeModels=JSON.stringify(row);
const catalog=await local({action:'models'});
assert.deepEqual(catalog.models.map(m=>m.id),['gpt-5.6-sol','gpt-6.3-astra','gpt-future-custom']);
const listedAstra=catalog.models.find(m=>m.id==='gpt-6.3-astra');
assert.deepEqual(listedAstra.reasoningEfforts,['low','medium','high','xhigh','max']);
const listedSol=catalog.models.find(m=>m.id==='gpt-5.6-sol');
assert.deepEqual(listedSol.reasoningEfforts,['off','low','medium','high','xhigh','max']);
assert.equal(listedSol.contextWindow,1050000);
assert.deepEqual(catalog.models.find(m=>m.id==='gpt-future-custom'),{id:'gpt-future-custom',name:'gpt-future-custom',known:false,reasoning:false,reasoningEfforts:[]});
assert.equal(modelCalls.length,1);
assert.equal(modelCalls[0].url,API_MODELS_ENDPOINT);
assert.equal(modelCalls[0].init.method,'GET');
assert.equal(modelCalls[0].init.redirect,'error');
assert.equal(modelCalls[0].init.credentials,'omit');
assert.equal(modelCalls[0].init.headers.authorization,'Bearer '+key2);
assert.equal(JSON.stringify(row),beforeModels,'model list must not change the selection');
for (const [failure,status,code] of [['401',401,'API_KEY_REJECTED'],['403',401,'API_KEY_REJECTED'],['429',429,'RATE_LIMITED'],['redirect',502,'MODELS_UNAVAILABLE'],['html',502,'MODELS_UNAVAILABLE']]) {
  modelsMode=failure;
  assert.deepEqual(await local({action:'models'},status),{error:code});
  assert.equal(JSON.stringify(row),beforeModels);
}
modelsMode='ok';
assert.equal(modelCalls.length,6);
assert.ok(modelCalls.every(call=>!call.init.body && call.init.headers.accept==='application/json'));

await local({action:'remove'});
assert.deepEqual(row,undefined);
assert.equal(changes,5);
assert.deepEqual(await adapter.listModels(provider),[]);
await assert.rejects(run(adapter,'gpt-6.3-astra'),{code:'MISSING_CREDENTIAL'});
assert.equal(posts.length,highPostsBefore+6);
assert.ok(!JSON.stringify(posts).includes('ambient') && !JSON.stringify(posts).includes('unrelated'));
console.log(JSON.stringify({provider,model,models:['gpt-6.3-astra','gpt-6.1-terra','gpt-future-custom'],
  url:API_RESPONSES_ENDPOINT,modelListUrl:API_MODELS_ENDPOINT,tool:'lookup',finish:chunks.at(-1).reason.kind,
  offlinePosts:posts.length,modelListCalls:modelCalls.length,redactedErrors:8,desktopMutations:changes}));

// roy.17: exercise the deployed mode-aware owner handler through the same
// Desktop forwarder and pass each public model through DSH's real catalog.
const { createModeSwitch, unifiedAdapter, MODE_RECORD, CONNECT } = await import('../lib/connect-mode.js');
const records = new Map([[API_RECORD,{kind:'api-key',key,env:{MODEL_ID:'gpt-6.3-astra'}}]]);
const privateStore = {
  async readRecord(k){return records.get(k);},
  async modifyRecord(k,fn){const next=await fn(records.get(k));if(next)records.set(k,next);return records.get(k);},
  async deleteRecord(k){records.delete(k);}
};
const switcher=createModeSwitch(()=>privateStore);
let events=0;
server=createApiHandler({credentials:privateStore,openaiProvider,modes:switcher,request:modelsRequest,
  webServer:{getOrigin:()=>origin},updated:()=>events++,
  connection:{allowsRemoteAuthorities:false,admit(){throw Error('Unexpected re-authentication');}}});
const normal={provider:CONNECT,id:'gpt-6.3-astra',name:'GPT-6.3 Astra'};
const account={listModels:async()=>[normal],resolveModel:async()=>normal,
  async prepareCall(){return {model:normal,stream:async function*(){throw Error('unexpected ChatGPT execution');}};}};
const shared=unifiedAdapter(account,switcher,{credentials:privateStore,PiAiAdapter,LlmError,resolveRetryPolicy,openaiProvider,InMemoryCredentialStore,request});
const catalogSource=readFileSync(join(root,'dsh-api-settings-controller/lib/index.js'),'utf8');
const start=catalogSource.indexOf('async function buildModelCatalog(');
const build=vm.runInNewContext(catalogSource.slice(start,catalogSource.indexOf('\n}',start)+2)+'\n;buildModelCatalog');
const directory=async()=>{
  const result=await build({
    llm:{listProviders:()=>[shared.providerInfo()],listModels:p=>shared.listModels(p),resolveModelInfo:(...a)=>shared.resolveModel(...a)},
    agentDefaultModel:{currentSelection:()=>({provider:CONNECT,model:normal.id})},
    get:()=>undefined,
  });
  assert.equal(result.failures.length,0,JSON.stringify(result.failures)); assert.equal(result.groups.length,1);
  assert.equal(result.groups[0].id,CONNECT);return result.groups[0].models;
};
const initial=await local({action:'status'});
assert.equal(initial.mode,'account');assert.equal(initial.models[0].id,normal.id);
assert.equal((await directory())[0].id,normal.id);
const oldPrepared=await shared.prepareCall(CONNECT,normal.id);
let apiState=await local({action:'mode',mode:'api',revision:initial.revision});
assert.equal(apiState.mode,'api');assert.equal((await createModeSwitch(()=>privateStore).read()).mode,'api');
await assert.rejects(Array.fromAsync(oldPrepared.stream({provider:CONNECT,model:normal.id,messages})),{code:'CONNECT_MODE_CHANGED'});
const apiID='api.'+normal.id;
assert.equal((await directory())[0].id,apiID);
assert.deepEqual(await local({action:'remove',revision:initial.revision},409),{error:'CHANGED'});
const queried=await local({action:'models',revision:apiState.revision});
assert.ok(queried.models.some(m=>m.id===normal.id));
apiState=await local({action:'select',models:[normal.id,'gpt-6.1-terra'],revision:apiState.revision});
const publicModels=await directory();assert.equal(publicModels.length,2);
assert.deepEqual(Array.from(publicModels[0].reasoning.efforts,x=>x.id),['low','medium','high','xhigh','max']);
const preparedApi=await shared.prepareCall(CONNECT,apiID);
assert.equal(preparedApi.model.id,apiID);assert.equal(preparedApi.model.provider,CONNECT);
const options={provider:CONNECT,model:apiID,reasoningEffort:'max',messages,tools};
const beforeRejected=posts.length;
for(const reasoningEffort of ['ultra','persistent','future-level','off','minimal']) {
  for (const entry of [shared,preparedApi]) await assert.rejects(Array.fromAsync(entry.stream({...options,reasoningEffort})),{code:'UNSUPPORTED_REASONING_EFFORT'});
}
assert.equal(posts.length,beforeRejected);
const stream=preparedApi.stream(options);await stream.next();
assert.equal(await local({action:'reveal',revision:apiState.revision,confirm:true}),'revealed');
assert.ok((await local({action:'reveal',revision:initial.revision,confirm:true},409)).error);
assert.deepEqual(await local({action:'mode',mode:'account',revision:apiState.revision},409),{error:'BUSY'});
const reply=await Array.fromAsync(stream);assert.equal(reply.at(-1).reason.kind,'tool-calls');
assert.equal(posts.at(-1).init.headers.authorization,'Bearer '+key);
const wire=JSON.parse(posts.at(-1).init.body);assert.equal(wire.model,normal.id);assert.equal(wire.reasoning.effort,'max');
const oldCount=posts.length;
await assert.rejects(shared.prepareCall(CONNECT,normal.id),{code:'CONNECT_MODE_CHANGED'});
const back=await local({action:'mode',mode:'account',revision:apiState.revision});
assert.equal(back.mode,'account');assert.equal((await directory())[0].id,normal.id);
assert.ok((await local({action:'reveal',revision:back.revision,confirm:true},409)).error);
await assert.rejects(Array.fromAsync(preparedApi.stream(options)),{code:'CONNECT_MODE_CHANGED'});
await assert.rejects(shared.prepareCall(CONNECT,apiID),{code:'CONNECT_MODE_CHANGED'});
assert.equal(posts.length,oldCount);assert.equal(events,3);
assert.equal(records.get(API_RECORD).key,key);assert.equal(records.get(MODE_RECORD).kind,'grant');
console.log('PASS one public Connect catalog; account → API → account; guarded stale/busy calls; exact FQ model and effort on intercepted API request');
