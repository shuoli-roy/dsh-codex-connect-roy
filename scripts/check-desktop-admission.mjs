/** Offline scope/admission regression. Mount the installed rc.1/rc.2 Connection and Desktop
 * in an isolated context. No listener, credential file, browser or provider. */
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { Readable } from 'node:stream';
import vm from 'node:vm';
import { API_PATH, createApiHandler } from '../lib/openai-api.js';
import { createModeSwitch } from '../lib/connect-mode.js';

assert.ok(process.versions.electron && process.env.DSH_INSTALL_DIR);
globalThis.fetch=async()=>assert.fail('network disabled');
const load=createRequire(resolve(process.env.DSH_INSTALL_DIR,'package.json'));
const {Context}=load('@deepseek-ai/cordis');
const app=new Context(), origin='http://127.0.0.1:19248';
const source=readFileSync(new URL('../lib/index.js',import.meta.url),'utf8');
const between=(a,b)=>{
  const i=source.indexOf(a), j=source.indexOf(b,i);
  assert.ok(i>=0 && j>i,a); return source.slice(i,j);
};
const region=name=>between(`//#region src/${name}.ts`,'//#endregion');
const routes=new Map(), records=new Map();
const store={readRecord:async key=>records.get(key),modifyRecord:async(key,operation)=>records.set(key,await operation(records.get(key)))};
const secret=randomBytes(32).toString('base64url');
let privateReads=0;
try {
  app.provide('credentials',store);
  app.provide('webServer',{getOrigin:()=>origin,register(route){routes.set(route.path,route);return ()=>routes.delete(route.path);}});
  await app.plugin(load('@deepseek-ai/dsh-client-connection')).await();
  await app.plugin(load('@deepseek-ai/dsh-host-authentication-desktop'),{readSecret:()=>secret}).await();
  const noninteractive=app.connection.createPeer({principal:{kind:'owner'},interactions:'none'});
  app.connection.authentication.register({authenticate:req=>req.headers.cookie==='fixture=api'?noninteractive:undefined});
  // Execute the release's actual ctx.inject blocks, not privileged root calls.
  const code=['auth-paths','trusted-origins','fast-mode','fast-mode-paths','proxy-paths','proxy-routes',
    'model-contract','model-roster','model-routes','model-roster-routes','image-assets-contract','image-asset-routes'].map(region).join('\n')
    + '\n' + between("ctx.inject(['credentials','webServer','connection']",'registerImageHandleBridge(ctx,')
    + '\n' + between('ctx.inject(["webServer"], (webCtx)', 'let stopped = false;');
  await app.plugin({apply(ctx){
    vm.runInNewContext(code,{
      ctx,API_PATH,createApiHandler,AbortSignal,AbortController,URL,Buffer,TextDecoder,clearTimeout,
      openaiProvider:()=>({getModels:()=>[]}),openaiCodexProvider:()=>({getModels:()=>[]}),
      connectModes:createModeSwitch(()=>store),quota:{invalidate(){}},config:{},configValue:v=>v,
      credentials:{captureActiveAccount:async()=>({accounts:async()=>[]}),accounts:async()=>[]},
      OPENAI_CODEX_PROVIDER:'openai-codex',openAICodexAuthStatus:async()=>({authenticated:false}),
      trustedOrigins:{has:async()=>false},fastMode:undefined,proxyManager:{},resolveProviderProxyUrl:()=>undefined,
      resolveCatalog:async()=>{privateReads++;return [{id:'private-fixture'}];},imageAssets:{},
      modelOperations:{read:async()=>({status:200,body:{ids:['private-fixture']}})},
    });
  }}).await();
  const path='/plugins/dsh-codex-connect/models', account=path+'/account-models';
  const desktop='dsh-desktop-session='+secret;
  const call=async (target,cookie=desktop,body,extra={})=>{
    const url=new URL(target,origin),route=routes.get(url.pathname);
    assert.ok(route,target);
    const method=body?'POST':'GET';
    const headers={host:url.host,cookie,'content-type':'application/json',...extra};
    const socket={remoteAddress:'127.0.0.1',destroyed:false};
    const admission=app.bail('webserver/authorize',{headers,method,url,transport:'http',socket},route.auth??'required');
    if(admission.kind==='deny')return {status:admission.status};
    let status,value;
    await route.handler(Object.assign(Readable.from(body?[JSON.stringify(body)]:[]),{headers,socket,method,url:target}),{
      writeHead(n,h){status=n;assert.equal(h['cache-control'],'no-store');},end(text){value=JSON.parse(text);},
    },admission.peer);
    return {status,value};
  };
  const ours=[...routes.keys()].filter(p=>p.startsWith('/plugins/dsh-'));
  assert.equal(ours.length,16);
  assert.deepEqual(ours.filter(p=>routes.get(p).auth==='anonymous'),[path]);
  const bundled=await call(path,'');
  assert.equal(bundled.status,200);assert.equal(privateReads,0);
  assert.ok(!JSON.stringify(bundled.value).includes('private-fixture'));
  for(const p of ours.filter(p=>p!==path)) {
    const body=/\/(login|callback|logout|cancel|test|detect|clear|check|openai-api)$/.test(p)?{action:'status'}:undefined;
    assert.equal((await call(p,'',body)).status,401,p);
    assert.equal((await call(p,'fixture=api',body)).status,403,p);
  }
  assert.equal(privateReads,0);
  assert.equal((await call(account+'/catalog')).value[0].id,'private-fixture');
  assert.equal((await call(account)).status,200);
  assert.equal((await call(account,desktop,undefined,{origin:'https://other.invalid'})).status,403);
  assert.equal((await call('/plugins/dsh-openai-codex/auth/status')).value.status,'signed-out');
  assert.equal((await call('/plugins/dsh-openai-codex/auth/accounts')).status,200);
  assert.equal((await call('/plugins/dsh-openai-codex/fast-mode?sessionId=test')).status,200);
  const initial=await call(API_PATH,desktop,{action:'status'});
  assert.equal(initial.status,200);assert.equal(initial.value.mode,'account');
  const api=await call(API_PATH,desktop,{action:'mode',revision:initial.value.revision,mode:'api'});
  assert.equal(api.value.mode,'api');
  assert.equal((await call(API_PATH,desktop,{action:'mode',revision:api.value.revision,mode:'account'})).value.mode,'account');
console.log('PASS Desktop owner (rc.1/rc.2): account/status, model roster and catalog, Fast Mode, account → API → account. 15 protected handlers deny missing and noninteractive credentials; 1 public bundled catalog.');
} finally {await app.fiber.dispose();}
