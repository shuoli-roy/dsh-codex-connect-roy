// Checked edits to the pinned upstream bundle. Keep the stock tabs, OAuth
// controls, model picker, capability editor, locale scope and config queue.
import { OpenAIKeyPanel, SavedApiKey, useConnectMode, apiEnglish, apiChinese } from './openai-api-panel.mjs';
export function addUnifiedConnection({patch,host,client}) {
  const H = (a,b)=>patch('host',a,b), C = (a,b)=>patch('client',a,b);
  H('import { openaiCodexProvider }',`import { openaiProvider } from '@earendil-works/pi-ai/providers/openai';
import { API_PATH, createApiHandler, providerContext } from './openai-api.js';
import { createModeSwitch, unifiedAdapter, isApiModel } from './connect-mode.js';
import { openaiCodexProvider }`);
  const startContext = host.indexOf('function codexProviderContext(context) {');
  const endContext = host.indexOf('\n}',startContext);
  if (startContext < 0 || endContext < 0) throw Error('Missing Codex context adapter');
  H(host.slice(startContext,endContext+2),'function codexProviderContext(context) { return providerContext(context); }');
  const registration = host.split('\n').find(line=>line.includes('ctx.llm.registerAdapter([OPENAI_CODEX_PROVIDER], createOpenAICodexAdapter('));
  H(registration, `  const subscription = ${registration.split('], ')[1].slice(0,-2)};
  const platformStore = {readRecord:key=>ctx.get('credentials')?.readRecord(key)};
  ctx.llm.registerAdapter([OPENAI_CODEX_PROVIDER], unifiedAdapter(subscription, connectModes, {
    credentials:platformStore, PiAiAdapter, LlmError, resolveRetryPolicy, InMemoryCredentialStore, openaiProvider,
    resolveAttachments:()=>ctx.get('attachments')
  }));
  ctx.inject(['credentials','webServer','connection'], web=>{
    web.effect(()=>web.webServer.register({kind:'exact',path:API_PATH,handler:createApiHandler({
      connection:web.connection, webServer:web.webServer, credentials:web.credentials, modes:connectModes,
      openaiProvider, updated:()=>{ quota.invalidate(); web.emit('llm/models-updated',OPENAI_CODEX_PROVIDER); }
    })}), 'Connect: owner-only connection and model controls');
  });`);
  H('const rosters = new OpenAICodexModelRosterStore(join(dirname(credentials.filename),',`const connectModes = createModeSwitch(()=>ctx.get('credentials'));
  credentials.connectModes = connectModes;
  const rosters = new OpenAICodexModelRosterStore(join(dirname(credentials.filename),`);
  H('async captureActiveAccount() {\n\t\tconst document', `async captureActiveAccount() {
    if (await this.connectModes?.inApiMode()) throw new Error('Switch to ChatGPT to use subscription features.');
    const document`);
  H('const snapshot = await store.captureActiveAccount();\n\t\t\t\t\tconst [status, accounts]',`if (await store.connectModes?.inApiMode()) return json$3(res,200,{status:'signed-out',accounts:[]});
          const snapshot = await store.captureActiveAccount();
          const [status, accounts]`);
  H('if (config.provider !== "openai-codex") return config;',`if (config.provider !== "openai-codex" || isApiModel(config.model) || await options.apiMode()) return config;`);
  H('const stopReserveRouting = registerReserveRouting(ctx, {',`const stopReserveRouting = registerReserveRouting(ctx, {
    apiMode:()=>connectModes.inApiMode(),`);
  H('if (previous === void 0 || account === void 0 || recoveryAttempts.get(sessionId) === turn)', 'if (previous === void 0 || isApiModel(previous.model) || await options.apiMode() || account === void 0 || recoveryAttempts.get(sessionId) === turn)');
  H('if (request.agent.session.requestHeader()?.config.provider !== "openai-codex") return next();',`if (request.agent.session.requestHeader()?.config.provider !== "openai-codex" || isApiModel(request.agent.session.requestHeader()?.config.model)) return next();`);
  C('const en = {', `const en = {\n...${JSON.stringify(apiEnglish)},`);
  C('const zh = {', `const zh = {\n...${JSON.stringify(apiChinese)},`);
  C('function OpenAICodexSettings({',`//#region src/client/OpenAIKeyPanel.js\n${useConnectMode}\n${SavedApiKey}\n${OpenAIKeyPanel}\n//#endregion\nfunction OpenAICodexSettings({ collapsed=false,`);
  C('function OpenAICodexPluginCard({ t, configScope, account }) {','function OpenAICodexPluginCard({ t, configScope, account, collapsed, embedded = true }) {');
  C('embedded: true\n\t\t\t});','embedded, collapsed\n\t\t\t});');
  C('const store = account ?? localAccount;\n\t\t\tconst snapshot = (0, react.useSyncExternalStore)(store.subscribe, store.getSnapshot);',`const store = account ?? localAccount;
      const connection = useConnectMode();
      const [formDirty,setFormDirty] = react.useState(false);
      const apiMode = connection.api;
      const waitMode = !connection.state;
      const snapshot = react.useSyncExternalStore(apiMode || waitMode ? () => () => {} : store.subscribe,store.getSnapshot);`);
  C('if (module === "account") return t("accountModuleSummary", { status: label });',`if (module === 'account') return apiMode ? t('modeApi') : waitMode ? t(connection.active ? 'apiWaiting':'apiFailure') : t('accountModuleSummary',{status:label});
        if (apiMode && module === 'models') return t('modelsModuleSelected',{count:connection.state.models.length});`);
  C('const label = accountStatusLabel(status.status, t);\n\t\t\tconst moduleSummary',`const label = accountStatusLabel(status.status, t);
      const go = page => { setActiveModule(page);document.getElementById(panelIdPrefix+'-'+page+'-tab')?.focus(); };
      const connectionPanel = page => react.createElement(OpenAIKeyPanel,{connection,t,page,go,collapsed,locked:formDirty,signing:!apiMode && (snapshot.busy||status.status==='signing-in')});
      const moduleSummary`);
  const detail = client.slice(client.lastIndexOf('/* @__PURE__ */',client.indexOf('style: quotaTitleStyle,\n\t\t\t\t\t\t\t\t\tchildren: t("accountHeading")')),client.indexOf('accountOnly ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {'));
  if (!detail.includes('AccountManager') || detail.length > 3600) throw Error('Account panel boundary');
  C(detail,`!accountOnly && activeModule === 'account' ? connectionPanel('account') : null,
                !apiMode && !waitMode ? react.createElement(react.Fragment,null,${detail.trim().replace(/,$/,'')}) : null,
                `);
  C('accountOnly ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(OpenAICodexConfiguration, {\n\t\t\t\t\t\t\tt,\n\t\t\t\t\t\t\tactiveModule,',`!accountOnly && activeModule !== 'account' && (apiMode || !connection.state) ? (activeModule === 'models' && apiMode
              ? react.createElement('div',{role:'tabpanel',id:panelIdPrefix+'-models','aria-labelledby':panelIdPrefix+'-models-tab'},connectionPanel('models'))
              : connectionPanel(activeModule)) : null,
            accountOnly ? null : react.createElement(OpenAICodexConfiguration, {
              t, apiMode:apiMode || waitMode, onPending:setFormDirty, activeModule: (apiMode || waitMode) && activeModule==='models' ? 'account' : activeModule,`);
  C('onBusyChange, activeAccountKey }) {','onBusyChange, activeAccountKey, apiMode=false, onPending }) {');
  C('display: visibleModule === "account" && !dirty', 'display: visibleModule === "account" && (!dirty || apiMode)');
  C('const [rosterMissing, setRosterMissing] = (0, react.useState)(0);',`const [rosterMissing, setRosterMissing] = (0, react.useState)(0);
      react.useEffect(()=>{onPending?.(busy || rosterBusy || dirty);},[onPending,busy,rosterBusy,dirty]);`);
  C('if (scope === void 0) return;\n\t\t\t\trosterRequest.current += 1;',`if (scope === void 0 || apiMode) return;
        rosterRequest.current += 1;`);
  C('loadModelCatalog,\n\t\t\t\tscope,\n\t\t\t\tactiveAccountKey','loadModelCatalog,\n        scope, apiMode, activeAccountKey');
  C('const model = modelCatalog?.find((entry) => entry.id === id);', `if (budget === baseline.current?.contextWindowOverrides?.[id]) return true;
        const model = modelCatalog?.find((entry) => entry.id === id);`);
  const modelPanel = client.slice(client.lastIndexOf('/* @__PURE__ */',client.indexOf('id: `${panelPrefix}-models`')),client.lastIndexOf('/* @__PURE__ */',client.indexOf('id: `${panelPrefix}-network`')));
  if(!modelPanel.includes('refreshAccountModels') || !modelPanel.trim().endsWith(',')) throw Error('Models boundary');
  C(modelPanel,`apiMode ? null : ${modelPanel}`);
  // The general Settings footer reuses the complete tabbed editor rather than a
  // second mode-blind subscription editor. No credential calls until expanded.
  C('}, OpenAICodexModelsCard));',`}, function ConnectFooter(props) {
      const [open,setOpen] = react.useState(false);
      const [visited,setVisited] = react.useState(false);
      const editor = react.useRef(null);
      return react.createElement('section',{style:cardStyle},
        react.createElement('button',{type:'button',style:buttonStyle,'aria-expanded':open,onClick:()=>{
          if (open) { const password=editor.current?.querySelector('input[type="password"]'); if (password) password.value=''; }
          setVisited(true);setOpen(!open);
        }},props.t('modelsProviderName')+' · '+props.t('edit')),
        visited && react.createElement('div',{ref:editor,hidden:!open},react.createElement(OpenAICodexPluginCard,{...props,collapsed:!open})));
    }));`);
  C('accountModelsCheck: "获取最新账号模型",','accountModelsCheck: "获取模型",');
  for (const check of ['current.model.toLowerCase().startsWith("gpt-")','current.model.startsWith("gpt-")']) {
    C(check+';',check+` && !state.groups?.some(group => group.id==='openai-codex' && group.models.some(m=>m.id.startsWith('api.')));`);
  }
}
