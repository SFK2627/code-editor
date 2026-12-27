/* G8Code V36: decorative UI enhancement for the existing Subject Status panel.
   Reads its already-rendered DOM. No API, Firebase, grading or task writes. */
(() => {
  'use strict';
  const summary = document.getElementById('studentComplianceSummary');
  const groups = document.getElementById('studentComplianceList');
  if (!summary || !groups) return;
  const ns = 'http://www.w3.org/2000/svg';
  const makeSvg = (paths) => {
    const svg = document.createElementNS(ns,'svg');
    for (const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.9','stroke-linejoin':'round','stroke-linecap':'round','aria-hidden':'true'})) svg.setAttribute(k,v);
    paths.forEach(d=>{
      const path = document.createElementNS(ns,'path');
      path.setAttribute('d',d);
      svg.appendChild(path);
    });
    return svg;
  };
  const countIcons={complete:['m5 12 4 4L19 6'],missing:['M12 3 2 21h20L12 3Z','M12 9v5m0 3h.01']};
  function upgradeCounts(){
    summary.querySelectorAll('.compliance-summary-pill').forEach(pill=>{
      if(pill.dataset.g8v36Decorated==='yes')return;
      const match=(pill.textContent||'').match(/\b([0-9][0-9,]*)\b/);
      if(!match)return;
      const missing=pill.classList.contains('missing');
      const number=match[1];
      const icon=document.createElement('span');icon.className='g8-v36-count-icon';icon.setAttribute('aria-hidden','true');
      icon.appendChild(makeSvg(countIcons[missing?'missing':'complete']));
      const value=document.createElement('strong');value.className='g8-v36-count';value.textContent=number;
      const label=document.createElement('span');label.className='g8-v36-count-label';label.textContent=missing?'Missing':'Complete';
      pill.dataset.g8v36Decorated='yes';
      pill.replaceChildren(icon,value,label);
    });
  }
  const groupIcons={
    written:['M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1','M12 6c3-2 6-2 9-1v14c-3-1-6-1-9 1','M12 6v14'],
    performance:['M3 4h18v14H3z','M8 21h8','M12 18v3','m8 10 2 2 5-5'],
    exam:['M6 3h12l3 3v15H3V6z','M8 10h8','M8 14h8','M8 18h5'],
    other:['M4 4h16v16H4z','M8 9h8','M8 13h8']
  };
  function upgradeGroups(){
    groups.querySelectorAll('.student-requirements-group').forEach(section=>{
      if(section.dataset.g8v36Decorated==='yes')return;
      const heading=section.querySelector('.student-requirements-group-heading');
      const label=heading?.querySelector('strong')?.textContent || '';
      if(!heading)return;
      const type=/written/i.test(label)?'written':/performance|peta/i.test(label)?'performance':/assessment|exam|quarterly/i.test(label)?'exam':'other';
      const icon=document.createElement('span');icon.className='g8-v36-requirement-icon';icon.setAttribute('aria-hidden','true');
      icon.appendChild(makeSvg(groupIcons[type]));
      section.dataset.v36Group=type;
      section.dataset.g8v36Decorated='yes';
      heading.prepend(icon);
    });
  }
  new MutationObserver(upgradeCounts).observe(summary,{childList:true});
  new MutationObserver(upgradeGroups).observe(groups,{childList:true});
  upgradeCounts();upgradeGroups();
})();
