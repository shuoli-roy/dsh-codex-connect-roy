/** Offline integration only: run with Electron in Node mode and this installation's DSH_INSTALL_DIR.
 * The SDK and ASAR are read-only. An isolated Cordis context mounts only LLM.
 * A synthetic account and an intercepted SSE transport exercise the production wire encoder.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { zstdDecompressSync } from 'node:zlib';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createRequire, stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';
import * as discovery from '../lib/model-refresh.js';

assert.ok(process.versions.electron && process.env.DSH_INSTALL_DIR && process.env.CONNECT_TEST_PI_DIR);
globalThis.fetch = async () => { throw Error('Network disabled'); };
const hostRoot = resolve(process.env.DSH_INSTALL_DIR, '..');
const pi = process.env.CONNECT_TEST_PI_DIR;
const text = path => readFileSync(path,'utf8');
const readHost = (pkg, file) => text(join(hostRoot, pkg, file));
const load = path => import(pathToFileURL(path).href);
const host = text(new URL('../lib/index.js', import.meta.url));
const { PiAiAdapter } = await load(join(hostRoot,'dsh-llm-pi-ai/lib/index.js'));
const { LlmRuntime, LlmError, ReasoningEffortId, resolveRetryPolicy } = await load(join(hostRoot,'dsh-llm/lib/index.js'));
const { Context } = createRequire(join(process.env.DSH_INSTALL_DIR,'package.json'))('@deepseek-ai/cordis');
// The declared target is 0.4.0-rc.1. Keep this offline check runnable on the
// later 0.4.0-rc.2 desktop host the plugin's semver range also admits.
const dshVersion = JSON.parse(readHost('dsh-llm-pi-ai','package.json')).version;
assert.ok(['0.4.0-rc.1','0.4.0-rc.2'].includes(dshVersion), `Unsupported DSH host ${dshVersion}`);
assert.equal(JSON.parse(text(join(pi,'package.json'))).version,'0.85.1');
const { openaiCodexProvider } = await load(join(pi,'dist/providers/openai-codex.js'));
const { InMemoryCredentialStore, defaultProviderAuthContext } = await load(join(pi,'dist/index.js'));
const region = id => {
  const start = host.indexOf(`//#region src/${id}.ts`);
  assert.ok(start !== -1, id);
  return host.slice(start,host.indexOf('//#endregion',start));
};
const provider='openai-codex', id='gpt-6.3-astra';
const levels=['low','medium','high','xhigh','max'];
const extended=['ultra','persistent'];
let selected=[id], identity='alpha', supported=[...levels,...extended], cached=true, rejectOnce=false;
const synthetic = () => {
  const descriptor={ id, name:'GPT-6.3-Astra', visibility:'list',contextWindow:272000,reasoningLevels:supported,defaultReasoningLevel:'ultra' };
  const roster = cached ? discovery.decodeStoredRoster({ids:[id],models:[descriptor],checkedAt:10,clientVersion:'0.177.1'})
    : discovery.normalizeRoster({models:[{slug:id,visibility:'list',display_name:descriptor.name,context_window:descriptor.contextWindow,supported_reasoning_levels:supported.map(effort=>({effort}))}]},20,'0.177.1');
  return discovery.ownRoster(roster,identity);
};
const posted=[];
let attempts=0, authReads=0;
const offline = async (url, init) => {
  attempts++;
  assert.equal(String(url),'https://chatgpt.com/backend-api/codex/responses');
  assert.equal(init.method,'POST');
  const body = JSON.parse((typeof init.body === 'string' ? init.body : zstdDecompressSync(init.body).toString('utf8')));
  posted.push({session:body.prompt_cache_key,effort:body.reasoning?.effort,model:body.model,fast:body.service_tier});
  assert.equal(body.store,false); assert.equal(body.stream,true);
  assert.ok([undefined,'none','minimal',...levels].includes(body.reasoning?.effort));
  if (rejectOnce) {
    rejectOnce=false;
    return Response.json({error:{message:'Invalid value for reasoning.effort',type:'invalid_request_error',param:'reasoning.effort'}},{status:400});
  }
  const item={type:'message',id:'msg_offline',role:'assistant',content:[{type:'output_text',text:'fixture'}]};
  const events=[
    {type:'response.output_item.added',output_index:0,item:{...item,status:'in_progress',content:[]}},
    {type:'response.output_item.done',output_index:0,item},
    {type:'response.completed',response:{status:'completed',output:[item],usage:{input_tokens:4,output_tokens:1,total_tokens:5}}},
  ];
  return new Response(events.map(event=>'data: '+JSON.stringify(event)+'\n\n').join(''),{headers:{'content-type':'text/event-stream'}});
};
const { providerContext } = await import('../lib/openai-api.js');
const context = vm.createContext({ ...discovery, providerContext, PiAiAdapter, LlmError, ReasoningEffortId, resolveRetryPolicy,
  openaiCodexProvider, InMemoryCredentialStore, defaultProviderAuthContext, AsyncLocalStorage,
  OPENAI_CODEX_PROVIDER:provider, OPENAI_CODEX_RESERVE_MODEL:'gpt-reserve', OPENAI_CODEX_RESERVE_NORMAL_MODEL:'gpt-5.6-luna',
  deepEqualJson:(a,b)=>JSON.stringify(a)===JSON.stringify(b), accountKey$1:key=>key,
  readOpenAICodexRequestAuth:async()=>{authReads++;return { accountId:identity,access:'synthetic.'+Buffer.from(JSON.stringify({'https://api.openai.com/auth':{chatgpt_account_id:'synthetic'}})).toString('base64url')+'.test' };},
  // Exercise the normal provider hook. Never construct an actual credential store or dispatcher.
  withCodexDiagnosticFetch:options=>options.fetch ? options : {...options,fetch:offline},
  fetch:offline, streamWithCodexRequestDiagnostics:(stream,options)=>stream(options),
});
const api = vm.runInContext(['pi-context','model-contract','native-compaction','adapter'].map(region).join('\n')+'\n;({createOpenAICodexAdapter})',context);
const adapter = api.createOpenAICodexAdapter({},undefined,{isEnabled:session=>session==='fast'},()=>selected,undefined,undefined,undefined,undefined,()=>false,undefined,()=>false,undefined,async()=>synthetic());
const { unifiedAdapter, createModeSwitch } = await import('../lib/connect-mode.js');
const { openaiProvider } = await load(join(pi,'dist/providers/openai.js'));
const protectedAdapter = unifiedAdapter(adapter,createModeSwitch(()=>undefined),{PiAiAdapter,LlmError,resolveRetryPolicy,openaiProvider,InMemoryCredentialStore});
const app = new Context();
try {
await app.plugin(LlmRuntime).await();
const llm=app.llm;
llm.registerAdapter([provider],protectedAdapter);
for(const fromCache of [true,false]) {
  cached=fromCache;
  const info=await llm.resolveModelInfo(provider,id);
  assert.deepEqual(Array.from(info.reasoning.efforts,e=>e.id),levels);
  assert.equal(info.reasoning.defaultEffort,undefined);
}
cached=true;
const catalogJs = readHost('dsh-api-settings-controller','lib/index.js');
const catStart=catalogJs.indexOf('async function buildModelCatalog(');
const catEnd=catalogJs.indexOf('\n}',catStart);
assert.ok(catStart>0 && catEnd>catStart);
const buildCatalog=vm.runInNewContext(catalogJs.slice(catStart,catEnd+2)+'\n;buildModelCatalog');
const saved=Object.freeze({provider,model:id,reasoningEffort:'ultra'});
const catalog=await buildCatalog({
  llm, agentDefaultModel:{currentSelection:()=>saved},
  get:()=>undefined,
});
assert.equal(catalog.failures.length,0,JSON.stringify(catalog.failures));
assert.deepEqual(Array.from(catalog.groups[0].models[0].reasoning.efforts,e=>e.id),levels);
const modelSelect=readHost('dsh-client-ui-model-selection','src/client/ModelSelect.tsx');
assert.match(modelSelect,/offered\.map\(\(effort: ModelReasoningEffort\)[\s\S]+?effort: effort\.id,\s+label: effort\.name/);
assert.match(modelSelect,/chooseEffort\(level\.effort\)/);
// Execute the two pure sections of the installed DSH picker against the actual
// catalog. No browser, profile or session is started. The stale caption is
// distinct from an advertised option and must not be silently re-selected.
const rows=modelSelect.slice(modelSelect.indexOf('const currentChoice ='),modelSelect.indexOf('const { pending } = state'));
const choose=modelSelect.slice(modelSelect.indexOf('const chooseEffort ='),modelSelect.indexOf('const waiting = currentChoice'));
const submitted=[];
const choiceContext={choices:[{model:catalog.groups[0].models[0],group:{id:provider}}],selectedIndex:0,
  OFF_HIDDEN_PROVIDERS:new Set(),state:{current:saved},submit:s=>submitted.push(s),useMemo:f=>f(),t:k=>k};
const picker=vm.runInNewContext(stripTypeScriptTypes(rows+'\n'+choose+'\n;({effortLabel,effortChoices,chooseEffort})'),choiceContext);
assert.equal(picker.effortLabel,'ultra');
assert.deepEqual(Array.from(picker.effortChoices).filter(c=>c.effort).map(c=>c.effort),levels);
for(const row of picker.effortChoices) picker.chooseEffort(row.effort);
assert.deepEqual(submitted.map(s=>s.reasoningEffort), [undefined,...levels]);
assert.ok(submitted.every(s=>s.provider===provider&&s.model===id));
assert.equal(saved.reasoningEffort,'ultra');
const prepared=await protectedAdapter.prepareCall(provider,id);
assert.deepEqual(Array.from(prepared.model.reasoning.efforts,e=>e.id),levels);
const run=async (request,effort,sessionId)=>{
  const results=[];
  for await(const chunk of request.stream({provider,model:id,messages:[],sessionId,reasoningEffort:effort})) results.push(chunk);
  return results;
};
const code='UNSUPPORTED_REASONING_EFFORT';
const authBefore=authReads;
let blocked=0;
for (const reasoningEffort of [...extended,'future-level','off','minimal','none']) {
  const request={provider,model:id,reasoningEffort};
  await assert.rejects(llm.resolveCallConfig(request),{code});
  await assert.rejects(llm.prepareCall(request),{code});
  const chunks=await run(llm,reasoningEffort,'saved');
  assert.equal(chunks.at(-1)?.reason?.failure?.code,code);
  blocked+=3;
  for(const target of [prepared,protectedAdapter,adapter,await adapter.prepareCall(provider,id)]) {
    await assert.rejects(run(target,reasoningEffort,'invalid'),{code});
    blocked++;
  }
}
assert.equal(attempts,0); assert.equal(authReads,authBefore);
await Promise.all(submitted.map(async s=>{
  const handle=await llm.prepareCall(s);
  assert.equal(handle.config.reasoningEffort,s.reasoningEffort);
  const session=s.reasoningEffort==='max'?'fast':s.reasoningEffort??'default';
  const chunks=await run(handle,s.reasoningEffort,session);
  assert.equal(chunks.at(-1)?.reason?.kind,'stop',JSON.stringify(chunks.at(-1)?.reason));
  const post=posted.find(p=>p.session===session);
  assert.deepEqual(post,{session,model:id,effort:s.reasoningEffort,fast:session==='fast'?'priority':undefined});
}));
assert.equal(attempts,submitted.length);
identity='beta'; await assert.rejects(run(prepared,'high','changed'),{code});
identity='alpha'; selected=[]; await assert.rejects(run(prepared,'high','disabled'),{code});
selected=[id]; supported=['high']; await assert.rejects(run(prepared,'max','revoked'),{code});
supported=[...extended]; await assert.rejects(run(prepared,'high','empty'),{code});
assert.equal((await llm.resolveModelInfo(provider,id)).reasoning,undefined);
assert.equal(attempts,submitted.length);
supported=['none','minimal','high',...extended];
const full=await llm.resolveModelInfo(provider,id);
assert.deepEqual(Array.from(full.reasoning.efforts,e=>e.id),['off','minimal','high']);
assert.equal(full.reasoning.defaultEffort,'off');
for(const effort of ['off','minimal']) {
  const chunks=await run(protectedAdapter,effort,effort);
  assert.equal(chunks.at(-1)?.reason?.kind,'stop');
  assert.equal(posted.at(-1).effort,effort==='off'?'none':effort);
}
const before400=attempts;
rejectOnce=true;
const chunks=await run(llm,'high','rejected');
assert.equal(chunks.at(-1)?.reason?.kind,'error');
assert.equal(attempts,before400+1,'no automatic retry after provider refusal');
assert.equal(posted.length,attempts);
console.log(JSON.stringify({dsh:dshVersion,pi:'0.85.1',catalog:levels,staleCaption:picker.effortLabel,
  pickerSelections:submitted.map(s=>s.reasoningEffort??'provider default'),blocked,postsForBlocked:0,staleRejections:4,
  wire:posted.map(p=>p.effort??'omitted'),postsFor400:attempts-before400}));
} finally { await app.fiber.dispose(); }
