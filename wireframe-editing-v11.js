/* G8Code Wireframe Studio — accessible inline text & balanced numeric controls.
   Uses the existing project model, input listeners, history, and save handling. */
(() => {
  'use strict';
  const screen = document.getElementById('wireframeMakerScreen');
  const canvas = document.getElementById('wireframeCanvas');
  if (!screen || !canvas || screen.dataset.wfEditingV11Ready) return;
  screen.dataset.wfEditingV11Ready = 'true';
  const get = id => document.getElementById(id);
  let editor = null;
  let lastTap = null;
  const editSupported = element => element && !element.locked && !element.hidden &&
    !(element.type === 'image' && element.image?.src);
  function state() {
    try { return typeof wireframeMakerState !== 'undefined' ? wireframeMakerState : null; }
    catch (_) { return null; }
  }
  function activeElement(id) {
    const s=state(); const page=s?.data?.pages?.find(p=>p.id===s.pageId);
    return page?.elements?.find(item=>item.id===id) || null;
  }
  function commit(save=true) {
    if(!editor) return;
    const current=editor; editor=null;
    const {span, element, original, node}=current;
    const newText=span.textContent.replace(/\r/g,'').slice(0,180);
    span.removeAttribute('contenteditable');span.removeAttribute('role');
    span.removeAttribute('aria-label');span.removeAttribute('aria-multiline');
    node.classList.remove('wf-inline-edit-active');
    if(save && newText!==original && activeElement(element.id)===element){
      // Single history entry for the edit, not one for every typed character.
      if(typeof pushWireframeHistory==='function')pushWireframeHistory('Edit text on canvas','inline-text:'+element.id);
      element.text=newText;
      const field=get('wireframeElementText');if(field)field.value=newText;
      if(typeof markWireframeDirty==='function')markWireframeDirty('inline-text');
      if(typeof renderWireframeLayers==='function')renderWireframeLayers();
      if(typeof syncWireframeProperties==='function')syncWireframeProperties();
    } else {
      span.textContent=original;
    }
    if (activeElement(element.id)===element && typeof updateWireframeElementNode==='function')
      updateWireframeElementNode(element);
  }
  function start(id) {
    const s=state(); const element=activeElement(id);
    if(!s?.data || s.preview || !editSupported(element) || screen.classList.contains('hidden'))return false;
    if(editor?.element===element)return true;
    commit(true);
    // Engine has already handled normal selection on first tap.
    if(typeof selectWireframeElement==='function')selectWireframeElement(id,{additive:false,preferGroup:false});
    const node=[...canvas.querySelectorAll('[data-wireframe-element-id]')].find(n=>n.dataset.wireframeElementId===id);
    const span=node?.querySelector('.wireframe-element-text');
    if(!span)return false;
    editor={element, node, span, original:String(element.text||'')};
    node.classList.add('wf-inline-edit-active');
    span.setAttribute('contenteditable','true');
    span.setAttribute('role','textbox');
    span.setAttribute('aria-label','Edit text directly');
    span.setAttribute('aria-multiline','true');
    span.spellcheck=true;
    const onBlur=()=>{span.removeEventListener('blur',onBlur);commit(true);};
    span.addEventListener('blur',onBlur,{once:true});
    span.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.preventDefault();span.removeEventListener('blur',onBlur);commit(false);canvas.focus({preventScroll:true});}
      if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){
        e.preventDefault();span.blur();
      }
      // Prevent global editor Undo/Delete/navigation shortcuts while typing.
      e.stopPropagation();
    });
    span.addEventListener('input',()=>{
      if(span.textContent.length>180){
        span.textContent=span.textContent.slice(0,180);
        const sel=window.getSelection();const range=document.createRange();
        range.selectNodeContents(span);range.collapse(false);sel?.removeAllRanges();sel?.addRange(range);
      }
    });
    span.addEventListener('paste',e=>{
      const plain=e.clipboardData?.getData('text/plain');
      if(plain==null)return;
      e.preventDefault();
      const selection=window.getSelection();
      if(!selection?.rangeCount)return;
      const range=selection.getRangeAt(0);
      if(!span.contains(range.commonAncestorContainer))return;
      const remaining=Math.max(0,180-(span.textContent.length-selection.toString().length));
      range.deleteContents();
      const node=document.createTextNode(plain.slice(0,remaining));
      range.insertNode(node);range.setStartAfter(node);range.collapse(true);
      selection.removeAllRanges();selection.addRange(range);
    });
    // Stop the engine's drag handler from stealing the text cursor.
    for (const type of ['pointerdown','pointermove','pointerup','click','dblclick']) {
      span.addEventListener(type,e=>e.stopPropagation());
    }
    span.focus({preventScroll:true});
    if(window.getSelection && document.createRange){
      const selection=getSelection();const range=document.createRange();
      range.selectNodeContents(span);range.collapse(false);
      selection?.removeAllRanges();selection?.addRange(range);
    }
    // The browser opens the soft keyboard as part of the second pointer gesture.
    return true;
  }
  canvas.addEventListener('pointerdown',event=>{
    const s=state(); if(s?.preview || editor)return;
    const node=event.target.closest?.('[data-wireframe-element-id]');
    if(!node || event.target.closest('[data-wireframe-resize]') || event.button!==0)return;
    const id=node.dataset.wireframeElementId, now=performance.now();
    const previous=lastTap;
    const eligible=previous && previous.id===id && now-previous.time<440 &&
      Math.abs(previous.x-event.clientX)<25 && Math.abs(previous.y-event.clientY)<25 &&
      previous.type===event.pointerType;
    lastTap={id,time:now,x:event.clientX,y:event.clientY,type:event.pointerType};
    if(eligible){
      // Capture stops a second pointerdown from moving the element.
      if(start(id)){event.stopImmediatePropagation();lastTap=null;}
    }
  },true);
  canvas.addEventListener('dblclick',event=>{
    const id=event.target.closest?.('[data-wireframe-element-id]')?.dataset.wireframeElementId;
    if(id && start(id)){event.preventDefault();event.stopPropagation();}
  },true);
  // Existing redraws and new selections can remove an editable span.
  new MutationObserver(()=>{
    if(editor && !editor.node.isConnected)commit(true);
  }).observe(canvas,{childList:true});
  screen.addEventListener('click',event=>{
    if(editor && !event.target.closest('.wf-inline-edit-active'))commit(true);
  },true);

  // Slider + exact number work together through the ORIGINAL engine input.
  const numberFields={
    wireframeElementFontSize:{min:10,max:72,step:1,unit:'px'},
    wireframeElementW:{min:40,max:1200,step:1,unit:'px'},
    wireframeElementH:{min:30,max:1000,step:1,unit:'px'},
    wireframeElementX:{min:0,max:1200,step:1,unit:'px'},
    wireframeElementY:{min:0,max:1000,step:1,unit:'px'},
    wireframeElementRadius:{min:0,max:80,step:1,unit:'px'},
    wireframeElementBorderWidth:{min:0,max:8,step:1,unit:'px'},
    wireframeElementPadding:{min:0,max:64,step:1,unit:'px'}
  };
  const sliderPairs=[];
  for(const [id,opt] of Object.entries(numberFields)){
    const input=get(id);const label=input?.closest('label');
    if(!input||!label||input.closest('.wf-slider-control'))continue;
    const wrap=document.createElement('div');wrap.className='wf-slider-control';
    const slider=document.createElement('input');slider.type='range';
    slider.className='wf-slider-track';slider.min=String(opt.min);slider.max=String(opt.max);
    slider.step=String(opt.step);slider.setAttribute('aria-label',`${label.textContent.trim()} slider`);
    const unit=document.createElement('span');unit.className='wf-slider-unit';unit.textContent=opt.unit;
    input.before(wrap);wrap.append(slider,input,unit);
    input.classList.add('wf-slider-number');input.setAttribute('inputmode','numeric');
    function updateRange(){
      const n=Number(input.value);
      if(!Number.isFinite(n) || !input.value)return;
      // Numeric entry is not artificially constrained to slider maximum.
      slider.max=String(Math.max(opt.max,Math.ceil(n)));
      slider.value=String(Math.max(opt.min,Math.min(Number(slider.max),n)));
      slider.setAttribute('aria-valuetext',`${slider.value} ${opt.unit}`);
    }
    slider.addEventListener('input',()=>{
      input.value=slider.value;
      input.dispatchEvent(new Event('input',{bubbles:true}));
      updateRange();
    });
    input.addEventListener('input',updateRange);
    input.addEventListener('change',updateRange);
    input.addEventListener('blur',updateRange);
    sliderPairs.push(updateRange);
    updateRange();
  }
  let syncQueued=false;
  function requestSliderSync(){
    if(syncQueued)return; syncQueued=true;
    requestAnimationFrame(()=>{syncQueued=false;sliderPairs.forEach(fn=>fn());});
  }
  new MutationObserver(requestSliderSync).observe(canvas,{childList:true});
  screen.addEventListener('pointerup',requestSliderSync,{passive:true});
  screen.addEventListener('click',requestSliderSync,{passive:true});
  get('wireframePageTabs')?.addEventListener('click',requestSliderSync);
  requestSliderSync();
})();
