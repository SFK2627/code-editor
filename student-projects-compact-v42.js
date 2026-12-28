/* G8Code V42: UI-only custom project-status filter.
   Uses the existing #projectStatusFilter select and triggers its original event listeners. */
(() => {
  'use strict';
  function init() {
    const toolbar=document.querySelector('#studentDashboard .mp-project-toolbar');
    const label=toolbar?.querySelector('.mp-filter-box');
    const select=label?.querySelector('#projectStatusFilter');
    if(!toolbar || !label || !select || select.dataset.g8v42Enhanced==='true') return;

    const shell=document.createElement('div');
    shell.className='mp-v42-filter-shell';
    label.parentNode.insertBefore(shell,label);
    shell.appendChild(label);
    const trigger=document.createElement('button');
    trigger.type='button';
    trigger.className='mp-v42-filter-trigger';
    trigger.setAttribute('aria-label','Filter projects by status');
    trigger.setAttribute('aria-haspopup','listbox');
    const display=document.createElement('span');
    display.className='mp-v42-filter-label';
    const arrow=document.createElementNS('http://www.w3.org/2000/svg','svg');
    arrow.setAttribute('viewBox','0 0 24 24');
    arrow.setAttribute('fill','none');
    arrow.setAttribute('stroke','currentColor');
    arrow.setAttribute('stroke-width','2');
    arrow.setAttribute('stroke-linecap','round');
    arrow.setAttribute('aria-hidden','true');
    const path=document.createElementNS('http://www.w3.org/2000/svg','path');
    path.setAttribute('d','m6 9 6 6 6-6');
    arrow.append(path);
    trigger.append(display,arrow);
    shell.appendChild(trigger);

    const menu=document.createElement('div');
    menu.className='mp-v42-filter-menu';
    menu.hidden=true;
    menu.id='mpProjectStatusOptionsV42';
    menu.setAttribute('role','listbox');
    menu.setAttribute('aria-label','Project status options');
    toolbar.appendChild(menu);
    trigger.setAttribute('aria-controls',menu.id);
    trigger.setAttribute('aria-expanded','false');
    select.dataset.g8v42Enhanced='true';
    select.tabIndex=-1;
    select.setAttribute('aria-hidden','true');

    const buttons=[...select.options].map(option=>{
      const button=document.createElement('button');
      button.type='button';
      button.className='mp-v42-filter-option';
      button.dataset.value=option.value;
      button.textContent=option.textContent;
      button.setAttribute('role','option');
      menu.appendChild(button);
      return button;
    });
    const sync=()=>{
      display.textContent=select.selectedOptions[0]?.textContent||'All Projects';
      buttons.forEach(button=>button.setAttribute('aria-selected',String(button.dataset.value===select.value)));
    };
    const close=(focus=false)=>{
      menu.hidden=true;shell.classList.remove('is-open');trigger.setAttribute('aria-expanded','false');
      if(focus)trigger.focus({preventScroll:true});
    };
    const open=()=>{
      sync();menu.hidden=false;shell.classList.add('is-open');trigger.setAttribute('aria-expanded','true');
    };
    const pick=value=>{
      if(select.value!==value){
        select.value=value;
        select.dispatchEvent(new Event('input',{bubbles:true}));
        select.dispatchEvent(new Event('change',{bubbles:true}));
      }
      sync();close(true);
    };
    trigger.addEventListener('click',()=>menu.hidden?open():close());
    trigger.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&!menu.hidden){event.preventDefault();close(true);}
      if(event.key==='ArrowDown'||event.key==='ArrowUp'){
        event.preventDefault();open();
        const index=Math.max(0,buttons.findIndex(button=>button.dataset.value===select.value));
        buttons[(index+(event.key==='ArrowDown'?0:buttons.length-1))%buttons.length]?.focus();
      }
    });
    buttons.forEach((button,index)=>{
      button.addEventListener('click',()=>pick(button.dataset.value));
      button.addEventListener('keydown',event=>{
        if(event.key==='Escape'){event.preventDefault();close(true);}
        else if(event.key==='ArrowDown'||event.key==='ArrowUp'){
          event.preventDefault();buttons[(index+(event.key==='ArrowDown'?1:buttons.length-1))%buttons.length]?.focus();
        }else if(event.key==='Home'||event.key==='End'){
          event.preventDefault();buttons[event.key==='Home'?0:buttons.length-1]?.focus();
        }
      });
    });
    document.addEventListener('pointerdown',event=>{
      if(!menu.hidden && !shell.contains(event.target) && !menu.contains(event.target))close();
    });
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&!menu.hidden){event.preventDefault();close(true);}
    });
    document.addEventListener('focusin',event=>{
      if(!menu.hidden && !shell.contains(event.target) && !menu.contains(event.target))close();
    });
    select.addEventListener('change',sync);
    sync();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();
