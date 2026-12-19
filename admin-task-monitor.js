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
    <div class="tm-sync"><span id="tmLive" role="status"></span><button id="tmRefresh" type="button" aria-label="Refresh records" title="Refresh records">↻</button></div>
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
  if(message){selected=null;tasks=[];$('Rows').replaceChildren();$('Totals').replaceChildren();}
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
    if(waiting([...a.slots.values()])){selected=null;tasks=[];return;}
    const scores=new Map();
    for(const [key,parts] of needed)
      scores.set(parts[1],new Map(get(key).map(doc=>[doc.key,doc])));
    tasks=scoreTasks(scoped,students,section,scores);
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
