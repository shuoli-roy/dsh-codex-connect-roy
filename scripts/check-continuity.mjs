/** Offline Desktop integration. ELECTRON_RUN_AS_NODE=1, DSH_INSTALL_DIR and
 * CONNECT_TEST_PI_DIR point at an installed DSH 0.4.0-rc.1 or 0.4.0-rc.2 host
 * and pi-ai 0.85.1.
 * Optionally set CONNECT_TEST_ROY17_DIR to the pristine roy.17 bundle for A/B.
 * Synthetic records, messages and intercepted SSE only; no profile or Host.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { AsyncLocalStorage } from 'node:async_hooks';
import { zstdDecompressSync } from 'node:zlib';
import vm from 'node:vm';

assert.ok(process.versions.electron && process.env.DSH_INSTALL_DIR && process.env.CONNECT_TEST_PI_DIR);
globalThis.fetch = async () => { throw Error('network disabled'); };
const root = resolve(process.env.DSH_INSTALL_DIR,'..');
const pi = process.env.CONNECT_TEST_PI_DIR;
const load = (dir,path) => import(pathToFileURL(join(dir,path)).href);
const read = (dir,path) => readFileSync(join(dir,path),'utf8');
const dshVersion = JSON.parse(read(root,'dsh-llm-pi-ai/package.json')).version;
assert.ok(['0.4.0-rc.1','0.4.0-rc.2'].includes(dshVersion), `Unsupported DSH host ${dshVersion}`);
assert.equal(JSON.parse(read(pi,'package.json')).version,'0.85.1');
const { PiAiAdapter } = await load(root,'dsh-llm-pi-ai/lib/index.js');
const { BlockAssembler, LlmError, ReasoningEffortId, resolveRetryPolicy, projectToolUpdates } = await load(root,'dsh-llm/lib/index.js');
const { AttachmentError } = await load(root,'dsh-attachment/lib/index.js');
// Invoke only the installed, pure shape check. Never start a file/cache backend.
const local = read(root,'dsh-attachment-local/lib/index.js');
const first = local.indexOf('function checkedInteger('), last = local.indexOf('function descriptor(',first);
assert.ok(first>0 && last>first);
const validateTarget = vm.runInNewContext(local.slice(first,last)+'\n;validateTarget',{AttachmentError});
const { isCompactCheckpointSource, compactCheckpointSource } = await load(root,'dsh-compaction/lib/index.js');
const { openaiCodexProvider } = await load(pi,'dist/providers/openai-codex.js');
const { openaiProvider } = await load(pi,'dist/providers/openai.js');
const { InMemoryCredentialStore, defaultProviderAuthContext } = await load(pi,'dist/index.js');
const id='gpt-6.3-astra', api='api.'+id, identity='synthetic';
const key='sk-test-only-synthetic-key';
const text = text => ({type:'text',text});
const user = s => ({role:'user',content:[text(s)]});
const tool = name => ({name,description:'fixture',parameters:{type:'object',properties:{q:{type:'string'}}}});
const tools = [tool('lookup'),tool('old_tool'),{...tool('new_tool'),deferLoading:true}];
const prompt = {id:'prompt',role:'system',source:{kind:'system-prompt'},content:[text('initial prompt')]};
const update = {role:'developer',source:{kind:'tool-registry'},id:'update',content:[text('developer update'),
  {type:'tool-addition',toolName:'new_tool'},{type:'tool-removal',toolName:'old_tool'}]};
const toolResult = (callId,output) => ({role:'tool',id:randomUUID(),source:{kind:'tool',callId},toolCallId:callId,content:[text(output)]});
const call = (id,q) => ({type:'tool-call',id,name:'lookup',arguments:JSON.stringify({q})});
const outputs = (mode,turn) => [
  {type:'reasoning',id:'rs_'+turn,encrypted_content:mode+'_private',summary:[{type:'summary_text',text:mode+'_thinking'}]},
  {type:'message',role:'assistant',id:'msg_'+mode+turn,phase:'commentary',content:[{type:'output_text',text:mode+'_answer'}]},
  {type:'function_call',id:'fc_'+mode+turn,call_id:'call_'+mode+turn,name:'lookup',arguments:JSON.stringify({q:mode}),status:'completed'},
];
function sse(output) {
  const events=[];
  for (const [output_index,item] of output.entries()) {
    events.push({type:'response.output_item.added',output_index,item:{...item,arguments:'',status:'in_progress'}});
    if(item.type==='function_call') events.push({type:'response.function_call_arguments.delta',output_index,delta:item.arguments,item_id:item.id});
    events.push({type:'response.output_item.done',output_index,item});
  }
  events.push({type:'response.completed',response:{status:'completed',output,usage:{input_tokens:7,output_tokens:5,total_tokens:12}}});
  return new Response(events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''),{headers:{'content-type':'text/event-stream'}});
}
async function verify(dir,baseline) {
  const version=JSON.parse(read(dir,'package.json')).version;
  if (baseline) assert.equal(version,'0.2.1-roy.17');
  const host=read(dir,'lib/index.js');
  const discovery=await load(dir,'lib/model-refresh.js');
  const { CONNECT,createModeSwitch,unifiedAdapter }=await load(dir,'lib/connect-mode.js');
  const { API_RECORD,API_RESPONSES_ENDPOINT,providerContext }=await load(dir,'lib/openai-api.js');
  const posts=[], imageTargets=[];
  const intercept = mode => async (url,init) => {
    assert.equal(String(url),mode==='api' ? API_RESPONSES_ENDPOINT : 'https://chatgpt.com/backend-api/codex/responses');
    if(mode==='api') assert.equal(init.headers.authorization,'Bearer '+key);
    const body=JSON.parse(typeof init.body==='string'?init.body:zstdDecompressSync(init.body).toString());
    assert.equal(body.model,id); assert.equal(body.store,false);
    posts.push({mode,body});
    // Deliberately strict mock, not a claim about upstream's particular error.
    const calls=body.input.filter(item=>item.type==='function_call').map(item=>item.call_id);
    if(new Set(calls).size!==calls.length) return new Response('duplicate call id',{status:400});
    return sse(outputs(mode,posts.length));
  };
  const accountWire=intercept('account');
  const region = name => {
    const start = host.indexOf(`//#region src/${name}.ts`);
    assert.ok(start!==-1,name);
    return host.slice(start,host.indexOf('//#endregion',start));
  };
  // Use the actual built account stream, checkpoint encoder/expander and
  // model contract, without starting Host or invoking the OAuth handler.
  const hooks = vm.runInNewContext(['pi-context','model-contract','native-compaction','adapter'].map(region).join('\n')+
    '\n;({createOpenAICodexAdapter,encodeNativeCompactionCheckpoint})',{
      ...discovery, PiAiAdapter,LlmError,ReasoningEffortId,resolveRetryPolicy,openaiCodexProvider,providerContext,
      InMemoryCredentialStore,defaultProviderAuthContext,AsyncLocalStorage,Buffer,randomUUID,isCompactCheckpointSource,
      OPENAI_CODEX_PROVIDER:CONNECT,OPENAI_CODEX_RESERVE_MODEL:'gpt-reserve',OPENAI_CODEX_RESERVE_NORMAL_MODEL:'gpt-5.6-luna',
      deepEqualJson:(a,b)=>JSON.stringify(a)===JSON.stringify(b),accountKey$1:k=>k,
      readOpenAICodexRequestAuth:async()=>({accountId:identity,access:'fake.'+Buffer.from(JSON.stringify({'https://api.openai.com/auth':{chatgpt_account_id:identity}})).toString('base64url')+'.test'}),
      withCodexDiagnosticFetch:opts=>({...opts,fetch:accountWire}),fetch:accountWire,
      streamWithCodexRequestDiagnostics:(stream,options)=>stream(options),
    });
  const roster=discovery.ownRoster(discovery.normalizeRoster({models:[{slug:id,visibility:'list',display_name:'GPT-6.3 Astra',context_window:272000,
    supported_reasoning_levels:['low','medium','high'].map(effort=>({effort}))}]},10,'0.177.1'),identity);
  const resolveAttachments=()=>({async readImageRequest(ref,target){
    imageTargets.push(target);
    validateTarget(target);
    return {data:Buffer.from('image-fixture'),mediaType:ref.mediaType,bytes:13,width:target.width,height:target.height};
  }});
  const account=hooks.createOpenAICodexAdapter({},resolveAttachments,undefined,()=>[id],undefined,undefined,undefined,undefined,()=>false,undefined,()=>false,undefined,async()=>roster);
  const records=new Map([[API_RECORD,{kind:'api-key',key,env:{MODEL_ID:id}}]]);
  const credentials={readRecord:async k=>records.get(k),modifyRecord:async(k,fn)=>records.set(k,await fn(records.get(k)))};
  const modes=createModeSwitch(()=>credentials);
  const adapter=unifiedAdapter(account,modes,{credentials,PiAiAdapter,LlmError,resolveRetryPolicy,openaiProvider,InMemoryCredentialStore,resolveAttachments,request:intercept('api')});
  const change=async mode=>assert.equal((await modes.change((await modes.read()).revision,mode)).mode,mode);
  const run=async(model,messages,project=false)=>{
    const prepared=await adapter.prepareCall(CONNECT,model);
    // Core normally removes developer events on routes with no toolUpdate.
    // Test this path as well as the direct adapter boundary, not just one.
    const input=project ? projectToolUpdates(messages,tools,prepared.model.toolUpdate) : {messages,tools};
    const blocks=new BlockAssembler();
    for await (const chunk of prepared.stream({model,provider:CONNECT,...input,reasoningEffort:'medium',sessionId:'same-session'})) blocks.push(chunk);
    assert.equal(blocks.finish.kind,'tool-calls');
    const answer=blocks.message({provider:CONNECT,model,replayState:blocks.replayState});
    const result=toolResult(answer.content.find(b=>b.type==='tool-call').id,(model===api?'api':'account')+'_result');
    assert.equal(JSON.parse(blocks.replayState.blocks[0].thinkingSignature).type,'reasoning');
    return [answer,result];
  };
  const start=[prompt,user('first user')];
  const history=[...start,...await run(id,start)];
  const saved=JSON.stringify(history);
  const transition=[...history,update,user('continue same conversation')];
  const marker=hooks.encodeNativeCompactionCheckpoint([{role:'user',content:[{type:'input_text',text:'retained request'}]},
    {type:'compaction',id:'cmp_1',encrypted_content:'opaque_only_for_chatgpt'}]);
  const checkpoint={id:'checkpoint',source:compactCheckpointSource('fixture'),...user(marker)};
  const longPrefix='call_'+'x'.repeat(70);
  const calls=[call(longPrefix+'1|fc_one','one'),call(longPrefix+'2|fc_two','two')];
  const longText='first-'+('长'.repeat(70000))+'-last';
  const large=[prompt,checkpoint,user(longText),{role:'assistant',source:{kind:'model',provider:CONNECT,model:id},content:calls},
    ...calls.map((c,i)=>toolResult(c.id,'return '+i)),user('final user')];
  const image={type:'image',attachment:{attachmentId:'fixture-image',mediaType:'image/png',width:320,height:240,bytes:13}};
  const withScreenshot=[prompt,user('first user'),history[2],{...history[3],content:[text('image result'),image]},user('continue after tool screenshot')];
  await change('api');
  if (baseline) {
    await assert.rejects(run(api,withScreenshot,true),{code:'OPENAI_API_FAILED'});
    assert.equal(posts.length,1); assert.ok(Number.isNaN(imageTargets[0].width) && Number.isNaN(imageTargets[0].height));
    assert.equal(imageTargets[0].maxBytes,undefined);
    assert.throws(()=>validateTarget(imageTargets[0]),{code:'INVALID_ATTACHMENT_REF'});
    console.log('roy.17 reproduced after rc.5 tool projection: historical tool screenshot -> invalid NaN × NaN target with no byte budget -> OPENAI_API_FAILED before HTTP');
    await assert.rejects(run(api,transition),{code:'OPENAI_API_FAILED'});
    assert.equal(posts.length,1,'failure must precede transport');
    await run(api,[...history,user('ordinary follow-up')]);
    assert.ok(JSON.stringify(posts.at(-1).body).includes('account_thinking'));
    await assert.rejects(run(api,large),{code:'OPENAI_API_FAILED'}); // intercepted 400 on duplicate call ids
    const before=posts.at(-1).body.input;
    assert.ok(JSON.stringify(before).includes(marker));
    assert.equal(new Set(before.filter(i=>i.type==='function_call').map(i=>i.call_id)).size,1);
    console.log('roy.17 reproduced: developer update -> OPENAI_API_FAILED before HTTP; ordinary continuation posts; foreign thinking as answer, raw checkpoint and colliding ids on wire');
    return;
  }
  function verifyWire(mode,foreign) {
    const {body,mode:sent}=posts.at(-1);
    assert.equal(sent,mode);
    assert.deepEqual(body.tools.map(t=>t.name),['lookup','new_tool']);
    const instructions=body.instructions ?? body.input[0].content;
    assert.match(instructions,/initial prompt[\s\S]*developer update/);
    assert.ok(!instructions.includes('first user'));
    const raw=JSON.stringify(body);
    for(const token of ['first user','continue same conversation',foreign+'_answer',foreign+'_result']) assert.ok(raw.includes(token),token);
    for(const suffix of ['_private','_thinking']) assert.ok(!raw.includes(foreign+suffix));
    assert.ok(!raw.includes('fc_'+foreign) && !raw.includes('msg_'+foreign));
    const invocation=body.input.find(i=>i.name==='lookup' && JSON.parse(i.arguments).q===foreign);
    assert.equal(invocation.id,undefined);
    assert.ok(body.input.some(i=>i.type==='function_call_output' && i.call_id===invocation.call_id && i.output===foreign+'_result'));
  }
  const exchange=[...transition,...await run(api,transition)];
  verifyWire('api','account');
  await run(api,[...exchange,user('same API follow-up')]);
  assert.ok(posts.at(-1).body.input.some(i=>i.type==='reasoning'&&i.encrypted_content==='api_private'));
  await run(api,large);
  const after=posts.at(-1).body.input;
  assert.ok(!JSON.stringify(after).includes(marker) && !JSON.stringify(after).includes('opaque_only_for_chatgpt'));
  const users=after.filter(i=>i.role==='user').map(i=>i.content[0].text);
  assert.equal(users[0],'retained request'); assert.match(users[1],/encrypted ChatGPT summary/);
  assert.equal(users[2],longText); assert.equal(users.at(-1),'final user');
  const invocations=after.filter(i=>i.type==='function_call');
  assert.equal(new Set(invocations.map(i=>i.call_id)).size,2);
  assert.deepEqual(after.filter(i=>i.type==='function_call_output').map(i=>i.call_id),invocations.map(i=>i.call_id));
  assert.deepEqual(after.filter(i=>i.type==='function_call_output').map(i=>i.output),['return 0','return 1']);
  await run(api,withScreenshot,true);
  assert.deepEqual(imageTargets.at(-1),{width:320,height:240,maxImageBytes:786432,imageTargetBytes:786432});
  assert.ok(posts.at(-1).body.input.find(i=>i.type==='function_call_output').output.some(b=>b.type==='input_image'));
  const visual=[...exchange,{role:'system',id:'mid',source:{kind:'system-prompt'},content:[text('mid prompt')]},
    {role:'user',content:[text('screenshot'),image]}];
  await run(api,visual);
  assert.deepEqual(imageTargets.at(-1),{width:320,height:240,maxImageBytes:786432,imageTargetBytes:786432});
  assert.ok(JSON.stringify(posts.at(-1).body).includes('mid prompt'));
  assert.ok(JSON.stringify(posts.at(-1).body).includes('data:image/png;base64,'+Buffer.from('image-fixture').toString('base64')));
  await change('account');
  await run(id,[...exchange,user('back to ChatGPT')]);
  verifyWire('account','api');
  assert.ok(posts.at(-1).body.input.some(i=>i.type==='reasoning'&&i.encrypted_content==='account_private'));
  await run(id,[prompt,checkpoint,user('native again')]);
  assert.ok(posts.at(-1).body.input.some(i=>i.type==='compaction'&&i.encrypted_content==='opaque_only_for_chatgpt'));
  assert.equal(JSON.stringify(history),saved);
  console.log(JSON.stringify({version,dsh:dshVersion,pi:'0.85.1',id,offlinePosts:posts.length,flow:'account -> API -> account',longUserBytes:Buffer.byteLength(longText),nativeCheckpoint:true,tools:true,images:true}));
}
if(process.env.CONNECT_TEST_ROY17_DIR) await verify(resolve(process.env.CONNECT_TEST_ROY17_DIR),true);
await verify(fileURLToPath(new URL('..',import.meta.url)),false);
