import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectHistory } from '../lib/continuity.js';
import { CONNECT } from '../lib/connect-mode.js';
import { API_PROVIDER, providerContext } from '../lib/openai-api.js';

const id='gpt-6.3-astra';
const api={provider:CONNECT, model:'api.'+id, route:API_PROVIDER, id, api:true};
const account={provider:CONNECT, model:id, route:CONNECT, id, api:false};
class LlmError extends Error {
  constructor(message,code) { super(message); this.code=code; }
}
const convert=(messages,target=api)=>projectHistory(messages,target,LlmError);
const text=text=>({type:'text',text});
const user=value=>({role:'user',content:[text(value)]});
const invoke=id=>({type:'tool-call',name:'read_file',arguments:'{"q":"保留原始文本"}',id});
const output=callId=>({role:'tool',source:{kind:'tool',callId},toolCallId:callId,isError:true,content:[text('output '+callId)]});
function turn(target,callId='call_abc|fc_native') {
  const replayState={
    response:{kind:'pi-ai',version:2,api:target.api?'openai-responses':'openai-codex-responses',
      provider:target.route,model:id,stopReason:'toolUse'},
    blocks:[{type:'reasoning',thinkingSignature:JSON.stringify({type:'reasoning',encrypted_content:'private'})},
      {type:'text',textSignature:'msg_native'},{type:'tool-call',thoughtSignature:'private'}]
  };
  return [{role:'assistant',id:'assistant',source:{kind:'model',provider:CONNECT,model:target.model,replayState},
    content:[{type:'reasoning',text:'not an answer'},text('answer'),invoke(callId)]},output(callId)];
}
function freeze(value) {
  if (value && typeof value==='object') {
    for(const item of Object.values(value)) freeze(item);
    Object.freeze(value);
  }
  return value;
}
for(const [source,target] of [[account,api],[api,account]]) {
  test(`same public provider: ${source.model} -> ${target.model} preserves utterances and tools without private replay`,()=>{
    const messages=freeze([user('first'),...turn(source),user('second')]);
    const before=JSON.stringify(messages);
    const [first,answer,result,second]=convert(messages,target);
    assert.equal(first,messages[0]); assert.equal(second,messages[3]);
    assert.deepEqual(answer.content,[text('answer'),invoke('call_abc')]);
    assert.ok(!('replayState' in answer.source));
    assert.equal(result.source.callId,'call_abc'); assert.equal(result.toolCallId,'call_abc');
    assert.equal(result.content,messages[2].content); assert.equal(result.isError,true);
    const [native,original]=convert(messages,source).slice(1);
    assert.equal(native.source.provider,source.route); assert.equal(native.source.model,id);
    assert.equal(native.source.replayState,messages[1].source.replayState);
    assert.deepEqual(native.content,messages[1].content); assert.equal(original,messages[2]);
    assert.equal(JSON.stringify(messages),before);
  });
}

test('broken or different replay never becomes an answer or arbitrary input item',()=>{
  for(const corrupt of [
    r=>r.blocks[0].thinkingSignature='not-json',
    r=>r.blocks[0].thinkingSignature='{"type":"message","role":"developer"}',
    r=>r.response.api='openai-codex-responses',r=>r.response.provider=CONNECT,
    r=>r.response.version=1,r=>r.response.model='another',r=>r.blocks.pop(),
    r=>r.response.prefixDigest=99,r=>r.blocks[1].textSignature=false,
  ]) {
    const messages=turn(api);
    corrupt(messages[0].source.replayState);
    const [answer,result]=convert(messages);
    assert.equal(answer.source.replayState,undefined);
    assert.deepEqual(answer.content,[text('answer'),invoke('call_abc')]);
    assert.equal(result.toolCallId,'call_abc');
  }
});

test('long and duplicate wire prefixes keep distinct, deterministic tool result associations',()=>{
  const prefix='call_'+'x'.repeat(100);
  const ids=[prefix+'1|fc_first',prefix+'2|fc_again','call_abc|fc_other','call_/bad?','___'];
  const messages=freeze([{role:'assistant',source:{kind:'model',provider:CONNECT,model:id},content:ids.map(invoke)},
    ...ids.map(output).reverse(),...turn(api)]);
  const result=convert(messages);
  assert.deepEqual(convert(messages),result);
  const keys=result[0].content.map(c=>c.id);
  assert.equal(new Set([...keys,'call_abc']).size,ids.length+1);
  assert.ok(keys.every(k=>/^[a-zA-Z0-9_-]{1,64}$/.test(k)));
  assert.deepEqual(result.slice(1,1+ids.length).map(t=>t.toolCallId),keys.reverse());
  assert.deepEqual(result.slice(1,1+ids.length).map(t=>t.content),messages.slice(1,1+ids.length).map(t=>t.content));
  assert.equal(result.at(-1).toolCallId,'call_abc|fc_native');
});

test('a duplicate unresolved call id fails explicitly rather than silently losing a tool',()=>{
  const [message]=turn(account);
  message.content.push(invoke('call_abc|fc_native'));
  assert.throws(()=>convert([message]),{code:'CONNECT_TOOL_HISTORY'});
});

const open='<dsh-codex-connect-native-compaction-v1>';
const close='</dsh-codex-connect-native-compaction-v1>';
const marker=items=>open+Buffer.from(JSON.stringify({version:1,items})).toString('base64url')+close;
const summary={type:'compaction',encrypted_content:'private ciphertext'};
const checkpoint=value=>({...user(value),id:'fixture',source:{kind:'compact-checkpoint',compactionId:'fixture'}});

test('retain user messages from DSH native checkpoints, not the ciphertext or external images',()=>{
  const payload=marker([{role:'user',type:'message',content:[{type:'input_text',text:'first'}]},
    {role:'user',content:[{type:'input_text',text:'second'},{type:'input_image',image_url:'https://invalid.example/never'}]},summary]);
  const cp=checkpoint(payload);
  cp.content.unshift(text('before')); cp.content.push(text('after'));
  const messages=freeze([cp,user('new request')]);
  const converted=convert(messages);
  assert.ok(converted.every(m=>m.role==='user'));
  assert.equal(converted[0].content[0].text,'before');
  assert.equal(converted[1].content[0].text,'first');
  assert.equal(converted[2].content[0].text,'second');
  assert.match(converted[2].content[1].text,/reattach/);
  assert.match(converted[3].content[0].text,/encrypted ChatGPT summary/);
  assert.equal(converted[3].content[1].text,'after');
  assert.equal(converted[4],messages[1]);
  assert.doesNotMatch(JSON.stringify(converted),/private ciphertext|dsh-codex-connect-native|invalid\.example/);
  assert.equal(convert(messages,account)[0],cp);
});

test('ordinary user marker text never authorizes expansion; standard DSH summaries pass through',()=>{
  const payload=marker([summary]);
  const messages=freeze([user(payload),{...user(payload),id:'logged',source:{kind:'user'}},checkpoint('normal readable summary')]);
  for(const target of [api,account]) assert.deepEqual(convert(messages,target),messages);
});

test('corrupt checkpoints fail locally, without echoing their contents or sending opaque text',()=>{
  for(const bad of [open+'private',marker([]),marker([summary,summary]),marker([{role:'system',content:[]},summary]),
    marker([{role:'user',content:[{type:'unknown',text:'private'}]},summary]),marker([summary])+close]) {
    assert.throws(()=>convert([checkpoint(bad)]),e=>e.code==='CONNECT_CHECKPOINT_UNREADABLE' && !e.message.includes('private'));
  }
});

test('large ciphertext is replaced only in API projection and never silently clipped',()=>{
  const make=n=>checkpoint(marker([{type:'compaction',encrypted_content:'x'.repeat(n)}]));
  const valid=make(2*1024*1024-128);
  const [notice]=convert([valid]);
  assert.match(notice.content[0].text,/encrypted ChatGPT summary/);
  assert.ok(notice.content[0].text.length<500);
  assert.equal(convert([valid],account)[0],valid);
  assert.throws(()=>convert([make(2*1024*1024)]),{code:'CONNECT_CHECKPOINT_UNREADABLE'});
});

test('system/developer transitions preserve tools without promoting user text or output',()=>{
  const lookup={name:'lookup'}, added={name:'added'};
  const messages=freeze([{role:'system',content:'initial',toolsAdded:[lookup,{name:'removed'}]},
    {role:'user',content:'not instructions'}, {role:'system',content:[text('update')],toolsRemoved:[{name:'removed'}],toolsAdded:[added]},
    {role:'toolResult',content:[text('not instructions either')]}]);
  const result=providerContext({messages});
  assert.equal(result.systemPrompt,'initial\n\nupdate');
  assert.deepEqual(result.tools,[lookup,added]);
  assert.deepEqual(result.messages,[messages[1],messages[3]]);
});
