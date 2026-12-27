/* G8Code V37: presentation-only academic-standing color bridge.
 * Reads the standing already rendered by the existing student logic. */
(() => {
  'use strict';
  const target=document.getElementById('studentHomeGrade');
  const card=target?.closest('.sh-grade');
  if(!target||!card)return;
  const choices=new Set(['yellow','green','red','orange','gray','white']);
  function paint(){
    const raw=(target.textContent||'').trim().toLowerCase();
    const grade=raw==='grey'?'gray':raw;
    if(choices.has(grade))card.dataset.g8v37Standing=grade;
    else delete card.dataset.g8v37Standing; // numeric/unavailable grades stay neutral
  }
  new MutationObserver(paint).observe(target,{childList:true,characterData:true,subtree:true});
  paint();
})();
