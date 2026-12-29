// Injected as source into the same client factory as the subscription card.
export const apiChinese = {
  modeTitle:'连接方式', modeAccount:'ChatGPT 订阅', modeApi:'OpenAI API',
  modeHint:'切换不会退出登录或删除密钥。原会话可重选模型和推理档位继续，带「· API」的模型单独计费。',
  apiHistory:'续聊会把可用历史发送到所选服务。订阅专用的加密摘要不能转入 API，需要时请切回订阅。',
  modeBusy:'当前有请求正在运行，结束后再切换或修改。', modeDirty:'请先保存或放弃尚未提交的更改。',
  modeChanged:'连接或密钥已更改。请重新读取状态。', modeDone:'已切换至 {mode}。',
  modeOnly:'这里的代理和扩展功能供 ChatGPT 订阅使用，不会应用于 API 请求。',
  apiShow:'显示完整密钥', apiHide:'隐藏密钥', apiRevealing:'正在读取…', apiSecret:'当前使用的 API Key',
  apiHideSoon:'30 秒后自动隐藏。', apiRevealError:'无法显示当前密钥，请点击“重新读取状态”后重试。', apiReadOk:'已读取本机状态 · {time}',
  apiHeading:'OpenAI API 密钥', apiKey:'OpenAI API 密钥', apiEmpty:'未保存 API 密钥', apiReady:'已保存在本机 · 已启用 {count} 个模型',
  apiStorage:'密钥由 DSH 保存在本机凭据文件中，同一系统用户下的程序可能读取它。保存不会测试调用或更改默认模型。',
  apiHelp:'保存密钥后，前往“模型”获取并勾选。替换密钥会影响后续 API 请求。', apiToModels:'前往模型', apiToAccount:'前往账户与额度',
  apiSave:'保存 API 密钥', apiReplace:'替换 API 密钥', apiRemove:'移除 API 密钥', apiConfirm:'确认移除', apiCancel:'取消',
  apiWarning:'移除本机密钥和已选模型？不会撤销平台密钥，也不会自动切换到订阅。',
  apiWaiting:'处理中…', apiRetry:'重新读取状态', apiSaved:'密钥已保存，请到“模型”获取列表。', apiRemoved:'已移除本机 API 密钥。',
  apiInvalid:'请输入有效的 sk- 密钥。', apiFailure:'无法确认连接状态，请重新读取后再操作。', apiLocal:'切换方式和管理密钥需要本机桌面或仅监听回环地址的所有者页面。',
  apiKeyRequired:'请先在“账户与额度”保存 API 密钥。', apiKeyRejected:'密钥或项目没有读取模型列表的权限，请检查密钥与项目设置。',
  apiRateLimited:'请求过于频繁，请稍后重试。', apiFetchFailed:'获取失败，已选模型未变。请检查网络及项目权限。',
  apiModelsHeading:'模型选择器中显示的模型', apiModelsHint:'仅列出当前密钥返回的候选模型。勾选并保存后，在会话的 DSH-Codex Connect 分组选择模型和推理档位。',
  apiFetch:'获取模型', apiFetching:'正在获取模型…', apiFetched:'已获取 {count} 个候选模型 · {time}', apiFetchRequired:'点击“获取模型”读取项目目录。',
  apiFetchEmpty:'本次未找到适用的模型，保留原选择。', apiSelectionSave:'保存模型选择', apiSelectionSaved:'模型选择已保存。',
  apiSelectInvalid:'选择无效，请重新获取模型后重试。', apiSelectionEmpty:'保存空选择会从模型菜单隐藏此连接。', apiCount:'已勾选 {count} / 64',
  apiEfforts:'推理强度：{levels}', apiContext:'上下文：{tokens}', apiUnknownNote:'暂无能力资料，采用保守限制，不提供档位。', apiUnlistedNote:'本次目录中没有此模型，取消勾选并保存即可停用。',
  apiStale:'上次获取的目录 · {time}', apiDiscard:'放弃更改', apiFilter:'按名称或 ID 筛选', apiNoMatch:'没有匹配的模型',
};
export const apiEnglish = {
  modeTitle:'Connection', modeAccount:'ChatGPT subscription', modeApi:'OpenAI API',
  modeHint:'Switching retains both logins. Reselect a model and effort in the existing conversation to continue. Models marked · API are billed separately.',
  apiHistory:'Continuing sends available history to the selected service. Encrypted ChatGPT summaries do not transfer to API; switch back if you need them.',
  modeBusy:'A request is in progress. Wait for it to finish before switching or editing.', modeDirty:'Save or discard pending changes first.',
  modeChanged:'Connection or key changed. Reload status.', modeDone:'Switched to {mode}.',
  modeOnly:'Proxy and optional capabilities here are for ChatGPT, not API calls.',
  apiShow:'Show full key', apiHide:'Hide key', apiRevealing:'Reading…', apiSecret:'Current API key',
  apiHideSoon:'Hides automatically in 30 seconds.', apiRevealError:'Could not show the current key. Reload status and try again.', apiReadOk:'Local status read · {time}',
  apiHeading:'OpenAI API key', apiKey:'OpenAI API key', apiEmpty:'No API key saved', apiReady:'Saved locally · {count} model(s) enabled',
  apiStorage:'DSH stores the key in a local credential file readable by programs running as your OS user. Saving does not test inference or change the default model.',
  apiHelp:'Save the key, then go to Models to fetch and select models. Replacing the key affects subsequent API calls.', apiToModels:'Go to Models', apiToAccount:'Go to Account & quota',
  apiSave:'Save API key', apiReplace:'Replace API key', apiRemove:'Remove API key', apiConfirm:'Confirm removal', apiCancel:'Cancel',
  apiWarning:'Remove the local key and model selection? This does not revoke the key or switch back to ChatGPT.',
  apiWaiting:'Working…', apiRetry:'Reload status', apiSaved:'Key saved. Fetch the list in Models.', apiRemoved:'Local API key removed.',
  apiInvalid:'Enter a valid sk- API key.', apiFailure:'Could not confirm the connection. Reload status before retrying.', apiLocal:'Switch connections and manage keys on the local owner Desktop or loopback-only browser.',
  apiKeyRequired:'First save the key in Account & quota.', apiKeyRejected:'The key or project cannot list models. Check the key and project permissions.',
  apiRateLimited:'Too many requests. Retry later.', apiFetchFailed:'Fetch failed. Selections are unchanged. Check the network and project permissions.',
  apiModelsHeading:'Models shown in the selector', apiModelsHint:'These are candidates returned for this key. Save your selection, then choose a model and effort under DSH-Codex Connect in the conversation.',
  apiFetch:'Fetch models', apiFetching:'Fetching models…', apiFetched:'Fetched {count} candidate(s) · {time}', apiFetchRequired:'Click Fetch models to load the project catalog.',
  apiFetchEmpty:'No matching models returned. Your selection is retained.', apiSelectionSave:'Save model selection', apiSelectionSaved:'Model selection saved.',
  apiSelectInvalid:'Invalid selection. Fetch models and try again.', apiSelectionEmpty:'Saving an empty selection hides this route in the picker.', apiCount:'Selected {count} / 64',
  apiEfforts:'Reasoning levels: {levels}', apiContext:'Context: {tokens}', apiUnknownNote:'Unknown capabilities. Conservative limits apply; no selectable efforts.', apiUnlistedNote:'Missing from the fetched list. Uncheck and save to disable it.',
  apiStale:'Previous fetch · {time}', apiDiscard:'Discard changes', apiFilter:'Filter by name or ID', apiNoMatch:'No matching models',
};

export function useConnectMode() {
  const secret = react.useRef(null), pending = react.useRef(null);
  const [state,setState] = react.useState(null), [catalog,setCatalog] = react.useState(null);
  const [selection,setSelection] = react.useState([]), [notice,setNotice] = react.useState('');
  const [active,setActive] = react.useState('status'), [confirm,setConfirm] = react.useState(false);
  const desktop = location.protocol === 'dsh-app:' && location.host === 'app';
  const local = desktop || (['http:','https:'].includes(location.protocol) && ['127.0.0.1','[::1]'].includes(location.hostname));
  const submit = async (action,mode) => {
    if (pending.current || !local) return;
    const controller = new AbortController(); pending.current = controller;
    const timeout = setTimeout(()=>controller.abort(),action === 'models' ? 22000 : 15000);
    setNotice(''); setConfirm(false); setActive(action);
    const payload = {action};
    if (action !== 'status') payload.revision = state?.revision;
    if (action === 'mode') payload.mode = mode;
    if (action === 'save') payload.key = secret.current?.value.trim();
    if (action === 'select') payload.models = selection;
    if (secret.current) secret.current.value = '';
    try {
      const response = await fetch('/plugins/dsh-codex-connect/openai-api', {
        method:'POST', credentials:'same-origin', redirect:'error', cache:'no-store', signal:controller.signal,
        headers:{'content-type':'application/json', ...(desktop ? {'x-connect-desktop':'1'} : {})}, body:JSON.stringify(payload)
      });
      const data = await response.json();
      if (pending.current !== controller) return;
      if (!response.ok) {
        if (response.status === 409 && data?.error === 'BUSY') return setNotice('modeBusy');
        if (response.status === 400 && action === 'save') return setNotice('apiInvalid');
        if (response.status === 400 && action === 'select') return setNotice('apiSelectInvalid');
        if (response.status === 409 || response.status === 403) {
          setState(null); setCatalog(null); setSelection([]);
          return setNotice(response.status === 403 ? 'apiLocal' : 'modeChanged');
        }
        if (action === 'models') return setNotice(response.status === 401 ? 'apiKeyRejected' : response.status === 429 ? 'apiRateLimited' : 'apiFetchFailed');
        throw Error();
      }
      if (!Array.isArray(data?.models) || !data.models.every(item => typeof item?.id === 'string' && typeof item.name === 'string')) throw Error();
      for (const model of data.models) model.reasoningEfforts = Array.isArray(model.reasoningEfforts)
        ? model.reasoningEfforts.filter(id => CONNECT_RESPONSE_EFFORTS.includes(id)) : [];
      if (action === 'models') {
        setCatalog({items:data.models,time:new Date().toLocaleTimeString()}); setNotice('apiFetched'); return;
      }
      if (typeof data.configured !== 'boolean' || !['account','api'].includes(data.mode) || typeof data.revision !== 'string'
        || action === 'mode' && data.mode !== mode || action === 'save' && !data.configured || action === 'remove' && data.configured) throw Error();
      setState({...data,readTime:new Date().toLocaleTimeString()}); setSelection(data.models.map(m=>m.id));
      if (action !== 'select') setCatalog(null);
      setNotice(({save:'apiSaved',remove:'apiRemoved',select:'apiSelectionSaved',mode:'modeDone',status:state?'apiReadOk':''})[action] || '');
    } catch {
      if (pending.current !== controller) return;
      if (action !== 'models') {setState(null); setCatalog(null); setSelection([]);}
      setNotice(action === 'models' ? 'apiFetchFailed' : 'apiFailure');
    } finally {
      clearTimeout(timeout);
      if (pending.current === controller) {pending.current=null;setActive('');}
    }
  };
  react.useEffect(()=>{
    if (local) submit('status'); else {setNotice('apiLocal');setActive('');}
    const clear = () => { if (document.hidden && secret.current) secret.current.value = ''; };
    document.addEventListener('visibilitychange',clear);
    return () => {document.removeEventListener('visibilitychange',clear); pending.current?.abort(); pending.current=null;};
  },[]);
  const saved = state?.models ?? [];
  const dirty = selection.length !== saved.length || saved.some(m=>!selection.includes(m.id));
  return {state,api:state?.mode === 'api',local,secret,active,notice,confirm,setConfirm,catalog,selection,setSelection:value=>{setSelection(value);setNotice('');},dirty,submit};
}

// Never populate the replacement input with an existing key. Only this mounted
// owner action has a transient read-only DOM value; React never stores it.
export function SavedApiKey({t,revision}) {
  const h=react.createElement;
  const node=react.useRef(null), pending=react.useRef(null), timer=react.useRef(null);
  const [phase,setPhase]=react.useState('hidden');
  function clear() {
    const controller=pending.current; pending.current=null; controller?.abort();
    clearTimeout(timer.current); timer.current=null;
    if (node.current) node.current.value='';
  }
  function hide() { clear(); setPhase('hidden'); }
  react.useLayoutEffect(()=>{
    const el=node.current;
    const visibility=()=>{if(document.hidden) hide();};
    const cover=()=>{if(el?.parentElement?.closest('[hidden],[aria-hidden="true"]')) hide();};
    const observer=window.MutationObserver ? new window.MutationObserver(cover) : null;
    for (let parent=el?.parentElement; parent; parent=parent.parentElement) {
      observer?.observe(parent,{attributes:true,attributeFilter:['hidden','aria-hidden']});
    }
    window.addEventListener('blur',hide);window.addEventListener('pagehide',hide);
    document.addEventListener('visibilitychange',visibility);
    return ()=>{
      observer?.disconnect();window.removeEventListener('blur',hide);window.removeEventListener('pagehide',hide);
      document.removeEventListener('visibilitychange',visibility);clear();if(el)el.value='';
    };
  },[]);
  async function reveal() {
    if (pending.current || !node.current || document.hidden) return;
    clear(); setPhase('reading');
    const controller=new AbortController(); pending.current=controller;
    timer.current=setTimeout(()=>{if(pending.current===controller){clear();setPhase('error');}},10000);
    try {
      const desktop=location.protocol==='dsh-app:' && location.host==='app';
      const response=await fetch('/plugins/dsh-codex-connect/openai-api',{
        method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',signal:controller.signal,
        headers:{'content-type':'application/json','x-connect-reveal':'1',...(desktop?{'x-connect-desktop':'1'}:{})},
        body:JSON.stringify({action:'reveal',revision,confirm:true})
      });
      if (!response.ok) throw Error();
      const data=await response.json();
      if (pending.current!==controller || !node.current) return;
      if (document.hidden || node.current.parentElement?.closest('[hidden],[aria-hidden="true"]')) return hide();
      if (typeof data?.key!=='string' || !/^sk-[A-Za-z0-9_-]{12,509}$/.test(data.key)) throw Error();
      clearTimeout(timer.current); pending.current=null;
      node.current.value=data.key; setPhase('shown'); timer.current=setTimeout(hide,30000);
    } catch { if (pending.current===controller) {clear(); setPhase('error');} }
  }
  const shown=phase==='shown',reading=phase==='reading';
  return h('div',{style:{display:'grid',gap:6,minWidth:0},onKeyDown:e=>{if(e.key==='Escape')hide();},
    onBlur:e=>{if(!e.currentTarget.contains(e.relatedTarget))hide();}}, 
    h('div',{style:{...rowStyle,justifyContent:'flex-start'}},
      h('button',{type:'button',style:buttonStyle,'aria-pressed':shown,onClick:shown||reading?hide:reveal},t(shown?'apiHide':reading?'apiCancel':'apiShow')),
      (shown||reading)&&h('span',{role:'status',style:bodyStyle},t(shown?'apiHideSoon':'apiRevealing'))),
    h('textarea',{ref:node,hidden:!shown,'aria-label':t('apiSecret'),readOnly:true,spellCheck:false,autoComplete:'off',translate:'no',rows:4,
      onClick:event=>event.currentTarget.select(),
      style:{...buttonStyle,fontFamily:'monospace',cursor:'text',userSelect:'text',overflowWrap:'anywhere',resize:'vertical',borderRadius:8,width:'100%',minWidth:0}}),
    phase==='error'&&h('span',{role:'alert',style:errorStyle$1},t('apiRevealError')));
}

export function OpenAIKeyPanel({ t, connection:c, page, go, locked=false, signing=false, collapsed=false }) {
  const h = react.createElement, { state, api, active, notice, confirm, catalog, selection, submit } = c;
  const [filter,setFilter] = react.useState('');
  const label = api ? 'modeApi' : 'modeAccount';
  const btn = (key,fn,style=buttonStyle,disabled=false,props={})=>{
    const {borderColor,...base}=style;
    if(borderColor) base.border='1px solid '+borderColor;
    return h('button',{type:'button',key,style:base,disabled:!!active||disabled,onClick:fn,...props},t(key));
  };
  const p = (key,args)=>h('p',{style:bodyStyle},t(key,args));
  const row = { ...rowStyle,justifyContent:'flex-start',flexWrap:'wrap',gap:8 };
  const input = { ...buttonStyle,cursor:'text',borderRadius:8,width:'100%',minWidth:0,boxSizing:'border-box' };
  const isError = ['apiInvalid','apiFailure','apiLocal','modeChanged','modeBusy','apiKeyRejected','apiRateLimited','apiFetchFailed','apiSelectInvalid'].includes(notice);
  const feedback = (active || notice) && h('p',{ role:isError?'alert':'status', style:isError?errorStyle$1:bodyStyle },
    t(active ? (active === 'models'?'apiFetching':'apiWaiting') : notice,{mode:t(label),count:catalog?.items.length??0,time:notice==='apiReadOk'?state?.readTime:catalog?.time??''}));
  if (!state) return h('div',{style:row},feedback,!active && c.local && btn('apiRetry',()=>submit('status')));
  if (page === 'account') {
    const disabled = locked || signing || c.dirty || confirm;
    return h('section',{style:{display:'grid',gap:10}},
      h('div',{role:'group','aria-label':t('modeTitle'),style:row},
        ...['account','api'].map(mode=>btn(mode==='api'?'modeApi':'modeAccount',()=>submit('mode',mode),
          mode===state.mode ? primaryButtonStyle:buttonStyle,disabled||mode===state.mode,{key:mode,'aria-pressed':mode===state.mode}))),
      p('modeHint'),signing ? p('modeBusy') : (locked||c.dirty) && p('modeDirty'),feedback,
      h('div',{style:row},btn('apiRetry',()=>submit('status'),buttonStyle,disabled)),
      api && h('div',{style:{borderTop:'1px solid var(--dsw-alias-border-l2)',paddingTop:14,display:'grid',gap:10}},
        p(state.configured?'apiReady':'apiEmpty',{count:state.models.length}),
        state.configured && !collapsed && !confirm && !active && h(SavedApiKey,{key:state.revision,t,revision:state.revision}),
        !confirm && h('label',{style:{...bodyStyle,display:'grid',gap:6}},t('apiKey'),
          h('input',{ref:c.secret,type:'password',placeholder:'sk-…',maxLength:512,disabled:!!active,spellCheck:false,autoCapitalize:'none',autoCorrect:'off',autoComplete:'new-password',style:input})),
        !confirm && p('apiStorage'),confirm && h('p',{role:'alert',style:bodyStyle},t('apiWarning')),
        h('div',{style:row},confirm ? btn('apiConfirm',()=>submit('remove'),dangerButtonStyle)
          : btn(state.configured?'apiReplace':'apiSave',()=>submit('save'),primaryButtonStyle,c.dirty),
          state.configured && (confirm ? btn('apiCancel',()=>c.setConfirm(false)) : btn('apiRemove',()=>{c.secret.current.value='';c.setConfirm(true);},dangerButtonStyle,c.dirty))),
        !confirm && p('apiHelp'),!confirm && p('apiHistory'),!confirm && state.configured && h('div',{style:row},btn('apiToModels',()=>go('models')))));
  }
  if (!api) return null;
  if (page !== 'models') return p('modeOnly');
  if (!state.configured) return h('div',{style:row},p('apiKeyRequired'),btn('apiToAccount',()=>go('account')));
  const options = catalog ? [...catalog.items,...state.models.filter(m=>!catalog.items.some(n=>n.id===m.id)).map(m=>({...m,absent:true}))] : state.models;
  const visible = options.filter(m=>(m.name+' '+m.id).toLowerCase().includes(filter.toLowerCase().trim()));
  return h('section',{style:{display:'grid',gap:10}},
    h('h3',{style:quotaTitleStyle},t('apiModelsHeading')+' · '+t('modeApi')),p('apiModelsHint'),
    h('div',{style:row},btn('apiFetch',()=>submit('models'),buttonStyle,c.dirty),p('apiCount',{count:selection.length})),
    !['modeDone','apiSaved','apiRemoved','apiReadOk'].includes(notice) && feedback,
    catalog && isError && p('apiStale',{time:catalog.time}),
    !catalog && !options.length && p('apiFetchRequired'),catalog?.items.length===0 && p('apiFetchEmpty'),
    (filter || options.length>6) && h('input',{type:'search','aria-label':t('apiFilter'),placeholder:t('apiFilter'),value:filter,onChange:e=>setFilter(e.currentTarget.value),style:input}),
    !visible.length && options.length>0 && p('apiNoMatch'),
    options.length>0 && h('div',{role:'group','aria-label':t('apiModelsHeading'),style:{maxHeight:'48vh',overflowY:'auto'}},...visible.map(m=>{
      const checked = selection.includes(m.id);
      return h('label',{key:m.id,style:{display:'flex',gap:10,alignItems:'flex-start',padding:'10px 0',borderBottom:'1px solid var(--dsw-alias-border-l2)',cursor:'pointer'}},
        h('input',{type:'checkbox',checked,disabled:!!active || !checked && selection.length>=64,onChange:()=>c.setSelection(ids=>checked?ids.filter(id=>id!==m.id):[...ids,m.id])}),
        h('span',{style:{display:'grid',minWidth:0,gap:3,overflowWrap:'anywhere'}},
          h('span',{style:{...bodyStyle,color:'var(--dsw-alias-label-primary)',fontWeight:500}},m.name===m.id?m.id:`${m.name} (${m.id})`),
          m.contextWindow && h('span',{style:bodyStyle},t('apiContext',{tokens:m.contextWindow.toLocaleString()})),
          m.reasoningEfforts?.length>0 && h('span',{style:bodyStyle},t('apiEfforts',{levels:m.reasoningEfforts.map(v=>v.charAt(0).toUpperCase()+v.slice(1)).join(' · ')})),
          !m.known && h('span',{style:bodyStyle},t('apiUnknownNote')),m.absent && h('span',{style:bodyStyle},t('apiUnlistedNote'))));
    })),
    !selection.length && c.dirty && p('apiSelectionEmpty'),options.length>0 && h('div',{style:row},
      btn('apiDiscard',()=>c.setSelection(state.models.map(m=>m.id)),buttonStyle,!c.dirty),
      btn('apiSelectionSave',()=>submit('select'),primaryButtonStyle,!c.dirty)));
}
