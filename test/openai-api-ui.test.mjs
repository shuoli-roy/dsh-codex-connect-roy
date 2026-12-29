// React/jsdom regression for the generated OpenAI API panel. Every fetch is
// mocked; nothing contacts DSH, OpenAI or a real network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import React from 'react';
import * as jsx from 'react/jsx-runtime';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import { apiEnglish } from '../scripts/openai-api-panel.mjs';
import { describeApiModel } from '../lib/openai-api-models.js';

const act = React.act;
const key = 'sk-proj-ui-synthetic-only';
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
const known = id => describeApiModel(id);
const catalog = ['gpt-6.3-astra', 'gpt-6.1-terra', 'gpt-future-custom'];

function makeServer(initial) {
  const state = { configured: initial.configured, models: initial.models ?? [] };
  let mode = initial.mode ?? 'api', revision = 0;
  const requests = [];
  const current = () => Response.json({...state,mode,revision:String(revision)});
  let modelsMode = 'ok';
  let saveMode = 'ok';
  const fetch = async (url, init) => {
    if (url === '/plugins/dsh-codex-connect/models/account-models/catalog') return Response.json([]);
    if (url === '/plugins/dsh-codex-connect/models/account-models') return Response.json({checkedAt:null,ids:[]});
    assert.equal(url, '/plugins/dsh-codex-connect/openai-api');
    assert.equal(init.method, 'POST');
    assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'same-origin');
    assert.equal(init.headers['content-type'], 'application/json');
    const body = JSON.parse(init.body);
    requests.push({ url, init, body });
    if (body.action === 'status') return current();
    assert.equal(body.revision,String(revision));
    if (body.action === 'mode') { mode=body.mode; revision++; return current(); }
    assert.equal(mode,'api');
    if (body.action === 'reveal') {
      assert.equal(body.confirm,true);assert.equal(init.headers['x-connect-reveal'],'1');
      assert.equal(init.cache,'no-store');
      return initial.interceptReveal ? initial.interceptReveal() : Response.json({key});
    }
    if (body.action === 'save') {
      if (saveMode === 'invalid') return Response.json({ error: 'unavailable' }, { status: 400 });
      state.configured = true;
      revision++; return current();
    }
    if (body.action === 'models') {
      if (modelsMode === '401') return Response.json({ error: 'API_KEY_REJECTED', detail: key }, { status: 401 });
      if (modelsMode === '429') return Response.json({ error: 'RATE_LIMITED' }, { status: 429 });
      return Response.json({ models: catalog.map(known) });
    }
    if (body.action === 'select') {
      state.models = body.models.map(known);
      revision++; return current();
    }
    if (body.action === 'remove') {
      state.configured = false;
      state.models = [];
      revision++; return current();
    }
    throw new Error('Unexpected action ' + body.action);
  };
  return { fetch, requests, state, setModelsMode: mode => { modelsMode = mode; }, setSaveMode: mode => { saveMode = mode; } };
}

async function mount(initial, options = {}) {
  const client = await readFile(new URL('../lib/client.js', import.meta.url), 'utf8');
  const start = client.indexOf('//#region src/client/OpenAIKeyPanel.js');
  assert.notEqual(start, -1, 'generated panel region missing');
  const region = name => {
    const i=client.indexOf('//#region src/'+name);
    assert.notEqual(i,-1,name); return client.slice(i,client.indexOf('//#endregion',i));
  };
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual:true, url: options.url ?? 'http://127.0.0.1:12345/' });
  const originals = Object.fromEntries(['window', 'document', 'HTMLElement', 'IS_REACT_ACT_ENVIRONMENT'].map(name => [name, globalThis[name]]));
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const server = makeServer(initial);
  const snapshot={status:{status:'signed-out'},accounts:[],operation:{kind:'idle'},busy:false};
  const context=vm.createContext({react:React,react_jsx_runtime:jsx,location:dom.window.location,window:dom.window, document:dom.window.document,
    fetch:server.fetch,AbortController,setTimeout:options.timer??setTimeout,clearTimeout,URL,
    OpenAICodexAccountStore:class {getSnapshot=()=>snapshot;subscribe=()=>()=>{};},
    _deepseek_ai_dsh_client_ui_primitives:{ StateDot:()=>null,Button:({variant,size,...props})=>React.createElement('button',props) },
  });
  const code=['settings-contract.ts','model-contract.ts','model-roster.ts','proxy-paths.ts','client/AccountStateDot.tsx','client/OpenAICodexConfiguration.tsx','client/locales.ts','client/config-form.ts'].map(region).join('\n')
    +client.slice(client.indexOf('//#region src/client/OpenAICodexSettings.tsx'),client.indexOf('//#region src/client/OpenAICodexQuotaIndicator.tsx'));
  const {Card,Form,en,zh}=vm.runInContext(code+'\n;({Card:OpenAICodexPluginCard,Form:OpenAICodexConfigForm,en,zh})',context);
  const t=(name,vars)=>Object.entries(vars??{}).reduce((text,[key,value])=>text.replaceAll('{'+key+'}',String(value)),(options.zh?zh:en)[name]??name);
  const row={ns:'llm-openai-codex',revision:1,value:{enableSearch:false,enableImageTool:false,searchModel:'gpt-5.6-sol',searchMode:'cached',searchContextSize:'medium',searchMaxOutputTokens:10000}};
  const listeners=new Set();let mir={status:'ready',view:{namespaces:[row],writable:true}};
  const mirror={getSnapshot:()=>mir,subscribe:f=>{listeners.add(f);return()=>listeners.delete(f)}};
  const configScope=new Form({getSnapshot:()=>({status:'unavailable'}),mutate:async()=>false},mirror);
  const root=createRoot(dom.window.document.getElementById('root'));
  await act(async()=>{root.render(React.createElement(Card,{t,configScope})); await tick();});
  const document = dom.window.document;
  const text = () => document.body.textContent;
  const button = label => [...document.querySelectorAll('button')].find(element => element.textContent === label);
  const click = async label => {
    const target = button(label);
    assert.ok(target, `missing button: ${label}`);
    await act(async () => { target.click(); await tick(); });
  };
  const checkbox = id => [...document.querySelectorAll('label')].find(label => label.textContent.includes(id))?.querySelector('input[type="checkbox"]');
  const password = () => document.querySelector('input[type="password"]');
  return {
    dom, server, text, button, click, checkbox, password,
    tab:async id=>{const target=[...document.querySelectorAll('[role=tab]')].find(n=>n.id.endsWith('-'+id+'-tab'));assert.ok(target,id);await act(async()=>{target.click();await tick();});},
    actions: () => server.requests.map(request => request.body.action),
    close: async () => {
      await act(async () => { root.unmount(); });
      dom.window.close();
      for (const [name, value] of Object.entries(originals)) { if (value === undefined) delete globalThis[name]; else globalThis[name] = value; }
    },
  };
}

test('one tabbed page switches billing sources and keeps API discovery in Models',async()=>{
  const p=await mount({configured:true,models:[known('gpt-6.3-astra'),known('gpt-future-custom')]});
  try {
    assert.deepEqual(p.actions(),['status']);assert.equal(p.button('Fetch models'),undefined);
    assert.ok(p.password());assert.equal(p.password().value,'');
    assert.doesNotMatch(p.text(),/key · optional|OpenAI API · Connect|remaining quota|usage bar/i);
    assert.equal(p.dom.window.document.querySelector('progress'),null);
    await p.click('Go to Models');assert.equal(p.password(),null);assert.deepEqual(p.actions(),['status']);
    assert.equal(p.checkbox('gpt-6.3-astra').checked,true);
    assert.match(p.text(),/Context: 1,050,000/);assert.match(p.text(),/Low · Medium · High · Xhigh · Max/);
    await p.click('Fetch models');assert.match(p.text(),/Fetched 3/);
    assert.equal(p.checkbox('gpt-6.1-terra').checked,false);
    await act(async()=>p.checkbox('gpt-6.1-terra').click());
    await p.tab('account');assert.equal(p.button('ChatGPT subscription').disabled,true);
    await p.tab('models');await p.click('Save model selection');
    assert.deepEqual(p.server.requests.at(-1).body,{action:'select',revision:'0',models:['gpt-6.3-astra','gpt-future-custom','gpt-6.1-terra']});
    assert.match(p.text(),/Model selection saved/);
    await p.tab('account');await p.click('ChatGPT subscription');
    assert.equal(p.password(),null);assert.match(p.text(),/Switched to ChatGPT/);
    await p.tab('models');assert.ok(p.button('Fetch models'));
    await p.tab('account');await p.click('OpenAI API');assert.ok(p.password());
    assert.deepEqual(p.actions(),['status','models','select','mode','mode']);
    assert.ok(!p.server.requests.some(r=>'key' in r.body));
  } finally {await p.close();}
});
test('key only, errors, no secret replay across tabs, separate confirmation for removal',async()=>{
  const p=await mount({configured:false});
  try {
    assert.ok(p.password());p.password().value=key;await p.click('Save API key');
    assert.deepEqual(p.server.requests[1].body,{action:'save',revision:'0',key});
    assert.equal(p.password().value,'');assert.match(p.text(),/Key saved/);
    p.server.setSaveMode('invalid');p.password().value=key;await p.click('Replace API key');
    assert.match(p.text(),/Enter a valid sk-/);assert.equal(p.password().value,'');
    p.password().value=key;Object.defineProperty(p.dom.window.document,'hidden',{configurable:true,value:true});
    await act(async()=>p.dom.window.document.dispatchEvent(new p.dom.window.Event('visibilitychange')));
    assert.equal(p.password().value,'');p.password().value=key;
    await p.tab('models'); p.server.setModelsMode('401');await p.click('Fetch models');assert.match(p.text(),/cannot list models/);
    assert.ok(!p.text().includes(key));p.server.setModelsMode('429');await p.click('Fetch models');assert.match(p.text(),/Too many requests/);
    await p.tab('account');assert.equal(p.password().value,'');await p.click('Remove API key');assert.notEqual(p.actions().at(-1),'remove');
    await p.click('Confirm removal');assert.equal(p.actions().at(-1),'remove');assert.match(p.text(),/No API key saved/);
    await p.tab('models');assert.equal(p.button('Fetch models'),undefined);assert.ok(p.button('Go to Account & quota'));
  } finally {await p.close();}
});
test('Chinese account and API modes use a single Models tab, settings recover from unavailable form', async()=>{
  const p=await mount({configured:true,mode:'account'},{zh:true});
  try {
    for(const source of ['account','api']){
      if(source==='api'){await p.tab('account');await p.click('OpenAI API');}
      assert.doesNotMatch(p.text(),/OpenAI API 密钥（可选）|OpenAI API · Connect/);
      for(const tab of ['models','network','capabilities']){
        await p.tab(tab);const el=p.dom.window.document.querySelector(`[id$="-${tab}"][role=tabpanel]`);
        assert.ok(el && !el.hidden && el.textContent.length>0,tab);assert.doesNotMatch(p.text(),/此 dsh profile 无法使用插件设置/);
        if(tab==='models')assert.equal([...el.querySelectorAll('button')].filter(b=>b.textContent==='获取模型').length,1);
      }
    }
  } finally {await p.close();}
});
test('saved key is revealed only on demand and cleared on expiry, blur, mode and tab change',async()=>{
  let expiry;
  const p=await mount({configured:true},{timer:(fn,delay)=>{if(delay===30000){expiry=fn;return;}return setTimeout(fn,delay);}});
  const field=()=>p.dom.window.document.querySelector('textarea[readonly]');
  try {
    assert.equal(field().value,'');assert.deepEqual(p.actions(),['status']);
    await p.click('Show full key');assert.equal(field().hidden,false);assert.ok(field().value===key);
    assert.equal(p.password().value,'');assert.ok(!p.text().includes(key));
    await act(async()=>expiry());assert.equal(field().value,'');assert.ok(field().hidden);
    await p.click('Show full key');await p.click('Hide key');assert.equal(field().value,'');
    await p.click('Show full key');await act(async()=>p.dom.window.dispatchEvent(new p.dom.window.Event('blur')));
    assert.equal(field().value,'');await p.click('Show full key');const previous=field();await p.tab('models');
    assert.equal(previous.value,'');assert.equal(field(),null);await p.tab('account');assert.equal(field().value,'');
    await p.click('Show full key');await p.click('ChatGPT subscription');assert.equal(field(),null);
    await p.click('OpenAI API');assert.equal(field().value,'');assert.ok(!JSON.stringify(p.server.requests.map(r=>r.body)).includes(key));
  } finally {await p.close();}
});
test('late reveal after losing focus does not re-display the key',async()=>{
  let send;
  const p=await mount({configured:true,interceptReveal:()=>new Promise(resolve=>{send=resolve;})});
  try {
    await p.click('Show full key');assert.equal(typeof send,'function');
    await act(async()=>{p.dom.window.dispatchEvent(new p.dom.window.Event('blur'));send(Response.json({key}));await tick();});
    const field=p.dom.window.document.querySelector('textarea[readonly]');assert.equal(field.value,'');assert.ok(field.hidden);
  }finally{await p.close();}
});
test('stale key read offers a working local reload and never reflects the rejected response',async()=>{
  const p=await mount({configured:true,interceptReveal:()=>Response.json({error:'CHANGED',key},{status:409})},{zh:true});
  try{
    await p.click('显示完整密钥');assert.match(p.text(),/无法显示当前密钥/);
    assert.equal(p.dom.window.document.querySelector('textarea[readonly]').value,'');assert.ok(!p.text().includes(key));
    await p.click('重新读取状态');assert.match(p.text(),/已读取本机状态 · /);assert.doesNotMatch(p.text(),/无法显示当前密钥/);
    assert.deepEqual(p.actions(),['status','reveal','status']);
  }finally{await p.close();}
});
test('non-local browser cannot manage API settings', async()=>{
  const p=await mount({configured:false},{url:'https://remote.example/'});
  try{assert.deepEqual(p.actions(),[]);assert.match(p.text(),/local owner Desktop/);assert.equal(p.password(),null);}finally{await p.close();}
});
