/* Wireframe Studio V6: floating chat and UI-only collaboration. Existing wireframe
   engine stays in script.js. Local tester never connects/saves to Firebase. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const screen = $('wireframeMakerScreen');
  if (!screen) return;
  screen.classList.add('wf-refined');
  // V12: only a valid same-tab, same-student handoff may use history to return
  // to the cached main app. Never guess arbitrary browser history destinations.
  window.G8WFReturnToProjects = () => {
    const uid = String(appSession?.student?.uid || '');
    const authUid = String(getFirebaseActiveUser?.()?.uid || '');
    if (!uid || uid !== authUid) throw Error('Your student session changed. Please sign in again.');
    let handoff = null;
    try { handoff = JSON.parse(sessionStorage.getItem('g8code.wireframe.route.v1') || 'null'); } catch (_) {}
    const age = Date.now() - Number(handoff?.at || 0);
    const verified = handoff?.uid === uid && handoff.from === 'index.html' &&
      age >= -10000 && age < 24 * 60 * 60 * 1000;
    const ticketKey = 'g8code.officialStudio.return.v1';
    sessionStorage.setItem(ticketKey, JSON.stringify({route:'projects',uid,at:Date.now()}));
    // We must allow a verified internal page transition through the exit guard.
    window.ICT8AppExitGuard?.allowNextUnload?.();
    if (verified) {
      const current = new URL(location.href);
      const appPath = new URL('index.html',current.href).pathname;
      try {
        const entries = window.navigation?.entries?.();
        const currentEntry = window.navigation?.currentEntry;
        const active = Array.isArray(entries)
          ? entries.findIndex(item => item.key === currentEntry?.key) : -1;
        if (active > 0) {
          for (let i = active - 1; i >= 0; i--) {
            const entryUrl = new URL(entries[i].url);
            if (entryUrl.origin === current.origin && entryUrl.pathname === appPath) {
              sessionStorage.removeItem('g8code.wireframe.route.v1');
              history.go(i-active);
              return true;
            }
          }
        }
      } catch (error) { console.info('Exact return history unavailable', error); }
      // Browser without Navigation API: the originating page explicitly
      // recorded its history length. No fixed -1/-2 guess is necessary.
      const originLength = Number(handoff.historyLength);
      const backSteps = history.length - originLength;
      if (Number.isSafeInteger(originLength) && originLength > 0 &&
          Number.isSafeInteger(backSteps) && backSteps >= 1 && backSteps <= 6) {
        sessionStorage.removeItem('g8code.wireframe.route.v1');
        history.go(-backSteps);
        return true;
      }
    }
    // Direct-open/reload/fresh-tab fallback: the bridge will verify Firebase
    // identity and profile, then open My Projects without a login detour.
    sessionStorage.removeItem('g8code.wireframe.route.v1');
    location.replace('index.html');
    return true;
  };
  const svg = (d) => `<svg class="wf-svg" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const paths = {
    back:'<path d="m15 18-6-6 6-6"/><path d="M20 12H9"/>',
    desktop:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>',
    phone:'<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-2"/>',
    redo:'<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h2"/>',
    preview:'<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    focus:'<path d="M8 3H4v4m12-4h4v4M4 17v4h4m12-4v4h-4"/>',
    export:'<path d="M12 3v12m-4-4 4 4 4-4M4 17v4h16v-4"/>',
    code:'<path d="m8 8-4 4 4 4m8-8 4 4-4 4M14 4l-4 16"/>',
    collaborate:'<path d="M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 20v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    theme:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',
    save:'<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
    tools:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M3 9h6"/>',
    properties:'<path d="M4 21V3m8 18V3m8 18V3"/><circle cx="4" cy="9" r="2" fill="currentColor" stroke="none"/><circle cx="12" cy="16" r="2" fill="currentColor" stroke="none"/><circle cx="20" cy="7" r="2" fill="currentColor" stroke="none"/>',
    add:'<path d="M12 5v14M5 12h14"/>',
    rename:'<path d="m15 5 4 4M4 20l5-1 11-11a2.8 2.8 0 0 0-4-4L5 15l-1 5Z"/>',
    duplicate:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    home:'<path d="m3 11 9-8 9 8M5 10v11h14V10M9 21v-7h6v7"/>',
    delete:'<path d="M3 6h18m-16 0 1 15h12l1-15M9 6V4h6v2m-5 4v7m4-7v7"/>',
    snap:'<path d="M3 8h18M3 16h18M8 3v18M16 3v18"/>',
    group:'<rect x="4" y="4" width="8" height="8" rx="1"/><rect x="12" y="12" width="8" height="8" rx="1"/><path d="M3 16v5h5M16 3h5v5"/>',
    ungroup:'<rect x="4" y="4" width="8" height="8" rx="1"/><rect x="12" y="12" width="8" height="8" rx="1"/><path d="M3 17v4h4M17 3h4v4"/>',
    close:'<path d="M5 5l14 14M19 5 5 19"/>',
    menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
    layout:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M10 9v12"/>',
    section:'<rect x="3" y="6" width="18" height="12" rx="2"/>',
    text:'<path d="M4 6V4h16v2M12 4v16m-4 0h8"/>',
    button:'<rect x="3" y="7" width="18" height="10" rx="4"/><path d="M9 12h6"/>',
    link:'<path d="M10 13a5 5 0 0 0 7 .5l3-3a5 5 0 1 0-7-7l-2 2"/><path d="M14 11a5 5 0 0 0-7-.5l-3 3a5 5 0 0 0 7 7l2-2"/>',
    image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    card:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 10h18M7 15h6"/>',
    input:'<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 9v6m-2-3h4"/>',
    footer:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 16h18"/>',
    layers:'<path d="m12 2 9 5-9 5-9-5 9-5Zm-9 10 9 5 9-5M3 17l9 5 9-5"/>',
    arrows:'<path d="M4 12h16m-4-4 4 4-4 4m-8-8-4 4 4 4"/>',
    align:'<path d="M4 3v18M8 7h12M8 12h8M8 17h12"/>',
    front:'<path d="M7 7h12v12H7zM3 15V3h12"/>',
    backlayer:'<path d="M5 5h12v12H5zM9 9h12v12H9"/>',
    chat:'<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.95L3 21l1.95-5.5A8.5 8.5 0 1 1 21 11.5Z"/><path d="M8 11h8m-8 4h5"/>',
    zoom:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6m-3-3v6"/>',
    more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    send:'<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    pencil:'<path d="m16 4 4 4M3 21l5-.8L20 8a2.8 2.8 0 0 0-4-4L4 16l-1 5Z"/>'
  };
  const icons = [
    ['wireframeBackBtn','back','Back to My Projects'], ['wireframeDesktopBtn','desktop','Desktop canvas'],['wireframePhoneBtn','phone','Phone canvas'],
    ['wireframePaletteToggleBtn','tools','Toggle elements and layers'],['wireframePropertiesToggleBtn','properties','Toggle properties'],
    ['wireframeUndoBtn','undo','Undo (Ctrl+Z)'],['wireframeRedoBtn','redo','Redo (Ctrl+Y)'],
    ['wireframePreviewBtn','preview','Preview / edit'],['wireframeFocusBtn','focus','Focus mode'],['wireframeExitFocusBtn','close','Exit focus mode'],
    ['wireframeExportBtn','export','Export PNG or PDF'],['wireframeConvertBtn','code','Create Starter Code'],
    ['wfCollabOpen','collaborate','Collaborate with classmates'],['wfTheme','theme','Switch light or dark mode'],
    ['wireframeSaveBtn','save','Save project'],['wireframeAddPageBtn','add','Add a page'],
    ['wireframeRenamePageBtn','rename','Rename page'],['wireframeDuplicatePageBtn','duplicate','Duplicate page'],
    ['wireframeSetStartPageBtn','home','Set as start page'],['wireframeDeletePageBtn','delete','Delete page'],
    ['wireframeSnapBtn','snap','Toggle grid snapping'],['wireframeGroupBtn','group','Group elements (Ctrl+G)'],
    ['wireframeUngroupBtn','ungroup','Ungroup elements'],['wireframeDuplicateBtn','duplicate','Duplicate selected'],
    ['wireframeDeleteBtn','delete','Delete selected'],['wireframeBringFrontBtn','front','Bring to front'],['wireframeSendBackBtn','backlayer','Send to back'],
    ['wireframePaletteCloseBtn','close','Hide elements'],['wireframePropertiesCloseBtn','close','Hide properties'],
    ['wireframeDistributeHBtn','arrows','Distribute horizontally'],['wireframeDistributeVBtn','arrows','Distribute vertically']
  ];
  const installIcon = (button, name, tip) => {
    if (!button || !paths[name]) return;
    button.classList.add('wf-icon-btn');
    button.dataset.tip = tip;
    button.removeAttribute('title'); // Floating tooltip handles hover; aria-label handles screen readers.
    button.setAttribute('aria-label',tip);
    const apply=()=>{
      const currentIcon = button.id === 'wireframePreviewBtn' && button.getAttribute('aria-pressed') === 'true' ? 'pencil' : name;
      if (button.dataset.wfCurrentIcon === currentIcon && button.childNodes.length === 1 && button.firstElementChild?.classList.contains('wf-svg')) return;
      button.dataset.wfCurrentIcon = currentIcon;
      button.innerHTML = svg(paths[currentIcon]);
    };
    apply();
    new MutationObserver(apply).observe(button,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['aria-pressed']});
  };
  icons.forEach(([id,name,tip])=>installIcon($(id),name,tip));
  const elementIcons={nav:'layout',section:'section',heading:'text',text:'text',button:'button',link:'link',image:'image',card:'card',input:'input',footer:'footer'};
  screen.querySelectorAll('[data-wireframe-add]').forEach(button=>{
    const type=button.dataset.wireframeAdd;
    installIcon(button,elementIcons[type]||'add',`Add ${type === 'nav' ? 'Navigation' : type}`);
    button.classList.add('wf-element-tool');
  });
  // Keep property inputs and page names textual; all action tools are icon-only.
  screen.querySelectorAll('[data-wireframe-layout-align]').forEach(button=>{
    installIcon(button,'align',button.title||`Align ${button.dataset.wireframeLayoutAlign}`);
  });
  const stage=screen.querySelector('.wireframe-maker-workspace');
  const palette=$('wireframePalette');
  const rail=document.createElement('nav');
  rail.className='wf-tool-rail';
  rail.setAttribute('aria-label','Workspace tools');
  stage.insertBefore(rail,palette);
  const railHeading=document.createElement('div');
  railHeading.className='wf-rail-mark';railHeading.textContent='W';railHeading.title='Wireframe Studio';rail.append(railHeading);
  const railTools=document.createElement('div');railTools.className='wf-rail-actions';rail.append(railTools);
  ['wireframePaletteToggleBtn','wireframePropertiesToggleBtn'].forEach(id=>{const el=$(id);if(el)railTools.append(el);});
  const railDivider=document.createElement('div');railDivider.className='wf-rail-divider';rail.append(railDivider);
  for(const type of ['nav','section','heading','text','button','image','card','input']){
    const source=screen.querySelector(`[data-wireframe-add="${type}"]`);
    if(!source)continue;
    const btn=document.createElement('button');
    btn.type='button';btn.className='wf-rail-add';btn.dataset.tip=`Add ${type==='nav'?'Navigation':type}`;
    btn.setAttribute('aria-label',btn.dataset.tip);
    btn.innerHTML=svg(paths[elementIcons[type]||'add']);
    btn.addEventListener('click',()=>source.click());rail.append(btn);
  }
  const editorStage=screen.querySelector('.wireframe-stage-section');
  // Put zoom with canvas actions rather than leaving it inside an overflowing header.
  const zoomWrap=screen.querySelector('.wireframe-zoom-wrap');
  const stageTools=screen.querySelector('.wireframe-stage-actions');
  if(zoomWrap&&stageTools){zoomWrap.classList.add('wf-zoom-control');stageTools.append(zoomWrap);}
  // Use compact status beneath title, not as another giant header button.
  const saveState=$('wireframeSaveState');
  if(saveState){ saveState.classList.add('wf-save-indicator'); screen.querySelector('.wireframe-topbar-left > div')?.append(saveState); }
  const autoState=$('wireframeAutosaveMode');if(autoState)autoState.classList.add('wf-autosave-indicator');
  const roleChip=document.createElement('span');
  roleChip.id='wfV11Role';roleChip.className='g8v11-role-badge';roleChip.hidden=true;
  roleChip.setAttribute('aria-label','Your collaboration role');
  screen.querySelector('.wireframe-topbar-left')?.append(roleChip);
  const modalRole=document.createElement('span');
  modalRole.id='wfV11ModalRole';modalRole.className='g8v11-role-badge';modalRole.hidden=true;
  $('wfCollabTitle')?.insertAdjacentElement('afterend',modalRole);
  const theme=$('wfTheme');
  if(theme)theme.onclick=()=>{
    const dark=(document.body.dataset.studentAppAppearance||document.documentElement.dataset.theme)==='dark';
    if(window.G8WireframeLocalTest){
      const next=dark?'light':'dark';
      document.documentElement.dataset.theme=next;document.body.dataset.studentAppAppearance=next;
      try{localStorage.setItem('g8code.wireframe.testTheme.v1',next);}catch(_){}
    }else if(typeof applyTheme==='function')applyTheme(dark?'light':'dark');
  };
  // Collaboration is intentionally UI-only. These room codes never reach a server.
  // Chat messages likewise never leave this browser, and cannot be received remotely.
  // Device-specific action surfaces. The actual editor buttons remain the single
  // source of truth for enabled state and event handlers (admin restrictions too).
  const compact=window.matchMedia('(max-width:980px)');
  // V13: keep Layers one tap away inside the mobile Elements panel.
  // Desktop continues to display Components and Layers together.
  const paletteTabs = document.createElement('div');
  paletteTabs.className = 'wf-palette-tabs';
  paletteTabs.setAttribute('role', 'group');
  paletteTabs.setAttribute('aria-label', 'Elements or layers');
  const paletteTabButtons = {};
  for (const [value, title] of [['elements', 'Elements'], ['layers', 'Layers']]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'wf-palette-tab';
    button.textContent = title;
    button.setAttribute('aria-controls', value === 'layers' ? 'wireframeLayersList' : 'wireframePalette');
    button.addEventListener('click', () => switchPaletteTab(value));
    paletteTabButtons[value] = button;
    paletteTabs.append(button);
  }
  palette?.querySelector('.wireframe-panel-heading')?.after(paletteTabs);
  function switchPaletteTab(value) {
    if (!palette) return;
    const next = value === 'layers' ? 'layers' : 'elements';
    palette.dataset.wfPaletteTab = next;
    for (const [key, button] of Object.entries(paletteTabButtons)) {
      button.setAttribute('aria-pressed', String(key === next));
      button.classList.toggle('active', key === next);
    }
    if (next === 'layers') {
      const list = $('wireframeLayersList');
      if (list) list.scrollTop = 0;
    }
    palette.scrollTop = 0;
  }
  switchPaletteTab('elements');
  const mobileHeader=document.createElement('div');mobileHeader.className='wf-mobile-header-actions';
  screen.querySelector('.wireframe-maker-topbar')?.append(mobileHeader);
  const mobileDock=document.createElement('nav');mobileDock.className='wf-mobile-dock';
  mobileDock.setAttribute('aria-label','Mobile wireframe actions');screen.append(mobileDock);
  const mobileBackdrop=document.createElement('button');
  mobileBackdrop.className='wf-mobile-panel-backdrop';mobileBackdrop.type='button';
  mobileBackdrop.setAttribute('aria-label','Close open panel');screen.querySelector('.wireframe-maker-workspace')?.append(mobileBackdrop);
  const sheetOverlay=document.createElement('div');sheetOverlay.id='wfMobileOverlay';
  sheetOverlay.className='wf-mobile-overlay';sheetOverlay.hidden=true;
  sheetOverlay.innerHTML=`<div class="wf-mobile-sheet" role="dialog" aria-modal="true" aria-label="More wireframe options"><header><h2 id="wfSheetTitle">Options</h2><button type="button" id="wfSheetClose" aria-label="Close menu"></button></header><div id="wfSheetBody" class="wf-mobile-sheet-body"></div></div>`;
  screen.append(sheetOverlay);$('wfSheetClose').innerHTML=svg(paths.close);
  const closeSheet=()=>{
    sheetOverlay.hidden=true;
    delete sheetOverlay.dataset.sheetKind;
    if(zoomWrap&&stageTools&&zoomWrap.parentElement!==stageTools)stageTools.append(zoomWrap);
  };
  $('wfSheetClose').addEventListener('click',closeSheet);
  sheetOverlay.addEventListener('pointerdown',event=>{if(event.target===sheetOverlay)closeSheet();});
  const openSheet=(title,build,{drawer=false}={})=>{
    if(!compact.matches)return;
    sheetOverlay.dataset.sheetKind=drawer?'actions':'bottom';
    $('wfSheetTitle').textContent=title;
    const body=$('wfSheetBody');body.replaceChildren();build(body);
    sheetOverlay.hidden=false;
    body.scrollTop=0;
    $('wfSheetClose').focus({preventScroll:true});
  };
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!sheetOverlay.hidden){event.preventDefault();closeSheet();}
  });
  // The More Actions drawer deliberately has no swipe-to-dismiss gesture:
  // finger movement always belongs to its native vertical scroll region.
  const doRealClick=id=>{const target=$(id);if(target&&!target.disabled)target.click();};
  const makeProxy=(id,iconName,description,container,{caption=false,immediate=null}={})=>{
    const button=document.createElement('button');button.type='button';button.className='wf-mobile-proxy';
    button.dataset.target=id||'';button.setAttribute('aria-label',description);
    button.innerHTML=svg(paths[iconName]||paths.more)+(caption?`<span>${description}</span>`:'');
    button.addEventListener('click',()=>{
      if(immediate)immediate();else if(id)doRealClick(id);
    });
    container.append(button);
    if(id){const real=$(id);if(real){
      const sync=()=>{button.disabled=real.disabled;button.setAttribute('aria-disabled',String(real.disabled));};
      new MutationObserver(sync).observe(real,{attributes:true,attributeFilter:['disabled']});sync();
    }}
    return button;
  };
  // V12.2: One normal tap performs the existing editor action. Long press
  // (~500ms) identifies the icon without performing the action. Keep the
  // touch gesture out of the scroll handler, with no second-tap state.
  const mobilePopup=(title,items)=>openSheet(title,body=>{
    const hint=document.createElement('div');
    hint.id='wfV121ActionHint';hint.className='wf-v121-action-hint';
    hint.hidden=true;hint.setAttribute('role','status');hint.setAttribute('aria-live','polite');
    const showHint=(message,button)=>{
      body.querySelectorAll('.wf-mobile-menu-item.is-identified').forEach(item=>item.classList.remove('is-identified'));
      hint.textContent=message;hint.hidden=false;
      button.classList.add('is-identified');
    };
    for(const row of items){
      if(row.heading){const separator=document.createElement('div');separator.className='wf-v121-menu-separator';separator.setAttribute('role','separator');separator.setAttribute('aria-label',row.heading);body.append(separator);continue;}
      const button=document.createElement('button');
      button.type='button';button.className='wf-mobile-menu-item wf-v121-action-icon';
      button.innerHTML=svg(paths[row.icon]||paths.more);
      button.setAttribute('aria-label',row.label);button.title=row.label;
      const actualId=()=>typeof row.id==='function'?row.id():row.id;
      const sync=()=>{
        const target=$(actualId());
        const unavailable=!!(target&&target.disabled);
        button.setAttribute('aria-disabled',String(unavailable));
        button.classList.toggle('is-unavailable',unavailable);
      };
      let pressTimer=0;
      let longPressed=false;
      let gestureMoved=false;
      let pointerStart=null;
      const cancelTimer=()=>{if(pressTimer){clearTimeout(pressTimer);pressTimer=0;}};
      const trackMove=(x,y)=>{
        if(!pointerStart)return;
        if(Math.hypot(x-pointerStart.x,y-pointerStart.y)>9){
          gestureMoved=true;cancelTimer();
        }
      };
      button.addEventListener('pointerdown',event=>{
        cancelTimer();longPressed=false;gestureMoved=false;
        pointerStart={x:event.clientX,y:event.clientY};
        if(event.pointerType==='mouse')return;
        pressTimer=setTimeout(()=>{
          pressTimer=0;
          if(!gestureMoved){longPressed=true;showHint(row.label,button);}
        },550);
      });
      button.addEventListener('pointermove',event=>trackMove(event.clientX,event.clientY));
      button.addEventListener('touchmove',event=>{
        const touch=event.touches[0];
        if(touch)trackMove(touch.clientX,touch.clientY);
      },{passive:true});
      button.addEventListener('pointerup',cancelTimer);
      button.addEventListener('pointercancel',()=>{cancelTimer();gestureMoved=true;});
      button.addEventListener('contextmenu',event=>{
        event.preventDefault();cancelTimer();
        if(!gestureMoved){longPressed=true;showHint(row.label,button);}
      });
      button.addEventListener('click',()=>{
        if(longPressed||gestureMoved){longPressed=false;gestureMoved=false;return;}
        sync();
        if(button.getAttribute('aria-disabled')==='true'){
          showHint(`${row.label} is not available right now`,button);return;
        }
        doRealClick(actualId());closeSheet();
      });
      body.append(button);
      const real=$(actualId());
      if(real)new MutationObserver(sync).observe(real,{attributes:true,attributeFilter:['disabled']});
      sync();
    }
    body.addEventListener('scroll',()=>{
      body.querySelectorAll('.wf-mobile-menu-item.is-identified').forEach(item=>item.classList.remove('is-identified'));
      hint.hidden=true;
    },{passive:true});
    body.append(hint);
  },{drawer:true});
  const menuItems=[
    {heading:'Project'},
    {id:'wireframeSaveBtn',icon:'save',label:'Save project'},
    {heading:'Appearance'},
    {id:'wfTheme',icon:'theme',label:'Switch light or dark mode'},
    {heading:'Canvas'},
    {id:()=>screen.classList.contains('is-focus-mode')?'wireframeExitFocusBtn':'wireframeFocusBtn',icon:'focus',label:'Toggle focus mode'},
    {id:'wireframeExportBtn',icon:'export',label:'Export PNG or PDF'},
    {id:'wireframeConvertBtn',icon:'code',label:'Create starter code'},
    {heading:'Elements'},
    {id:'wireframeDuplicateBtn',icon:'duplicate',label:'Duplicate selected element'},
    {id:'wireframeGroupBtn',icon:'group',label:'Group selected elements'},
    {id:'wireframeUngroupBtn',icon:'ungroup',label:'Ungroup selected elements'},
    {heading:'Pages'},
    {id:'wireframeRenamePageBtn',icon:'rename',label:'Rename current page'},
    {id:'wireframeDuplicatePageBtn',icon:'duplicate',label:'Duplicate current page'},
    {id:'wireframeSetStartPageBtn',icon:'home',label:'Set start page'},
    {id:'wireframeDeletePageBtn',icon:'delete',label:'Delete current page'}
  ];
  const mobileZoom=()=>openSheet('Canvas zoom',body=>{
    const description=document.createElement('p');description.className='wf-sheet-description';
    description.textContent='Choose Fit or a zoom level. The native dropdown opens inside this panel, not under a clipped toolbar.';
    body.append(description);
    if(zoomWrap)body.append(zoomWrap);
    const choices=document.createElement('div');choices.className='wf-zoom-shortcuts';
    for(const [value,label] of [['fit','Fit'],['0.5','50%'],['0.75','75%'],['1','100%']]){
      const b=document.createElement('button');b.type='button';b.textContent=label;
      b.addEventListener('click',()=>{
        const select=$('wireframeZoomSelect');if(select){select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}));}
        closeSheet();
      });choices.append(b);
    }body.append(choices);
  });
  const mobileOpenPanel=(id,other)=>{
    closeSheet();if(!compact.matches)return;
    if(other&&!screen.classList.contains(other))doRealClick(other==='palette-collapsed'?'wireframePaletteToggleBtn':'wireframePropertiesToggleBtn');
    doRealClick(id);
  };
  makeProxy('wireframeUndoBtn','undo','Undo',mobileHeader);
  makeProxy('wireframeRedoBtn','redo','Redo',mobileHeader);
  // The three single toggles share the existing editor state/handlers.
  const gridToggle=makeProxy('wireframeSnapBtn','snap','Grid on',mobileHeader);
  gridToggle.id='wfV121GridToggle';gridToggle.classList.add('wf-v121-header-toggle');
  const modeToggle=makeProxy('wireframePreviewBtn','preview','Preview design',mobileHeader);
  modeToggle.id='wfV121ModeToggle';modeToggle.classList.add('wf-v121-header-toggle');
  const deviceToggle=makeProxy(null,'desktop','Desktop layout',mobileHeader,{
    immediate:()=>doRealClick($('wireframePhoneBtn')?.getAttribute('aria-pressed')==='true'?'wireframeDesktopBtn':'wireframePhoneBtn')
  });
  deviceToggle.id='wfV121DeviceToggle';deviceToggle.classList.add('wf-v121-header-toggle');
  makeProxy(null,'more','More actions',mobileHeader,{immediate:()=>mobilePopup('More',menuItems)});
  makeProxy(null,'add','Elements',mobileDock,{caption:true,immediate:()=>{switchPaletteTab('elements');mobileOpenPanel('wireframePaletteToggleBtn','properties-collapsed');}});
  makeProxy(null,'properties','Properties',mobileDock,{caption:true,immediate:()=>mobileOpenPanel('wireframePropertiesToggleBtn','palette-collapsed')});
  makeProxy('wireframeDeleteBtn','delete','Delete',mobileDock,{caption:true});
  makeProxy(null,'zoom','Zoom',mobileDock,{caption:true,immediate:mobileZoom});
  const mobileCollab=makeProxy('wfCollabOpen','collaborate','Collaborate',mobileDock,{caption:true});
  mobileCollab.id='wfV11MobileCollab';
  const mobileChatButton=makeProxy(null,'chat','Chat',mobileDock,{caption:true,immediate:()=>chatPanel.hidden?showChat():closeChat()});
  mobileChatButton.id='wfV14MobileChat';
  // V12 permanent mobile Add Page: stays in the Pages bar, not in More Actions.
  const quickAdd=$('wfV12AddPage');
  if(quickAdd){
    quickAdd.innerHTML=svg(paths.add);
    quickAdd.addEventListener('click',()=>doRealClick('wireframeAddPageBtn'));
    const realAdd=$('wireframeAddPageBtn');
    if(realAdd){
      const syncAdd=()=>{quickAdd.disabled=realAdd.disabled;quickAdd.title=realAdd.disabled?'Add Page unavailable in Preview or at page limit':'Add a page';};
      new MutationObserver(syncAdd).observe(realAdd,{attributes:true,attributeFilter:['disabled']});syncAdd();
    }
  }
  // Single source of truth: the REAL editor's aria-pressed state determines
  // the labels and icons; no duplicate controls or invented mode state.
  const syncEditorToggles=()=>{
    const isPreview=$('wireframePreviewBtn')?.getAttribute('aria-pressed')==='true';
    const isPhone=$('wireframePhoneBtn')?.getAttribute('aria-pressed')==='true';
    const gridEnabled=$('wireframeSnapBtn')?.getAttribute('aria-pressed')==='true';
    const gridDisabled=!!$('wireframeSnapBtn')?.disabled;
    screen.dataset.wfMode=isPreview?'preview':'edit';
    screen.dataset.wfDevice=isPhone?'phone':'desktop';
    const sync=(button,icon,label,pressed,disabled=false)=>{
      if(!button)return;
      if(button.dataset.wfProxyIcon!==icon){button.innerHTML=svg(paths[icon]);button.dataset.wfProxyIcon=icon;}
      button.setAttribute('aria-label',label);button.title=label;
      button.setAttribute('aria-pressed',String(pressed));
      button.classList.toggle('is-on',pressed);
      button.disabled=disabled;
    };
    sync(modeToggle,isPreview?'pencil':'preview',isPreview?'Preview mode active · Return to editing':'Edit mode active · Preview design',isPreview);
    sync(deviceToggle,isPhone?'phone':'desktop',isPhone?'Phone layout active · Switch to desktop':'Desktop layout active · Switch to phone',isPhone);
    sync(gridToggle,'snap',gridDisabled?'Grid unavailable in preview':gridEnabled?'Grid on · Tap to turn off':'Grid off · Tap to turn on',gridEnabled,gridDisabled);
    const sourcePreview=$('wireframePreviewBtn');
    if(sourcePreview){
      const label=isPreview?'Preview mode active · Return to editing':'Edit mode active · Preview design';
      sourcePreview.dataset.tip=label;sourcePreview.setAttribute('aria-label',label);
      const floatingLabel=$('wfFloatingTooltip');
      if(floatingLabel&&!floatingLabel.hidden&&sourcePreview.matches(':hover'))floatingLabel.textContent=label;
    }
  };
  for(const id of ['wireframePreviewBtn','wireframeDesktopBtn','wireframePhoneBtn','wireframeSnapBtn']){
    const button=$(id);
    if(button)new MutationObserver(syncEditorToggles).observe(button,{attributes:true,attributeFilter:['aria-pressed','disabled']});
  }
  syncEditorToggles();

  // V12.1 Properties: short beginner-friendly tabs. Move existing DOM nodes
  // rather than cloning inputs, so every original listener and ID keeps working.
  const propertyBody=$('wireframeElementProperties');
  const properties=$('wireframeProperties');
  if(propertyBody&&properties){
    const sections=Array.from(propertyBody.children);
    const basic=sections.find(el=>el.getAttribute('aria-label')==='Content settings');
    const size=sections.find(el=>el.getAttribute('aria-label')==='Size and position settings');
    const appearance=sections.find(el=>el.getAttribute('aria-label')==='Appearance settings');
    const image=sections.find(el=>el.id==='wireframeImageProperties');
    const spacing=sections.find(el=>el.getAttribute('aria-label')==='Spacing settings');
    const advanced=sections.find(el=>el.classList.contains('wf-property-advanced'));
    if(basic&&size&&appearance&&image&&spacing&&advanced){
      const bar=document.createElement('div');bar.id='wfV121PropertyTabs';bar.className='wf-v121-property-tabs';
      bar.setAttribute('role','tablist');bar.setAttribute('aria-label','Property settings');
      const tabMap=new Map();
      const panelMap=new Map();
      const activate=key=>{
        for(const [name,tab] of tabMap){
          const active=name===key;
          tab.classList.toggle('active',active);tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;
          panelMap.get(name).hidden=!active;
        }
      };
      for(const [key,label] of [['basic','Basic'],['style','Style'],['more','More']]){
        const tab=document.createElement('button');tab.type='button';tab.id=`wfV121Tab-${key}`;
        tab.setAttribute('role','tab');tab.setAttribute('aria-controls',`wfV121Panel-${key}`);tab.textContent=label;
        tab.addEventListener('click',()=>activate(key));bar.append(tab);tabMap.set(key,tab);
        const panel=document.createElement('section');panel.id=`wfV121Panel-${key}`;
        panel.className='wf-v121-property-panel';panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',tab.id);
        panelMap.set(key,panel);
      }
      bar.addEventListener('keydown',event=>{
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
        const keys=Array.from(tabMap.keys());const current=keys.findIndex(key=>tabMap.get(key)===document.activeElement);
        if(current<0)return;
        event.preventDefault();
        const next=event.key==='Home'?0:event.key==='End'?keys.length-1:(current+(event.key==='ArrowRight'?1:-1)+keys.length)%keys.length;
        activate(keys[next]);tabMap.get(keys[next]).focus();
      });
      propertyBody.replaceChildren(bar,...panelMap.values());
      basic.querySelector('h3')?.remove();basic.querySelector('p')?.remove();
      size.querySelector('h3')?.remove();size.querySelector('p')?.remove();
      const sizeTitle=document.createElement('h3');sizeTitle.textContent='Size';size.prepend(sizeTitle);
      // Move X/Y to More, so Basic shows only the two size fields most
      // students need. Keep the ORIGINAL input nodes and listeners intact.
      const x=size.querySelector('#wireframeElementX')?.closest('label');
      const y=size.querySelector('#wireframeElementY')?.closest('label');
      const position=document.createElement('section');position.className='wf-property-section';
      const posTitle=document.createElement('h3');posTitle.textContent='Position on canvas';position.append(posTitle);
      const posGrid=document.createElement('div');posGrid.className='wireframe-property-two-col wf-properties-grid';
      if(x)posGrid.append(x);if(y)posGrid.append(y);
      position.append(posGrid);
      panelMap.get('basic').append(basic,size);
      panelMap.get('style').append(appearance,image,spacing);
      panelMap.get('more').append(position,advanced);
      const tip=document.createElement('p');tip.className='wf-v121-property-tip';tip.textContent='Tip: You can also drag an element on the canvas to move it.';
      panelMap.get('basic').append(tip);
      const canvasSettings=$('wfPageSettings');
      const selectionTools=$('wireframeSelectionTools');
      const arrange=document.createElement('details');arrange.className='wf-v121-arrange';
      const summary=document.createElement('summary');summary.textContent='Align & arrange selected elements';arrange.append(summary);
      if(selectionTools){selectionTools.parentNode.insertBefore(arrange,selectionTools);arrange.append(selectionTools);}
      const syncPropVisibility=()=>{
        const editing=!propertyBody.classList.contains('hidden');
        if(canvasSettings)canvasSettings.hidden=editing;
        const hasSelection=!!selectionTools&&!selectionTools.classList.contains('hidden');
        arrange.hidden=!hasSelection;
      };
      if(selectionTools)new MutationObserver(syncPropVisibility).observe(selectionTools,{attributes:true,attributeFilter:['class']});
      new MutationObserver(syncPropVisibility).observe(propertyBody,{attributes:true,attributeFilter:['class']});
      activate('basic');syncPropVisibility();
    }
  }
  // Mobile panels are bottom sheets, never overlapping one another.
  mobileBackdrop.addEventListener('click',()=>{
    if(!screen.classList.contains('palette-collapsed'))doRealClick('wireframePaletteToggleBtn');
    if(!screen.classList.contains('properties-collapsed'))doRealClick('wireframePropertiesToggleBtn');
  });
  let compactPrimed=false;
  const settleCompact=()=>{
    if(!compact.matches){compactPrimed=false;closeSheet();return;}
    if(screen.classList.contains('hidden')||compactPrimed)return;
    compactPrimed=true;
    for(const [name,id] of [['palette-collapsed','wireframePaletteToggleBtn'],['properties-collapsed','wireframePropertiesToggleBtn']]){
      if(!screen.classList.contains(name))doRealClick(id);
    }
  };
  screen.addEventListener('click',event=>{
    if(!compact.matches)return;
    const button=event.target.closest?.('#wireframePaletteToggleBtn,#wireframePropertiesToggleBtn');
    if(!button)return;
    const toClose=button.id==='wireframePaletteToggleBtn'?'wireframePropertiesToggleBtn':'wireframePaletteToggleBtn';
    const activeClass=button.id==='wireframePaletteToggleBtn'?'palette-collapsed':'properties-collapsed';
    // The engine processes the click first and changes the screen class.
    queueMicrotask(()=>{if(!screen.classList.contains(activeClass)&&!screen.classList.contains(toClose==='wireframePropertiesToggleBtn'?'properties-collapsed':'palette-collapsed'))doRealClick(toClose);});
  });
  new MutationObserver(settleCompact).observe(screen,{attributes:true,attributeFilter:['class']});
  compact.addEventListener?.('change',settleCompact);
  settleCompact();
  const collab=$('wfCollab');
  const collaboration={role:'host',code:'',active:false,live:false,connected:false,messages:[],unread:0,members:[]};
  const liveApi=()=>window.G8WireframeLive;
  const chatSessionReady=()=>collaboration.active && collaboration.connected; // Also covers local Host/Join preview.

  const localTester=()=>!!window.G8WireframeLocalTest;
  const chatPanel=document.createElement('aside');
  chatPanel.id='wfChatPanel';chatPanel.className='wf-chat-panel';chatPanel.hidden=true;
  chatPanel.setAttribute('aria-label','Floating collaboration chat');
  chatPanel.innerHTML=`<div class="wf-chat-heading"><div><h2>Session chat</h2><p id="wfChatRoomInfo">No session yet</p></div><button type="button" id="wfChatClose" aria-label="Close chat"></button></div>
    <div id="wfChatNotice" class="wf-chat-notice" role="note">Chat is for this session only.</div>
    <div id="wfChatMessages" class="wf-chat-messages" role="log" aria-live="polite" aria-relevant="additions text"><p class="wf-chat-empty">Start a Host or Join preview to try the chat interface.</p></div>
    <form id="wfChatForm" class="wf-chat-form"><label for="wfChatInput" class="wf-visually-hidden">Your message</label><input id="wfChatInput" maxlength="500" placeholder="Start a preview session first" autocomplete="off" disabled><button type="submit" id="wfChatSend" aria-label="Send local preview message" disabled></button></form>`;
  screen.appendChild(chatPanel);
  // Modeless, floating overlay. It never participates in the editor's grid,
  // never changes the canvas zoom and never forces workspace margins.
  const chatHeading=chatPanel.querySelector('.wf-chat-heading');
  chatHeading.classList.add('wf-chat-drag-handle');
  chatHeading.setAttribute('aria-label','Drag chat window to move it');
  chatHeading.setAttribute('title','Drag to move chat window');
  const chatMin=document.createElement('button');
  chatMin.id='wfChatMin';chatMin.type='button';chatMin.setAttribute('aria-label','Minimize chat');
  chatMin.innerHTML=svg('<path d="M4 12h16"/>');
  chatHeading.insertBefore(chatMin,$('wfChatClose'));
  const chatGrip=document.createElement('div');
  chatGrip.id='wfChatResize';chatGrip.className='wf-chat-resize-grip';
  chatGrip.setAttribute('role','separator');chatGrip.setAttribute('aria-label','Resize floating chat');
  chatGrip.setAttribute('tabindex','0');
  chatPanel.append(chatGrip);
  const chatDesktop=window.matchMedia('(min-width:701px)');
  const chatStoreKey='g8code.wireframe.chatWindow.v9';
  const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  let chatGeometry=null;
  try{const saved=JSON.parse(localStorage.getItem(chatStoreKey)||'null');
    if(saved&&['x','y','w','h'].every(k=>Number.isFinite(saved[k])))chatGeometry=saved;
  }catch(_){}
  const saveGeometry=()=>{if(!chatDesktop.matches||chatPanel.hidden||chatPanel.classList.contains('wf-chat-minimized'))return;
    const r=chatPanel.getBoundingClientRect();chatGeometry={x:r.left,y:r.top,w:r.width,h:r.height};
    try{localStorage.setItem(chatStoreKey,JSON.stringify(chatGeometry));}catch(_){}
  };
  const setGeometry=(geom)=>{
    if(!chatDesktop.matches)return;
    const margin=8, w=clamp(Number(geom.w)||345,290,Math.max(290,innerWidth-2*margin));
    const h=clamp(Number(geom.h)||430,230,Math.max(230,innerHeight-2*margin));
    const x=clamp(Number(geom.x)||0,margin,Math.max(margin,innerWidth-w-margin));
    const y=clamp(Number(geom.y)||0,margin,Math.max(margin,innerHeight-h-margin));
    Object.assign(chatPanel.style,{left:`${x}px`,top:`${y}px`,width:`${w}px`,height:`${h}px`,right:'auto',bottom:'auto'});
  };
  const defaultGeometry=()=>({x:Math.max(8,innerWidth-365),y:Math.min(90,innerHeight/6),w:344,h:430});
  const showChat=()=>{
    if(!chatSessionReady())return;
    if(collab?.open)collab.close();closeSheet();chatPanel.hidden=false;
    screen.classList.add('wf-chat-open');
    if(chatPanel.classList.contains('wf-chat-minimized'))toggleMin();
    if(chatDesktop.matches)setGeometry(chatGeometry||defaultGeometry());
    resetUnread();renderChat();
  };
  const closeChat=()=>{saveGeometry();chatPanel.hidden=true;screen.classList.remove('wf-chat-open');};
  const toggleMin=()=>{
    const minimized=chatPanel.classList.toggle('wf-chat-minimized');
    chatMin.setAttribute('aria-label',minimized?'Restore chat':'Minimize chat');
    chatMin.innerHTML=minimized?svg('<rect x="4" y="5" width="16" height="14" rx="2"/>'):svg('<path d="M4 12h16"/>');
    if(!minimized&&chatDesktop.matches)setGeometry(chatGeometry||defaultGeometry());
  };
  chatMin.addEventListener('click',toggleMin);
  let motion=null;
  chatHeading.addEventListener('pointerdown',event=>{
    if(!chatDesktop.matches||event.button!==0||event.target.closest('button,a,input,select'))return;
    const r=chatPanel.getBoundingClientRect();
    motion={type:'move',px:event.clientX,py:event.clientY,x:r.left,y:r.top,w:r.width,h:r.height};
    chatHeading.setPointerCapture?.(event.pointerId);event.preventDefault();
  });
  chatGrip.addEventListener('pointerdown',event=>{
    if(!chatDesktop.matches||event.button!==0)return;
    const r=chatPanel.getBoundingClientRect();
    motion={type:'resize',px:event.clientX,py:event.clientY,x:r.left,y:r.top,w:r.width,h:r.height};
    chatGrip.setPointerCapture?.(event.pointerId);event.preventDefault();event.stopPropagation();
  });
  const onDrag=event=>{
    if(!motion||!chatDesktop.matches)return;
    const dx=event.clientX-motion.px,dy=event.clientY-motion.py;
    if(motion.type==='move')setGeometry({...motion,x:motion.x+dx,y:motion.y+dy});
    else setGeometry({...motion,w:motion.w+dx,h:motion.h+dy});
  };
  const onDone=()=>{if(motion){motion=null;saveGeometry();}};
  chatHeading.addEventListener('pointermove',onDrag);
  chatGrip.addEventListener('pointermove',onDrag);
  [chatHeading,chatGrip].forEach(node=>{
    node.addEventListener('pointerup',onDone);
    node.addEventListener('pointercancel',onDone);
    node.addEventListener('lostpointercapture',onDone);
  });
  chatGrip.addEventListener('keydown',event=>{
    if(!chatDesktop.matches||!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(event.key))return;
    event.preventDefault();const r=chatPanel.getBoundingClientRect(),step=event.shiftKey?32:8;
    setGeometry({x:r.left,y:r.top,w:r.width+(event.key==='ArrowRight'?step:event.key==='ArrowLeft'?-step:0),h:r.height+(event.key==='ArrowDown'?step:event.key==='ArrowUp'?-step:0)});saveGeometry();
  });
  window.addEventListener('resize',()=>{
    if(!chatPanel.hidden&&chatDesktop.matches)setGeometry(chatGeometry||defaultGeometry());
  });
  // Mobile keyboards reduce the visual viewport without resizing the editor.
  // Raise only the independent chat overlay; never the canvas or toolbars.
  const syncChatKeyboard=()=>{
    const vv=window.visualViewport;
    const inset=vv&&!chatDesktop.matches?Math.max(0,innerHeight-vv.height-vv.offsetTop):0;
    chatPanel.style.setProperty('--wf-chat-keyboard',`${Math.round(inset)}px`);
  };
  window.visualViewport?.addEventListener('resize',syncChatKeyboard);
  window.visualViewport?.addEventListener('scroll',syncChatKeyboard);
  $('wfChatInput').addEventListener('focus',()=>requestAnimationFrame(syncChatKeyboard));
  syncChatKeyboard();
  $('wfChatClose').innerHTML=svg(paths.close);
  $('wfChatSend').innerHTML=svg(paths.send);
  $('wfChatClose').addEventListener('click',closeChat);
  const chatToggle=document.createElement('button');
  chatToggle.id='wfChatToggle';chatToggle.type='button';chatToggle.className='wf-icon-btn';
  chatToggle.textContent='Chat';
  $('wfCollabOpen')?.insertAdjacentElement('afterend',chatToggle);
  installIcon(chatToggle,'chat','Session chat');
  chatToggle.addEventListener('click',()=>{
    if(chatPanel.hidden)showChat();
    else if(chatPanel.classList.contains('wf-chat-minimized'))toggleMin();
    else closeChat();
  });
  const syncChatAvailability=()=>{
    const active=collaboration.active;
    const ready=chatSessionReady();
    // The floating chat is a session feature, not a general-purpose editor tool.
    for(const button of [chatToggle,mobileChatButton]){
      if(!button)continue;
      button.hidden=!active;
      button.disabled=!ready;
      button.setAttribute('aria-disabled',String(!ready));
      button.setAttribute('aria-label',!active?'Join or host a session to chat':ready?'Session chat':'Chat unavailable while connecting');
      button.dataset.tip=ready?'Session chat':'Chat unavailable while connecting';
    }
    if(!ready && !chatPanel.hidden)closeChat();
    if(!active)resetUnread();
  };
  const resetUnread=()=>{collaboration.unread=0;chatToggle.classList.remove('wf-has-unread');delete chatToggle.dataset.unread;};
  const renderChat=()=>{
    syncChatAvailability();
    const roomInfo=$('wfChatRoomInfo'),noticeEl=$('wfChatNotice');
    roomInfo.textContent=collaboration.active
      ? `${collaboration.role==='host'?'Host':'Joined'} · ${collaboration.code} · ${collaboration.live?(collaboration.connected?'Live session':'Connecting…'):'Local preview'}`
      :'No active session';
    noticeEl.textContent=collaboration.live
      ? 'Session-only chat · Messages are not saved after you leave.'
      :'Local preview · Messages stay on this device.';
    const input=$('wfChatInput'),send=$('wfChatSend');
    input.disabled=send.disabled=!collaboration.active||(collaboration.live&&!collaboration.connected);
    input.placeholder=!collaboration.active?'Start a session first':collaboration.live?'Message your team…':'Message (this device only)';
    const area=$('wfChatMessages');area.replaceChildren();
    if(!collaboration.active){const empty=document.createElement('p');empty.className='wf-chat-empty';empty.textContent='Host or join a session to open the chat.';area.append(empty);return;}
    if(!collaboration.messages.length){const empty=document.createElement('p');empty.className='wf-chat-empty';empty.textContent=collaboration.live?'No messages yet. Start the conversation with your team.':'Local chat preview. Messages will not reach another device.';area.append(empty);return;}
    for(const m of collaboration.messages){
      const item=document.createElement('article');item.className='wf-chat-message';
      if(m.mine)item.classList.add('wf-chat-mine');
      const header=document.createElement('div');header.className='wf-chat-message-meta';
      const by=document.createElement('strong');by.textContent=m.mine?'You':(m.name||'Classmate');
      const when=document.createElement('time');const at=m.at instanceof Date?m.at:new Date(m.at||Date.now());
      when.dateTime=at.toISOString();when.textContent=at.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
      header.append(by,when);
      const line=document.createElement('p');line.textContent=m.text;
      item.append(header,line);area.append(item);
    }
    area.scrollTop=area.scrollHeight;
  };
  syncChatAvailability();
  $('wfChatForm').addEventListener('submit',event=>{
    event.preventDefault();if(!collaboration.active)return;
    const input=$('wfChatInput');const value=input.value.trim();if(!value)return;
    if(collaboration.live){
      if(!liveApi()?.sendChat(value)){
        $('wfChatNotice').textContent='Not connected yet. Your message was not sent.';
        return;
      }
    }else{
      collaboration.messages.push({text:value,at:new Date(),mine:true});
      if(collaboration.messages.length>100)collaboration.messages.shift();renderChat();
    }
    input.value='';input.focus();
  });
  const syncRoleAndOwnership=()=>{
    const live=collaboration.live&&collaboration.active;
    const joined=live&&collaboration.role==='join';
    const isHost=live&&collaboration.role==='host';
    const roleText=isHost?'♛ Host':joined?'♧ Joined':'';
    for(const chip of [roleChip,modalRole]){
      chip.hidden=!live;
      chip.classList.toggle('is-host',isHost);
      chip.classList.toggle('is-joined',joined);
      chip.textContent=roleText;
      if(live)chip.setAttribute('aria-label',isHost?'Your role: Host':'Your role: Joined');else chip.removeAttribute('aria-label');
      chip.title=joined?'You joined this shared project · Only its owner can save':isHost?'You host this live project':'';
    }
    const save=$('wireframeSaveBtn');
    if(save){
      save.classList.toggle('g8v11-save-locked',joined);
      save.setAttribute('aria-disabled',String(joined));
      save.setAttribute('aria-label',joined?'Save unavailable: only the owner can save':'Save wireframe project');
      save.dataset.tip=joined?'Only the project owner can save. Tap to learn why.':'Save project';
    }
    for(const proxy of screen.querySelectorAll('.wf-mobile-proxy[data-target="wireframeSaveBtn"]')){
      proxy.classList.toggle('g8v11-save-locked',joined);
      proxy.setAttribute('aria-disabled',String(joined));
      proxy.setAttribute('aria-label',joined?'Save unavailable: only the owner can save':'Save wireframe project');
      proxy.title=joined?'Only the project owner can save. Tap to learn why.':'Save project';
    }
    const online=live&&(collaboration.role==='host'||collaboration.connected)
      ?collaboration.members.filter(p=>p&&p.online!==false).length:0;
    for(const id of ['wfCollabOpen','wfV11MobileCollab']){
      const el=$(id);if(!el)continue;
      if(online){el.dataset.onlineCount=String(online);el.setAttribute('aria-label',`Collaborate · ${online} connected · You ${isHost?'host':'joined'} the session`);}
      else {delete el.dataset.onlineCount;if(id==='wfCollabOpen')el.setAttribute('aria-label','Collaborate with classmates');else el.setAttribute('aria-label','Collaborate');}
    }
    screen.classList.toggle('g8v11-wire-joined',joined);
  };
  const setSession=(role,code,isLive=false)=>{
    collaboration.role=role;collaboration.code=code;collaboration.active=true;
    collaboration.live=isLive;collaboration.connected=!isLive||role==='host';
    collaboration.messages=[];collaboration.unread=0;
    screen.classList.add('wf-collab-preview');renderChat();syncRoleAndOwnership();
  };
  const stopSession=()=>{
    collaboration.active=false;collaboration.code='';collaboration.messages=[];
    collaboration.live=false;collaboration.connected=false;collaboration.members=[];
    screen.classList.remove('wf-collab-preview');renderChat();closeChat();resetUnread();syncRoleAndOwnership();
  };
  if(collab){
    const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const state={role:'host',code:'',joinPreview:false};
    const status=message=>{const node=$('wfCollabStatus');if(node)node.textContent=message;};
    const memberNode=$('wfParticipantsList');
    // A joiner can arrive from My Projects without owning a personal project.
    // If already editing a personal design, stop() restores that local snapshot.
    const joinContext={projectId:'',joinOnly:false};
    const rememberJoinOrigin=()=>{
      joinContext.projectId=String(appSession?.currentProjectId||wireframeMakerState?.projectId||'');
      joinContext.joinOnly=Boolean(window.G8WFJoinOnly||!joinContext.projectId);
    };
    const returnFromRemoteSession=reason=>{
      const message=reason==='removed'
        ?'The host removed you from this session.'
        :'The host ended the session.';
      if(collab.open)collab.close();
      if(!joinContext.joinOnly&&joinContext.projectId){
        // We never navigate or reload here: stop() already restored the exact
        // personal project data captured before the join and its project ID.
        status(`${message} Your own project is ready to edit.`);
        if(typeof setStatus==='function')setStatus(`${message} Your personal wireframe was restored.`);
        return;
      }
      // Unowned join-only workspace: return to My Projects using the same
      // verified identity ticket as Back (no history guessing/login detour).
      const user=String(appSession?.student?.uid||'');
      const authUser=String(firebaseSync?.auth?.currentUser?.uid||'');
      if(!user||user!==authUser){
        status(`${message} Please return to My Projects after signing in.`);
        window.G8WFShowLaunchError?.('Session ended. Student sign-in must be restored before opening My Projects.');
        return;
      }
      status(`${message} Returning to My Projects…`);
      try{
        if(!window.G8WFReturnToProjects?.())throw Error('Verified return route is not available');
      }catch(error){
        status('Unable to return to My Projects: '+(error?.message||error));
      }
    };
    const showMembers=()=>{
      const members=collaboration.members.filter(person=>person&&person.online!==false);
      const list=document.getElementById('wfJoinedParticipants');
      for(const target of [memberNode,list]){
        if(!target)continue;
        target.replaceChildren();
        for(const person of members){
          const item=document.createElement('div');item.className='wf-live-member';
          const avatar=document.createElement('span');avatar.className='wf-live-avatar';
          avatar.style.background=person.color||'#5168b8';
          avatar.textContent=String(person.name||'?').trim().slice(0,1).toUpperCase();
          const details=document.createElement('div');details.className='wf-live-member-details';
          const label=document.createElement('strong');label.textContent=person.name||'Classmate';
          const role=document.createElement('small');role.textContent=person.role==='host'?'Host':'Participant';
          details.append(label,role);item.append(avatar,details);
          // Only the host gets a member-management control, never the joiner.
          if(collaboration.live&&collaboration.role==='host'&&person.role!=='host'&&person.uid){
            const manage=document.createElement('button');manage.type='button';
            manage.className='wf-member-manage';manage.textContent='Remove';
            manage.setAttribute('aria-label','Remove '+(person.name||'participant')+' from session');
            manage.addEventListener('click',async()=>{
              if(!window.confirm('Remove '+(person.name||'this participant')+' from the session? They will no longer be able to edit or rejoin using this code.'))return;
              manage.disabled=true;manage.textContent='Removing…';
              try{
                if(await liveApi()?.removeParticipant(person.uid))status((person.name||'Participant')+' was removed.');
              }catch(error){status('Could not remove participant: '+(error?.message||error));}
              finally{manage.disabled=false;manage.textContent='Remove';refreshLiveMembers();}
            });
            item.append(manage);
          }
          target.append(item);
        }
        if(!members.length&&collaboration.live){
          const empty=document.createElement('p');empty.className='wf-members-empty';
          empty.textContent=collaboration.role==='host'?'Waiting for classmates to join…':'Connecting to your classmates…';
          target.append(empty);
        }
      }
      const count=collaboration.live?members.length:(collaboration.active?1:0);
      const caption=localTester()&&!collaboration.live?`${count} in local preview`:`${count} connected`;
      $('wfParticipantCount').textContent=caption;
      $('wfJoinParticipantCount').textContent=caption;
      $('wfStaticParticipants').hidden=collaboration.live||!collaboration.active;
      syncRoleAndOwnership();
    };
    const refreshLiveMembers=()=>{
      const current=liveApi()?.status?.();
      collaboration.members=Object.values(current?.members||{}).filter(person=>person?.online!==false);
      showMembers();
    };
    const refreshSessionState=()=>{
      const hostReady=collaboration.role==='host';
      const connected=collaboration.active&&collaboration.connected;
      const top=$('wfSessionState');
      top.classList.toggle('wf-connecting',!connected);
      top.querySelector('strong').textContent=connected?'Session ready':'Connecting';
      top.querySelector('span:last-child').textContent=connected?'Waiting for classmates':'Preparing your room';
      const joined=$('wfJoinedState');
      joined.classList.toggle('wf-connecting',!connected);
      joined.querySelector('strong').textContent=connected?'Connected':'Connecting';
      joined.querySelector('span:last-child').textContent=connected?'You are designing together':'Waiting for the host';
      if(hostReady&&connected&&collaboration.members.length>1)top.querySelector('span:last-child').textContent='Classmates are connected';
      $('wfOpenChatJoin').disabled=collaboration.live&&!connected;
    };
    const render=()=>{
      $('wfHost').setAttribute('aria-pressed',String(state.role==='host'));
      $('wfJoin').setAttribute('aria-pressed',String(state.role==='join'));
      $('wfHostPanel').hidden=state.role!=='host'||!!state.code;
      $('wfRoomPanel').hidden=state.role!=='host'||!state.code;
      $('wfJoinPanel').hidden=state.role!=='join'||state.joinPreview;
      $('wfJoinedPanel').hidden=state.role!=='join'||!state.joinPreview;
      $('wfCode').textContent=state.code;
      $('wfJoinPreviewCode').textContent=state.joinPreview?`Room: ${state.code}`:'';
      $('wfCreate').textContent=localTester()?'Try Local Preview':'Start Session';
      $('wfJoinAction').textContent=localTester()?'Preview Join Screen':'Join Session';
      $('wfRoomDetail').textContent=collaboration.live?'Your room code · Share with classmates':'Sample room code · This device only';
      $('wfJoinedNote').textContent=collaboration.live?'Your personal projects will not be changed.':'This is a local preview. No classmate is connected.';
      $('wfOpenChatHost').textContent='Open Session Chat';
      $('wfOpenChatJoin').textContent='Open Session Chat';
      $('wfCopy').querySelector('span').textContent='Copy Room Code';
      $('wfEnd').textContent=collaboration.live?'End Session':'End Preview';
      $('wfLeaveJoinPreview').textContent=collaboration.live?'Leave Session':'Leave Preview';
      refreshSessionState();showMembers();
    };
    $('wfCollabOpen').onclick=()=>{status('');render();closeSheet();collab.showModal();};
    $('wfCollabClose').onclick=()=>collab.close();
    const changeRole=async role=>{
      if(state.role!==role&&collaboration.live){
        if(!confirm('Leave the active collaboration session?'))return;
        await liveApi()?.stop?.(state.role==='host');stopSession();state.code='';state.joinPreview=false;
      }else if(state.role!==role){stopSession();state.code='';state.joinPreview=false;}
      state.role=role;status('');render();
    };
    $('wfHost').onclick=()=>void changeRole('host');
    $('wfJoin').onclick=()=>void changeRole('join');
    $('wfCreate').onclick=async()=>{
      const button=$('wfCreate');button.disabled=true;status('Creating room…');
      try{
        if(localTester()){
          const bytes=new Uint8Array(6);crypto.getRandomValues(bytes);
          state.code=Array.from(bytes,b=>alphabet[b%alphabet.length]).join('');
          setSession('host',state.code,false);
          collaboration.members=[];
          status('Local preview. This code cannot be joined by classmates.');
        }else{
          const live=liveApi();if(!live)throw Error('Live collaboration module is missing.');
          const code=await live.host($('wfAccess').value);
          state.code=code;setSession('host',code,true);refreshLiveMembers();
          status('Session ready. Share the room code with classmates.');
        }
        state.joinPreview=false;render();
      }catch(error){status('Could not create room: '+(error?.message||error));}
      finally{button.disabled=false;}
    };
    $('wfEnd').onclick=async()=>{
      if(!window.confirm('End this session for everyone? Classmates will lose the live connection.'))return;
      $('wfEnd').disabled=true;
      try{
        if(collaboration.live)await liveApi()?.stop?.(true);
        state.code='';state.joinPreview=false;stopSession();render();status('Session ended.');
      }catch(error){
        status('Could not end the session: '+(error?.message||error)+'. Please retry.');
      }finally{$('wfEnd').disabled=false;}
    };
    $('wfCopy').onclick=async()=>{
      try{await navigator.clipboard.writeText(state.code);status(collaboration.live?'Room code copied! Share it with your classmates.':'Sample room code copied. Local preview only.');}
      catch{status('Clipboard unavailable. You can select the room code manually.');}
    };
    $('wfJoinCode').oninput=()=>{
      const input=$('wfJoinCode');input.value=Array.from(input.value.toUpperCase()).filter(c=>alphabet.includes(c)).join('').slice(0,6);
      $('wfJoinAction').disabled=input.value.length!==6;status('');
    };
    $('wfJoinAction').onclick=async()=>{
      if($('wfJoinCode').value.length!==6)return;
      const button=$('wfJoinAction');button.disabled=true;status('Connecting…');
      try{
        const code=$('wfJoinCode').value;
        if(localTester()){
          state.role='join';state.code=code;state.joinPreview=true;setSession('join',code,false);
          status('Local preview only. No remote room was joined.');
        }else{
          if(!liveApi())throw Error('Live collaboration module is missing.');
          rememberJoinOrigin();
          await liveApi().join(code);
          state.role='join';state.code=code;state.joinPreview=true;setSession('join',code,true);
          collaboration.connected=!!liveApi()?.status?.().connected;refreshLiveMembers();
          status('Connecting to your classmate…');
        }
        render();
      }catch(error){status('Join failed: '+(error?.message||error));}
      finally{button.disabled=$('wfJoinCode').value.length!==6;}
    };
    window.G8WFStartJoinFromProjects=async code=>{
      if(localTester())throw Error('Local preview cannot join live rooms.');
      if(!/^[A-Z0-9]{6}$/.test(String(code||'')))throw Error('Invalid room code');
      if(collaboration.active)throw Error('Leave the current session first.');
      $('wfJoinCode').value=code;
      const live=liveApi();if(!live)throw Error('Session tools are unavailable.');
      rememberJoinOrigin();
      joinContext.projectId='';joinContext.joinOnly=true;
      await live.join(code);
      state.role='join';state.code=code;state.joinPreview=true;
      setSession('join',code,true);
      collaboration.connected=!!live.status?.().connected;
      refreshLiveMembers();render();
      status('Connecting to the host. The shared design will appear when connected.');
    };
    $('wfLeaveJoinPreview').onclick=async()=>{
      if(collaboration.live)await liveApi()?.stop?.(false);
      state.code='';state.joinPreview=false;stopSession();render();status('Left collaboration session.');
    };
    $('wfOpenChatHost').onclick=showChat;
    $('wfOpenChatJoin').onclick=showChat;
    screen.addEventListener('wf-live-event',event=>{
      const e=event.detail;
      if(e.kind==='status'){
        // Never overwrite a manually requested error with unrelated status.
        if(e.message)status(e.message);
      }else if(e.kind==='members'){
        collaboration.members=e.members||[];showMembers();refreshSessionState();
      }else if(e.kind==='message'){
        const m=e.message||{};const mine=m.from===(typeof firebaseSync!=='undefined'?firebaseSync.auth?.currentUser?.uid:'');
        collaboration.messages.push({text:String(m.text||''),at:m.at||new Date(),name:m.name||'Classmate',mine});
        if(collaboration.messages.length>100)collaboration.messages.shift();
        if(chatPanel.hidden||chatPanel.classList.contains('wf-chat-minimized')){
          if(!mine){collaboration.unread=Math.min(99,collaboration.unread+1);chatToggle.dataset.unread=String(collaboration.unread);chatToggle.classList.add('wf-has-unread');}
        }else renderChat();
      }else if(e.kind==='connected'){
        collaboration.connected=true;refreshLiveMembers();refreshSessionState();renderChat();
      }else if(e.kind==='connection'){
        collaboration.connected=!!e.connected;refreshLiveMembers();refreshSessionState();renderChat();
      }else if(e.kind==='stopped'){
        const remote=e.remote===true&&e.role==='join';
        const reason=e.reason||'left';
        state.code='';state.joinPreview=false;stopSession();render();
        status(remote?(reason==='removed'?'The host removed you.':'The host ended the session.'):'Session closed.');
        if(remote)returnFromRemoteSession(reason);
      }
    });
    document.addEventListener('studentAssistanceSettingsChanged',()=>{
      if(!localTester()&&!isStudentAssistanceFeatureEnabled('collaboration')){
        $('wfCollabOpen').disabled=true;
        $('wfCollabOpen').dataset.tip='Collaboration disabled by admin';
      }else{
        $('wfCollabOpen').disabled=false;
        $('wfCollabOpen').dataset.tip='Host or join live collaboration';
      }
    });
    new MutationObserver(()=>{
      if(screen.classList.contains('hidden')){
        if(collab.open)collab.close();closeChat();
        if(collaboration.live)void liveApi()?.stop?.(collaboration.role==='host');
      }
    }).observe(screen,{attributes:true,attributeFilter:['class']});
    render();
  }
  // Float hover text above the real cursor in body: no ancestor overflow,
  // stacking context, canvas, or header can cover/clip it. Keyboard focus
  // positions the same tooltip relative to the focused icon.
  const floatingTip=document.createElement('div');
  floatingTip.id='wfFloatingTooltip';floatingTip.hidden=true;
  floatingTip.setAttribute('aria-hidden','true');
  document.body.appendChild(floatingTip);
  let hoveredTool=null;
  const toolFrom=node=>node?.closest?.('button.wf-icon-btn,button.wf-rail-add')||null;
  const hideFloatingTip=()=>{
    if(hoveredTool?.dataset.wfSavedTitle){hoveredTool.setAttribute('title',hoveredTool.dataset.wfSavedTitle);delete hoveredTool.dataset.wfSavedTitle;}
    hoveredTool=null;floatingTip.hidden=true;
  };
  const positionFloatingTip=(x,y)=>{
    if(floatingTip.hidden)return;
    const width=floatingTip.offsetWidth,height=floatingTip.offsetHeight;
    const anchor=hoveredTool?.getBoundingClientRect();
    const gap=11,pad=8;
    const cx=anchor?(anchor.left+anchor.right)/2:x;
    let left=Math.max(pad,Math.min(innerWidth-width-pad,cx-width/2));
    let top=(anchor?anchor.top:y)-height-gap;
    if(top<pad && anchor){
      // At the very top of the window there is no space ABOVE the icon.
      // Put the label BESIDE the control instead of overlapping or below it.
      const right=anchor.right+gap;
      const west=anchor.left-width-gap;
      if(right+width+pad<=innerWidth) left=right;
      else if(west>=pad) left=west;
      else left=Math.max(pad,Math.min(innerWidth-width-pad,cx-width/2));
      top=Math.max(pad,Math.min(innerHeight-height-pad,(anchor.top+anchor.bottom-height)/2));
    }
    floatingTip.style.left=`${left}px`;
    floatingTip.style.top=`${Math.max(pad,Math.min(innerHeight-height-pad,top))}px`;
  };
  const showFloatingTip=(button,x,y)=>{
    if(!button||button.disabled||!button.dataset.tip)return hideFloatingTip();
    if(hoveredTool&&hoveredTool!==button)hideFloatingTip();
    hoveredTool=button;
    if(button.hasAttribute('title')){button.dataset.wfSavedTitle=button.getAttribute('title');button.removeAttribute('title');}
    floatingTip.textContent=button.dataset.tip;
    floatingTip.hidden=false;
    positionFloatingTip(x,y);
  };
  screen.addEventListener('pointerover',event=>{
    if(event.pointerType==='touch')return;
    const button=toolFrom(event.target);
    if(button)showFloatingTip(button,event.clientX,event.clientY);
  });
  screen.addEventListener('pointermove',event=>{
    if(event.pointerType==='touch')return;
    const button=toolFrom(event.target);
    if(button){
      if(button!==hoveredTool||floatingTip.textContent!==button.dataset.tip){showFloatingTip(button,event.clientX,event.clientY);}
      else positionFloatingTip(event.clientX,event.clientY);
    } else if(hoveredTool)hideFloatingTip();
  });
  screen.addEventListener('pointerout',event=>{
    const button=toolFrom(event.target);
    if(button&&button===hoveredTool&&!button.contains(event.relatedTarget))hideFloatingTip();
  });
  screen.addEventListener('focusin',event=>{
    const button=toolFrom(event.target);
    if(!button)return;
    const rect=button.getBoundingClientRect();
    showFloatingTip(button,rect.left+rect.width/2,rect.top+rect.height/2);
  });
  screen.addEventListener('focusout',event=>{
    if(hoveredTool&&hoveredTool.contains(event.target))hideFloatingTip();
  });
  screen.addEventListener('pointerdown',event=>{
    hideFloatingTip();
    if(event.pointerType==='mouse'&&event.button!==0)return;
    if(screen.classList.contains('is-preview'))return;
    const node=event.target.closest?.('.wireframe-element');
    if(!node||node.classList.contains('is-locked')||event.target.closest('[data-wireframe-resize]'))return;
    // The existing engine handles motion. This only prevents a flickering
    // native cursor during its canvas rerender / pointer capture transition.
    document.body.classList.add('wf-wireframe-grabbing');
  },true);
  const releaseHand=()=>document.body.classList.remove('wf-wireframe-grabbing');
  window.addEventListener('pointerup',releaseHand,true);
  window.addEventListener('pointercancel',releaseHand,true);
  window.addEventListener('mouseup',releaseHand,true);
  window.addEventListener('blur',()=>{releaseHand();hideFloatingTip();});
  window.addEventListener('keydown',event=>{if(event.key==='Escape'){releaseHand();hideFloatingTip();}});

  // V14: clicking/tapping genuine empty editor space clears selection.
  // Avoid altering control actions, inline text editing, canvas dragging,
  // touch swipes, pinch zoom, dialogs, or layer drag handles.
  let blankPointer=null;
  const selectionExists=()=>{
    try{return !!wireframeMakerState?.selectedId ||
      (Array.isArray(wireframeMakerState?.selectedIds) && wireframeMakerState.selectedIds.length>0);}
    catch(_){return false;}
  };
  const isEmptyEditorSpace=target=>{
    if(!(target instanceof Element) || !screen.contains(target))return false;
    // Interactive elements and their descendants must keep their normal actions.
    if(target.closest('button, a, input, textarea, select, option, label, summary, '
      +'[role="button"], [role="tab"], [contenteditable], [data-wireframe-element-id], '
      +'[data-wireframe-layer-id], [data-wireframe-add], [data-wireframe-resize], '
      +'.wf-context-float, .wf-context-sheet, .wf-chat-panel, .wf-mobile-overlay, '
      +'.wf-mobile-sheet, dialog, [role="dialog"], .wireframe-layer-drag-handle'))return false;
    return true;
  };
  screen.addEventListener('pointerdown',event=>{
    blankPointer=null;
    if((event.pointerType==='mouse' && event.button!==0) ||
       screen.classList.contains('hidden') || wireframeMakerState?.preview ||
       !selectionExists() || !isEmptyEditorSpace(event.target))return;
    blankPointer={id:event.pointerId,x:event.clientX,y:event.clientY,maxMove:0};
  },true);
  window.addEventListener('pointermove',event=>{
    if(!blankPointer || blankPointer.id!==event.pointerId)return;
    const delta=Math.hypot(event.clientX-blankPointer.x,event.clientY-blankPointer.y);
    blankPointer.maxMove=Math.max(blankPointer.maxMove,delta);
  },true);
  window.addEventListener('pointerup',event=>{
    const p=blankPointer;blankPointer=null;
    if(!p || p.id!==event.pointerId || p.maxMove>10 ||
       Math.hypot(event.clientX-p.x,event.clientY-p.y)>10 ||
       wireframeMakerState?.preview || !selectionExists())return;
    if(typeof selectWireframeElement==='function')selectWireframeElement('');
  },true);
  window.addEventListener('pointercancel',()=>{blankPointer=null;},true);
  window.addEventListener('blur',()=>{blankPointer=null;});

  // V7 startup barrier: legacy markup is never revealed while chrome is being
  // constructed. A delayed auth/project fetch cannot cause an old-layout flash.
  window.G8WFChromeReady = true;
  window.G8WFRevealIfReady?.();

  if(window.G8WireframeLocalTest){
    // Do not make a guest or fake login into a real account. This only supplies
    // in-memory project metadata required by the existing canvas engine.
    const boot=async()=>{
      const key='g8code.wireframe.localTest.v1';
      let stored=null;
      try{stored=JSON.parse(localStorage.getItem(key)||'null');}catch(_){}
      const project={id:'wireframe-local-tester',projectType:'wireframe',name:stored?.name||'My Test Wireframe',wireframeData:stored?.wireframeData||null,updatedAt:new Date(stored?.updatedAt||Date.now())};
      appSession.mode='guest';
      appSession.student={uid:'wireframe-local-only',name:'Local Tester'};
      appSession.currentProjectId=project.id;appSession.currentProject=project;appSession.projects=[project];
      hideEntryGate();
      $('studentLoginOverlay')?.classList.add('hidden');
      $('studentDashboard')?.classList.add('hidden');
      document.body.classList.remove('entry-gate-active','student-auth-open');
      document.body.classList.add('wf-local-test');
      try{const saved=localStorage.getItem('g8code.wireframe.testTheme.v1');
        if(saved==='dark'||saved==='light') {document.documentElement.dataset.theme=saved;document.body.dataset.studentAppAppearance=saved;}
      }catch(_){}
      try{await openWireframeMaker(project);}
      catch(error){console.error('Local tester could not initialize the real editor:',error);
        window.G8WFShowLaunchError?.('Local tester could not initialize: '+(error?.message||String(error)));
        const message=document.createElement('div');message.className='wf-test-error';
        message.textContent='Wireframe could not initialize: '+(error?.message||String(error));document.body.append(message);
      }
      const convert=$('wireframeConvertBtn');
      if(convert){convert.disabled=true;convert.title='Starter Code needs an authenticated student session';convert.dataset.tip=convert.title;}
      const banner=document.createElement('div');banner.className='wf-test-badge';banner.textContent='LOCAL TEST · SAVES TO THIS DEVICE';banner.title='No Firebase or student login is used';
      screen.querySelector('.wireframe-topbar-left > div')?.append(banner);
      const more=document.createElement('button');
      more.type='button';more.className='wf-local-reset';more.textContent='Reset local project';
      more.title='Start an empty local test project (irreversible)';
      more.addEventListener('click',()=>{if(!confirm('Reset this local test project? This will remove your saved draft on this device.'))return;
        try{localStorage.removeItem(key);}catch(_){} location.reload();});
      screen.querySelector('.wireframe-panel-heading')?.append(more);
      $('wireframeAutosaveMode').textContent='Device autosave';
      $('wireframeSaveState').textContent='Saved locally';
    };
    // All normal app scripts have run by the time this final script executes.
    boot();
  }
})();
