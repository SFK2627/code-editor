/* G8Code Wireframe Studio — touch-first contextual editing.
   Uses the existing Wireframe engine, DOM controls, history, and save logic.
   It adds no Firebase reads/writes and does not change desktop editing. */
(() => {
  'use strict';
  const screen = document.getElementById('wireframeMakerScreen');
  const canvas = document.getElementById('wireframeCanvas');
  const dock = screen?.querySelector('.wf-mobile-dock');
  const viewport = document.getElementById('wireframeViewport');
  if (!screen || !canvas || !dock || !viewport) return;
  const compact = window.matchMedia('(max-width: 700px)');
  const byId = id => document.getElementById(id);
  const icons = {
    copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    paste:'<rect x="8" y="5" width="12" height="16" rx="2"/><path d="M10 5V3h8v2M5 8H3v12h12"/>',
    duplicate:'<rect x="8" y="8" width="13" height="13" rx="2"/><rect x="3" y="3" width="13" height="13" rx="2"/>',
    delete:'<path d="M3 6h18m-15 0 1 15h10l1-15M9 6V4h6v2M10 10v7m4-7v7"/>',
    text:'<path d="M4 6V4h16v2M12 4v16m-4 0h8"/>',
    size:'<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M9 15l6-6m-5 0h5v5"/>',
    position:'<path d="M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3"/>',
    palette:'<path d="M12 2a10 10 0 1 0 0 20h2a2 2 0 0 0 1.7-3.1 2 2 0 0 1 1.6-3.1H19a3 3 0 0 0 3-3A10 10 0 0 0 12 2Z"/><circle cx="7" cy="12" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="16" cy="7" r="1"/>',
    border:'<rect x="4" y="4" width="16" height="16" rx="5"/><path d="M8 8h8v8H8z"/>',
    arrange:'<rect x="3" y="3" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/><path d="M16 3h5v5M3 16v5h5"/>',
    image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="2"/><path d="m3 17 5-5 4 4 3-3 6 6"/>',
    link:'<path d="M10 13a5 5 0 0 0 7 .5l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7-.5l-3 3a5 5 0 0 0 7 7l2-2"/>',
    align:'<path d="M4 6h16M4 10h11M4 14h16M4 18h11"/>',
    more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    add:'<path d="M12 5v14M5 12h14"/>',
    close:'<path d="M5 5 19 19M19 5 5 19"/>',
    layers:'<path d="m12 2 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 17l9 5 9-5"/>',
    spacing:'<rect x="5" y="5" width="14" height="14"/><path d="M9 9h6v6H9z"/>',
    opacity:'<circle cx="12" cy="12" r="9"/><path d="M12 3v18"/>'
  };
  const icon = name => `<svg class="wf-context-svg" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.more}</svg>`;
  const bar = document.createElement('nav');
  bar.id = 'wfContextDock'; bar.className = 'wf-context-dock';
  bar.setAttribute('aria-label', 'Selected element tools'); bar.hidden = true;
  dock.after(bar);
  const float = document.createElement('div');
  float.id = 'wfContextFloat'; float.className = 'wf-context-float';
  float.setAttribute('role', 'toolbar'); float.setAttribute('aria-label', 'Selected element actions');
  float.hidden = true;
  screen.append(float);
  const sheet = document.createElement('section');
  sheet.id = 'wfContextSheet'; sheet.className = 'wf-context-sheet';
  sheet.setAttribute('aria-label', 'Quick element properties');
  sheet.innerHTML = `<header class="wf-context-sheet-header"><strong id="wfContextSheetTitle">Properties</strong><button id="wfContextSheetClose" type="button" aria-label="Close property options">${icon('close')}</button></header><div id="wfContextSheetBody" class="wf-context-sheet-body"></div>`;
  sheet.hidden = true;
  screen.append(sheet);
  const sheetBody = byId('wfContextSheetBody');
  let moved = [];
  let signature = '';
  let renderQueued = false;
  let activeKind = '';
  let lastScrollByType = Object.create(null);

  function engine() {
    try {
      if (typeof wireframeMakerState === 'undefined' || !wireframeMakerState.data) return null;
      return wireframeMakerState;
    } catch (_) { return null; }
  }
  function getSelection() {
    const state = engine();
    if (!state || state.preview || screen.classList.contains('is-preview')) return [];
    try { return typeof getWireframeSelectedElements === 'function' ? getWireframeSelectedElements() : []; }
    catch (_) { return []; }
  }
  function selectedNodes() { return [...canvas.querySelectorAll('.wireframe-element.selected')]; }
  function isReady() { return compact.matches && !screen.classList.contains('hidden'); }
  function runEditorAction(name) {
    const state=engine();
    if (!state || state.preview) return;
    if (name === 'copy' && typeof copySelectedWireframeElements === 'function') copySelectedWireframeElements();
    else if (name === 'paste' && typeof pasteWireframeElements === 'function' && state.clipboard?.length) pasteWireframeElements();
    else if (name === 'duplicate') byId('wireframeDuplicateBtn')?.click();
    else if (name === 'delete') byId('wireframeDeleteBtn')?.click();
    requestSync();
  }
  function actionButton(name, label) {
    const button = document.createElement('button');
    button.type='button'; button.className=`wf-context-action wf-context-${name}`;
    button.setAttribute('aria-label',label); button.title=label;
    button.innerHTML=`${icon(name)}<span>${label}</span>`;
    button.addEventListener('pointerdown', event => event.stopPropagation());
    button.addEventListener('click', event => {event.stopPropagation();runEditorAction(name);});
    return button;
  }
  const actions = ['copy','paste','duplicate','delete'].map(name => actionButton(name, name==='duplicate'?'Duplicate':name[0].toUpperCase()+name.slice(1)));
  float.append(...actions);
  function syncFloatingActions() {
    const state=engine();
    actions[0].disabled = !getSelection().length;
    actions[1].disabled = !state?.clipboard?.length;
    actions[2].disabled = !!byId('wireframeDuplicateBtn')?.disabled;
    actions[3].disabled = !!byId('wireframeDeleteBtn')?.disabled;
  }
  function positionFloat() {
    if (float.hidden || !isReady()) return;
    const nodes = selectedNodes();
    if (!nodes.length) {float.hidden=true;return;}
    const bounds = nodes.map(n=>n.getBoundingClientRect()).filter(r=>r.width>0&&r.height>0);
    if (!bounds.length) {float.hidden=true;return;}
    const left = Math.min(...bounds.map(r=>r.left));
    const right = Math.max(...bounds.map(r=>r.right));
    const top = Math.min(...bounds.map(r=>r.top));
    const bottom = Math.max(...bounds.map(r=>r.bottom));
    const vp=viewport.getBoundingClientRect();
    const toolbar=screen.querySelector('.wireframe-stage-toolbar')?.getBoundingClientRect();
    const topLimit=Math.max(6,Math.round(toolbar?.bottom || vp.top)+4);
    const dockTop=bar.getBoundingClientRect().top;
    const bottomLimit=Math.min(window.innerHeight-8, Number.isFinite(dockTop) && dockTop>0?dockTop-6:window.innerHeight-8);
    // Keep context actions inside the visible stage, not over the app header.
    if (bottom < vp.top || top > vp.bottom || topLimit >= bottomLimit) {float.hidden=true;return;}
    const w=float.offsetWidth||204;const h=float.offsetHeight||54;
    let x=(left+right)/2-w/2;
    x=Math.min(window.innerWidth-w-6,Math.max(6,x));
    let y=top-h-9;
    if (y < topLimit) {
      // When a selection is at the canvas top, place to the side if possible.
      const rightX=right+8,leftX=left-w-8;
      if (rightX+w <= window.innerWidth-6) {x=rightX;y=Math.max(topLimit,top);}
      else if (leftX>=6) {x=leftX;y=Math.max(topLimit,top);}
      else y=bottom+9;
    }
    if (y+h>bottomLimit) y=Math.max(topLimit,Math.min(top-h-9,bottomLimit-h));
    if (y<topLimit) y=topLimit;
    float.style.left=`${Math.round(x)}px`;
    float.style.top=`${Math.round(y)}px`;
  }

  const config = {
    text:[['text','Text',['wireframeElementText','wireframeElementLayerName']],['text','Font',['wireframeElementFontFamily','wireframeElementFontSize']],['size','Size',['wireframeElementW','wireframeElementH','wireframeElementFontSize']],['palette','Colors',['wireframeElementColor','wireframeElementBg','wireframeElementBorder']],['align','Align',['@alignment']],['position','Position',['wireframeElementX','wireframeElementY']],['border','Corners',['wireframeElementRadius','wireframeElementBorderWidth']],['spacing','Spacing',['wireframeElementPadding']],['arrange','Arrange',['@arrange']]],
    image:[['image','Image',['@imageupload']],['size','Size',['wireframeElementW','wireframeElementH']],['palette','Colors',['wireframeElementBg','wireframeElementBorder']],['border','Corners',['wireframeElementRadius','wireframeElementBorderWidth']],['position','Position',['wireframeElementX','wireframeElementY']],['spacing','Spacing',['wireframeElementPadding']],['arrange','Arrange',['@arrange']]],
    common:[['text','Text',['wireframeElementText','wireframeElementLayerName']],['text','Font',['wireframeElementFontFamily','wireframeElementFontSize']],['palette','Colors',['wireframeElementBg','wireframeElementColor','wireframeElementBorder']],['size','Size',['wireframeElementW','wireframeElementH','wireframeElementFontSize']],['position','Position',['wireframeElementX','wireframeElementY']],['border','Corners',['wireframeElementRadius','wireframeElementBorderWidth']],['align','Align',['@alignment']],['spacing','Spacing',['wireframeElementPadding']],['arrange','Arrange',['@arrange']]],
    multi:[['arrange','Arrange',['@arrange']]]
  };
  const pseudo = [
    ['link','Link',['wireframeElementLinkTarget']],
    ['more','All',['@all']],
    ['add','Add',['@add']]
  ];
  function specsFor(selected) {
    if (selected.length>1) return [...config.multi, ...pseudo.slice(1)];
    const type=selected[0]?.type;
    const list=type==='image'?config.image:(type==='text'||type==='heading'?config.text:config.common);
    if (type==='image') return [list[0],['image','Fit & Focus',['wireframeImageFit','wireframeImagePositionX','wireframeImagePositionY']], ...list.slice(1),...pseudo];
    return [...list,...pseudo];
  }
  function restoreMoved() {
    for (let i=moved.length-1;i>=0;i--) {
      const {node,anchor}=moved[i];
      if (anchor.parentNode) anchor.replaceWith(node);
    }
    moved=[];
  }
  function closeQuickSheet() {
    if (sheet.hidden && !moved.length) return;
    restoreMoved();
    sheetBody.replaceChildren();sheet.hidden=true;activeKind='';
    bar.querySelectorAll('.wf-context-tile').forEach(b=>b.classList.remove('is-active'));
  }
  function getMoveNode(id) {
    if (id==='@alignment') return document.querySelector('#wireframeElementProperties .wireframe-align-buttons');
    if (id==='@arrange') return byId('wireframeSelectionTools');
    if (id==='@imageupload') return document.querySelector('#wireframeImageProperties .wireframe-image-upload-actions');
    const input=byId(id);
    return input?.closest('label') || input;
  }
  function openQuickSheet(label, ids, trigger) {
    if (!isReady()) return;
    if (activeKind===label && !sheet.hidden) {closeQuickSheet();return;}
    closeQuickSheet();
    if(ids.includes('@all') || ids.includes('@add')) {
      const target=ids.includes('@add')?'Elements':'Properties';
      const proxy=[...dock.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')===target);
      proxy?.click();
      return;
    }
    byId('wfContextSheetTitle').textContent=label;
    const seen=new Set();
    for (const id of ids) {
      const node=getMoveNode(id);
      if (!node || seen.has(node)) continue;
      if (node.classList.contains('hidden')) continue;
      seen.add(node);
      const anchor=document.createComment('wireframe quick-property restore point');
      node.before(anchor);
      moved.push({node,anchor});
      sheetBody.append(node);
    }
    if(!moved.length) {
      sheetBody.textContent='No settings available for this selection.';
    }
    sheet.hidden=false;activeKind=label;trigger?.classList.add('is-active');
    sheetBody.scrollTop=0;
  }
  byId('wfContextSheetClose').addEventListener('click',closeQuickSheet);
  // Live engine inputs have direct input/change handlers. Reuse the original
  // nodes so there is one source of truth, including undo and project saving.
  sheet.addEventListener('focusout',event=>{
    if(event.target.matches('input,textarea,select'))queueMicrotask(()=>{
      try { if (typeof syncWireframeProperties==='function') syncWireframeProperties(); } catch (_) {}
    });
  });
  function makeTile([name,label,ids]) {
    const button=document.createElement('button');button.type='button';
    button.className='wf-context-tile';button.setAttribute('aria-label',label);
    button.innerHTML=`${icon(name)}<span>${label}</span>`;
    button.addEventListener('click',()=>openQuickSheet(label,ids,button));
    return button;
  }
  function renderDock(selected, key) {
    const previous=lastScrollByType[key]||0;
    bar.replaceChildren(...specsFor(selected).map(makeTile));
    bar.scrollLeft=previous;
    const tracker=()=>{lastScrollByType[key]=bar.scrollLeft;};
    bar.onscroll=tracker;
  }
  function sync() {
    renderQueued=false;
    const selected=getSelection();
    const active=isReady() && selected.length>0;
    screen.classList.toggle('wf-context-active',active);
    bar.hidden=!active;
    float.hidden=!active;
    if(!active){signature='';closeQuickSheet();return;}
    const state=engine();
    const key=`${state?.pageId||''}:${selected.map(s=>s.id).join(',')}:${selected.length===1?selected[0].type:'multi'}`;
    if(key!==signature){
      signature=key;
      closeQuickSheet();
      renderDock(selected,selected.length===1?selected[0].type:'multi');
    }
    syncFloatingActions();
    positionFloat();
  }
  function requestSync() {
    if(renderQueued)return;
    renderQueued=true;requestAnimationFrame(sync);
  }
  byId('wireframeCanvas')?.addEventListener('pointerdown',requestSync);
  byId('wireframeCanvas')?.addEventListener('click',requestSync);
  byId('wireframeLayersList')?.addEventListener('click',requestSync);
  for (const el of [byId('wireframeDuplicateBtn'),byId('wireframeDeleteBtn'),byId('wireframePreviewBtn'),byId('wireframeUndoBtn'),byId('wireframeRedoBtn')]) el?.addEventListener('click',requestSync);
  new MutationObserver(requestSync).observe(canvas,{childList:true});
  new MutationObserver(requestSync).observe(screen,{attributes:true,attributeFilter:['class']});
  window.addEventListener('pointermove',()=>{if(!float.hidden)requestSync();},{passive:true});
  window.addEventListener('pointerup',requestSync,{passive:true});
  viewport.addEventListener('scroll',requestSync,{passive:true});
  window.addEventListener('scroll',requestSync,{capture:true,passive:true});
  window.addEventListener('resize',requestSync,{passive:true});
  function syncKeyboardInset() {
    const vv=window.visualViewport;
    const inset=vv ? Math.max(0,window.innerHeight - vv.height - vv.offsetTop) : 0;
    screen.style.setProperty('--wf-context-keyboard',`${Math.round(inset)}px`);
    requestSync();
  }
  window.visualViewport?.addEventListener('resize',syncKeyboardInset);
  window.visualViewport?.addEventListener('scroll',syncKeyboardInset);
  compact.addEventListener('change',requestSync);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!sheet.hidden){closeQuickSheet();e.stopPropagation();}},true);
  requestSync();
})();
