/* ICT 8 Connect • teacher-only task monitor. Uses the main app's signed-in
   Firebase session. No private data in localStorage or student documents. */
(() => {
'use strict';
const text = v => String(v ?? '').trim();
const sid = v => text(v).toUpperCase().replace(/\s/g,'');
const sectionKey = v => complianceViewerSectionKey(v) || '~';
const termKey = v => text(v).toLowerCase().replace(/^(?:term[ _-]?)?([123])$/, 'term$1');
const termLabel = v => ({term1:'Term 1',term2:'Term 2',term3:'Term 3'})[v] || v || 'No term';
const compare = new Intl.Collator('en',{numeric:true,sensitivity:'base'}).compare;
const time = x => Number(x?.toMillis?.() ?? (x?.seconds ? x.seconds*1000 : x)) || Date.parse(x) || 0;
const recent = x => Math.max(time(x.updatedAt), time(x.updatedAtMs), time(x.createdAt));
const list = v => Array.isArray(v) ? v.filter(Boolean) : [];
const num = v => {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : null;
  if (typeof v !== 'string' || !/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(v.trim())) return null;
  const n = Number(v.replace(/,/g,''));
  return Number.isFinite(n) ? n : null;
};
function firstNumber(...values) {
  for (const v of values) {const n = num(v); if(n !== null) return n;}
  return null;
}
const points = r => firstNumber(r.rawScore,r.score,r.earned);
const maximum = r => [r.highestScore,r.hps,r.possible,r.totalPoints,r.maxScore,r.maxPoints].map(num).find(n=>n>0) || null;
const done = r => !!(r.submittedAt || r.completedAt || r.submitted === true || r.completed === true ||
  ['submitted','complete','completed','done','checked','passed','failed','turned-in','submitted-unscored','completed-unscored','pending-grading','awaiting-score','needs-checking','pending-score','submitted-not-scored','completed-but-not-yet-scored','green','ok']
    .includes(text(r.status).toLowerCase().replace(/[\s_]+/g,'-')));
function evaluate(record={}, fallback=null) {
  const score=points(record), max=maximum(record) || fallback;
  const state=score===0?'zero':score!==null?'scored':done(record)?'pending':'missing';
  let percent=score!==null && max>0 ? score*100/max : null;
  // Compare points before rounding the displayed percentage.
  const precision=Math.max(...[score,max].map(v=>{
    const [mantissa,exp]=String(v).split('e');
    return Math.max(0,(mantissa.split('.')[1]||'').length-Number(exp||0));
  }));
  const scale=10**Math.min(precision,8);
  const meets=precision<=8 && max>=1/scale && Math.max(score,max)*scale<Number.MAX_SAFE_INTEGER/4
    ? Math.round(score*scale)*4>=Math.round(max*scale)*3 : score*4>=max*3;
  const verdict=percent===null?'':meets?'passed':'failed';
  if(verdict==='passed' && percent<75)percent=75;
  return {score,max,state,percent,verdict};
}
function count(rows) {
  const c={all:rows.length,complete:0,missing:0,pending:0,zero:0,with:0,without:0,passed:0,failed:0,noMax:0};
  for(const r of rows){
    if(r.state!=='missing') c.complete++;
    if(r.state!=='scored') c[r.state]++;
    if(r.score!==null){c.with++; c[r.verdict || 'noMax']++;}
    else c.without++;
  }
  return c;
}
function filter(rows,mode,search,order) {
  const words=text(search).toLowerCase().split(/\s+/);
  return rows.filter(r=>{
    if(mode==='with' ? r.score===null : mode==='without' ? r.score!==null :
      mode==='complete' ? r.state==='missing' : mode!=='all' && r.state!==mode && r.verdict!==mode) return false;
    const key=[r.name,r.id,r.section].join(' ').toLowerCase();
    return words.every(w=>key.includes(w));
  }).sort((a,b)=>(order==='section'?compare(a.section,b.section):0)||compare(a.name,b.name)||compare(a.id,b.id));
}
// The published class record supplies the students, sections, tasks and grades.
// Group each student once per subject and term. A newer publication replaces an older copy.
function catalogue(records){
  const students=new Map(), tasks=new Map();
  for(const r of records){
    const id=sid(r.studentIdNormalized || r.studentId || r.key);
    if(!id)continue;
    const term=termKey(r.term),subject=text(r.subject)||'ICT';
    const scope=JSON.stringify([term,subject.toLowerCase()]);
    const key=JSON.stringify([scope,id]),prev=students.get(key);
    if(prev && recent(prev.parent)>recent(r))continue;
    const section=text(r.section || r.gradeSection);
    students.set(key,{id,term,subject,scope,section,sk:sectionKey(section),parent:r,
      name:text(r.studentName || r.name || r.fullName)||id});
  }
  for(const student of students.values()){
    const {id,scope,term,subject,sk,parent}=student;
    for(const item of list(parent.tasks)){
      const taskId=text(item.id || item.key);
      if(!taskId)continue;
      const key=JSON.stringify([scope,taskId]);
      if(!tasks.has(key))tasks.set(key,{key,scope,id:taskId,term,subject,
        title:text(item.title || item.name)||taskId,type:text(item.category)||'Class Record',
        sections:new Set(),entries:new Map()});
      const task=tasks.get(key);
      task.sections.add(sk);
      task.entries.set(id,{parent,item,group:complianceTaskScoreGroup(item),sk});
    }
  }
  return {students:[...students.values()],all:[...tasks.values()].sort((a,b)=>
    compare(a.term,b.term)||compare(a.subject,b.subject)||compare(a.type,b.type)||compare(a.id,b.id))};
}
function scoreTasks(tasks,students,section,scores){
  for(const task of tasks){
    const maxima=new Map();
    const audience=students.filter(s=>s.scope===task.scope && task.sections.has(s.sk) && (!section || section===s.sk));
    const records=audience.map(student=>{
      const entry=task.entries.get(student.id);
      if(!entry)return {};
      const {parent,item,group}=entry;
      const doc=scores.get(parent.key)?.get(group);
      const matches=doc && doc.term===parent.term && Number(doc.updatedAtMs)===Number(parent.updatedAtMs);
      if(doc&&!matches)task.stale=true;
      const cell=matches?doc.scores?.[item.id || item.key]:null;
      const possible=maximum(cell||{})||maximum(item);
      if(possible){
        if(!maxima.has(student.sk))maxima.set(student.sk,new Set());
        maxima.get(student.sk).add(possible);
      }
      return {submitted:done(item)||done(cell||{}),score:cell?points(cell):points(item),possible};
    });
    task.rows=audience.map(({name,id,section,sk},i)=>{
      const local=maxima.get(sk);
      const fallback=local?.size===1?[...local][0]:null;
      return {name,id,section,...evaluate(records[i],fallback)};
    });
    task.stats=count(task.rows);
  }
  return tasks;
}

const panel=document.getElementById('taskMonitorAdmin');
if(!panel) return;
const statusText={scored:'Completed and Scored',pending:'Completed but Not Yet Scored',missing:'Not Submitted',zero:'Scored 0'};
const labels={all:'All Students',complete:'Completed',missing:'Not Submitted',pending:'Awaiting Score',with:'With Scores',without:'Without Scores',zero:'Scored 0',passed:'Passed',failed:'Failed'};
const metrics=['complete','missing','pending','with','zero','passed','failed'];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=v=>v===null?'—':String(v);
const pct=v=>v===null?'—':(v<75 && v>=74.995?'<75':Number(v.toFixed(2)))+'%';
const opt=(key,label)=>'<option value="'+esc(key)+'">'+esc(label)+'</option>';
const icon='<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 5 7 7-7 7"/></svg>';
panel.innerHTML=`
  <div class="tm-top">
    <strong class="tm-record-title">Class Record</strong>
    <div class="tm-sync"><span id="tmLive" role="status"></span><button id="tmExport" type="button" disabled title="Export multiple tasks and sections as A4 PDF">Export A4 PDF</button><button id="tmRefresh" type="button" aria-label="Refresh records" title="Refresh records">↻</button></div>
  </div>
  <div class="tm-fields">
    <label>Term<select id="tmTerm"><option value="">All terms</option></select></label>
    <label>Section<select id="tmSection"><option value="">All sections</option></select></label>
    <div class="tm-task-label"><label for="tmTask">Task</label><span class="tm-picker"><button type="button" id="tmPrevTask" aria-label="Previous task">${icon}</button><select id="tmTask" aria-label="Choose task"></select><button type="button" id="tmNextTask" aria-label="Next task">${icon}</button></span></div>
  </div>
  <p id="tmHint"></p><div id="tmNotice" role="status"></div>
  <div id="tmContent" hidden>
    <div class="tm-summary">
      <div class="tm-main">
        <div><small id="tmMeta"></small><h2 id="tmTitle"></h2></div>
        <div class="tm-progress"><b id="tmRatio"></b><span id="tmTotal"></span><div><i id="tmBar"></i></div></div>
      </div>
      <div id="tmMetrics">${metrics.map(k=>`<button type="button" data-metric="${k}" aria-pressed="false"><span>${labels[k]}</span><b>—</b></button>`).join('')}</div>
      <div id="tmNote"></div>
    </div>
    <details id="tmCompare"><summary>Compare tasks <span></span></summary><div class="tm-scroll" tabindex="0" aria-label="Task totals"><table><thead><tr><th>Task</th><th>Students</th>${metrics.map(k=>'<th>'+labels[k]+'</th>').join('')}</tr></thead><tbody id="tmTotals"></tbody></table></div></details>
    <div class="tm-register">
      <div class="tm-tools">
        <label>Find a student<input id="tmSearch" type="search" placeholder="Name, ID or section" autocomplete="off"></label>
        <label>Show<select id="tmFilter">${Object.entries(labels).map(([k,v])=>opt(k,v+(k==='passed'?' (≥75%)':k==='failed'?' (<75%)':''))).join('')}</select></label>
        <label>Sort by<select id="tmSort"><option value="az">Name A–Z</option><option value="section">By Section</option></select></label>
        <button id="tmClear" type="button">Reset</button>
      </div>
      <div class="tm-scroll"><table class="tm-students" aria-label="Students for selected task">
        <thead><tr><th>Student</th><th>Section</th><th>Status</th><th>Score</th><th>Percentage</th><th>Result</th></tr></thead>
        <tbody id="tmRows"></tbody></table></div>
      <div class="tm-footer"><span id="tmCount" aria-live="polite"></span><button type="button" id="tmBack" aria-label="Previous page">${icon}</button><span id="tmPage"></span><button type="button" id="tmMore" aria-label="Next page">${icon}</button></div>
    </div>
  </div>`;
const $=id=>panel.querySelector('#tm'+id);
const pageSize=30;
let page=0, selected=null, tasks=[], active=null;
// Batch A4 export intentionally reads the same published records and score rules
// as this monitor, and never writes any changes to Firestore.
const reportDialog=document.createElement('dialog');
reportDialog.id='tmExportDialog';reportDialog.className='tm-export-dialog';
reportDialog.setAttribute('aria-labelledby','tmExpTitle');
reportDialog.innerHTML=`
 <div class="tm-exp-header"><div><small>ADMIN / CLASS RECORD</small><h2 id="tmExpTitle">Export A4 PDF</h2><p>Combine multiple tasks and keep each section separate.</p></div><button type="button" id="tmExpClose" aria-label="Close export dialog">&times;</button></div>
 <div class="tm-exp-body">
  <div class="tm-exp-field"><b>Report layout</b><div class="tm-exp-mode">
   <label><input type="radio" name="tmExpMode" value="fit" checked><span><strong>Fit All Tasks on One Page</strong><small>All task columns on one A4 landscape page per section for up to 23 tasks and 45 students. Extra-large selections may use Readable layout.</small></span></label>
   <label><input type="radio" name="tmExpMode" value="matrix"><span><strong>Readable Multi-Page</strong><small>Full task titles in headers; DONE only after the final task.</small></span></label>
   <label><input type="radio" name="tmExpMode" value="detailed"><span><strong>Detailed per Task</strong><small>Full task lists / A4 portrait</small></span></label>
  </div></div>
  <div class="tm-exp-field"><label for="tmExpStatus">Submission filter</label><select id="tmExpStatus"><option value="all">All Students (complete record)</option><option value="missing">Not Submitted / with missing tasks</option><option value="submitted">With Submissions</option></select></div>
  <div class="tm-exp-field"><label class="tm-exp-row-border-option tm-exp-summary-option" for="tmExpSummary"><input type="checkbox" id="tmExpSummary" checked><span><strong>Include one combined Summary Page</strong><small>All selected sections together on one A4 landscape page, selected tasks as columns, red Missing counts, unique-student totals below, and a compact Task Legend on the same page. Appears before student records.</small></span></label></div>
  <div class="tm-exp-field"><label class="tm-exp-row-border-option" for="tmExpRowBorders"><input type="checkbox" id="tmExpRowBorders"><span><strong>Show student row borders</strong><small>Optional thin separators for clearer student-to-score tracking. Default: current clean style.</small></span></label></div>
  <div class="tm-exp-pickers">
   <section><div class="tm-exp-label"><b>Select tasks</b><div><button type="button" id="tmExpTaskAll">All</button><button type="button" id="tmExpTaskNone">Clear</button></div></div>
    <input id="tmExpSearch" type="search" placeholder="Search published tasks" aria-label="Search tasks"><div id="tmExpTaskList" class="tm-exp-list" role="group" aria-label="Tasks"></div></section>
   <section><div class="tm-exp-label"><b>Select sections</b><div><button type="button" id="tmExpSectionAll">All</button><button type="button" id="tmExpSectionNone">Clear</button></div></div>
    <div id="tmExpSectionList" class="tm-exp-list tm-exp-section-list" role="group" aria-label="Sections"></div></section>
  </div>
  <section class="tm-exp-students" aria-labelledby="tmExpStudentsTitle">
   <div class="tm-exp-label"><b id="tmExpStudentsTitle">Students to include</b><div><button type="button" id="tmExpStudentAll">Select All</button><button type="button" id="tmExpStudentNone">Clear</button></div></div>
   <p class="tm-exp-student-hint">All students are included by default. Uncheck anyone you want to omit from this PDF only. The submission filter is applied when the report is generated.</p>
   <input id="tmExpStudentSearch" type="search" placeholder="Find a student or ID" aria-label="Search students to include" autocomplete="off">
   <div id="tmExpStudentList" class="tm-exp-student-list" role="group" aria-label="Student inclusion by section"></div>
   <div id="tmExpStudentCount" class="tm-exp-student-count" role="status" aria-live="polite"></div>
  </section>
  <p class="tm-exp-footnote">Task order: Written Tasks (blue), Performance Tasks / PETA (green), then Quarterly Exam (lavender), with separate MT / Midterm and ET / Big PETA columns. Fit mode keeps up to 23 tasks and 45 included students together on one page per section. DONE and MISSING are followed by STATUS: up, down or unchanged vs. previous term (blank if unavailable). Combined Summary is one A4 page.</p>
 </div>
 <div class="tm-exp-footer"><span id="tmExpSelected"></span><span id="tmExpProgress" role="status" aria-live="polite"></span><div><button type="button" id="tmExpCancel">Cancel</button><button type="button" id="tmExpDownload">Download A4 PDF</button></div></div>`;
document.getElementById('adminOverlay')?.appendChild(reportDialog);
const exp=id=>reportDialog.querySelector('#tmExp'+id);
let expState=null;
// Inclusion is temporary and belongs only to this export dialog. A compound
// section/ID key prevents cross-section duplicates from hiding each other.
const exportStudentKey=(section,id)=>JSON.stringify([section,sid(id)]);
function exportStudentCandidates(){
  if(!expState)return [];
  const selected=expState.allTasks.filter(t=>expState.taskKeys.has(t.key));
  const out=new Map();
  for(const s of expState.students){
    if(!expState.sections.has(s.sk) || !selected.some(t=>t.scope===s.scope&&t.sections.has(s.sk)))continue;
    const key=exportStudentKey(s.sk,s.id);
    if(!out.has(key))out.set(key,{key,id:s.id,name:s.name,sk:s.sk,section:s.section});
  }
  return [...out.values()].sort((a,b)=>compare(a.section,b.section)||compare(a.name,b.name)||compare(a.id,b.id));
}
function updateReportStudents(){
  if(!expState)return 0;
  const candidates=exportStudentCandidates();
  const q=text(exp('StudentSearch').value).toLowerCase();
  const words=q.split(/\s+/).filter(Boolean);
  const bySection=new Map();
  for(const s of candidates){
    if(!bySection.has(s.sk))bySection.set(s.sk,[]);
    bySection.get(s.sk).push(s);
  }
  const labels=new Map(expState.allSections);
  // Preserve scroll and keyboard focus while checkboxes refresh their totals.
  const studentList=exp('StudentList');
  const formerScroll=studentList.scrollTop;
  const priorFocus=document.activeElement;
  const focusedKey=priorFocus?.dataset?.student;
  const focusedSection=priorFocus?.dataset?.studentSection;
  const focusedAction=priorFocus?.dataset?.studentAction;
  const groups=[];
  for(const [sk,items] of bySection){
    const visible=items.filter(s=>words.every(w=>[s.name,s.id,s.section].join(' ').toLowerCase().includes(w)));
    if(!visible.length)continue;
    const count=items.filter(s=>!expState.excludedStudents.has(s.key)).length;
    groups.push(`<section class="tm-exp-student-group"><div class="tm-exp-student-group-head"><b>${esc(labels.get(sk)||'Unassigned')}</b><span>${count}/${items.length} included</span><button type="button" data-student-section="${esc(sk)}" data-student-action="all">All</button><button type="button" data-student-section="${esc(sk)}" data-student-action="none">Clear</button></div><div class="tm-exp-student-rows">${visible.map(s=>`<label class="tm-exp-student-choice"><input type="checkbox" data-student="${esc(s.key)}" ${expState.excludedStudents.has(s.key)?'':'checked'}><span>${esc(s.name)}<small>${esc(s.id)}</small></span></label>`).join('')}</div></section>`);
  }
  studentList.innerHTML=groups.join('')||'<p class="tm-exp-empty">No matching students for the selected tasks and sections.</p>';
  studentList.scrollTop=formerScroll;
  const nextFocus=focusedKey
    ?[...studentList.querySelectorAll('[data-student]')].find(el=>el.dataset.student===focusedKey)
    :focusedAction?[...studentList.querySelectorAll('[data-student-action]')].find(el=>el.dataset.studentSection===focusedSection&&el.dataset.studentAction===focusedAction):null;
  nextFocus?.focus({preventScroll:true});
  const included=candidates.filter(s=>!expState.excludedStudents.has(s.key)).length;
  exp('StudentCount').textContent=`${included} of ${candidates.length} students included · ${candidates.length-included} excluded`;
  return included;
}
function updateReportChoices(){
  if(!expState)return;
  const q=text(exp('Search').value).toLowerCase();
  const visible=orderReportTasks(expState.allTasks.filter(t=>[t.title,t.type,t.subject,termLabel(t.term)].join(' ').toLowerCase().includes(q)));
  exp('TaskList').innerHTML=visible.map(t=>`<label class="tm-exp-choice"><input type="checkbox" data-task="${esc(t.key)}" ${expState.taskKeys.has(t.key)?'checked':''}><span><strong>${esc(t.title)}</strong><small>${esc(t.type)} / ${esc(t.subject)} / ${esc(termLabel(t.term))}</small></span></label>`).join('')||'<p class="tm-exp-empty">No matching published tasks.</p>';
  exp('SectionList').innerHTML=expState.allSections.map(([key,name])=>`<label class="tm-exp-choice"><input type="checkbox" data-section="${esc(key)}" ${expState.sections.has(key)?'checked':''}><span><strong>${esc(name)}</strong></span></label>`).join('')||'<p class="tm-exp-empty">No sections in the published records.</p>';
  const t=expState.taskKeys.size,s=expState.sections.size;
  const included=updateReportStudents();
  exp('Selected').textContent=`${t} task${t===1?'':'s'} / ${s} section${s===1?'':'s'} · ${included} students`;
  exp('Download').disabled=!t||!s||!included||expState.busy;
}
function closeReportDialog(){
  if(expState?.busy)return;
  if(reportDialog.open)reportDialog.close();
  expState=null;
}
function openReportDialog(){
  if(!allowed()||!active?.slots.get('records')?.ready||!tasks.length){return;}
  const records=active.slots.get('records').value;
  const all=catalogue(records);
  const term=$('Term').value;
  const allTasks=all.all.filter(t=>!term||t.term===term);
  const relevantScopes=new Set(allTasks.map(t=>t.scope));
  const sectionsMap=new Map(all.students.filter(s=>relevantScopes.has(s.scope)).map(s=>[s.sk,s.section||'Unassigned']));
  const allSections=[...sectionsMap].sort((a,b)=>compare(a[1],b[1]));
  expState={allTasks,allSections,students:all.students,records,
    taskKeys:new Set(selected?[selected.key]:[]),
    sections:new Set($('Section').value?[$('Section').value]:allSections.map(([k])=>k)),
    excludedStudents:new Set(),busy:false};
  exp('RowBorders').checked=false;exp('Summary').checked=true;
  exp('Status').value='all';exp('Search').value='';exp('StudentSearch').value='';exp('Progress').textContent='';
  reportDialog.querySelector('input[name=tmExpMode][value=fit]').checked=true;
  updateReportChoices();reportDialog.showModal();
}
reportDialog.addEventListener('click',e=>{
  if(e.target===reportDialog){closeReportDialog();return;}
  const b=e.target.closest('button');if(!b)return;
  if(b===exp('Close')||b===exp('Cancel')){closeReportDialog();return;}
  if(!expState||expState.busy)return;
  if(b===exp('StudentAll')){
    for(const s of exportStudentCandidates())expState.excludedStudents.delete(s.key);
  }else if(b===exp('StudentNone')){
    for(const s of exportStudentCandidates())expState.excludedStudents.add(s.key);
  }else if(b.dataset.studentAction){
    const candidates=exportStudentCandidates().filter(s=>s.sk===b.dataset.studentSection);
    for(const s of candidates){if(b.dataset.studentAction==='all')expState.excludedStudents.delete(s.key);
      else expState.excludedStudents.add(s.key);}
  }else if(b===exp('TaskAll'))expState.taskKeys=new Set(expState.allTasks.map(x=>x.key));
  else if(b===exp('TaskNone'))expState.taskKeys.clear();
  else if(b===exp('SectionAll'))expState.sections=new Set(expState.allSections.map(([k])=>k));
  else if(b===exp('SectionNone'))expState.sections.clear();
  else if(b===exp('Download')){downloadReport();return;}
  else return;
  updateReportChoices();
});
reportDialog.addEventListener('change',e=>{
  if(!expState||expState.busy)return;
  if(e.target.matches('[data-task]')){
    const k=e.target.dataset.task;e.target.checked?expState.taskKeys.add(k):expState.taskKeys.delete(k);
  }else if(e.target.matches('[data-section]')){
    const k=e.target.dataset.section;e.target.checked?expState.sections.add(k):expState.sections.delete(k);
  }else if(e.target.matches('[data-student]')){
    const k=e.target.dataset.student;e.target.checked?expState.excludedStudents.delete(k):expState.excludedStudents.add(k);
  }
  updateReportChoices();
});
exp('Search').addEventListener('input',updateReportChoices);
exp('StudentSearch').addEventListener('input',updateReportStudents);
reportDialog.addEventListener('cancel',e=>{if(expState?.busy)e.preventDefault();else expState=null;});

async function reportScoreDocs(selectedTasks,sections,context){
  const needed=new Map(),loaded=new Map();
  for(const t of selectedTasks){
    for(const {parent,group,sk} of t.entries.values()){
      if(group&&sections.has(sk))needed.set(parent.key+'\n'+group,{parentKey:parent.key,group});
    }
  }
  const query=[...needed.values()];
  const modules=firebaseSync.modules;
  if(typeof modules.getDocsFromServer!=='function'&&typeof modules.getDocs!=='function')throw Error('Firestore server reader is unavailable.');
  let current=0;
  async function worker(){
    while(current<query.length){
      const index=current++,item=query[index];
      if(!allowed()||active!==context)throw Error('Task Monitor session changed. Reopen the report.');
      const slot=context.slots.get('scores/'+item.parentKey);
      // Reuse only server-confirmed live snapshots; never rely on offline cache.
      let values;
      if(slot?.ready && !slot.error){values=slot.value;}
      else{
        const ref=modules.collection(firebaseSync.db,firebaseSync.collectionName,firebaseSync.documentId,'subjectCompliance',item.parentKey,'taskScores');
        const snapshot=await (modules.getDocsFromServer?modules.getDocsFromServer(ref):modules.getDocs(ref));
        if(snapshot.metadata?.fromCache||snapshot.metadata?.hasPendingWrites)throw Error('Some scores are only cached. Reconnect and try again.');
        values=snapshot.docs.map(d=>({...d.data(),key:d.id}));
      }
      if(!loaded.has(item.parentKey))loaded.set(item.parentKey,new Map());
      values.forEach(v=>loaded.get(item.parentKey).set(v.key,v));
      exp('Progress').textContent=`Reading published scores ${Math.min(current,query.length)} / ${query.length}...`;
    }
  }
  await Promise.all(Array.from({length:Math.min(5,query.length)},worker));
  if(active!==context||!allowed()||context.slots.get('records')?.value!==expState?.records)throw Error('Records changed during export. Reopen and retry for the latest version.');
  return loaded;
}
function examReportKind(task) {
  // Class Record quarterly exams: O1/MT is Midterm; ET is Big PETA/End-Term.
  // This only changes PDF grouping, never the published marks or scores.
  const title=text(task.title).trim(),id=text(task.id||task.key).trim();
  const value=[title,id,text(task.type||task.category)].join(' ');
  if(/^(?:O1|Q1|MT)(?=\b|[\s:._-])/i.test(title)||/\bmid[ -]?term\b|\bmidterm\b/i.test(value))return 1;
  if(/^(?:O2|Q2|ET)(?=\b|[\s:._-])/i.test(title)||/\b(?:end[ -]?of[ -]?term|end[ -]?term|big[ -]?peta)\b/i.test(value))return 2;
  if(/^(?:O1|MT)$/i.test(id))return 1;
  if(/^(?:O2|ET)$/i.test(id))return 2;
  return 0;
}
function taskCategoryGroup(task) {
  if(examReportKind(task))return 'quarterly';
  const category=text(task.type || task.category).toLowerCase().replace(/[._-]/g,' ');
  const title=text(task.title).toLowerCase();
  if(/\b(?:quarterly|periodical)\s*exam\b/.test(category))return 'quarterly';
  if(/\b(performance|pt|peta)\b/.test(category)||/^(pt|peta|performance task)\b/.test(title))return 'performance';
  return 'written';
}
function reportTaskOrdinal(task) {
  const category=taskCategoryGroup(task);
  const pattern=category==='written'?/^(?:Written\s+(?:Task|Work)|WW|W)\s*(?:#|No\.?\s*)?(\d+)\b/i:
    category==='performance'?/^(?:Performance\s+(?:Task|Work)|PETA|PT|P)\s*(?:#|No\.?\s*)?(\d+)\b/i:null;
  const found=pattern&&pattern.exec(text(task.title).trim());
  return found?Number(found[1]):null;
}
function orderReportTasks(items) {
  const rank=t=>{
    const exam=examReportKind(t);
    return exam===1?2:exam===2?3:taskCategoryGroup(t)==='written'?0:taskCategoryGroup(t)==='performance'?1:4;
  };
  return items.slice().sort((a,b)=>{
    const base=rank(a)-rank(b)||compare(a.term,b.term)||compare(a.subject,b.subject);
    if(base)return base;
    const left=reportTaskOrdinal(a),right=reportTaskOrdinal(b);
    if(left!==null&&right!==null&&left!==right)return left-right;
    if(left!==null&&right===null)return -1;
    if(left===null&&right!==null)return 1;
    return compare(a.id,b.id);
  });
}
// The published Class Record intentionally omits student gender. Use the
// teacher's existing studentRoster; never infer boys/girls from a name.
const normalizeReportGender = value => {
  const v=text(value).toLowerCase().replace(/[^a-z]/g,'');
  return ['male','m','boy','boys'].includes(v)?'boys':
    ['female','f','girl','girls'].includes(v)?'girls':'';
};
async function reportStudentGenders(context,requiredIds){
  const modules=firebaseSync.modules;
  const reader=modules.getDocsFromServer || modules.getDocs;
  if(typeof reader!=='function')throw Error('Firestore student roster reader is unavailable.');
  const genders=new Map();
  const ref=modules.collection(firebaseSync.db,firebaseSync.collectionName,firebaseSync.documentId,'studentRoster');
  const snapshot=await reader(ref);
  if(snapshot.metadata?.fromCache || snapshot.metadata?.hasPendingWrites)
    throw Error('Student roster is not yet server-confirmed. Reconnect before exporting.');
  if(active!==context || !allowed())throw Error('Task Monitor session changed during roster lookup. Please retry.');
  for(const doc of snapshot.docs){
    const data=doc.data()||{};
    const id=sid(data.studentIdNormalized || data.studentId || doc.id);
    const gender=normalizeReportGender(data.gender || data.sex);
    if(id && gender)genders.set(id,gender);
  }
  // Older registered students can have their gender only in the existing
  // student profile, not in the roster mirror. Read it only when needed.
  if([...requiredIds].some(id=>!genders.has(id))){
    try{
      const profiles=await reader(modules.collection(firebaseSync.db,firebaseSync.collectionName,firebaseSync.documentId,'students'));
      if(!profiles.metadata?.fromCache && !profiles.metadata?.hasPendingWrites){
        for(const doc of profiles.docs){
          const data=doc.data()||{};
          const id=sid(data.studentIdNormalized || data.studentId || data.id);
          const gender=normalizeReportGender(data.gender || data.sex);
          if(id && gender && !genders.has(id))genders.set(id,gender);
        }
      }
    }catch(error){console.info('Optional student profile gender fallback not available.',error);}
  }
  if(active!==context || !allowed())throw Error('Task Monitor session changed during roster lookup. Please retry.');
  return genders;
}
function buildReportData(selectedTasks,sectionKeys,students,scores,mode,filterStatus,studentGenders=new Map(),excludedStudents=new Set()){
  selectedTasks=orderReportTasks(selectedTasks);
  const scored=scoreTasks(selectedTasks.map(t=>({...t,entries:new Map(t.entries),sections:new Set(t.sections),stale:false})),students,null,scores);
  const sectionLabel=new Map(expState.allSections);
  const sections=[];
  for(const sectionKeyValue of sectionKeys){
    const tlist=scored.filter(t=>t.sections.has(sectionKeyValue));
    // G8Code already publishes a categorical gradeTrend (up/down/same/unavailable).
    // Only show it when the selected tasks cover one actual Term 2 or Term 3.
    // A mixed-term report has no single valid comparison, so leave STATUS blank.
    const selectedTerms=new Set(tlist.map(t=>termKey(t.term)).filter(Boolean));
    const trendTerm=selectedTerms.size===1?[...selectedTerms][0]:'';
    const includedScopes=new Set(tlist.map(t=>t.scope));
    const verifiedTrends=new Map();
    if(trendTerm==='term2'||trendTerm==='term3'){
      for(const student of students){
        if(student.sk!==sectionKeyValue||student.term!==trendTerm||!includedScopes.has(student.scope))continue;
        const trend=text(student.parent?.gradeTrend).toLowerCase();
        const safe=['up','down','same'].includes(trend)?trend:'unavailable';
        if(verifiedTrends.has(student.id) && verifiedTrends.get(student.id)!==safe)
          verifiedTrends.set(student.id,'unavailable');
        else if(!verifiedTrends.has(student.id))verifiedTrends.set(student.id,safe);
      }
    }
    const roster=new Map();
    for(const t of tlist){
      for(const r of t.rows){
        if(sectionKey(r.section)!==sectionKeyValue || excludedStudents.has(exportStudentKey(sectionKeyValue,r.id)))continue;
        if(!roster.has(r.id))roster.set(r.id,{name:r.name,id:r.id,section:r.section,gender:studentGenders.get(sid(r.id))||'',gradeTrend:verifiedTrends.get(r.id)||'unavailable',cells:Array(tlist.length).fill(null)});
        // The task may be published for this section but not assigned to this
        // particular student. Keep that cell N/A instead of falsely missing.
        const assignment=t.entries.get(r.id);
        if(assignment && assignment.sk===sectionKeyValue)
          roster.get(r.id).cells[tlist.indexOf(t)]={state:r.state,score:r.score,max:r.max,percent:r.percent,verdict:r.verdict};
      }
    }
    // A section that has been fully excluded should not produce a blank PDF page.
    if(!roster.size)continue;
    sections.push({sectionKey:sectionKeyValue,name:sectionLabel.get(sectionKeyValue)||'Unassigned',
      tasks:tlist.map(t=>({key:t.key,sourceId:t.id,title:t.title,termLabel:termLabel(t.term),subject:t.subject,
        type:t.type,categoryGroup:taskCategoryGroup(t),examKind:examReportKind(t)})),rows:[...roster.values()]});
  }
  return {mode,filter:filterStatus,sections,
    selectedSections:sectionKeys.map(key=>({key,name:sectionLabel.get(key)||'Unassigned'})),
    selectedTasks:selectedTasks.map(t=>({key:t.key,sourceId:t.id,title:t.title,termLabel:termLabel(t.term),
      subject:t.subject,type:t.type,categoryGroup:taskCategoryGroup(t),examKind:examReportKind(t)}))};
}
async function downloadReport(){
  const state=expState;if(!state||state.busy)return;
  if(!navigator.onLine){exp('Progress').textContent='Connect to the internet before exporting verified records.';return;}
  if(!window.G8CodeTaskMonitorPDF){exp('Progress').textContent='PDF renderer could not load. Refresh the Admin page.';return;}
  state.busy=true;updateReportChoices();exp('Cancel').disabled=true;
  const context=active;
  const chosen=state.allTasks.filter(t=>state.taskKeys.has(t.key));
  const sections=state.allSections.map(([k])=>k).filter(k=>state.sections.has(k));
  try{
    const scores=await reportScoreDocs(chosen,new Set(sections),context);
    exp('Progress').textContent='Checking student roster classifications...';
    // An unavailable roster must never block an otherwise valid Class Record
    // export. Unclassified students are ordered last, without guessing.
    let studentGenders=new Map();
    const requiredIds=new Set();
    const sectionSet=new Set(sections);
    for(const task of chosen)for(const [studentId,entry] of task.entries)
      if(sectionSet.has(entry.sk)&&!state.excludedStudents.has(exportStudentKey(entry.sk,studentId)))requiredIds.add(sid(studentId));
    try{studentGenders=await reportStudentGenders(context,requiredIds);}
    catch(error){console.warn('Student gender grouping unavailable; unclassified students will be listed last.',error);}
    if(active!==context||!allowed()||context.slots.get('records')?.value!==state.records)
      throw Error('Records changed during export. Reopen and retry for the latest version.');
    const mode=reportDialog.querySelector('input[name=tmExpMode]:checked').value;
    const report=buildReportData(chosen,sections,state.students,scores,mode,exp('Status').value,studentGenders,state.excludedStudents);
    report.rowBorders=exp('RowBorders').checked;
    report.includeSummary=exp('Summary').checked;
    // Filter status is evaluated against the verified scoring data by the PDF
    // renderer; never count excluded pupils, even in section totals.
    const eligibleCell=c=>c && c.state;
    const eligible=r=>exp('Status').value==='missing'?r.cells.some(c=>eligibleCell(c)&&c.state==='missing'):
      exp('Status').value==='submitted'?r.cells.some(c=>eligibleCell(c)&&c.state!=='missing'):true;
    const finalCount=report.sections.reduce((n,sec)=>n+sec.rows.filter(eligible).length,0);
    if(!finalCount)throw Error('No included students match this status. Select students or change the filter.');
    exp('Progress').textContent='Preparing printable A4 pages...';
    await window.G8CodeTaskMonitorPDF.download(report,(n,total)=>{exp('Progress').textContent=`Rendering A4 page ${n} / ${total}...`;});
    const unclassified=[...requiredIds].filter(id=>!studentGenders.has(id)).length;
    exp('Progress').textContent=unclassified
      ?`PDF downloaded. ${unclassified} student${unclassified===1?'':'s'} without verified gender listed after Boys and Girls.`
      :'PDF downloaded. Check your Downloads folder.';
  }catch(e){console.error('Task Monitor PDF export',e);exp('Progress').textContent=e?.message||'Cannot export the report. Please retry.';}
  finally{if(expState===state){state.busy=false;exp('Cancel').disabled=false;updateReportChoices();}}
}

function fill(el,choices,defaultLabel){
  const previous=el.value;
  const html=(defaultLabel?opt('',defaultLabel):'')+choices.map(([k,v])=>opt(k,v)).join('');
  if(el._last===html)return;
  el.innerHTML=html; el._last=html;
  if(choices.some(([k])=>k===previous))el.value=previous;
}
function notice(message='',error=false){
  $('Notice').textContent=message;
  $('Notice').hidden=!message;
  $('Notice').classList.toggle('tm-error',error);
  $('Content').hidden=!!message;
  if(message){selected=null;tasks=[];$('Export').disabled=true;$('Rows').replaceChildren();$('Totals').replaceChildren();}
}
function live(message,ok=false){
  $('Live').textContent=message;
  $('Live').classList.toggle('tm-ok',ok);
}
function showRows(){
  if(!selected)return;
  const mode=$('Filter').value;
  panel.querySelectorAll('[data-metric]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.metric===mode)));
  const rows=filter(selected.rows,mode,$('Search').value,$('Sort').value);
  const pages=Math.max(1,Math.ceil(rows.length/pageSize));
  page=Math.min(pages-1,Math.max(0,page));
  const from=page*pageSize,chunk=rows.slice(from,from+pageSize);
  $('Rows').innerHTML=chunk.map(r=>`<tr>
    <td><strong>${esc(r.name)}</strong><small>${esc(r.id)}</small></td>
    <td>${esc(r.section||'Unassigned')}</td>
    <td><span class="tm-pill" data-tone="${r.state}">${statusText[r.state]}</span></td>
    <td data-caption="Score"><b>${fmt(r.score)}</b> / ${fmt(r.max)}</td>
    <td data-caption="Percentage">${pct(r.percent)}</td>
    <td data-caption="Result"><b data-tone="${r.verdict}">${r.verdict?labels[r.verdict]:r.score!==null?'No max':'—'}</b></td>
  </tr>`).join('') || '<tr><td colspan="6" class="tm-empty">No matching students. Try another search or filter.</td></tr>';
  $('Count').textContent=(chunk.length?`${from+1}–${from+chunk.length} of `:'')+rows.length+' students'+(rows.length===selected.rows.length?'':' · '+selected.rows.length+' total');
  $('Page').textContent=(page+1)+' / '+pages;
  $('Back').disabled=page===0;$('More').disabled=page+1>=pages;
}
function showTask(){
  const i=$('Task').selectedIndex;
  selected=tasks[i];
  $('PrevTask').disabled=i<=0; $('NextTask').disabled=i<0||i>=tasks.length-1;
  if(!selected){notice('No published tasks for this selection. Check the term and section or publish the Class Record in Compliance & Grades.');return;}
  notice();
  const t=selected,c=t.stats,percent=c.all?c.complete*100/c.all:0;
  $('Title').textContent=t.title;
  $('Meta').textContent=[t.subject,termLabel(t.term),t.type,t.id.length<18?t.id:''].filter(Boolean).join('  ·  ');
  $('Ratio').textContent=Number(percent.toFixed(1))+'%';
  $('Total').textContent=`${c.complete} of ${c.all} completed`;
  $('Bar').style.width=percent+'%';
  panel.querySelectorAll('[data-metric]').forEach(b=>b.querySelector('b').textContent=c[b.dataset.metric]);
  $('Note').textContent='Passing mark 75%. Zero counts as scored. Awaiting score includes submitted work only.'+
    (c.noMax?` ${c.noMax} scored without total points, excluded from pass/fail.`:'')+
    (t.stale?' Some score versions differ from the published status. Mismatched scores are excluded.':'');
  $('Totals').innerHTML=tasks.map((item,j)=>`<tr ${j===i?'class="tm-selected"':''}><td><button type="button" data-index="${j}">${esc(item.title)}</button><small>${esc(termLabel(item.term))} · ${esc(item.type)}</small></td><td>${item.stats.all}</td>${metrics.map(k=>'<td>'+item.stats[k]+'</td>').join('')}</tr>`).join('');
  $('Compare').querySelector('summary span').textContent=tasks.length;
  showRows();
}
function choose(i){
  if(i<0||i>=tasks.length)return;
  $('Task').selectedIndex=i;page=0;showTask();
}
function resetFilters(){page=0;$('Filter').value='all';$('Search').value='';$('Sort').value='az';}
panel.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b||b.disabled)return;
  const d=b.dataset;
  if(d.metric){$('Filter').value=$('Filter').value===d.metric?'all':d.metric;page=0;showRows();}
  else if(d.index!=null){choose(+d.index);$('Compare').open=false;panel.scrollIntoView({block:'start'});}
  else if(b===$('Refresh')){stop();start();}
  else if(b===$('Export'))openReportDialog();
  else if(b===$('Clear')){resetFilters();showRows();}
  else if(b===$('Back')||b===$('More')){page+=b===$('Back')?-1:1;showRows();panel.querySelector('.tm-register').scrollIntoView({block:'start'});}
  else if(b===$('PrevTask')||b===$('NextTask'))choose($('Task').selectedIndex+(b===$('PrevTask')?-1:1));
});
$('Task').onchange=()=>choose($('Task').selectedIndex);
$('Term').onchange=$('Section').onchange=()=>{page=0;refreshView();};
$('Sort').onchange=$('Filter').onchange=$('Search').oninput=()=>{page=0;showRows();};
$('Search').onkeydown=e=>{if(e.key==='Enter')e.preventDefault();};

// Subscribe only while the authenticated teacher has this page open. Keep
// score queries for the chosen term and section only and drop obsolete snapshots.
const shell=()=>document.querySelector('#adminOverlay .adm-shell');
function allowed(){
  return shell()?.dataset.page==='task-monitor' && shell()?.dataset.locked==='false' &&
    !document.getElementById('adminForm').classList.contains('hidden') &&
    !document.getElementById('adminOverlay').classList.contains('hidden') &&
    typeof isAdminPanelUnlocked==='function' && isAdminPanelUnlocked();
}
function release(slot){try{slot.off?.();}catch(_){}}
function stop(){
  const a=active; active=null;
  if(a){clearTimeout(a.timer);a.slots.forEach(release);a.slots.clear();}
  if(reportDialog.open){reportDialog.close();expState=null;}
  $('Export').disabled=true;
  tasks=[];selected=null;page=0;
  fill($('Task'),[]);fill($('Term'),[],'All terms');fill($('Section'),[],'All sections');
  resetFilters();notice('Loading records…');live('');
  $('Bar').style.width='0';$('Compare').querySelector('summary span').textContent='';
  for(const id of ['Title','Meta','Ratio','Total','Count','Page','Note'])$(id).textContent='';
  panel.querySelectorAll('[data-metric] b').forEach(b=>b.textContent='—');
}
function schedule(a){
  if(a!==active || a.timer)return;
  a.timer=setTimeout(()=>{a.timer=null;refreshView();},80);
}
function watch(a,key,ref){
  if(a.slots.has(key))return;
  const slot={ready:false}; a.slots.set(key,slot);
  const valid=()=>active===a && a.slots.get(key)===slot;
  const fail=e=>{
    if(!valid())return;
    slot.error=e.code||'read failed';slot.ready=false;schedule(a);
  };
  try{
    slot.off=firebaseSync.modules.onSnapshot(ref,{includeMetadataChanges:true},snap=>{
      if(!valid())return;
      if(!allowed()){stop();return;}
      if(snap.metadata?.fromCache || snap.metadata?.hasPendingWrites){
        slot.ready=false;schedule(a);return;
      }
      slot.value=snap.docs.map(d=>({...d.data(),key:d.id}));
      slot.ready=true;slot.error=null;schedule(a);
    },fail);
  }catch(e){fail(e);}
}
function waiting(slots){
  const bad=slots.find(s=>s.error);
  if(bad){
    live('Sync paused');
    notice(bad.error==='permission-denied'?'Access denied. Check teacher sign-in and the deployed Firestore rules, including taskScores. Then refresh.':'Could not load complete records. Check your connection and refresh. ('+bad.error+')',true);
    return true;
  }
  const loaded=slots.filter(s=>s.ready).length;
  if(loaded===slots.length && navigator.onLine!==false)return false;
  const offline=navigator.onLine===false;
  live(offline?'Offline':'Syncing…');
  notice(offline?'Reconnect to load current records.':`Checking records with Firestore… ${loaded} / ${slots.length}`);
  return true;
}
function refreshView(){
  const a=active;
  if(!a||!allowed()){if(a)stop();return;}
  try{
    $('Hint').textContent='Publish changes in Compliance & Grades to update the Class Record.';
    const get=k=>a.slots.get(k)?.value||[];
    if(waiting([a.slots.get('records')]))return;
    const {students,all}=catalogue(get('records'));
    const sections=new Map();
    for(const s of students)sections.set(s.sk,s.section||'Unassigned');
    fill($('Section'),[...sections].sort((a,b)=>compare(a[1],b[1])),'All sections');
    const terms=[...new Set(all.map(t=>t.term).filter(Boolean))].sort(compare);
    fill($('Term'),terms.map(t=>[t,termLabel(t)]),'All terms');
    const section=$('Section').value,term=$('Term').value;
    const scoped=all.filter(t=>(!term||t.term===term)&&(!section||!t.sections.size||t.sections.has(section)));
    fill($('Task'),scoped.map(t=>[t.key,[t.title,t.type,t.subject,termLabel(t.term)].filter(Boolean).join(' · ')]));
    const needed=new Map();
    for(const task of scoped)for(const {parent,group,sk} of task.entries.values()){
      if(group && (!section || sk===section))
        needed.set('scores/'+parent.key,['subjectCompliance',parent.key,'taskScores']);
    }
    for(const [key,slot] of a.slots){
      if(key!=='records'&&!needed.has(key)){a.slots.delete(key);release(slot);}
    }
    for(const [key,parts] of needed){
      if(!a.slots.has(key))watch(a,key,firebaseSync.modules.collection(firebaseSync.db,firebaseSync.collectionName,firebaseSync.documentId,...parts));
    }
    if(waiting([...a.slots.values()])){selected=null;tasks=[];$('Export').disabled=true;return;}
    const scores=new Map();
    for(const [key,parts] of needed)
      scores.set(parts[1],new Map(get(key).map(doc=>[doc.key,doc])));
    tasks=scoreTasks(scoped,students,section,scores);
    $('Export').disabled=!tasks.length;
    live('Live · '+new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}),true);
    showTask();
  }catch(e){
    live('Sync paused');notice('Cannot display a complete set of records. Refresh to retry.',true);
    console.error('Task monitor',e);
  }
}
function start(){
  if(active||!allowed())return;
  const a=active={slots:new Map()};
  live('Syncing…');notice('Loading class records…');
  try{
    watch(a,'records',getComplianceCollectionRef());
    schedule(a);
  }catch(e){stop();notice('Firestore is unavailable. Refresh after signing in as a teacher.',true);}
}
function sync(){
  if(!allowed()){if(active)stop();return;}
  start();
}
function mount(){
  const host=shell();
  if(!host)return;
  const observer=new MutationObserver(sync);
  observer.observe(host,{attributes:true,attributeFilter:['data-page','data-locked']});
  for(const id of ['adminOverlay','adminForm'])observer.observe(document.getElementById(id),{attributes:true,attributeFilter:['class']});
  window.addEventListener('pagehide',stop);
  window.addEventListener('pageshow',sync);
  window.addEventListener('offline',refreshView);
  window.addEventListener('online',refreshView);
  sync();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
