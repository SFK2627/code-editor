/* G8Code V43: UI-only focused Academic Snapshot panels.
 * Uses G8Code's existing read-only student session, published subject compliance,
 * teacher-controlled score visibility, and Recitation Central student API.
 * No Firebase writes, new collections, or permission changes. */
(() => {
  'use strict';
  const home = document.getElementById('studentHomeScreen');
  if (!home) return;
  // Presentational wrapper only. The original section-code and leaderboard
  // elements retain their IDs, listeners, and data flows unchanged.
  const recitationCard = document.querySelector('#recitationStatusOverlay .recitation-status-card');
  if (recitationCard && !recitationCard.querySelector('.g43-recit-head')) {
    const badge=recitationCard.querySelector('.recitation-status-icon');
    const kicker=recitationCard.querySelector(':scope > .section-kicker');
    const heading=recitationCard.querySelector(':scope > #recitationStatusTitle');
    const description=recitationCard.querySelector(':scope > .recitation-status-lead');
    if (badge && kicker && heading && description) {
      const header=document.createElement('div'); header.className='g43-recit-head';
      const copy=document.createElement('div'); copy.className='g43-recit-heading-copy';
      copy.append(kicker,heading,description);
      header.append(badge,copy);
      recitationCard.insertBefore(header,recitationCard.querySelector('#recitationCodeGate'));
    }
  }
  const iconPaths = {
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    close: '<path d="M5 5l14 14M19 5 5 19"/>',
    award: '<circle cx="12" cy="8" r="5"/><path d="m8 12-2 9 6-3 6 3-2-9"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.6 2.7 5.8-6"/>',
    alert: '<path d="M12 3 22 21H2zM12 9v5m0 3h.01"/>',
    star: '<path d="m12 2.8 2.8 5.7 6.3.9-4.5 4.4 1 6.3-5.6-2.9-5.6 2.9 1-6.3-4.5-4.4 6.3-.9z"/>',
    book: '<path d="M4 5h7a3 3 0 0 1 3 3v12a3 3 0 0 0-3-3H4zm16 0h-3a3 3 0 0 0-3 3v12a3 3 0 0 1 3-3h3z"/>',
    refresh: '<path d="M20 7v5h-5M4 17v-5h5M6.3 9a7 7 0 0 1 12.2-2.4L20 12M4 12l1.5 5.4A7 7 0 0 0 17.7 15"/>'
  };
  const svg = (name, size=19) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${iconPaths[name] || iconPaths.book}</svg>`;
  const modal = document.createElement('div');
  modal.id = 'g43SnapshotOverlay';
  modal.className = 'g43-overlay hidden';
  modal.setAttribute('role','dialog');
  modal.setAttribute('aria-modal','true');
  modal.setAttribute('aria-labelledby','g43PanelTitle');
  modal.innerHTML = `<section class="g43-panel" tabindex="-1">
    <div class="g43-panel-head"><div class="g43-head-icon" id="g43PanelIcon">${svg('award')}</div><div class="g43-head-title"><span class="g43-kicker">ACADEMIC SNAPSHOT</span><h2 id="g43PanelTitle">My Standing</h2><small id="g43PanelSubtitle">Current term</small></div><button type="button" class="g43-close" id="g43PanelClose" aria-label="Close panel" title="Close">${svg('close')}</button></div>
    <div class="g43-panel-body" id="g43PanelBody" aria-live="polite"></div>
  </section>`;
  document.body.appendChild(modal);
  const panel = modal.querySelector('.g43-panel');
  const body = modal.querySelector('#g43PanelBody');
  const title = modal.querySelector('#g43PanelTitle');
  const subtitle = modal.querySelector('#g43PanelSubtitle');
  const icon = modal.querySelector('#g43PanelIcon');
  let currentKind = '', workToken = 0, returnFocus = null;
  const textNode = (tag, className, value) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    el.textContent = String(value == null ? '' : value);
    return el;
  };
  const el = (tag, className, ...children) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    children.forEach(child => { if (child) node.append(child); });
    return node;
  };
  function sessionStudent() { return typeof appSession !== 'undefined' && appSession?.mode === 'student' ? appSession.student : null; }
  function published() {
    if (!sessionStudent() || typeof gradeDisplayCurrentRecord !== 'function') return null;
    if (typeof isStudentAssistanceFeatureEnabled === 'function' && !isStudentAssistanceFeatureEnabled('subjectStatus')) return null;
    const record = gradeDisplayCurrentRecord();
    return record && typeof sanitizeComplianceStudentRecord === 'function' ? sanitizeComplianceStudentRecord(record) : null;
  }
  function activeTermLabel() {
    return document.getElementById('studentHomeCurrentTerm')?.textContent?.trim() || 'Current term';
  }
  function empty(message) { body.replaceChildren(textNode('p','g43-empty',message)); }
  function setTitle(name, kind, iconName) {
    title.textContent = name;
    subtitle.textContent = activeTermLabel();
    icon.innerHTML = svg(iconName);
    modal.dataset.kind = kind;
  }
  function renderStanding() {
    const data = published();
    if (!data) return empty('No published standing is available for the current term, or Subject Status is disabled.');
    const grade = document.getElementById('studentHomeGrade')?.textContent?.trim() || 'Not available yet';
    const band = typeof safeComplianceStanding === 'function' ? safeComplianceStanding(data.standingColor) : 'unavailable';
    const card = el('div','g43-standing-card');
    card.dataset.band = band;
    card.append(textNode('div','g43-card-kicker','CURRENT ACADEMIC STANDING'));
    card.append(textNode('strong','g43-standing-grade',grade));
    const validTrend = typeof gradeDisplaySettings !== 'undefined' && gradeDisplaySettings.showTrend &&
      typeof previousTermForGradeTrend === 'function' && Boolean(previousTermForGradeTrend(data.term));
    const movement = validTrend ? data.gradeTrend : 'unavailable';
    const trendDescription = {up:'↑ Higher than previous term',down:'↓ Lower than previous term',same:'− No movement from previous term'}[movement] || 'Previous-term comparison unavailable';
    const trend = textNode('span','g43-standing-trend',trendDescription); trend.dataset.trend = movement;
    card.append(trend);
    body.replaceChildren(card);
    if (typeof gradeDisplaySettings !== 'undefined' && gradeDisplaySettings.displayMode === 'number') {
      body.append(textNode('p','g43-note','Numerical grade is displayed only when released by your teacher.'));
      return;
    }
    const sourceLegend = document.querySelector('#studentStandingColorLegend .student-standing-legend-grid');
    if (sourceLegend) {
      const legend = el('section','g43-legend');
      legend.append(textNode('h3','','Color Grade Legend'));
      // Exact teacher-published legend markup, copied from the existing Subject Status.
      const grid = sourceLegend.cloneNode(true);
      grid.removeAttribute('id');
      legend.append(grid);
      body.append(legend);
    }
    body.append(textNode('p','g43-note','The current standing reflects the published term status.'));
  }
  function taskRow(task, kind) {
    const row=el('div','g43-task-row');
    const badge=el('span','g43-task-symbol'); badge.innerHTML=svg(kind==='completed'?'check':'alert',16);
    const details=el('div','g43-task-details',textNode('strong','',task.title || 'Requirement'),textNode('small','',task.category || 'Published task'));
    const score=textNode('span','g43-task-score',kind==='completed'?'Checking score…':'Missing');
    if (kind==='missing') score.classList.add('g43-missing-badge');
    row.append(badge,details,score);
    return {row,score};
  }
  function isComplete(task) { return typeof normalizeComplianceStatus === 'function' ? normalizeComplianceStatus(task.status)==='complete' : String(task.status).toLowerCase()==='complete'; }
  async function loadCompletedScores(data, rowMap, token) {
    // The public compliance record intentionally does not publish protected scores.
    // Read ONLY teacher-enabled task-score groups from the existing per-student
    // score documents, verifying student, current term, and publication version.
    if (typeof gradeDisplaySettings === 'undefined' || typeof TASK_SCORE_FIELDS === 'undefined' || typeof complianceTaskScoreGroup !== 'function') return;
    const groups=new Map();
    rowMap.forEach(({task,score}) => {
      const group=complianceTaskScoreGroup(task);
      if (group && gradeDisplaySettings[TASK_SCORE_FIELDS[group]]) {
        if (!groups.has(group)) groups.set(group,[]);
        groups.get(group).push({task,score});
      } else score.textContent = 'Score not shown';
    });
    if (!groups.size) return;
    if (typeof initFirebaseSync !== 'function' || typeof getTaskScoreDocRef !== 'function' || typeof firebaseSync === 'undefined') {
      groups.forEach(rows=>rows.forEach(({score})=>{score.textContent='Score unavailable';}));return;
    }
    try {
      if (!(await initFirebaseSync())) throw Error('Offline');
      const reader=firebaseSync.modules?.getDocFromServer;
      if (typeof reader!=='function') throw Error('Server reader unavailable');
      const id=typeof normalizeStudentId==='function' ? normalizeStudentId(data.studentIdNormalized || data.studentId) : data.studentId;
      await Promise.all([...groups].map(async ([group,rows])=>{
        try {
          const snap=await reader(getTaskScoreDocRef(id,group));
          if(token!==workToken || currentKind!=='completed' || modal.classList.contains('hidden')) return;
          const live=published();
          if(!live || live.studentIdNormalized!==data.studentIdNormalized || live.term!==data.term || Number(live.updatedAtMs)!==Number(data.updatedAtMs)) return;
          const raw=(typeof snapshotExists==='function' && snapshotExists(snap)) ? snapshotData(snap) : null;
          const valid=raw && raw.term===data.term && Number(raw.updatedAtMs)===Number(data.updatedAtMs);
          rows.forEach(({task,score})=>{
            const source=valid ? raw.scores?.[task.id] : null;
            const actual=source && typeof cleanComplianceScoreValue==='function' ? cleanComplianceScoreValue(source.rawScore) : '';
            score.textContent=actual!=='' && typeof formatTermAssessmentRawScore==='function' ? formatTermAssessmentRawScore({...source,id:task.id}) : 'No score yet';
          });
        }catch(_){rows.forEach(({score})=>{score.textContent='Score unavailable';});}
      }));
    }catch(_){groups.forEach(rows=>rows.forEach(({score})=>{score.textContent='Score unavailable';}));}
  }
  function renderTasks(kind, token) {
    const data=published();
    if (!data) return empty('Your teacher has not published current-term task requirements yet, or Subject Status is disabled.');
    const tasks=Array.isArray(data.tasks)?data.tasks:[];
    const chosen=tasks.filter(task=>kind==='completed'?isComplete(task):!isComplete(task));
    const count=kind==='completed' ? Number(data.summary?.complete??chosen.length) : Number(data.summary?.missing??chosen.length);
    const header=el('div','g43-list-count',textNode('strong','',count),textNode('span','',kind==='completed'?'Completed requirements':'Missing requirements'));
    const list=el('div','g43-task-list');
    const rowMap=[];
    chosen.forEach(task=>{
      const entry=taskRow(task,kind);
      rowMap.push({task,score:entry.score});
      list.append(entry.row);
    });
    if (!chosen.length) list.append(textNode('p','g43-empty',kind==='completed'?'No completed published tasks yet.':'Great job! No missing published requirements.'));
    body.replaceChildren(header,list);
    if(kind==='completed' && rowMap.length) loadCompletedScores(data,rowMap,token).catch(()=>{});
  }
  async function renderRecitation(token) {
    const learner=sessionStudent(), api=window.MCS_RECITATION_STATUS_API;
    if(!learner || typeof api?.getStudentTermStatus!=='function') return empty('Recitation information is unavailable.');
    empty('Loading your recitation points…');
    const term=api.currentTerm?.()?.academicTerm || (typeof currentAcademicTerm==='function'?currentAcademicTerm():'');
    try {
      const status=await api.getStudentTermStatus(learner,{academicTerm:term});
      if(token!==workToken || currentKind!=='recitation' || modal.classList.contains('hidden')) return;
      if(status?.status!=='ok') {
        empty(status?.status==='no-record'?'No recitation record for this student yet.':'Recitation points are not available right now.');
        addRecitationSectionLink();
        return;
      }
      const termTotal=Number(status.points)||0;
      const allTotal=Number(status.totalPoints)||0;
      const summary=el('div','g43-points-grid');
      const all=el('div','g43-points-primary',textNode('small','','ALL-TIME TOTAL'),textNode('strong','',allTotal),textNode('span','','Recitation Points'));
      const current=el('div','g43-points-secondary',textNode('small','',status.termLabel || 'Current Term'),textNode('strong','',termTotal),textNode('span','','Points this term'));
      summary.append(all,current);
      body.replaceChildren(summary);
      if(status.section) body.append(textNode('p','g43-section-name',`Section: ${status.section}`));
      body.append(textNode('p','g43-note','Points shown are from your existing Recitation Central record.'));
      addRecitationSectionLink();
    }catch(_){if(token===workToken) empty('Could not load your recitation points. Check your connection and try again.');}
  }
  function addRecitationSectionLink(){
    const button=textNode('button','g43-secondary-action','View Section Status');
    button.type='button';
    button.addEventListener('click',()=>{
      close();
      if(typeof window.MCS_RECITATION_STATUS_VIEWER?.open==='function') window.MCS_RECITATION_STATUS_VIEWER.open();
      else document.getElementById('dashboardRecitationStatusBtn')?.click();
    });
    body.append(button);
  }
  function open(kind, target) {
    if(!sessionStudent()) return;
    currentKind=kind; workToken++;
    returnFocus=target || document.activeElement;
    const labels={standing:['My Standing','award'],completed:['Completed Tasks','check'],missing:['Needs Attention','alert'],recitation:['My Recitation Points','star']};
    const [label,iconName]=labels[kind]||labels.standing;
    setTitle(label,kind,iconName);
    modal.classList.remove('hidden');
    document.body.classList.add('g43-panel-open');
    if(kind==='standing') renderStanding();
    else if(kind==='recitation') renderRecitation(workToken);
    else renderTasks(kind,workToken);
    modal.querySelector('#g43PanelClose')?.focus({preventScroll:true});
  }
  function close(){
    if(modal.classList.contains('hidden'))return;
    workToken++;currentKind='';
    modal.classList.add('hidden');
    document.body.classList.remove('g43-panel-open');
    if(returnFocus?.isConnected && typeof returnFocus.focus==='function')returnFocus.focus({preventScroll:true});
    returnFocus=null;
  }
  modal.querySelector('#g43PanelClose')?.addEventListener('click',close);
  modal.addEventListener('click',event=>{if(event.target===modal)close();});
  document.addEventListener('keydown', event=>{
    if(modal.classList.contains('hidden'))return;
    if(event.key==='Escape'){event.stopImmediatePropagation();event.preventDefault();close();}
    if(event.key==='Tab'){
      const controls=[...modal.querySelectorAll('button:not([disabled]), a[href], input:not([disabled])')].filter(n=>n.getClientRects().length);
      if(!controls.length){event.preventDefault();panel.focus();return;}
      const first=controls[0],last=controls[controls.length-1];
      if(event.shiftKey && document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey && document.activeElement===last){event.preventDefault();first.focus();}
    }
  },true);
  home.addEventListener('click',event=>{
    const button=event.target.closest?.('.sh-summary-card');
    if(!button || !home.contains(button) || button.disabled)return;
    const kind=button.classList.contains('sh-grade')?'standing':button.classList.contains('sh-done')?'completed':button.classList.contains('sh-pending')?'missing':button.classList.contains('sh-recitation')?'recitation':null;
    if(!kind)return;
    event.preventDefault();
    event.stopImmediatePropagation();
    open(kind,button);
  },true);
  window.G8CodeV43Panels=Object.freeze({open,close});
})();
