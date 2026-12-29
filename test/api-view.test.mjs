import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { randomUUID } from 'node:crypto';
import { API_RECORD, API_PATH, createApiHandler, providerContext, responsesFetch } from '../lib/openai-api.js';
import { createModeSwitch, MODE_RECORD } from '../lib/connect-mode.js';

const key='sk-'+randomUUID();
function ownerPage() {
  const state={reads:0,mode:'api',revision:randomUUID()};
  const credentials={async readRecord(id) {
    if(id===MODE_RECORD) return {kind:'grant',payload:{mode:state.mode,revision:state.revision}};
    assert.equal(id,API_RECORD); state.reads++; state.onRead?.();
    if(state.fail)throw Error(key);
    return {kind:'api-key',key};
  }};
  const modes=createModeSwitch(()=>credentials);
  const browserPeer={principal:{kind:'owner'},interactions:'answer',signal:new AbortController().signal};
  const connection={browserPeer,allowsRemoteAuthorities:false,admit(){throw Error('Unexpected re-authentication');}};
  const host='127.0.0.1:12345',origin='http://'+host;
  const handler=createApiHandler({credentials,modes,webServer:{getOrigin:()=>origin},connection,request(){throw Error('no network');}});
  const post=async(changes={},headers={},ip='127.0.0.1')=>{
    const data={action:'reveal',revision:state.revision,confirm:true,...changes};
    const req=Object.assign(Readable.from([JSON.stringify(data)]),{url:API_PATH,method:'POST',socket:{remoteAddress:ip},headers:{origin,host,cookie:'mock','sec-fetch-site':'same-origin','x-connect-reveal':'1','content-type':'application/json',...headers}});
    let status,content;
    await handler(req,{writeHead(code,h){status=code;assert.equal(h['cache-control'],'no-store');},end(raw){content=raw;}},connection.browserPeer);
    if (data.action!=='reveal'||status!==200) assert.ok(!content.includes(key));
    return {status,body:JSON.parse(content)};
  };
  return {state,post,connection,modes};
}
test('reveal needs local signed browser, API mode, current fence, explicit confirm and exact payload',async()=>{
  const {state,post,connection,modes}=ownerPage();
  for(const data of [{confirm:false},{confirm:undefined},{revision:undefined},{revision:'old'},{id:'other'}]) assert.notEqual((await post(data)).status,200);
  for(const h of [{'x-connect-reveal':undefined},{origin:'null'},{cookie:undefined},{'x-forwarded-for':'127.0.0.1'},{authorization:'untrusted'},{via:'relay'},{'x-real-ip':'127.0.0.1'},{'proxy-authorization':'test'}])assert.notEqual((await post({},h)).status,200);
  assert.equal((await post({}, {}, '192.0.2.1')).status,403);
  state.mode='account';assert.equal((await post()).status,409);state.mode='api';
  const peer=connection.browserPeer;connection.browserPeer=undefined;assert.equal((await post()).status,403);connection.browserPeer=peer;
  assert.equal(state.reads,0);
  const ok=await post();assert.equal(ok.status,200);assert.deepEqual(Object.keys(ok.body),['key']);assert.ok(ok.body.key===key);
  assert.equal((await post({action:'status',revision:undefined,confirm:undefined})).status,200);
  state.onRead=()=>{state.revision=randomUUID();};assert.equal((await post()).status,409);
  const controller=new AbortController();peer.signal=controller.signal;
  state.onRead=()=>controller.abort();assert.equal((await post()).status,403);
  state.onRead=null;peer.signal=new AbortController().signal;state.fail=true;assert.equal((await post()).status,503);
  const release=await modes.enter('api',state.revision);assert.ok(release);release();
});
test('dynamic DSH instructions and active tools survive projection; user data stays user data',()=>{
  const user={role:'user',content:'never promote me'};
  const before={systemPrompt:'start',tools:[{name:'old'}],messages:[user,{role:'system',content:[{type:'text',text:'next'}],toolsRemoved:[{name:'old'}],toolsAdded:[{name:'new'}]},{role:'system',content:'last'}]};
  const original=structuredClone(before);
  assert.deepEqual(providerContext(before),{systemPrompt:'start\n\nnext\n\nlast',tools:[{name:'new'}],messages:[user]});
  assert.deepEqual(before,original);
  assert.throws(()=>providerContext({messages:[{role:'system',content:[{type:'image'}]}]}));
});
test('HTTP diagnostics only expose a fixed reason, never the response body or credential',async()=>{
  const model='gpt-6.3-astra';
  for (const [data,expected] of [[{code:'context_length_exceeded'},'context'],[{param:'input[1].id'},'history'],[{param:'tools[0]'},'tools'],[{param:'reasoning.effort'},'effort'],[{code:'model_not_found'},'model'],[{code:key},undefined]]) {
    let code,kind;
    const send=responsesFetch({readRecord:async()=>({kind:'api-key',key,env:{MODEL_ID:model}})},model,async()=>Response.json({error:{...data,message:key}},{status:400}),(n,k)=>{code=n;kind=k;});
    await assert.rejects(send('https://api.openai.com/v1/responses',{method:'POST',body:JSON.stringify({model,store:false,stream:true})}),e=>!String(e).includes(key));
    assert.equal(code,400);assert.equal(kind,expected);
  }
});
