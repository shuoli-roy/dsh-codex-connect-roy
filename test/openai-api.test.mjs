import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { readFileSync } from 'node:fs';
import {
  API_PATH, API_PROVIDER, API_RECORD, API_MODELS_ENDPOINT, API_RESPONSES_ENDPOINT,
  createApiAdapter, createApiHandler, responsesFetch,
} from '../lib/openai-api.js';
import {
  API_MODEL_OVERLAYS, API_THINKING_LEVELS, MAX_MODELS_RESPONSE_BYTES, MAX_SELECTED_MODELS,
  describeApiModel, getSupportedThinkingLevels, isListedApiModel, normalizeSelection,
  parseOpenAIModelList, resolveApiModel, strictSelection, supportedThinkingLevels, validModel,
} from '../lib/openai-api-models.js';
import { apiEnglish, apiChinese, OpenAIKeyPanel, useConnectMode } from '../scripts/openai-api-panel.mjs';

const key = 'sk-proj-test-synthetic-only';
const key2 = 'sk-proj-test-replacement-only';
const baseModel = 'gpt-5-mini';
const remove = {action:'remove'};
const status = {action:'status'};
const host = '127.0.0.1:12345';
const origin = 'http://' + host;
const headers = {host,origin,'sec-fetch-site':'same-origin',cookie:'signed', 'content-type':'application/json'};
const zeroCost = {input:0,output:0,cacheRead:0,cacheWrite:0};
// SDK-known metadata mirrors the pinned pi-ai catalog shape. gpt-6-astra is
// deliberately stale here so the curated overlay's capacity correction is tested.
const sdkModels = [
  {id:'gpt-5-mini', name:'GPT-5 Mini', api:'openai-responses', reasoning:true, input:['text','image'], contextWindow:400000, maxTokens:128000, cost:zeroCost,
    thinkingLevelMap:{off:null,minimal:'minimal',low:'low',medium:'medium',high:'high',xhigh:null,max:null}},
  {id:'gpt-5.6-sol', name:'GPT-5.6 Sol', api:'openai-responses', reasoning:true, input:['text','image'], contextWindow:272000, maxTokens:128000, cost:zeroCost,
    thinkingLevelMap:{off:'none',minimal:null,low:'low',medium:'medium',high:'high',xhigh:'xhigh',max:'max'}},
  {id:'gpt-6-astra', name:'GPT-6 Astra (SDK)', api:'openai-responses', reasoning:true, input:['text','image'], contextWindow:272000, maxTokens:128000, cost:zeroCost,
    thinkingLevelMap:{off:null,minimal:null,low:'low',medium:'medium',high:'high',xhigh:'xhigh',max:'max'}},
  {id:'o3', name:'o3', api:'openai-responses', reasoning:true, input:['text','image'], contextWindow:200000, maxTokens:100000, cost:zeroCost,
    thinkingLevelMap:{off:null,minimal:null,low:'low',medium:'medium',high:'high',xhigh:null,max:null}},
  {id:'gpt-4', name:'GPT-4', api:'openai-responses', reasoning:false, input:['text'], contextWindow:8192, maxTokens:8192, cost:zeroCost},
  // Deliberately stale SDK capacities, corrected by API_MODEL_CAPACITY_OVERLAYS.
  {id:'gpt-5.4', name:'GPT-5.4', api:'openai-responses', reasoning:true, input:['text','image'], contextWindow:272000, maxTokens:128000, cost:zeroCost,
    thinkingLevelMap:{off:'none',minimal:null,low:'low',medium:'medium',high:'high',xhigh:'xhigh',max:null}},
  {id:'gpt-5.5', name:'GPT-5.5', api:'openai-responses', reasoning:true, input:['text','image'], contextWindow:272000, maxTokens:128000, cost:zeroCost,
    thinkingLevelMap:{off:'none',minimal:null,low:'low',medium:'medium',high:'high',xhigh:'xhigh',max:null}},
];
const sdkProvider = () => ({getModels: () => sdkModels});

const astraMeta = {id:'gpt-6.3-astra', name:'GPT-6.3 Astra', known:true, reasoning:true,
  reasoningEfforts:['low','medium','high','xhigh','max'], input:['text','image'], contextWindow:1050000, maxTokens:128000};
const terraMeta = {id:'gpt-6.1-terra', name:'GPT-6.1 Terra', known:true, reasoning:true,
  reasoningEfforts:['off','low','medium','high','xhigh','max'], input:['text','image'], contextWindow:1050000, maxTokens:128000};
const unknownMeta = id => ({id, name:id, known:false, reasoning:false, reasoningEfforts:[]});
const o3Meta = {id:'o3', name:'o3', known:true, reasoning:true, reasoningEfforts:['low','medium','high'], input:['text','image'], contextWindow:200000, maxTokens:100000};
const gpt5MiniMeta = {id:'gpt-5-mini', name:'GPT-5 Mini', known:true, reasoning:true, reasoningEfforts:['minimal','low','medium','high'], input:['text','image'], contextWindow:400000, maxTokens:128000};
const gpt56AliasMeta = {id:'gpt-5.6', name:'GPT-5.6', known:true, reasoning:true, reasoningEfforts:['off','low','medium','high','xhigh','max'], input:['text','image'], contextWindow:1050000, maxTokens:128000};
const gpt54Meta = {id:'gpt-5.4', name:'GPT-5.4', known:true, reasoning:true, reasoningEfforts:['off','low','medium','high','xhigh'], input:['text','image'], contextWindow:1050000, maxTokens:128000};
const gpt55Meta = {id:'gpt-5.5', name:'GPT-5.5', known:true, reasoning:true, reasoningEfforts:['off','low','medium','high','xhigh'], input:['text','image'], contextWindow:1050000, maxTokens:128000};

const mock = (options = {}) => {
  const rows = new Map();
  const calls = [];
  const modelRequests = [];
  let requestImpl = options.request ?? (async () => { throw Error('unexpected OpenAI model fetch'); });
  const credentials = {
    async readRecord(k) { calls.push(['read',k]);return rows.get(k); },
    async modifyRecord(k,fn) { calls.push(['write',k]);rows.set(k,await fn(rows.get(k)));return rows.get(k); },
    async deleteRecord(k) { calls.push(['delete',k]);rows.delete(k); }
  };
  const peer = {principal:{kind:'owner'},interactions:'answer',signal:new AbortController().signal};
  const connection = {allowsRemoteAuthorities:false,admit(){throw Error('Do not re-authenticate the owner');}};
  const webServer = {getOrigin:()=>origin};
  const handler = createApiHandler({connection,webServer,credentials,updated:()=>calls.push(['notify', API_PROVIDER]),
    openaiProvider: options.openaiProvider ?? sdkProvider,
    request: async (url, init) => { modelRequests.push({url,init});return requestImpl(url,init); },
    modelTimeoutMs: options.modelTimeoutMs ?? 5000});
  const post = async (data, h={}, opts={}) => {
    const req = Object.assign(Readable.from([typeof data==='string'?data:JSON.stringify(data)]),{method:'POST',url:API_PATH,headers:{...headers,...h},socket:{remoteAddress:'127.0.0.1'},...opts});
    const res = {writeHead(code,headers){this.code=code;this.headers=headers;},end(data){this.data=data;}};
    await handler(req,res,req.headers.cookie==='signed' ? (Object.hasOwn(opts,'peer') ? opts.peer : peer) : undefined);
    assert.equal(res.headers['cache-control'],'no-store');
    assert.equal(res.headers['x-content-type-options'],'nosniff');
    assert.ok(!res.data.includes(key) && !res.data.includes(key2) && !res.data.includes('upstream-secret'), 'response must never echo a key or upstream body');
    return [res.code,JSON.parse(res.data)];
  };
  return {post,calls,rows,credentials,connection,webServer,modelRequests,setRequest:fn=>{requestImpl=fn;}};
};

test('only signed, local browser peers may use any API route action',async()=>{
  const {post,calls,connection,webServer,modelRequests}=mock();
  const actions=[status,{action:'save',key},{action:'models'},{action:'select',models:['gpt-6.3-astra']},remove];
  for(const data of actions) {
    for(const h of [{origin:undefined},{origin:'null'},{origin:'https://example.com'},{host:'evil.example'},{'sec-fetch-site':'cross-site'},
      {cookie:undefined},{cookie:'wrong'},{authorization:'Bearer ignored'},{'x-forwarded-host':host},{forwarded:'proxy'},
      {'sec-fetch-site':undefined},{'sec-fetch-site':'cross-site','x-connect-desktop':'1'}]) assert.equal((await post(data,h))[0],403);
    assert.equal((await post(data,{}, {socket:{remoteAddress:'192.0.2.1'}}))[0],403);
    assert.equal((await post(data,{}, {method:'GET'}))[0],405);
    assert.equal((await post(data,{}, {url:API_PATH+'?extra'}))[0],405);
  }
  for(const peer of [{},{principal:{kind:'guest'},signal:new AbortController().signal},{principal:{kind:'owner'},signal:AbortSignal.abort()},undefined]) {
    assert.equal((await post({action:'models'},{},{peer}))[0],403);
  }
  connection.allowsRemoteAuthorities=true;
  assert.equal((await post({action:'select',models:['gpt-6.3-astra']}))[0],403);
  connection.allowsRemoteAuthorities=false;
  webServer.getOrigin=()=> 'https://remote.example';
  assert.equal((await post({action:'models'},{origin:webServer.getOrigin(),host:'remote.example'}))[0],403);
  assert.deepEqual(calls,[]);
  assert.equal(modelRequests.length,0);
});

test('bounded strict body, safe key handling and backward-compatible record reads', async()=>{
  const {post,calls,rows,credentials,modelRequests}=mock();
  const legacySave={action:'save',key,model:baseModel};
  const sixtyFourLong=Array.from({length:64},(_,i)=>'gpt-'+String(i).padStart(2,'0')+'-'+'a'.repeat(120));
  const invalid=[
    null,[],'{broken',' '.repeat(2200)+JSON.stringify(legacySave),
    {...legacySave,baseURL:'https://invalid.example'}, {...remove,model:baseModel}, {...legacySave,key:'bad'}, {...legacySave,key:key+'\n'},
    {...legacySave,key:key+' x'}, {...legacySave,key:key.repeat(30)}, {...legacySave,model:key}, {...legacySave,model:'gpt-'+key},
    {...legacySave,model:'../other'}, {action:'save',key,baseURL:'x'}, {action:'save',key,model:baseModel,extra:1}, {action:'save',key,models:[]},
    {action:'select',models:'gpt-5-mini'}, {action:'select',models:['gpt-5-mini','gpt-5-mini']}, {action:'select',models:['../other']},
    {action:'select',models:Array.from({length:MAX_SELECTED_MODELS+1},(_,i)=>'gpt-a'+i)}, {action:'select',models:sixtyFourLong},
    {action:'models',extra:1}, {action:'status',extra:1}, {action:'remove',extra:1}, {action:'unknown'}, {action:'save'},
  ];
  for(const input of invalid) assert.equal((await post(input))[0],400);
  assert.equal((await post({action:'save',key},{'content-type':'text/plain'}))[0],400);
  assert.deepEqual(calls,[]);
  assert.equal(modelRequests.length,0);

  // A stored corrupt legacy model ID does not leak and does not make the key unusable.
  rows.set(API_RECORD,{kind:'api-key',key,env:{MODEL_ID:key}});
  assert.deepEqual(await post(status),[200,{configured:true,models:[]}]);
  rows.set(API_RECORD,{kind:'api-key',key,env:{MODEL_ID:'gpt-future-custom'}});
  assert.deepEqual(await post(status),[200,{configured:true,models:[unknownMeta('gpt-future-custom')]}]);
  // Corrupt MODEL_IDS falls back to legacy MODEL_ID; invalid/duplicate entries are dropped.
  rows.set(API_RECORD,{kind:'api-key',key,env:{MODEL_IDS:'not-json',MODEL_ID:'gpt-5-mini'}});
  assert.deepEqual(await post(status),[200,{configured:true,models:[gpt5MiniMeta]}]);
  rows.set(API_RECORD,{kind:'api-key',key,env:{MODEL_IDS:JSON.stringify(['gpt-6.3-astra','gpt-6.3-astra','bad',7,'o3']),MODEL_ID:'gpt-5-mini'}});
  assert.deepEqual(await post(status),[200,{configured:true,models:[astraMeta,o3Meta]}]);
  rows.set(API_RECORD,{kind:'api-key',key,env:{MODEL_IDS:'gpt-3.5-turbo',MODEL_ID:'gpt-5-mini'}});
  assert.deepEqual(await post(status),[200,{configured:true,models:[gpt5MiniMeta]}]);

  credentials.readRecord=credentials.modifyRecord=credentials.deleteRecord=async()=>{throw Error(key);};
  for (const data of [status,{action:'save',key},remove,{action:'models'},{action:'select',models:['gpt-6.3-astra']}]) {
    assert.deepEqual(await post(data),[503,{error:'unavailable'}]);
  }
  assert.equal(modelRequests.length,0);
});

test('key-only save preserves selection; select supports multiple models and notifies once',async()=>{
  const {post,rows,calls,modelRequests}=mock();
  rows.set('llm-pi-ai/openai','existing');
  assert.deepEqual(await post(status),[200,{configured:false,models:[]}]);
  assert.deepEqual(await post({action:'save',key}),[200,{configured:true,models:[]}]);
  assert.deepEqual(rows.get(API_RECORD),{kind:'api-key',key,env:{MODEL_IDS:'[]'}});
  assert.deepEqual(await post({action:'save',key:key2,model:'o3'}),[200,{configured:true,models:[o3Meta]}]);
  assert.deepEqual(rows.get(API_RECORD),{kind:'api-key',key:key2,env:{MODEL_IDS:'["o3"]',MODEL_ID:'o3'}});
  // Replacing the key must preserve the current selection.
  const replaced=await post({action:'save',key:key2+'x'});
  assert.equal(replaced[0],200);
  assert.deepEqual(replaced[1].models,[o3Meta]);
  assert.equal(rows.get(API_RECORD).key,key2+'x');
  assert.deepEqual(rows.get(API_RECORD).env,{MODEL_IDS:'["o3"]',MODEL_ID:'o3'});

  const selected=await post({action:'select',models:['gpt-6.3-astra','gpt-6.1-terra','gpt-future-custom']});
  assert.deepEqual(selected,[200,{configured:true,models:[astraMeta,terraMeta,unknownMeta('gpt-future-custom')]}]);
  assert.deepEqual(rows.get(API_RECORD),{kind:'api-key',key:key2+'x',env:{MODEL_IDS:JSON.stringify(['gpt-6.3-astra','gpt-6.1-terra','gpt-future-custom'])}});
  assert.deepEqual(await post(status),[200,{configured:true,models:[astraMeta,terraMeta,unknownMeta('gpt-future-custom')]}]);
  // Empty selection is explicit and valid; 64 unique IDs are accepted.
  assert.deepEqual(await post({action:'select',models:[]}),[200,{configured:true,models:[]}]);
  assert.deepEqual(rows.get(API_RECORD).env,{MODEL_IDS:'[]'});
  const many=Array.from({length:MAX_SELECTED_MODELS},(_,i)=>'gpt-a'+i.toString(36));
  const savedMany=await post({action:'select',models:many});
  assert.equal(savedMany[1].models.length,MAX_SELECTED_MODELS);
  assert.deepEqual(savedMany[1].models.map(m=>m.id),many);
  assert.deepEqual(JSON.parse(rows.get(API_RECORD).env.MODEL_IDS),many);

  assert.deepEqual(await post(remove),[200,{configured:false,models:[]}]);
  assert.equal(rows.get(API_RECORD),undefined);
  assert.equal(rows.get('llm-pi-ai/openai'),'existing');
  assert.deepEqual(await post({action:'select',models:['gpt-6.3-astra']}),[409,{error:'API_KEY_REQUIRED'}]);
  assert.deepEqual(await post({action:'models'}),[409,{error:'API_KEY_REQUIRED'}]);
  assert.equal(modelRequests.length,0);
  assert.equal(calls.filter(([op])=>op==='notify').length,7);
  assert.ok(calls.every(([op,k])=>op==='notify'?k===API_PROVIDER:k===API_RECORD));
  assert.ok(calls.filter(([op])=>op==='notify').every(([,k])=>k===API_PROVIDER));
});

test('models action fetches only the official endpoint, filters/normalizes, and never mutates state',async()=>{
  const {post,calls,rows,modelRequests,setRequest}=mock();
  rows.set(API_RECORD,{kind:'api-key',key,env:{MODEL_IDS:JSON.stringify(['gpt-6.3-astra','gpt-5-mini'])}});
  const before=JSON.stringify(rows.get(API_RECORD));
  assert.deepEqual(await post(status),[200,{configured:true,models:[astraMeta,gpt5MiniMeta]}]);
  assert.equal(modelRequests.length,0,'status must not touch the models endpoint');

  const upstream={object:'list', data:[
    {id:'gpt-6.3-astra'}, {id:'gpt-6.3-astra'}, {id:'gpt-6-astra'}, {id:'gpt-5.6-sol'}, {id:'o3'}, {id:'o1-mini'}, {id:'gpt-4'},
    {id:'gpt-future-custom'}, {id:'gpt-4o'}, {id:'gpt-4o-mini-tts'}, {id:'gpt-4o-transcribe'}, {id:'gpt-4o-mini-transcribe'},
    {id:'gpt-4o-audio-preview'}, {id:'gpt-4o-realtime-preview'}, {id:'gpt-image-1'}, {id:'gpt-4o-search-preview'},
    {id:'text-embedding-3-small'}, {id:'omni-moderation-latest'}, {id:'whisper-1'}, {id:'dall-e-3'}, {id:'gpt-4o-translation'}, {id:'GPT-6.3-ASTRA'},
  ]};
  let response=upstream;
  setRequest(async (url,init)=>{
    assert.equal(url,API_MODELS_ENDPOINT);
    assert.equal(init.method,'GET');
    assert.equal(init.redirect,'error');
    assert.equal(init.credentials,'omit');
    assert.equal(init.body,undefined);
    assert.equal(init.headers.authorization,'Bearer '+key);
    assert.equal(init.headers.accept,'application/json');
    assert.ok(init.signal instanceof AbortSignal && init.signal.aborted===false);
    return new Response(JSON.stringify(response),{status:200,headers:{'content-type':'application/json'}});
  });
  const [code,data]=await post({action:'models'});
  assert.equal(code,200);
  assert.deepEqual(Object.keys(data),['models']);
  assert.deepEqual(data.models.map(m=>m.id),['gpt-4','gpt-4o','gpt-5.6-sol','gpt-6-astra','gpt-6.3-astra','gpt-future-custom','o1-mini','o3']);
  assert.deepEqual(data.models[0],{id:'gpt-4',name:'GPT-4',known:true,reasoning:false,reasoningEfforts:[],input:['text'],contextWindow:8192,maxTokens:8192});
  assert.deepEqual(data.models[2],{id:'gpt-5.6-sol',name:'GPT-5.6 Sol',known:true,reasoning:true,reasoningEfforts:['off','low','medium','high','xhigh','max'],input:['text','image'],contextWindow:1050000,maxTokens:128000});
  assert.deepEqual(data.models[3],{...astraMeta,id:'gpt-6-astra',name:'GPT-6 Astra'},'gpt-6-astra overlay corrects stale SDK capacity');
  assert.deepEqual(data.models[4],astraMeta);
  assert.deepEqual(data.models[5],unknownMeta('gpt-future-custom'));
  assert.deepEqual(data.models[6],unknownMeta('o1-mini'));
  for(const excluded of ['gpt-4o-mini-tts','gpt-4o-transcribe','gpt-4o-mini-transcribe','gpt-4o-audio-preview','gpt-4o-realtime-preview','gpt-image-1','gpt-4o-search-preview','text-embedding-3-small','omni-moderation-latest','whisper-1','dall-e-3','gpt-4o-translation','GPT-6.3-ASTRA']) assert.ok(!data.models.some(m=>m.id===excluded));
  assert.equal(modelRequests.length,1);
  assert.equal(JSON.stringify(rows.get(API_RECORD)),before);
  assert.ok(calls.every(([op])=>op==='read'));
  assert.deepEqual(await post(status),[200,{configured:true,models:[astraMeta,gpt5MiniMeta]}]);

  // Fixed, non-echoing error mapping for upstream and transport failures.
  const failures=[
    [async()=>new Response('upstream-secret incorrect key '+key,{status:401}),401,{error:'API_KEY_REJECTED'}],
    [async()=>new Response('upstream-secret forbidden '+key,{status:403}),401,{error:'API_KEY_REJECTED'}],
    [async()=>new Response('upstream-secret limited '+key,{status:429}),429,{error:'RATE_LIMITED'}],
    [async()=>new Response('upstream-secret failed '+key,{status:500}),502,{error:'MODELS_UNAVAILABLE'}],
    [async()=>new Response('',{status:307,headers:{location:'https://invalid.example'}}),502,{error:'MODELS_UNAVAILABLE'}],
    [async()=>({ok:true,status:200,redirected:true,url:API_MODELS_ENDPOINT,body:null}),502,{error:'MODELS_UNAVAILABLE'}],
    [async()=>({ok:true,status:200,redirected:false,url:'https://invalid.example/v1/models',body:null}),502,{error:'MODELS_UNAVAILABLE'}],
    [async()=>new Response('{broken '+key,{status:200}),502,{error:'MODELS_UNAVAILABLE'}],
    [async()=>new Response(JSON.stringify({data:'not-a-list'}),{status:200}),502,{error:'MODELS_UNAVAILABLE'}],
    [async()=>new Response(JSON.stringify({object:'not-list',data:[]}),{status:200}),502,{error:'MODELS_UNAVAILABLE'}],
    [async()=>new Response(JSON.stringify({data:[{id:123}]}),{status:200}),502,{error:'MODELS_UNAVAILABLE'}],
    [async()=>new Response(JSON.stringify({data:[null]}),{status:200}),502,{error:'MODELS_UNAVAILABLE'}],
    [async()=>new Response(JSON.stringify({object:'list',data:[{id:'gpt-6.3-astra',padding:'x'.repeat(MAX_MODELS_RESPONSE_BYTES+1024)}]}),{status:200}),502,{error:'MODELS_UNAVAILABLE'}],
  ];
  for(const [impl,expectedStatus,expectedBody] of failures) {
    setRequest(impl);
    assert.deepEqual(await post({action:'models'}),[expectedStatus,expectedBody]);
    assert.equal(JSON.stringify(rows.get(API_RECORD)),before);
  }
  // A text()-only response double still takes the bounded fallback path.
  setRequest(async()=>({ok:true,status:200,redirected:false,url:API_MODELS_ENDPOINT,body:null,
    text:async()=>JSON.stringify({object:'list',data:[{id:'o3'}]})}));
  assert.deepEqual(await post({action:'models'}),[200,{models:[o3Meta]}]);
  // No mutated selection, no notify during any models call.
  assert.equal(calls.filter(([op])=>op!=='read').length,0);

  // Missing/corrupt key: stable 409, and the endpoint is not contacted.
  const noKey=mock();
  assert.deepEqual(await noKey.post({action:'models'}),[409,{error:'API_KEY_REQUIRED'}]);
  noKey.rows.set(API_RECORD,{kind:'api-key',key:'not-a-key',env:{MODEL_IDS:'["o3"]'}});
  assert.deepEqual(await noKey.post({action:'models'}),[409,{error:'API_KEY_REQUIRED'}]);
  assert.equal(noKey.modelRequests.length,0);
});

test('models fetch enforces a hard deadline even when the transport ignores aborts',async()=>{
  const {post,rows,modelRequests,setRequest}=mock({modelTimeoutMs:25});
  rows.set(API_RECORD,{kind:'api-key',key,env:{MODEL_IDS:'["o3"]'}});
  setRequest(()=>new Promise(()=>{}));
  const started=Date.now();
  assert.deepEqual(await post({action:'models'}),[502,{error:'MODELS_UNAVAILABLE'}]);
  assert.ok(Date.now()-started < 2000);
  assert.equal(modelRequests.length,1);
  assert.equal(modelRequests[0].init.signal.aborted,true);
  assert.equal(rows.get(API_RECORD).env.MODEL_IDS,'["o3"]');
});

test('409 requires a saved valid key for select and models; legacy MODEL_ID remains readable',async()=>{
  const {post,rows}=mock();
  assert.deepEqual(await post({action:'select',models:['o3']}),[409,{error:'API_KEY_REQUIRED'}]);
  assert.deepEqual(await post({action:'models'}),[409,{error:'API_KEY_REQUIRED'}]);
  rows.set(API_RECORD,{kind:'api-key',key,env:{MODEL_ID:'gpt-5-mini'}});
  assert.deepEqual(await post(status),[200,{configured:true,models:[gpt5MiniMeta]}]);
  assert.deepEqual(await post({action:'select',models:['gpt-6.3-astra','gpt-6.1-terra']}),
    [200,{configured:true,models:[astraMeta,terraMeta]}]);
  assert.deepEqual(rows.get(API_RECORD),{kind:'api-key',key,env:{MODEL_IDS:'["gpt-6.3-astra","gpt-6.1-terra"]'}});
});

test('responsesFetch accepts any selected model, strips ambient headers, and rejects redirects',async()=>{
  const {post,credentials}=mock();
  await post({action:'save',key});
  await post({action:'select',models:['gpt-5-mini','gpt-6.3-astra']});
  const endpoint=API_RESPONSES_ENDPOINT;
  const payload=id=>JSON.stringify({model:id,store:false,stream:true});
  const posts=[];
  const request=async(url,opts)=>{posts.push({url,opts});return new Response('',{status:307,headers:{location:'https://invalid.example'}});};
  const f=responsesFetch(credentials,'gpt-6.3-astra',request);
  for(const url of [endpoint+'?query',endpoint+'/',endpoint.replace('https','http'),endpoint.replace('openai.com','openai.com.example')]) await assert.rejects(f(url,{method:'POST',body:payload('gpt-6.3-astra')}));
  await assert.rejects(f(endpoint,{method:'GET',body:payload('gpt-6.3-astra')}));
  await assert.rejects(f(endpoint,{method:'POST',body:payload('gpt-5-mini')}));
  await assert.rejects(f(endpoint,{method:'POST',body:JSON.stringify({model:'gpt-6.3-astra',store:false,stream:false})}));
  assert.equal(posts.length,0);
  await assert.rejects(f(endpoint,{method:'POST',body:payload('gpt-6.3-astra'),headers:{authorization:'Bearer unused',cookie:'bad'},redirect:'follow'}),e=>!String(e).includes(key));
  assert.equal(posts.length,1);
  assert.equal(posts[0].url,endpoint);
  assert.equal(posts[0].opts.redirect,'error');
  assert.equal(posts[0].opts.credentials,'omit');
  assert.equal(posts[0].opts.headers.authorization,'Bearer '+key);
  assert.equal(posts[0].opts.headers.cookie,undefined);
  // A model that is valid but not in the selection is refused before transport.
  const other=responsesFetch(credentials,'gpt-6.1-terra',request);
  await assert.rejects(other(endpoint,{method:'POST',body:payload('gpt-6.1-terra')}));
  assert.equal(posts.length,1);
  await post({action:'remove'});
  await assert.rejects(f(endpoint,{method:'POST',body:payload('gpt-6.3-astra')}));
  assert.equal(posts.length,1);
});

test('final API serializer guard refuses unsupported, omitted or clamped values before reading a key',async()=>{
  const id='gpt-6.3-astra';
  let reads=0, posts=0;
  const send=responsesFetch({readRecord:async()=>{reads++;}},id,async()=>{posts++;},undefined,'max',resolveApiModel(id));
  for(const effort of ['ultra','persistent','high','none','off',null,undefined]) {
    await assert.rejects(send(API_RESPONSES_ENDPOINT,{method:'POST',body:JSON.stringify({model:id,store:false,stream:true,reasoning:{effort}})}),/reasoning effort/);
  }
  assert.equal(reads,0);assert.equal(posts,0);
});

test('curated and SDK model metadata matches the documented effort matrices',()=>{
  const noOff=['gpt-6.3-astra','gpt-6.2-astra','gpt-6.2-sol','gpt-6-astra','gpt-6.1-sol'];
  const withOff=['gpt-6.1-terra','gpt-6-sol','gpt-6-luna','gpt-5.6'];
  assert.deepEqual(Object.keys(API_MODEL_OVERLAYS).sort(),[...noOff,...withOff].sort());
  assert.deepEqual(API_THINKING_LEVELS,['off','minimal','low','medium','high','xhigh','max']);
  for(const id of [...noOff,...withOff]) {
    const meta=resolveApiModel(id,sdkModels);
    assert.equal(meta.reasoning,true,id);
    assert.equal(meta.contextWindow,1050000,id);
    assert.equal(meta.maxTokens,128000,id);
    assert.deepEqual(meta.input,['text','image'],id);
    assert.equal(meta.known,true,id);
    assert.equal(meta.thinkingLevelMap.minimal,null,id);
    assert.deepEqual(supportedThinkingLevels(meta),noOff.includes(id)?['low','medium','high','xhigh','max']:['off','low','medium','high','xhigh','max'],id);
    assert.deepEqual(getSupportedThinkingLevels(meta),supportedThinkingLevels(meta));
    assert.ok(!('ultra' in meta.thinkingLevelMap) && !('persistent' in meta.thinkingLevelMap),id);
    assert.equal(meta.thinkingLevelMap.off,noOff.includes(id)?null:'none',id);
    assert.equal(meta.thinkingLevelMap.xhigh,'xhigh',id);
    assert.equal(meta.thinkingLevelMap.max,'max',id);
    const dto=describeApiModel(id,sdkModels);
    assert.equal(dto.known,true,id);
    assert.equal(dto.name,API_MODEL_OVERLAYS[id].name,id);
    assert.equal(dto.contextWindow,1050000,id);
    assert.ok(!dto.reasoningEfforts.includes('ultra') && !dto.reasoningEfforts.includes('persistent'),id);
  }
  // gpt-6.1-terra documents reasoning "none" while gpt-6.1-sol does not.
  assert.deepEqual(supportedThinkingLevels(API_MODEL_OVERLAYS['gpt-6.1-terra']),['off','low','medium','high','xhigh','max']);
  assert.deepEqual(supportedThinkingLevels(API_MODEL_OVERLAYS['gpt-6.1-sol']),['low','medium','high','xhigh','max']);
  // Documented defaults: GPT-6 family and GPT-5.5/5.6 default to Medium, so
  // "Provider default" must not silently become Off/none for them. Older
  // GPT-5.1/5.2/5.4 keep the provider-default Off behavior.
  for(const id of [...noOff,...withOff,'gpt-5.6-sol','gpt-5.5']) {
    if(id==='gpt-5.6-sol'||id==='gpt-5.5') {
      const fixture={...sdkModels[1],id,name:id};
      assert.equal(resolveApiModel(id,[fixture]).defaultEffort,'medium',id);
    } else assert.equal(resolveApiModel(id,sdkModels).defaultEffort,'medium',id);
  }
  assert.equal(resolveApiModel('gpt-5-mini',sdkModels).defaultEffort,undefined);
  assert.equal(describeApiModel('gpt-6.3-astra',sdkModels).defaultEffort,undefined,'UI DTO stays flat');
  // SDK-known models keep their SDK effort metadata, with documented capacity
  // corrections for GPT-5.4/5.5/5.6 and the gpt-5.6 alias.
  assert.deepEqual(describeApiModel('gpt-5-mini',sdkModels),gpt5MiniMeta);
  assert.deepEqual(describeApiModel('gpt-5.6-sol',sdkModels),{id:'gpt-5.6-sol',name:'GPT-5.6 Sol',known:true,reasoning:true,
    reasoningEfforts:['off','low','medium','high','xhigh','max'],input:['text','image'],contextWindow:1050000,maxTokens:128000});
  assert.deepEqual(describeApiModel('gpt-5.6',sdkModels),gpt56AliasMeta);
  assert.deepEqual(describeApiModel('gpt-5.4',sdkModels),gpt54Meta);
  assert.deepEqual(describeApiModel('gpt-5.5',sdkModels),gpt55Meta);
  assert.equal(resolveApiModel('gpt-5.6',sdkModels).defaultEffort,'medium');
  assert.equal(resolveApiModel('gpt-5.5',sdkModels).defaultEffort,'medium');
  assert.equal(resolveApiModel('gpt-5.4',sdkModels).defaultEffort,undefined,'GPT-5.4 defaults to Off/none');
  // Dated snapshots inherit base capabilities so a picker choice of the default
  // snapshot still shows the documented context and effort levels.
  for(const [snapshot,baseName,efforts] of [
    ['gpt-5.6-sol-2026-07-01','GPT-5.6 Sol',['off','low','medium','high','xhigh','max']],
    ['gpt-5.5-2026-04-23','GPT-5.5',['off','low','medium','high','xhigh']],
    ['gpt-5.4-2026-03-05','GPT-5.4',['off','low','medium','high','xhigh']],
  ]) {
    const meta=resolveApiModel(snapshot,sdkModels);
    assert.equal(meta.known,true,snapshot);assert.equal(meta.name,baseName,snapshot);
    assert.equal(meta.contextWindow,1050000,snapshot);assert.equal(meta.maxTokens,128000,snapshot);
    assert.deepEqual(describeApiModel(snapshot,sdkModels).reasoningEfforts,efforts,snapshot);
  }
  assert.equal(resolveApiModel('gpt-5.5-2026-04-23',sdkModels).defaultEffort,'medium');
  assert.equal(resolveApiModel('gpt-5.4-2026-03-05',sdkModels).defaultEffort,undefined);
  assert.deepEqual(describeApiModel('gpt-6-astra',sdkModels),{...astraMeta,id:'gpt-6-astra',name:'GPT-6 Astra'});
  assert.deepEqual(describeApiModel('o3',sdkModels),o3Meta);
  assert.deepEqual(describeApiModel('gpt-4',sdkModels),{id:'gpt-4',name:'GPT-4',known:true,reasoning:false,reasoningEfforts:[],input:['text'],contextWindow:8192,maxTokens:8192});
  // Unknown IDs stay safe: name=id, no context or effort metadata is presented.
  assert.deepEqual(describeApiModel('gpt-future-custom',sdkModels),unknownMeta('gpt-future-custom'));
  const unknown=resolveApiModel('gpt-future-custom',sdkModels);
  assert.equal(unknown.known,false);
  assert.equal(unknown.reasoning,false);
  assert.equal(unknown.contextWindow,32768);
  assert.equal(unknown.maxTokens,4096);
  // Ultra/persistent never leak in from an injected SDK map either.
  const injected=resolveApiModel('gpt-5.6-sol',[{...sdkModels[1],thinkingLevelMap:{...sdkModels[1].thinkingLevelMap,ultra:'ultra',persistent:'persistent'}}]);
  assert.ok(!('ultra' in injected.thinkingLevelMap) && !('persistent' in injected.thinkingLevelMap));
  assert.deepEqual(supportedThinkingLevels(injected),['off','low','medium','high','xhigh','max']);
});

test('model ID, list filtering, parsing and selection validation stay strict',()=>{
  for(const id of ['gpt-6.3-astra','gpt-5-mini','gpt-4o','o1','o3','o4-mini','gpt-future-custom']) assert.equal(validModel(id),true,id);
  for(const id of ['','GPT-6.3-ASTRA','chatgpt-4o-latest','gpt-','o0','gpt-sk-evil',key,'gpt-4o?x','https://api.openai.com/v1/models','gpt-'+'a'.repeat(125),null,42]) assert.equal(validModel(id),false,String(id));
  for(const id of ['gpt-6.3-astra','o3','gpt-4o','gpt-5.3-codex','gpt-4o-mini']) assert.equal(isListedApiModel(id),true,id);
  for(const id of ['gpt-4o-mini-tts','gpt-4o-transcribe','gpt-4o-mini-transcribe','gpt-4o-translation','gpt-4o-audio-preview','gpt-4o-realtime-preview','gpt-image-1','gpt-4o-search-preview','o3-deep-research','o4-mini-deep-research','text-embedding-3-small','omni-moderation-latest','whisper-1','dall-e-3']) assert.equal(isListedApiModel(id),false,id);
  for(const bad of [null,{},[],{object:'not-list',data:[]},{data:'x'},{data:[null]},{data:[{id:3}]}]) assert.throws(()=>parseOpenAIModelList(bad),TypeError);
  assert.deepEqual(parseOpenAIModelList({object:'list',data:[{id:'o3'},{id:'gpt-6.3-astra'},{id:'o3'},{id:'gpt-4o-mini-tts'},{id:'gpt-future-custom'}]}),
    ['gpt-6.3-astra','gpt-future-custom','o3']);
  const many=Array.from({length:600},(_,i)=>'gpt-m'+String(i).padStart(4,'0'));
  const parsed=parseOpenAIModelList({data:many.map(id=>({id}))});
  assert.equal(parsed.length,512);
  assert.deepEqual(parsed,[...parsed].sort());
  assert.deepEqual(strictSelection([]),[]);
  assert.equal(strictSelection(Array.from({length:MAX_SELECTED_MODELS},(_,i)=>'gpt-a'+i)).length,MAX_SELECTED_MODELS);
  assert.equal(strictSelection(Array.from({length:MAX_SELECTED_MODELS+1},(_,i)=>'gpt-a'+i)),undefined);
  assert.equal(strictSelection(['o3','o3']),undefined);
  assert.equal(strictSelection(['o3','../bad']),undefined);
  assert.equal(strictSelection('o3'),undefined);
  assert.deepEqual(normalizeSelection(['o3','bad','o3',7,'gpt-6.3-astra','o3']),['o3','gpt-6.3-astra']);
});

// Minimal fakes of DSH's PiAiAdapter and pi-ai's Responses effort mapping, used
// to exercise createApiAdapter without the installed runtime. The real pinned
// pi-ai serializer is covered by scripts/check-desktop-api.mjs and by the
// optional test/openai-api-payload.test.mjs.
class FakeLlmError extends Error { constructor(message, code) { super(message); this.code = code; } }
const LEVEL_ORDER=['off','minimal','low','medium','high','xhigh','max'];
const levelsFor=model=>{
  if(!model?.reasoning) return ['off'];
  return LEVEL_ORDER.filter(level=>{
    const mapped=model.thinkingLevelMap?.[level];
    if(mapped===null) return false;
    if(level==='xhigh'||level==='max') return mapped!==undefined;
    return true;
  });
};
const FakePiAiAdapter=()=>class {
  constructor(config){this.config=config;}
  async resolveModel(provider,id) {
    const model=this.config.profiles().get(provider)?.piProvider.getModels().find(item=>item.id===id);
    if(!model) throw new FakeLlmError('Unknown model','UNKNOWN_MODEL');
    return {provider,id,name:model.name,inputModalities:[...model.input],context:{contextWindow:model.contextWindow},
      ...(model.reasoning?{reasoning:{efforts:levelsFor(model).map(level=>({id:level,name:level.charAt(0).toUpperCase()+level.slice(1)}))}}:{})};
  }
  async listModels(provider) {
    return this.config.profiles().get(provider).piProvider.getModels().map(model=>({provider,id:model.id,name:model.name,inputModalities:[...model.input]}));
  }
  async *stream(options) {
    const profile=this.config.profiles().get(options.provider);
    const model=profile.piProvider.getModels().find(item=>item.id===options.model);
    if(!model) throw new FakeLlmError('Unknown model','UNKNOWN_MODEL');
    if(options.reasoningEffort!==undefined && !levelsFor(model).includes(options.reasoningEffort)) throw new FakeLlmError('Unsupported effort','UNSUPPORTED_REASONING_EFFORT');
    const reasoning=options.reasoningEffort==='off'?undefined:options.reasoningEffort;
    const stream=profile.piProvider.streamSimple(model,{messages:options.messages??[]},{...options,reasoning});
    for await (const chunk of stream) yield chunk;
  }
};
const FakeOpenAIProvider=()=>({
  getModels:()=>sdkModels,
  streamSimple(model,context,options) {
    const payload={model:model.id,stream:true,store:false};
    if(model.reasoning) {
      if(options.reasoning!==undefined) payload.reasoning={effort:model.thinkingLevelMap?.[options.reasoning]??options.reasoning};
      else if(model.thinkingLevelMap?.off!==null) payload.reasoning={effort:model.thinkingLevelMap?.off??'none'};
    }
    const send=options.fetch;
    return (async function*(){
      const response=await send(API_RESPONSES_ENDPOINT,{method:'POST',body:JSON.stringify(payload),headers:{authorization:'Bearer '+options.apiKey},signal:options.signal});
      await response.body?.cancel?.();
      yield {type:'finish',reason:{kind:'stop'}};
    })();
  }
});

test('adapter lists every selected model, exposes only supported efforts, and enforces selection',async()=>{
  let row={kind:'api-key',key,env:{MODEL_IDS:JSON.stringify(['gpt-6.3-astra','gpt-6.1-terra','gpt-future-custom'])}};
  const credentials={async readRecord(k){assert.equal(k,API_RECORD);return row;}};
  const requests=[];
  const request=async(url,init)=>{requests.push({url,init});return new Response('',{status:200});};
  const adapter=createApiAdapter({credentials,PiAiAdapter:FakePiAiAdapter(),LlmError:FakeLlmError,resolveRetryPolicy:()=>({}),InMemoryCredentialStore:class {},openaiProvider:FakeOpenAIProvider,request});
  assert.deepEqual(await adapter.listModels(API_PROVIDER),[
    {provider:API_PROVIDER,id:'gpt-6.3-astra',name:'GPT-6.3 Astra',inputModalities:['text','image']},
    {provider:API_PROVIDER,id:'gpt-6.1-terra',name:'GPT-6.1 Terra',inputModalities:['text','image']},
    {provider:API_PROVIDER,id:'gpt-future-custom',name:'gpt-future-custom',inputModalities:['text']},
  ]);
  const astra=await adapter.resolveModel(API_PROVIDER,'gpt-6.3-astra');
  assert.deepEqual(astra.reasoning.efforts.map(e=>e.id),['low','medium','high','xhigh','max']);
  assert.equal(astra.reasoning.defaultEffort,'medium');
  assert.equal(astra.context.contextWindow,1050000);
  for(const effort of astra.reasoning.efforts) assert.ok(!['ultra','persistent'].includes(effort.id));
  const terra=await adapter.resolveModel(API_PROVIDER,'gpt-6.1-terra');
  assert.deepEqual(terra.reasoning.efforts.map(e=>e.id),['off','low','medium','high','xhigh','max']);
  assert.equal(terra.reasoning.defaultEffort,'medium');
  const custom=await adapter.resolveModel(API_PROVIDER,'gpt-future-custom');
  assert.equal(custom.reasoning,undefined);
  assert.equal(custom.context.contextWindow,32768);

  const run=(id,extra={})=>Array.fromAsync(adapter.stream({provider:API_PROVIDER,model:id,messages:[{role:'user',content:[{type:'text',text:'offline'}]}],...extra}));
  const sent=()=>JSON.parse(requests.at(-1).init.body);
  for(const effort of ['high','max','xhigh']) {
    const chunks=await run('gpt-6.3-astra',{reasoningEffort:effort});
    assert.equal(chunks.at(-1).reason.kind,'stop');
    assert.equal(sent().reasoning.effort,effort);
    assert.equal(sent().model,'gpt-6.3-astra');
    assert.equal(requests.at(-1).url,API_RESPONSES_ENDPOINT);
    assert.equal(requests.at(-1).init.redirect,'error');
    assert.equal(requests.at(-1).init.headers.authorization,'Bearer '+key);
    assert.ok(!requests.at(-1).init.body.includes(key));
  }
  const before=requests.length;
  for(const unsupported of ['off','minimal','ultra','persistent']) {
    await assert.rejects(run('gpt-6.3-astra',{reasoningEffort:unsupported}),e=>e instanceof FakeLlmError&&e.code==='UNSUPPORTED_REASONING_EFFORT');
  }
  assert.equal(requests.length,before,'unsupported efforts must not reach the network');
  await run('gpt-6.1-terra',{reasoningEffort:'off'});
  assert.equal(sent().reasoning.effort,'none');
  await run('gpt-6.1-terra',{reasoningEffort:'max'});
  assert.equal(sent().reasoning.effort,'max');
  await run('gpt-future-custom');
  assert.equal(sent().reasoning,undefined);
  assert.equal(sent().model,'gpt-future-custom');
  // A model that is valid but unselected is refused; changing selection disables it.
  await assert.rejects(run('gpt-5-mini'),e=>e.code==='MISSING_CREDENTIAL');
  row={kind:'api-key',key,env:{MODEL_IDS:JSON.stringify(['gpt-5-mini'])}};
  await assert.rejects(run('gpt-6.3-astra'),e=>e.code==='MISSING_CREDENTIAL');
  await run('gpt-5-mini');
  assert.equal(sent().model,'gpt-5-mini');
  assert.equal(sent().reasoning,undefined,'gpt-5-mini has no Off level and sends no reasoning');
  row=undefined;
  assert.deepEqual(await adapter.listModels(API_PROVIDER),[]);
  await assert.rejects(run('gpt-5-mini'),e=>e.code==='MISSING_CREDENTIAL');
});

test('generated integration owns the bilingual API panel but no quota UI, extra tool or default mutation',()=>{
  const load=name=>readFileSync(new URL('../lib/'+name+'.js',import.meta.url),'utf8');
  const client=load('client'),host=load('index');
  assert.deepEqual(Object.keys(apiEnglish),Object.keys(apiChinese));
  for(const locale of [apiEnglish,apiChinese]) assert.ok(client.includes(JSON.stringify(locale)));
  assert.ok(client.includes(String(OpenAIKeyPanel)));
  assert.match(client,/connectionPanel\('account'\)/);
  assert.match(client,/connectionPanel\('models'\)/);
  assert.ok(client.includes(String(useConnectMode)));
  assert.match(String(useConnectMode),/redirect:'error'/);
  assert.match(String(OpenAIKeyPanel),/type:'password'/);
  assert.match(String(OpenAIKeyPanel),/confirm \? btn\('apiConfirm'/);
  assert.match(String(OpenAIKeyPanel),/submit\('models'\)/);
  assert.match(String(useConnectMode),/action === 'select'/);
  assert.match(String(useConnectMode),/payload.key = secret.current/);
  assert.doesNotMatch(String(OpenAIKeyPanel)+String(useConnectMode),/localStorage|sessionStorage|console\.|configScope|defaultModel|model:model|UsageLimits|quotaBar|ProgressBar/);
  assert.doesNotMatch(JSON.stringify(apiEnglish).toLowerCase(),/remaining quota|api usage|usage bar|quota bar/);
  assert.doesNotMatch(JSON.stringify(apiChinese),/剩余额度|用量条|（可选）/);
  assert.doesNotMatch(client,/OpenAI API · Connect/);
  assert.match(host,/registerAdapter\(\[OPENAI_CODEX_PROVIDER\], unifiedAdapter/);
  assert.doesNotMatch(host,/registerAdapter\(\[API_PROVIDER\]/);
  assert.match(host,/web\.emit\('llm\/models-updated',OPENAI_CODEX_PROVIDER\)/);
  assert.match(host,/createApiHandler\(\{/);
  assert.doesNotMatch(load('openai-api'),/ctx\.tools|process\.env|OPENAI_API_KEY|defaultModel/);
  assert.match(readFileSync(new URL('../scripts/openai-api-panel.mjs',import.meta.url),'utf8'),/apiFetch/);
});
