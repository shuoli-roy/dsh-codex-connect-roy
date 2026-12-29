// React/jsdom component regressions against the actual packaged client region.
// Every fetch is mocked; this file never contacts DSH, accounts, or external services.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import React from 'react';
import * as jsx from 'react/jsx-runtime';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import { liveModelCatalog, normalizeRoster } from '../lib/model-refresh.js';

const act = React.act;
const client = await readFile(new URL('../lib/client.js', import.meta.url), 'utf8');
function region(name) {
  const start = client.indexOf(`//#region ${name}`);
  assert.notEqual(start, -1);
  return client.slice(start, client.indexOf('//#endregion', start));
}
const initialSettings = {
  models: ['gpt-existing', 'retired-configured'], enableProxy: false, proxyUrl: 'http://127.0.0.1:7890',
  contextWindowOverrides: {}, enableSearch: false, enableReserveFallback: false,
  enableNewSessionFastMode: false, enableNewSubagentFastMode: false, enableNativeCompaction: false,
  enableImageTool: false, enableImageGeneration: false, imageModelHint: '',
  autoReviewDisclosureAcknowledged: false, enableAutoReview: false,
  searchModel: 'leave-default-alone', searchMode: 'cached', searchContextSize: 'medium', searchMaxOutputTokens: 10000,
};
const baseModels = [{ id: 'gpt-existing', name: 'Existing model', contextWindow: 272000, maxTokens: 128000 }];
const newRoster = () => normalizeRoster({ models: [
  { slug: 'gpt-existing', display_name: 'Existing model', context_window: 272000 },
  { slug: 'gpt-6.2-sol', display_name: 'GPT-6.2 Sol', context_window: 360000 },
  { slug: 'gpt-6.2-astra', display_name: 'GPT-6.2 Astra', context_window: 400000, visibility: 'list', supported_reasoning_levels: ['high', 'max', 'ultra'] },
  { slug: 'gpt-6.3-astra', display_name: 'GPT-6.3-Astra', context_window: 272000, visibility: 'list', supported_reasoning_levels: ['low','medium','high','xhigh','max','ultra','persistent'] },
  { slug: 'future-family-abc', display_name: 'Unknown future family' },
] }, 1234567890, '0.999.0');

async function mount(options = {}) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://dsh.test' });
  const originals = Object.fromEntries(['window', 'document', 'HTMLElement', 'IS_REACT_ACT_ENVIRONMENT'].map(key => [key, globalThis[key]]));
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let roster = options.roster;
  let failed = false;
  let cacheFailure = options.cacheFailure ?? false;
  let accountKey = 'mock-a';
  let snapshot = { status: 'ready', writable: true, revision: 1, value: structuredClone(initialSettings) };
  const mutations = [];
  const listeners = new Set();
  const scope = {
    getSnapshot: () => snapshot,
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
    async mutate(ops, revision) {
      assert.equal(revision, snapshot.revision);
      mutations.push(structuredClone(ops));
      const value = { ...snapshot.value };
      for (const op of ops) {
        if (op.op === 'unset') delete value[op.path[0]];
        else value[op.path[0]] = structuredClone(op.value);
      }
      snapshot = { ...snapshot, value, revision: snapshot.revision + 1 };
      listeners.forEach(listener => listener());
    },
  };
  const request = async path => {
    if (path === '/plugins/dsh-codex-connect/models/account-models/check') {
      if (failed) return Response.json({ error: 'MODEL_ROSTER_UNAVAILABLE' }, { status: 502 });
      roster = newRoster();
      return Response.json({ ...roster, source: 'live', missing: [] });
    }
    if (path === '/plugins/dsh-codex-connect/models/account-models') {
      if (cacheFailure) return Response.json({ error: 'cache unreadable' }, { status: 502 });
      return Response.json(roster ?? { checkedAt: null, ids: [] });
    }
    if (path === '/plugins/dsh-codex-connect/models/account-models/catalog') {
      const catalog = liveModelCatalog(baseModels, roster, snapshot.value.models);
      if (options.legacy) for (const row of catalog) row.reasoningEfforts?.push({id:'ultra',name:'Ultra'}, {id:'persistent',name:'Persistent'});
      return Response.json(catalog);
    }
    throw new Error('Unexpected mock request: ' + path);
  };
  const context = vm.createContext({ react: React, react_jsx_runtime: jsx,
    _deepseek_ai_dsh_client_ui_primitives: { Button: ({ variant, size, ...props }) => React.createElement('button', props) },
    window: dom.window, document: dom.window.document, fetch: request, AbortController, Date, console, URL,
  });
  vm.runInContext(['src/settings-contract.ts', 'src/model-contract.ts', 'src/model-roster.ts', 'src/proxy-paths.ts', 'src/client/OpenAICodexConfiguration.tsx', 'src/client/locales.ts'].map(region).join('\n') + '\nglobalThis.api = { OpenAICodexConfiguration, en };', context);
  const { OpenAICodexConfiguration, en } = context.api;
  const t = (key, vars) => Object.entries(vars ?? {}).reduce((text, [name, value]) => text.replaceAll('{' + name + '}', String(value)), en[key] ?? key);
  const root = createRoot(dom.window.document.getElementById('root'));
  const render = () => root.render(React.createElement(OpenAICodexConfiguration, { scope, t, activeModule: 'models', activeAccountKey: accountKey }));
  await act(async () => { render(); });
  return { dom, mutations, settings: () => snapshot.value,
    fail: () => { failed = true; }, cacheFail: value => { cacheFailure = value; },
    setAccount: async key => { accountKey = key; await act(async () => { render(); }); },
    click: async text => {
      const button = [...dom.window.document.querySelectorAll('button')].find(element => element.textContent === text);
      assert.ok(button, `missing button ${text}`);
      await act(async () => { button.click(); });
    },
    checkbox: id => [...dom.window.document.querySelectorAll('label')].find(label => label.textContent.includes(id))?.querySelector('input[type="checkbox"]'),
    text: () => dom.window.document.body.textContent,
    close: async () => {
      await act(async () => { root.unmount(); }); dom.window.close();
      for (const [key, value] of Object.entries(originals)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; }
    },
  };
}

test('Fetch models offers new/future models without selection writes; Save persists explicit choices', async () => {
  const page = await mount();
  try {
    assert.match(page.text(), /Bundled metadata, not a live account result/);
    await page.click('Fetch models');
    assert.equal(page.mutations.length, 0);
    assert.equal(page.checkbox('gpt-6.2-sol').checked, false);
    assert.equal(page.checkbox('gpt-6.2-astra').checked, false);
    assert.equal(page.checkbox('future-family-abc').checked, false);
    assert.equal(page.checkbox('retired-configured').checked, true);
    assert.match(page.text(), /Selected — unavailable in the last fetched account roster/);
    assert.match(page.text(), /Upstream limit unknown; conservative local budget/);
    await act(async () => { page.checkbox('gpt-6.2-sol').click(); });
    assert.equal(page.mutations.length, 0, 'checking is staged until Save');
    await page.click('Save changes');
    assert.equal(page.mutations.length, 1);
    assert.deepEqual(page.settings().models, ['gpt-existing', 'retired-configured', 'gpt-6.2-sol']);
    assert.equal(page.settings().searchModel, 'leave-default-alone');
    assert.deepEqual(page.mutations[0].map(op => op.path[0]), ['models']);
  } finally { await page.close(); }
});

test('account capability rows exclude unsupported efforts even on a stale response; no implicit selection', async () => {
  const page = await mount({legacy:true});
  try {
    assert.doesNotMatch(page.text(), /Reasoning levels/);
    await page.click('Fetch models');
    const row = name => page.dom.window.document.querySelector(`[role="group"][aria-label="${name}"]`).textContent;
    assert.match(row('GPT-6.3-Astra'), /Reasoning levels: Low · Medium · High · Xhigh · Max/);
    assert.match(row('GPT-6.2 Astra'), /Reasoning levels: High · Max/);
    assert.doesNotMatch(page.text(), /Ultra|Persistent/);
    assert.doesNotMatch(row('Unknown future family'), /Reasoning levels/);
    assert.equal(page.checkbox('gpt-6.3-astra').checked,false);
    assert.equal(page.mutations.length,0);
    await act(async()=>page.checkbox('gpt-6.3-astra').click());
    await page.click('Save changes');
    assert.deepEqual(page.mutations[0].map(op=>op.path[0]),['models']);
    assert.ok(page.settings().models.includes('gpt-6.3-astra'));
  } finally { await page.close(); }
});

test('failed refresh retains independently visible dated last-success status and old options', async () => {
  const page = await mount({ roster: newRoster() });
  try {
    const statusBefore = [...page.dom.window.document.querySelectorAll('[role="status"]')].find(node => node.textContent.includes('Last successful account fetch')).textContent;
    page.fail();
    await page.click('Fetch models');
    assert.ok(page.text().includes(statusBefore));
    assert.match(page.text(), /account catalog could not be fetched or reloaded/i);
    assert.equal(page.checkbox('gpt-6.2-sol').checked, false);
    assert.equal(page.mutations.length, 0);
  } finally { await page.close(); }
});

test('cache load failure is not misreported as no previous roster; account change reloads', async () => {
  const page = await mount({ cacheFailure: true });
  try {
    assert.match(page.text(), /saved account roster could not be read/);
    assert.doesNotMatch(page.text(), /Bundled metadata, not a live account result/);
    page.cacheFail(false);
    await page.setAccount('mock-b');
    assert.match(page.text(), /Bundled metadata, not a live account result/);
    assert.doesNotMatch(page.text(), /saved account roster could not be read/);
  } finally { await page.close(); }
});
