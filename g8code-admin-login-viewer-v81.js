/* G8CODE V82 — no-scroll teacher-only after-login modal viewer.
   Reuses published Compliance snapshot, student roster, reminder settings,
   missing-task accordion renderer and grade trend renderer from script.js.
   Never impersonates a student or edits student records. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const overlay = $('g8v81Overlay');
  const opener = $('g8v81Open');
  if (!overlay || !opener) return;
  const section = $('g8v81Section'), sorter = $('g8v81Sort'), filter = $('g8v81Filter'), search = $('g8v81Search');
  const result = $('g8v81Results'), published = $('g8v81Published'), preview = $('g8v81StudentPreview');
  const prev = $('g8v81Prev'), next = $('g8v81Next'), count = $('g8v81Count'), shortName = $('g8v81ShortName');
  const safe = value => escapeHTML(String(value ?? ''));
  let all = [], visible = [], cursor = 0, activeKey = '', sequence = 0;
  let appearanceOverride = null, groups = [], selectedGroup = -1, page = 0, pageStarts = [], contentState = null;
  let fitFrame = 0, openGeneration = 0;
  const appearanceButton = $('g8v81Appearance');
  function setAppearance(s = settings()) {
    const appearance = appearanceOverride || resolveStudentLoginAppearance(s.applyThemeToEntireApp ? s.appAppearance : s.modalAppearance) || 'light';
    overlay.dataset.appearance = appearance;
    preview.dataset.appearance = appearance;
    if (appearanceButton) {
      appearanceButton.textContent = appearance === 'dark' ? '☀' : '☾';
      appearanceButton.setAttribute('aria-label', 'Preview in ' + (appearance === 'dark' ? 'light' : 'dark') + ' mode');
      appearanceButton.title = appearanceButton.getAttribute('aria-label');
    }
  }
  appearanceButton?.addEventListener('click', () => {
    appearanceOverride = overlay.dataset.appearance === 'dark' ? 'light' : 'dark';
    setAppearance();
  });
  const isReady = () => typeof isTeacherAuthenticated === 'function' && isTeacherAuthenticated();
  const key = r => `${r.studentIdNormalized || r.studentId || ''}::${r.term || ''}`;
  const missing = r => r.published && r.term === currentAcademicTerm() ? Math.max(0, Number(r.summary?.missing || 0)) : 0;
  const fraction = r => r.published && r.term === currentAcademicTerm() && Number(r.summary?.total || 0) > 0
    ? Math.min(100, Math.max(0, Math.round(100 * Number(r.summary.complete || 0) / Number(r.summary.total)))) : null;
  function records() {
    const byId = new Map();
    // The roster is important: students without published Compliance remain visible as Waiting.
    (adminStudentsCache || []).forEach(row => {
      const id = normalizeStudentId(row.studentId || row.studentIdNormalized || '');
      if (!id) return;
      byId.set(id, { studentId: row.studentId || id, studentIdNormalized: id, studentName: row.name || 'Student', section: row.section || '', subject: 'ICT', term: currentAcademicTerm(), tasks: [], summary: {complete:0,missing:0,total:0}, standingColor: 'unavailable', gradeTrend: 'unavailable', published: false });
    });
    (adminComplianceViewerRecords || []).forEach(row => {
      const normalized = sanitizeComplianceStudentRecord(row);
      if (!normalized.studentIdNormalized) return;
      // Existing published record is preferred; a stale term is not passed off as current.
      byId.set(normalized.studentIdNormalized, {...normalized, published: true});
    });
    return Array.from(byId.values());
  }
  const sameSection = (a,b) => complianceViewerSectionKey(a) === complianceViewerSectionKey(b);
  function choices() {
    const existing = section.value;
    const names = getAdminComplianceViewerSectionChoices(loadComplianceSettings(), all);
    all.forEach(row => { if(row.section && !names.some(name => sameSection(name,row.section))) names.push(row.section); });
    names.sort((a,b) => a.localeCompare(b));
    section.innerHTML = '<option value="all">All Sections</option>' + names.map(name => `<option value="${escapeAttribute(name)}">${safe(name)}</option>`).join('');
    section.value = existing === 'all' || !existing ? 'all' : names.find(name => sameSection(name,existing)) || 'all';
  }
  function filtered() {
    const q = search.value.trim().toLowerCase();
    const rows = all.filter(r => (section.value === 'all' || sameSection(section.value,r.section))
      && (!q || `${r.studentName} ${r.studentId} ${r.section}`.toLowerCase().includes(q))
      && (filter.value === 'all' || (filter.value === 'missing' && r.published && r.term === currentAcademicTerm() && missing(r) > 0)
        || (filter.value === 'clear' && r.published && r.term === currentAcademicTerm() && missing(r) === 0)
        || (filter.value === 'unpublished' && (!r.published || r.term !== currentAcademicTerm()))));
    const col = {white:6,green:5,yellow:4,gray:3,orange:2,red:1,unavailable:0};
    rows.sort((a,b) => {
      if (sorter.value === 'missing') return missing(b)-missing(a) || String(a.studentName).localeCompare(String(b.studentName));
      if (sorter.value === 'progress') return (fraction(a) ?? 101)-(fraction(b) ?? 101) || String(a.studentName).localeCompare(String(b.studentName));
      if (sorter.value === 'standing') return (col[safeComplianceStanding(b.standingColor)] || 0)-(col[safeComplianceStanding(a.standingColor)] || 0) || String(a.studentName).localeCompare(String(b.studentName));
      return String(a.studentName).localeCompare(String(b.studentName));
    });
    return rows;
  }
  function updateFilters(preferredKey = activeKey) {
    visible = filtered();
    let chosen = visible.findIndex(r => key(r) === preferredKey);
    if (chosen < 0) chosen = 0;
    cursor = Math.max(0, Math.min(chosen, Math.max(visible.length-1,0)));
    draw();
  }
  function settings() { return normalizeLoginReminderSettings(loginReminderSettings); }
  function draw() {
    const token = ++sequence;
    const r = visible[cursor];
    result.textContent = `${visible.length} student${visible.length === 1 ? '' : 's'}`;
    count.textContent = r ? `${cursor+1} / ${visible.length}` : '0 / 0';
    shortName.textContent = r ? r.studentName || 'Student' : 'No student selected';
    prev.disabled = !r || cursor === 0;
    next.disabled = !r || cursor >= visible.length-1;
    if (!isReady()) { preview.innerHTML = '<div class="g8v81-empty">Teacher sign-in is required to view student records.</div>'; return; }
    if (!r) {delete overlay.dataset.state; preview.innerHTML = '<div class="g8v81-empty">No matching students. Change the section, search, or filter. Refresh if no records are loaded.</div>'; return;}
    activeKey = key(r);
    const s = settings();
    const hasCurrent = Boolean(r.published && r.term === currentAcademicTerm());
    const status = !hasCurrent ? 'unavailable' : missing(r) > 0 ? 'missing' : 'complete';
    const isMissing = status === 'missing';
    const numMissing = hasCurrent ? missing(r) : 0;
    const tasks = hasCurrent ? (r.tasks || []) : [];
    const percent = hasCurrent && tasks.length ? Math.round(100 * tasks.filter(t=>normalizeComplianceStatus(t.status)==='complete').length/tasks.length) : null;
    const standing = hasCurrent ? safeComplianceStanding(r.standingColor) : 'unavailable';
    const bandText = standing === 'unavailable' ? 'NOT YET AVAILABLE' : standing.toUpperCase();
    const termLabel = complianceTermFriendlyLabel(hasCurrent ? r.term : currentAcademicTerm());
    const title = status === 'missing' ? s.warningTitle : status === 'complete' ? s.positiveTitle : 'Status Update Not Available Yet';
    const eyebrow = status === 'missing' ? s.warningEyebrow : status === 'complete' ? s.positiveEyebrow : 'Subject Status';
    const symbol = status === 'missing' ? '⚠️' : status === 'complete' ? '✅' : '🕒';
    const theme = String(s.theme || 'classic');
    const missingTasks = tasks.filter(t => normalizeComplianceStatus(t.status) !== 'complete');
    const trendHtml = status !== 'unavailable' && standing !== 'unavailable' ? buildGradeTrendMarkup(r.gradeTrend,r.term) : '';
    // Reuse the student's category grouping, ordering, and exact published task names.
    // Never insert its IDs or handlers into the teacher preview.
    const groupTemplate = document.createElement('template');
    groupTemplate.innerHTML = isMissing ? renderLoginReminderMissingGroups(missingTasks,s) : '';
    groups = Array.from(groupTemplate.content.querySelectorAll('details')).map((detail,index) => ({
      index, title: detail.querySelector('summary strong')?.textContent || 'Requirements',
      items: Array.from(detail.querySelectorAll('ol li')).map(li => li.querySelector('span')?.textContent || li.textContent)
    }));
    selectedGroup = -1; page = 0; pageStarts = [];
    contentState = { status, heading: groupTemplate.content.querySelector('h3')?.textContent || s.missingListTitle || 'Requirements to Complete',
      messages: status === 'complete' ? [s.positiveMessage,s.positiveNotice].filter(Boolean)
        : status === 'unavailable' ? [`Your ${termLabel || 'current term'} subject status is not available yet. You may continue using the website normally and check Subject Status again after your teacher publishes an update.`, 'No published compliance record was found for this login yet.']
        : groups.length ? [] : ['Your published status reports missing requirements. Open Subject Status to view the latest details.'] };
    preview.dataset.state = status; overlay.dataset.state = status; preview.dataset.designTheme = theme;
    setAppearance(s);
    preview.innerHTML = `
      <article class="g8v81-student-card" data-state="${status}">
        <div class="g8v81-student-head"><div class="g8v81-symbol" aria-hidden="true">${symbol}</div><div class="g8v81-intro">
          <span class="g8v81-eyebrow">${safe(eyebrow)}</span><h3>Hi, ${safe(r.studentName || 'Student')}.</h3>
          <p>${safe(title)}</p>
        </div></div>
        <div class="g8v81-pills"><span>${safe(r.subject || 'ICT')}</span><span>${safe(termLabel || 'Current Term')}</span><span class="${isMissing?'warn':status==='complete'?'ok':'waiting'}">${status === 'missing' ? `${numMissing} missing` : status==='complete'?'No lacking':'Waiting for teacher update'}</span></div>
        <div class="g8v81-cards ${percent === null ? 'g8v82-no-progress' : ''}">
          ${percent === null ? '' : `<div class="g8v81-progress-card"><div class="g8v81-card-title"><span aria-hidden="true">📋</span><span>Requirements Progress</span></div><strong>${percent}%</strong><div class="g8v81-track" role="progressbar" aria-label="Completed requirements" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><i style="width:${percent}%"></i></div></div>`}
          <div class="g8v81-twin">
            <div class="g8v81-info-card"><div class="g8v81-card-title"><span aria-hidden="true">🎓</span><span>Academic Standing</span></div><div class="g8v81-grade-line"><span class="g8v81-band" data-band="${standing}"><i></i><b id="g8v81Grade">${safe(bandText)}</b></span>${trendHtml}</div></div>
            <div class="g8v81-info-card"><div class="g8v81-card-title"><span aria-hidden="true">🏅</span><span>Recitation Points</span></div><div class="g8v81-recite"><strong id="g8v81Recitation">—</strong><small>PTS</small></div></div>
          </div>
        </div>
        <section class="g8v82-requirements" aria-label="Student published requirements">
          <div id="g8v82DetailHeading" class="g8v82-detail-heading"></div>
          <div id="g8v82PageArea" class="g8v82-page-area"></div>
          <div id="g8v82Pager" class="g8v82-pager" hidden></div>
        </section>
        ${isMissing ? '<div class="g8v81-status-tail"><button type="button" class="g8v81-read-only-status" disabled title="Available in the student login only">📋 Open Full Subject Status <span aria-hidden="true">→</span></button></div>' : ''}
      </article>`;
    scheduleFit();
    // Recitation is fetched with the SAME read-only term status source as the student popup.
    // If permissions or matching fail, keep a truthful unavailable marker.
    const api=window.MCS_RECITATION_STATUS_API;
    if (api && typeof api.getStudentTermStatus === 'function') {
      const profile={studentId:r.studentId || r.studentIdNormalized, name:r.studentName, section:r.section};
      Promise.resolve().then(()=>api.getStudentTermStatus(profile,{academicTerm:currentAcademicTerm()})).then(data=>{
        if (token!==sequence || overlay.hidden || !isReady()) return;
        const el=$('g8v81Recitation');
        if(el && data && (data.status==='ok' || data.status==='no-record')) {el.textContent=String(Math.max(0,Number(data.points)||0));scheduleFit();}
      }).catch(()=>{});
    }
    // Teacher-only numerical grades are read through the existing private grade path.
    // Show only if the global student display policy allows numbers.
    if (hasCurrent && gradeDisplaySettings.displayMode==='number') {
      Promise.resolve().then(()=>loadTeacherGradeForAdminViewer(r)).then(()=>{
        if (token!==sequence || overlay.hidden || !isReady()) return;
        const grade=adminComplianceGradeCache.get(teacherGradeCacheKey(r.studentIdNormalized,r.term));
        const valid=validTeacherTermGrade(grade?.grade);
        if(valid!==null && grade?.available) {const el=$('g8v81Grade');if(el){el.textContent=String(valid);scheduleFit();}}
      }).catch(()=>{});
    }
  }
  async function open() {
    if (!isReady()) {alert('Please sign in as a teacher to use the Student Modal Viewer.');return;}
    const generation=++openGeneration;
    appearanceOverride = null;setAppearance();
    delete overlay.dataset.state;
    overlay.hidden = false;document.body.classList.add('g8v81-modal-open');
    result.textContent='Loading students…';
    published.textContent='Read-only preview';
    all=[];visible=[];cursor=0;
    prev.disabled=true;next.disabled=true;count.textContent='0 / 0';
    preview.innerHTML='<div class="g8v81-empty">Loading student records…</div>';
    try {
      // Use the app's existing authenticated Admin loaders.
      await Promise.all([loadAdminComplianceViewer({silent:true}),loadAdminStudents().catch(()=>[])]);
      if (overlay.hidden || generation!==openGeneration || !isReady()) return;
      all = records(); choices(); updateFilters();
      published.textContent='Read-only preview';
    } catch(e) {
      if (overlay.hidden || generation!==openGeneration || !isReady()) return;
      console.warn('Student modal viewer records could not load:',e);
      all=records();choices();updateFilters();
      published.textContent='Some records unavailable';
    }
  }
  function close(){++openGeneration;overlay.hidden=true;document.body.classList.remove('g8v81-modal-open');++sequence;cancelAnimationFrame(fitFrame);fitFrame=0;opener.focus();}
  opener.addEventListener('click',open);
  $('g8v81StudentsShortcut')?.addEventListener('click',open);
  $('g8v81Close').addEventListener('click',close);
  overlay.addEventListener('pointerdown',e=>{if(e.target===overlay)close();});
  document.addEventListener('keydown',e=>{if(!overlay.hidden && e.key==='Escape')close();});
  [section,sorter,filter,search].forEach(ctrl=>{ctrl.addEventListener(ctrl===search?'input':'change',()=>updateFilters());});
  prev.addEventListener('click',()=>{if(cursor>0){cursor--;draw();}});
  next.addEventListener('click',()=>{if(cursor<visible.length-1){cursor++;draw();}});
  // No internal scroll areas: fit a page of complete rows into the real available
  // space. Additional requirements are reachable with a separate page control,
  // independently of the Previous/Next student navigation.
  function scheduleFit() {
    cancelAnimationFrame(fitFrame);
    fitFrame = requestAnimationFrame(() => {
      fitFrame = 0;
      if (!overlay.hidden && $('g8v82PageArea')) fitPages();
    });
  }
  function showGroup(index) {
    selectedGroup = index; page = 0; pageStarts = []; fitPages();
    $('g8v82DetailHeading')?.querySelector('button')?.focus({preventScroll:true});
  }
  function paginateViewerRows(rows, fits, allowSplit) {
    const pages = [];
    let batch = [];
    for (const source of rows) {
      let row = source;
      while (row) {
        if (fits([...batch,row])) {batch.push(row);break;}
        if (batch.length) {pages.push(batch);batch=[];continue;}
        if (allowSplit && row.title.length>1) {
          let lo=1,hi=row.title.length-1,n=0;
          while(lo<=hi) {
            const mid=(lo+hi)>>1;
            if(fits([{...row,title:row.title.slice(0,mid),more:true}])) {n=mid;lo=mid+1;}
            else hi=mid-1;
          }
          if(n>0) {
            const cut=row.title.lastIndexOf(' ',n-1);
            if(cut>Math.floor(n*.55))n=cut+1;
            pages.push([{...row,title:row.title.slice(0,n),more:true}]);
            row={...row,title:row.title.slice(n),pos:row.pos+n,part:row.part+1};
            continue;
          }
        }
        // Unusually tiny viewports can be shorter than one text line. Keep the
        // row available rather than dropping it or entering a pagination loop.
        pages.push([row]);break;
      }
    }
    if(batch.length)pages.push(batch);
    return pages;
  }
  function fitPages() {
    const heading = $('g8v82DetailHeading'), area = $('g8v82PageArea'), pager = $('g8v82Pager');
    if (!heading || !area || !pager || !contentState) return;
    const group = groups[selectedGroup];
    const categoryMode = !group && contentState.status === 'missing' && groups.length > 0;
    const messageMode = !group && !categoryMode;
    const rawRows = group ? group.items.map((title,i) => ({title,index:i+1})) :
      categoryMode ? groups.map(g=>({title:g.title,index:g.index,count:g.items.length})) :
      contentState.messages.map((title,i)=>({title,index:i+1}));
    const rows = rawRows.map((row,i)=>({...row,pos:i*10000,part:0}));
    const focus = document.activeElement;
    const focusAction = focus?.dataset?.action;
    const focusCategory = focus?.dataset?.category;
    const oldPage = pageStarts[page] ?? 0;
    if (group) {
      heading.innerHTML = `<button type="button" data-action="back" class="g8v82-back" aria-label="Back to all requirements">‹</button><h3>${safe(group.title)}</h3><span>${group.items.length} ${group.items.length===1?'item':'items'}</span>`;
    } else {
      heading.innerHTML = categoryMode ? `<h3>${safe(contentState.heading)}</h3>`
        : contentState.status==='missing' ? `<h3>${safe(contentState.heading)}</h3>` : '';
    }
    heading.hidden = !heading.children.length;
    const card = area.closest('.g8v81-student-card');
    // In a very short viewport, reserve the full remaining student panel for
    // an explicitly opened category. Back restores the complete snapshot.
    card.removeAttribute('data-detail-focus');
    if (group && area.clientHeight < 82) card.dataset.detailFocus='true';
    const list = document.createElement('div');
    list.className = `g8v82-page-list ${categoryMode?'g8v82-category-list':messageMode?'g8v82-message-list':'g8v82-task-list'}`;
    area.replaceChildren(list);
    function rowNode(row) {
      if (categoryMode) {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'g8v82-category';
        button.dataset.category = row.index;
        button.innerHTML = `<strong>${safe(row.title)}</strong><span>${row.count} ${row.count===1?'item':'items'} <i aria-hidden="true">⌄</i></span>`;
        return button;
      }
      const el = document.createElement('div');
      el.className = messageMode ? `g8v82-message ${contentState.status}` : 'g8v82-task';
      el.innerHTML = messageMode ? safe(row.title) : `<b class="g8v82-task-number">${row.index}</b><strong>${safe(row.title)}${row.more ? '…' : ''}</strong>`;
      return el;
    }
    const fill = items => list.replaceChildren(...items.map(rowNode));
    const fits = () => list.getBoundingClientRect().height <= area.clientHeight + .5;
    pager.hidden = true;
    fill(rows);
    if (fits()) {
      pageStarts = [0]; page=0;
    } else {
      // Allocate the pager only when required. Measure wrapping on the actual
      // device, including unusually long task names. Never silently drop a row.
      pager.hidden = false;
      pager.innerHTML = '<button type="button" data-action="page-prev" aria-label="Previous requirements page">‹</button><span aria-live="polite"></span><button type="button" data-action="page-next" aria-label="Next requirements page">›</button>';
      const pages = paginateViewerRows(rows, (items)=>{fill(items);return fits();}, !categoryMode);
      pageStarts = pages.map(items=>items[0].pos);
      let anchor = -1;
      pageStarts.forEach((start,i)=>{if(start<=oldPage)anchor=i;});
      page = Math.max(0, Math.min(pages.length-1, anchor < 0 ? page : anchor));
      fill(pages[page] || []);
      const status = pager.querySelector('span');
      status.textContent = `Page ${page+1} of ${pages.length}`;
      pager.querySelector('[data-action="page-prev"]').disabled = page === 0;
      pager.querySelector('[data-action="page-next"]').disabled = page >= pages.length - 1;
    }
    if (focusAction) {
      const target = preview.querySelector(`[data-action="${focusAction}"]`);
      if (target && !target.disabled) target.focus({preventScroll:true});
    } else if (focusCategory != null) {
      preview.querySelector(`[data-category="${focusCategory}"]`)?.focus({preventScroll:true});
    }
  }
  preview.addEventListener('click',event=>{
    const target = event.target.closest('button');
    if (!target || target.disabled) return;
    if(target.dataset.category != null) showGroup(Number(target.dataset.category));
    else if(target.dataset.action === 'back') {
      const previousGroup = selectedGroup;
      showGroup(-1);
      preview.querySelector(`[data-category="${previousGroup}"]`)?.focus({preventScroll:true});
    } else if (target.dataset.action === 'page-prev' || target.dataset.action === 'page-next') {
      page = Math.max(0, Math.min(pageStarts.length-1,page + (target.dataset.action === 'page-prev' ? -1 : 1)));
      fitPages();
    }
  });
  // Recalculate after real layout changes: screen rotation, browser zoom, and
  // keyboard resizing. No scrollTo, no automatic focus scrolling.
  if (window.ResizeObserver) new ResizeObserver(scheduleFit).observe(preview);
  window.addEventListener('resize',scheduleFit);
  document.fonts?.ready.then(scheduleFit);
})();
