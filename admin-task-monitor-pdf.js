/* G8Code Task Monitor: standalone A4 PDF generator, no remote dependencies.
   Browser canvas renders Unicode student names, and a small PDF image writer
   embeds each page. Data stays in memory; no data is uploaded to a service. */
(() => {
  'use strict';
  const WIDE = { w: 841.89, h: 595.28, orientation: 'landscape' };
  const TALL = { w: 595.28, h: 841.89, orientation: 'portrait' };
  const COLORS = {ink:'#182438', muted:'#617086', line:'#dbe2ed', paper:'#ffffff', soft:'#f3f6fa', navy:'#172b4d', blue:'#3567bb', green:'#136b50', red:'#a43744', amber:'#916000'};
  const GROUP_FILLS={written:'#28648f',performance:'#327958',quarterly:'#78569b'};
  // Print-friendly column fills: blue for Written, green for PETA, lavender for Exams.
  const GROUP_SOFT_FILLS={written:'#e0eefb',performance:'#e1f2e6',quarterly:'#f0e4f9'};
  // DONE and MISSING are one fourth visual group (COMPLETION), but retain
  // their two independent counts and green/red meaning in every student row.
  const COMPLETION={band:'#256471',doneHeader:'#267553',missingHeader:'#a43e50',
    doneFill:'#e1f3ea',missingFill:'#fbe9eb',totalLeft:'#dce5f0',
    boundary:'#88a8b1',innerBorder:'#b5cbd0',footerRule:'#9aafc1'};
  const STATUS={header:'#76603d',fill:'#fcf5e7',rule:'#b9ab94',up:'#16814f',down:'#c04450',same:'#657286'};
  const compare = new Intl.Collator('en', {numeric:true,sensitivity:'base'}).compare;
  const nameStr = s => String(s == null ? '' : s);
  const fmtNum = v => Number.isFinite(v) ? nameStr(Number(v.toFixed(2))) : '-';
  const currentManila = () => new Intl.DateTimeFormat('en-PH', {timeZone:'Asia/Manila',year:'numeric',month:'short',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:true}).format(new Date());

  function canvasPage(size, scale) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(size.w * scale);
    canvas.height = Math.round(size.h * scale);
    const g = canvas.getContext('2d', {alpha:false});
    if (!g) throw Error('PDF canvas is unavailable on this browser.');
    g.scale(canvas.width / size.w, canvas.height / size.h);
    g.fillStyle = COLORS.paper; g.fillRect(0,0,size.w,size.h);
    g.textBaseline='top';
    return {canvas,g,size};
  }
  function font(g,size,bold=false) {g.font = `${bold ? '700' : '400'} ${size}px Arial, sans-serif`;}
  function text(g,value,x,y,size=9,color=COLORS.ink,bold=false,align='left') {
    font(g,size,bold);g.fillStyle=color;g.textAlign=align;
    g.fillText(nameStr(value), x, y);g.textAlign='left';
  }
  function wrap(g,value,width,size=9,bold=false) {
    font(g,size,bold);
    const out=[];
    for (const paragraph of nameStr(value).split(/\n/)) {
      if (!paragraph) {out.push('');continue;}
      let line='';
      for (const word of paragraph.split(/\s+/)) {
        const trial=line?line+' '+word:word;
        if (g.measureText(trial).width<=width) {line=trial;continue;}
        if (line) {out.push(line);line='';}
        if (g.measureText(word).width<=width) {line=word;continue;}
        let chunk='';
        for (const ch of word) {
          if (g.measureText(chunk+ch).width>width && chunk) {out.push(chunk);chunk='';}
          chunk+=ch;
        }
        line=chunk;
      }
      out.push(line);
    }
    return out.length?out:[''];
  }
  function wrapText(g,value,x,y,width,size=9,color=COLORS.ink,bold=false,lineHeight=size*1.35) {
    const lines=wrap(g,value,width,size,bold);
    lines.forEach((line,i)=>text(g,line,x,y+i*lineHeight,size,color,bold));
    return lines.length*lineHeight;
  }
  function line(g,x,y,w,color=COLORS.line) {g.strokeStyle=color;g.lineWidth=.7;g.beginPath();g.moveTo(x,y);g.lineTo(x+w,y);g.stroke();}
  function box(g,x,y,w,h,color) {g.fillStyle=color;g.fillRect(x,y,w,h);}
  // The exported tasks already carry the selected Class Record term. Keep the
  // display independent of the task's title (which may contain Q1/Q2/MT/ET).
  // A mixed-term export must never be mislabelled as a single term.
  function pdfTerm(section) {
    const terms=new Set((section.tasks||[]).map(task=>{
      const raw=nameStr(task.termLabel || task.term).trim();
      const match=/^(?:term[\s_-]*)?([123])$/i.exec(raw);
      return match ? match[1] : '';
    }).filter(Boolean));
    if(terms.size===1)return 'TERM '+[...terms][0];
    if(terms.size>1)return 'MULTIPLE TERMS';
    return 'TERM NOT SET';
  }
  function pdfReportTitle(section) {
    const name=nameStr(section.name || section.section).trim()
      .replace(/^section\s*[:\-]?\s*/i,'').toUpperCase();
    const grade=/^GRADE\s*\d+\b/i.test(name) ? name : 'GRADE 8 - '+(name || 'UNASSIGNED');
    return 'ICT 8 - '+pdfTerm(section)+' - '+grade;
  }
  function reportHeading(g,section,x,y,maxWidth,preferredSize) {
    const heading=pdfReportTitle(section);
    let size=preferredSize;
    font(g,size,true);
    while(size>10 && g.measureText(heading).width>maxWidth){size-=.5;font(g,size,true);}
    g.fillStyle=COLORS.ink;g.textAlign='left';
    g.fillText(heading,x,y,maxWidth);
  }
  function base(page,head,report) {
    const {g,size}=page,M=34;
    box(g,0,0,size.w,5,COLORS.navy);
    reportHeading(g,head.sectionInfo,M,23,size.w-2*M,17);
    line(g,M,51,size.w-2*M);
    text(g,'Printed '+report.generatedAt,M,size.h-28,8,COLORS.muted);
    line(g,M,size.h-36,size.w-2*M);
    return 67;
  }
  function pill(g,label,x,y,width,fill=COLORS.soft,color=COLORS.navy) {
    box(g,x,y,width,17,fill);text(g,label,x+7,y+3.4,8,color,true);
  }
  function tableHead(g,x,y,widths,labels,size=8) {
    const h=30;
    box(g,x,y,widths.reduce((a,b)=>a+b,0),h,COLORS.navy);
    let cx=x;
    labels.forEach((lab,i)=>{
      const colW=widths[i];
      const lines=wrap(g,lab,colW-9,size,true).slice(0,2);
      const top=y+(h-lines.length*9.6)/2;
      lines.forEach((l,j)=>text(g,l,cx+(i<2?7:colW/2),top+j*9.6,size,'#ffffff',true,i<2?'left':'center'));
      cx+=colW;
    });
    return y+h;
  }
  function footerNumbers(pages,offset=0,total=pages.length) {
    pages.forEach((p,i)=>{
      if(p.matrixCompact){
        line(p.g,MATRIX.margin,p.size.h-26,p.size.w-2*MATRIX.margin);
        text(p.g,'Printed '+p.matrixGenerated,MATRIX.margin,p.size.h-20,7,COLORS.muted);
        if(p.matrixHasStatus)
          text(p.g,'STATUS: Up = increased  |  Down = decreased  |  - = unchanged  |  Blank = unavailable',
            p.size.w/2,p.size.h-20,6.3,COLORS.muted,false,'center');
        text(p.g,`Page ${offset+i+1} of ${total}`,p.size.w-MATRIX.margin,p.size.h-20,7.5,COLORS.muted,true,'right');
      }else{
        text(p.g,`Page ${offset+i+1} of ${total}`,p.size.w-34,p.size.h-28,8,COLORS.muted,true,'right');
      }
    });
  }
  // Display-only aliases: teacher task titles and Firestore data stay unchanged.
  function displayTaskTitle(value) {
    return nameStr(value).replace(/\b(?:Q1|O1)\b/gi,'MT').replace(/\b(?:Q2|O2)\b/gi,'ET');
  }
  function drawStudentRowBorder(g,x,y,width,height,nameDivider) {
    g.save();
    g.strokeStyle='#a7b8cb';g.lineWidth=.62;
    g.strokeRect(x+.4,y+.35,width-.8,height-.7);
    if(Number.isFinite(nameDivider)) {
      g.beginPath();g.moveTo(nameDivider,y+.35);g.lineTo(nameDivider,y+height-.35);g.stroke();
    }
    g.restore();
  }
  function maybeRowStatus(cell) {
    if(!cell)return {label:'N/A',color:COLORS.muted};
    if(cell.state==='missing')return {label:'MISS',color:COLORS.red};
    if(cell.score!==null && cell.score!==undefined)return {label:cell.max?`${fmtNum(cell.score)}/${fmtNum(cell.max)}`:fmtNum(cell.score),color:cell.state==='zero'?COLORS.amber:COLORS.green};
    return {label:'SUB',color:COLORS.green};
  }
  function accepted(cells, filter) {
    if(filter==='missing')return cells.some(c=>c && c.state==='missing');
    if(filter==='submitted')return cells.some(c=>c && c.state!=='missing');
    return true;
  }
  // Two A4 landscape modes share the same source cells and grading states.
  // Compact: short category codes + complete task titles in the page legend.
  // Readable: full task titles in the header, splitting ONLY task columns.
  const MATRIX = {margin:25,headY:59,bottom:564,minRow:8.8,maxRow:11.6,totalH:16,trendH:19,maxTasks:8};
  function matrixWidths(taskCount,showDone,compact=false) {
    // Keep DONE and MISSING together at the far right, on the last task page only.
    const number=19,done=showDone?44:0,missing=showDone?48:0;
    const name=compact?(taskCount>=22?180:taskCount>=16?192:taskCount>=12?202:taskCount>=8?218:235):(taskCount>=7?225:taskCount>=5?238:255);
    const finalDone=compact?(showDone?36:0):done;
    const finalMissing=compact?(showDone?39:0):missing;
    const status=showDone?(compact?27:34):0;
    const available=WIDE.w-MATRIX.margin*2-number-name-finalDone-finalMissing-status;
    return [number,name,...Array.from({length:taskCount},()=>available/taskCount),...(showDone?[finalDone,finalMissing,status]:[])];
  }
  function matrixHeaderSettings(g,chosen,widths,codes=null) {
    const size=codes?7.3:chosen.length>=7?6.8:chosen.length>=5?7.1:7.6;
    const leading=size*1.15;
    const lines=chosen.map((task,i)=>codes? [codes[i]]:wrap(g,displayTaskTitle(task.title),widths[i+2]-9,size,true));
    // Compact keeps its original 23pt header and 45-student capacity.
    // The group band occupies the top strip, not an extra row.
    const bandH=codes?13:12;
    const bodyH=codes?13:Math.max(25,Math.ceil(9+Math.max(1,...lines.map(a=>a.length))*leading));
    return {size,leading,lines,height:bodyH+bandH,bandH,chosen};
  }
  function matrixColumns(g,x,y,widths,header,showDone) {
    box(g,x,y,widths.reduce((a,b)=>a+b,0),header.height,COLORS.navy);
    const start=x+widths[0]+widths[1];
    const taskWidths=widths.slice(2,2+header.chosen.length);
    for(const run of groupRuns(header.chosen)){
      const left=start+taskWidths.slice(0,run.start).reduce((a,b)=>a+b,0);
      const width=taskWidths.slice(run.start,run.end).reduce((a,b)=>a+b,0);
      groupBand(g,run.group,left,y,width,header.bandH,6.2);
    }
    if(showDone){
      const doneWidth=widths[widths.length-3],missingWidth=widths[widths.length-2];
      const statusWidth=widths[widths.length-1];
      const completionX=start+taskWidths.reduce((a,b)=>a+b,0);
      // Fourth grouped band: a single shared heading over the two columns.
      box(g,completionX,y,doneWidth+missingWidth,header.bandH,COMPLETION.band);
      text(g,'COMPLETION',completionX+(doneWidth+missingWidth)/2,
        y+(header.bandH-6.3)/2,6.3,'#ffffff',true,'center');
      // Individual status columns remain separately labeled below that band.
      box(g,completionX,y+header.bandH,doneWidth,header.height-header.bandH,COMPLETION.doneHeader);
      box(g,completionX+doneWidth,y+header.bandH,missingWidth,header.height-header.bandH,COMPLETION.missingHeader);
      const statusX=completionX+doneWidth+missingWidth;
      box(g,statusX,y,statusWidth,header.height,STATUS.header);
      text(g,'STATUS',statusX+statusWidth/2,y+(header.height-6.3)/2,6.3,'#fff',true,'center');
    }
    const columns=[['#'],['STUDENT NAME'],...header.lines,...(showDone?[['DONE'],['MISSING'],[]]:[])];
    let left=x;
    columns.forEach((lines,i)=>{
      const w=widths[i],center=i!==1;
      const fs=i===1?8:i===0?7:showDone && i>=widths.length-3?7:header.size;
      const leading=i===1?9:header.leading;
      const taskCol=i>=2 && i<2+header.chosen.length;
      const completionCol=showDone && (i===widths.length-3 || i===widths.length-2);
      const zoneY=(taskCol||completionCol)?y+header.bandH:y;
      const zoneH=(taskCol||completionCol)?header.height-header.bandH:header.height;
      const top=zoneY+(zoneH-lines.length*leading)/2;
      lines.forEach((v,j)=>text(g,v,center?left+w/2:left+7,top+j*leading,fs,'#fff',true,center?'center':'left'));
      left+=w;
    });
    return y+header.height;
  }
  function drawMatrixGroupBackgrounds(g, baseX, y, taskWidths, tasks, rowHeight) {
    let left=baseX;
    tasks.forEach((task,index)=>{
      const w=taskWidths[index];
      const fill=GROUP_SOFT_FILLS[taskGroup(task)]||GROUP_SOFT_FILLS.written;
      box(g,left,y,w,rowHeight,fill);
      left+=w;
    });
  }

  function matrixFront(page,section,report) {
    const {g,size}=page,M=MATRIX.margin;
    box(g,0,0,size.w,4,COLORS.navy);
    reportHeading(g,section,M,16,size.w-2*M,16);
    line(g,M,46,size.w-2*M);
    page.matrixCompact=true;
    page.matrixGenerated=report.generatedAt;
  }
  // Keep the ordered boys/girls groups consistent in all report modes. Any
  // unclassified student stays after both groups and is never guessed by name.
  function studentOrder(a,b) {
    const rank = gender => gender==='boys'?0:gender==='girls'?1:2;
    return rank(a.gender)-rank(b.gender)||compare(a.name,b.name)||compare(a.id,b.id);
  }
  function completionCheck(g,cx,cy) {
    g.save();
    g.beginPath();g.arc(cx,cy,4.1,0,Math.PI*2);
    g.fillStyle=COLORS.green;g.fill();
    g.beginPath();g.moveTo(cx-2,cy);g.lineTo(cx-.45,cy+1.55);g.lineTo(cx+2.35,cy-1.7);
    g.strokeStyle='#ffffff';g.lineWidth=1.05;g.lineCap='round';g.lineJoin='round';g.stroke();
    g.restore();
  }
  // Canvas vectors avoid font-dependency for the three trend symbols.
  // Up / down / same are the ONLY rendered movements. Unknown is blank.
  function drawGradeTrend(g,cx,cy,rawTrend){
    const trend=['up','down','same'].includes(rawTrend)?rawTrend:'unavailable';
    if(trend==='unavailable')return;
    g.save();g.lineWidth=1.7;g.lineCap='round';g.lineJoin='round';
    g.strokeStyle=trend==='up'?STATUS.up:trend==='down'?STATUS.down:STATUS.same;
    const r=3.4;
    g.beginPath();
    if(trend==='same'){
      g.moveTo(cx-r,cy);g.lineTo(cx+r,cy);
    }else if(trend==='up'){
      g.moveTo(cx,cy+r);g.lineTo(cx,cy-r);
      g.moveTo(cx-r*.85,cy-r*.17);g.lineTo(cx,cy-r);g.lineTo(cx+r*.85,cy-r*.17);
    }else{
      g.moveTo(cx,cy-r);g.lineTo(cx,cy+r);
      g.moveTo(cx-r*.85,cy+r*.17);g.lineTo(cx,cy+r);g.lineTo(cx+r*.85,cy+r*.17);
    }
    g.stroke();g.restore();
  }
  // The status footer counts only INCLUDED rows visible on the section page.
  // Unknown/unavailable trends are never interpreted as MAINTAIN.
  function drawGradeTrendTotals(g,x,y,width,rows){
    const counts={up:0,same:0,down:0};
    rows.forEach(row=>{
      if(Object.prototype.hasOwnProperty.call(counts,row.gradeTrend))counts[row.gradeTrend]++;
    });
    const unknown=rows.length-counts.up-counts.same-counts.down;
    const height=MATRIX.trendH;
    box(g,x,y,width,height,'#f3f6fa');
    box(g,x,y,width,.8,'#b6c7d8');
    text(g,'STATUS TOTALS',x+6,y+5,7.15,COLORS.navy,true);
    if(unknown>0)text(g,`NO TREND: ${unknown}`,x+95,y+5.2,6.5,COLORS.muted);
    const items=[
      {title:'TUMAAS',value:counts.up,fill:'#e5f5ea',color:STATUS.up},
      {title:'MAINTAIN',value:counts.same,fill:'#e9edf2',color:STATUS.same},
      {title:'BUMABA',value:counts.down,fill:'#fbe9eb',color:STATUS.down}
    ];
    const gap=4,cellW=94,first=x+width-(cellW*3+gap*2)-5;
    items.forEach((item,i)=>{
      const left=first+i*(cellW+gap);
      box(g,left,y+2,cellW,height-4,item.fill);
      text(g,item.title,left+7,y+5.15,7.05,item.color,true);
      text(g,item.value,left+cellW-8,y+4.1,9.4,item.color,true,'right');
    });
    return y+height;
  }
  function reportStatus(cell) {return maybeRowStatus(cell);}
  function renderMatrixTable(page,section,report,rows,offset,chosen,indices,withDone,widths,header,rowHeight) {
    const {g}=page,M=MATRIX.margin;
    matrixFront(page,section,report);
    page.matrixHasStatus=!!withDone;
    let y=matrixColumns(g,M,MATRIX.headY,widths,header,withDone);
    const fullWidth=WIDE.w-2*M,bodyFont=Math.min(8.2,Math.max(5.95,rowHeight-1.25));
    if(!rows.length)text(g,'No students match this submission filter.',M+6,y+13,9,COLORS.muted);
    const taskAreaX=M+widths[0]+widths[1];
    const taskWidths=widths.slice(2,2+chosen.length);
    rows.forEach((r,i)=>{
      if(i%2)box(g,M,y,fullWidth,rowHeight,COLORS.soft);
      drawMatrixGroupBackgrounds(g,taskAreaX,y,taskWidths,chosen,rowHeight);
      const baseline=y+(rowHeight-bodyFont)/2;
      text(g,String(offset+i+1),M+widths[0]/2,baseline,bodyFont-.3,COLORS.muted,false,'center');
      const left=M+widths[0]+6;
      const fullName=nameStr(r.name),nameWidth=widths[1]-12;
      font(g,bodyFont,true);
      const measuredName=g.measureText(fullName).width;
      font(g,6,false);
      const measuredID=g.measureText(nameStr(r.id)).width;
      if(measuredName+measuredID+10<=nameWidth){
        text(g,fullName,left,baseline,bodyFont,COLORS.ink,true);
        text(g,r.id,left+measuredName+7,baseline+1,6,COLORS.muted);
      }else{
        font(g,bodyFont,true);g.fillStyle=COLORS.ink;g.fillText(fullName,left,baseline,nameWidth);
      }
      let x=M+widths[0]+widths[1];
      indices.forEach((index,j)=>{
        const state=reportStatus(r.cells[index]||null),w=widths[j+2];
        const size=Math.min(bodyFont,7.9);
        font(g,size,true);g.fillStyle=state.color;g.textAlign='center';
        g.fillText(state.label,x+w/2,baseline,w-5);g.textAlign='left';x+=w;
      });
      if(withDone){
        // Only tasks assigned to this student count toward DONE or MISSING.
        const assigned=r.cells.filter(Boolean);
        const completed=assigned.filter(c=>c.state!=='missing').length;
        const missing=assigned.length-completed;
        const full=assigned.length>0 && missing===0;
        const doneWidth=widths[widths.length-3];
        const missingWidth=widths[widths.length-2];
        const statusWidth=widths[widths.length-1];
        box(g,x,y,doneWidth,rowHeight,COMPLETION.doneFill);
        box(g,x+doneWidth,y,missingWidth,rowHeight,COMPLETION.missingFill);
        box(g,x+doneWidth+missingWidth,y,statusWidth,rowHeight,STATUS.fill);
        text(g,`${completed}/${assigned.length}`,x+doneWidth/2-(full?4:0),baseline,bodyFont,COLORS.ink,true,'center');
        if(full)completionCheck(g,x+doneWidth-8.1,baseline+bodyFont*.51);
        text(g,missing,x+doneWidth+missingWidth/2,baseline,bodyFont,
          missing>0?COLORS.red:COLORS.green,true,'center');
        drawGradeTrend(g,x+doneWidth+missingWidth+statusWidth/2,y+rowHeight/2,r.gradeTrend);
      }
      if(report.rowBorders){
        drawStudentRowBorder(g,M,y,fullWidth,rowHeight,M+widths[0]+widths[1]);
      }else{line(g,M,y+rowHeight,fullWidth,'#e6ebf1');}
      y+=rowHeight;
    });
    if(y+MATRIX.totalH+(withDone?MATRIX.trendH:0)>MATRIX.bottom+.2)throw Error('A4 report would overflow the page. Use fewer selected tasks.');
    box(g,M,y,fullWidth,MATRIX.totalH,'#e3ebf5');
    box(g,M,y,taskAreaX-M,MATRIX.totalH,COMPLETION.totalLeft);
    drawMatrixGroupBackgrounds(g,taskAreaX,y,taskWidths,chosen,MATRIX.totalH);
    // An understated strong top border makes totals a footer, not student #46.
    box(g,M,y-.65,fullWidth,.95,COMPLETION.footerRule);
    text(g,'SECTION TOTALS',M+widths[0]+6,y+3.5,7.2,COLORS.navy,true);
    let x=M+widths[0]+widths[1];
    indices.forEach((index,j)=>{
      const assigned=rows.map(r=>r.cells[index]).filter(Boolean);
      const submitted=assigned.filter(c=>c.state!=='missing').length;
      text(g,`${submitted}/${assigned.length}`,x+widths[j+2]/2,y+3.5,7,COLORS.navy,true,'center');
      x+=widths[j+2];
    });
    if(withDone){
      const allComplete=rows.filter(r=>{
        const assigned=r.cells.filter(Boolean);
        return assigned.length>0&&assigned.every(c=>c.state!=='missing');
      }).length;
      const totalMissing=rows.filter(r=>r.cells.some(c=>c && c.state==='missing')).length;
      const doneWidth=widths[widths.length-3],missingWidth=widths[widths.length-2];
      const statusWidth=widths[widths.length-1];
      box(g,x,y,doneWidth,MATRIX.totalH,COMPLETION.doneFill);
      box(g,x+doneWidth,y,missingWidth,MATRIX.totalH,COMPLETION.missingFill);
      box(g,x+doneWidth+missingWidth,y,statusWidth,MATRIX.totalH,STATUS.fill);
      text(g,`${allComplete}/${rows.length}`,x+doneWidth/2,y+3.5,7,COLORS.green,true,'center');
      text(g,totalMissing,x+doneWidth+missingWidth/2,y+3.5,7,
        totalMissing>0?COLORS.red:COLORS.green,true,'center');
    }
    // Continuous dividers connect the category band to the section totals.
    // They separate Written / Performance / Summative Exam even when a category begins mid-continuation.
    for(let i=1;i<chosen.length;i++){
      const prev=taskGroup(chosen[i-1]),next=taskGroup(chosen[i]);
      const boundary=prev!==next;
      const withinExams=next==='quarterly' && prev==='quarterly' && examKind(chosen[i])!==examKind(chosen[i-1]);
      if(boundary||withinExams){
        const dividerX=M+widths[0]+widths[1]+taskWidths.slice(0,i).reduce((a,b)=>a+b,0);
        box(g,dividerX-(boundary?.85:.32),MATRIX.headY,boundary?1.7:.64,y+MATRIX.totalH-MATRIX.headY,
          boundary?'#98aabe':'#b8a6c9');
      }
    }
    if(withDone){
      // Prominent boundary before the COMPLETION block and quiet divider
      // between DONE and MISSING, both reaching the SECTION TOTALS footer.
      const groupX=taskAreaX+taskWidths.reduce((a,b)=>a+b,0);
      const doneWidth=widths[widths.length-3],missingWidth=widths[widths.length-2];
      box(g,groupX-1,MATRIX.headY,2,y+MATRIX.totalH-MATRIX.headY,COMPLETION.boundary);
      box(g,groupX+doneWidth-.35,MATRIX.headY+header.bandH,.7,
        y+MATRIX.totalH-(MATRIX.headY+header.bandH),COMPLETION.innerBorder);
      const statusX=groupX+doneWidth+missingWidth;
      box(g,statusX-.9,MATRIX.headY,1.8,y+MATRIX.totalH-MATRIX.headY,STATUS.rule);
    }
    if(withDone)drawGradeTrendTotals(g,M,y+MATRIX.totalH,fullWidth,rows);
    return y+MATRIX.totalH+(withDone?MATRIX.trendH:0);
  }
  function examKind(task) {
    // Display classification ONLY. Never update the underlying published score.
    // In the existing Class Record O1 is Midterm; the Big PETA is End-Term.
    if(task.examKind===1||task.examKind===2)return task.examKind;
    const title=nameStr(task.title).trim();
    let id=nameStr(task.sourceId||task.id||task.key).trim();
    // Published Task Monitor keys are JSON([scope, originalTaskId]).
    // Read only this existing ID; never infer identity from an arbitrary key.
    if(!task.sourceId && !task.id && id.startsWith('[')){
      try {const pieces=JSON.parse(id);if(Array.isArray(pieces)&&pieces.length===2)id=nameStr(pieces[1]).trim();}catch(e){}
    }
    const haystack=[title,id,nameStr(task.type)].join(' ');
    if(/^(?:O1|Q1|MT)(?=\b|[\s:._-])/i.test(title)||/\bmid[ -]?term\b|\bmidterm\b/i.test(haystack))return 1;
    if(/^(?:O2|Q2|ET)(?=\b|[\s:._-])/i.test(title)||/\b(?:end[ -]?of[ -]?term|end[ -]?term|big[ -]?peta)\b/i.test(haystack))return 2;
    // Some publications use the original task ID rather than its display title.
    // Only use exact ID tokens; a random task name must not become MT or ET.
    if(/^(?:O1|MT)$/i.test(id))return 1;
    if(/^(?:O2|ET)$/i.test(id))return 2;
    return 0;
  }
  // Three Class Record groups. The final QUARTERLY EXAM group contains
  // two independent columns, MT and ET, never a combined score.
  function taskGroup(task) {
    if(examKind(task)||task.categoryGroup==='quarterly'||/\b(?:quarterly|periodical)\s*exam\b/i.test(nameStr(task.type)))return 'quarterly';
    return task.categoryGroup==='performance'||/\b(?:performance|peta)\b/i.test(nameStr(task.type))?'performance':'written';
  }
  function taskOrderRank(task) {
    const exam=examKind(task);
    return exam===1?2:exam===2?3:taskGroup(task)==='written'?0:taskGroup(task)==='performance'?1:4;
  }
  function taskOrdinal(task) {
    const type=taskGroup(task);
    const pattern=type==='written'?/^(?:Written\s+(?:Task|Work)|WW|W)\s*(?:#|No\.?\s*)?(\d+)\b/i:
      type==='performance'?/^(?:Performance\s+(?:Task|Work)|PETA|PT|P)\s*(?:#|No\.?\s*)?(\d+)\b/i:null;
    const match=pattern&&pattern.exec(nameStr(task.title).trim());
    return match?Number(match[1]):null;
  }
  function taskOrderCompare(a,b) {
    const group=taskOrderRank(a)-taskOrderRank(b);
    if(group)return group;
    const byTerm=compare(a.termLabel||a.term||'',b.termLabel||b.term||'');
    if(byTerm)return byTerm;
    const bySubject=compare(a.subject||'',b.subject||'');
    if(bySubject)return bySubject;
    const first=taskOrdinal(a),second=taskOrdinal(b);
    if(first!==null && second!==null && first!==second)return first-second;
    if(first!==null && second===null)return -1;
    if(first===null && second!==null)return 1;
    return compare(a.key||a.id||'',b.key||b.id||'');
  }
  const GROUP_NAMES={written:'WRITTEN TASKS',performance:'PERFORMANCE TASKS',quarterly:'QUARTERLY EXAM'};
  const GROUP_SHORT={written:'W',performance:'P',quarterly:'QUARTERLY EXAM'};
  function groupRuns(tasks) {
    const runs=[];
    tasks.forEach((task,index)=>{
      const group=taskGroup(task),last=runs[runs.length-1];
      if(last && last.group===group)last.end=index+1;
      else runs.push({group,start:index,end:index+1});
    });
    return runs;
  }
  function groupTag(g,group,width) {
    const whole=GROUP_NAMES[group]||GROUP_NAMES.written;
    font(g,6.1,true);
    if(g.measureText(whole).width<=width-5)return whole;
    if(group==='quarterly')return 'EXAM';
    return group==='written'?'WRITTEN':'PETA';
  }
  function groupBand(g,group,x,y,width,height,size=6.2) {
    box(g,x,y,width,height,GROUP_FILLS[group]||COLORS.navy);
    if(group==='quarterly'){
      font(g,5.4,true);
      const line1='QUARTERLY',line2='EXAM';
      if(height>=12 && g.measureText(line1).width<=width-3){
        text(g,line1,x+width/2,y+1,5.4,'#fff',true,'center');
        text(g,line2,x+width/2,y+7,5.4,'#fff',true,'center');
        return;
      }
    }
    const label=groupTag(g,group,width);
    const sized=group==='quarterly'?5.5:size;
    text(g,label,x+width/2,y+(height-sized)/2,sized,'#fff',true,'center');
  }
  function taskCodeList(tasks) {
    const counts={W:0,P:0},used=new Set();
    return tasks.map(t=>{
      const kind=examKind(t);
      if(kind){
        const code=kind===1?'MT':'ET';
        let unique=code,number=2;
        while(used.has(unique))unique=code+number++;
        used.add(unique);return unique;
      }
      const group=taskGroup(t)==='performance'?'P':taskGroup(t)==='quarterly'?'E':'W';
      counts[group]=(counts[group]||0)+1;
      const code=group==='E'?'EX'+counts[group]:group+counts[group];
      used.add(code);return code;
    });
  }
  function legendGroups(cells) {
    const grouped=[];
    for(const cell of cells){
      const group=cell.group || (/^W\d+$/i.test(cell.code)?'written':/^P\d+$/i.test(cell.code)?'performance':/^(?:MT|ET)\d*$/i.test(cell.code)?'quarterly':'written');
      let last=grouped[grouped.length-1];
      if(!last || last.group!==group){last={group,cells:[]};grouped.push(last);}
      last.cells.push(cell);
    }
    return grouped;
  }
  function legendShape(g,tasks,codes,colCount,size) {
    const W=WIDE.w-2*MATRIX.margin;
    const gap=11,column=(W-gap*(colCount-1))/colCount;
    const fontSize=size,leading=size*1.16;
    const cells=tasks.map((task,i)=>({code:codes[i],title:displayTaskTitle(task.title),group:taskGroup(task),
      lines:wrap(g,displayTaskTitle(task.title),column-30,fontSize,false)}));
    // The compact legend has no extra heading rows, keeping 45 student lines
    // on one A4 sheet when they fit. Codes use category tones, while the
    // category bands and dividers in the matrix give the full group names.
    let totalHeight=18;
    for(let i=0;i<cells.length;i+=colCount){
      totalHeight+=Math.max(...cells.slice(i,i+colCount).map(c=>Math.max(1,c.lines.length)*leading+3));
    }
    return {colCount,size,leading,cells,column,gap,totalHeight};
  }
  function drawLegend(g,top,legend) {
    text(g,'TASK LEGEND',MATRIX.margin,top,8,COLORS.navy,true);
    line(g,MATRIX.margin,top+12,WIDE.w-2*MATRIX.margin);
    let y=top+18;
    for(let first=0;first<legend.cells.length;first+=legend.colCount){
      const subset=legend.cells.slice(first,first+legend.colCount);
      const height=Math.max(...subset.map(c=>Math.max(1,c.lines.length)*legend.leading+3));
      subset.forEach((c,j)=>{
        const x=MATRIX.margin+j*(legend.column+legend.gap);
        if(first+j===0 || c.group!==legend.cells[first+j-1]?.group){
          box(g,x-3,y,2,Math.max(9,height-2),GROUP_FILLS[c.group]||COLORS.navy);
        }
        text(g,c.code,x,y,legend.size,GROUP_FILLS[c.group]||COLORS.navy,true);
        c.lines.forEach((part,k)=>text(g,part,x+27,y+k*legend.leading,legend.size,COLORS.ink));
      });
      y+=height;
    }
  }
  // Compact mode: for the usual 23 selected tasks and up to 45 included
  // pupils, never split a section across task continuation pages. All task
  // cells and DONE/MISSING remain together. Tune legend, row height and
  // column widths as a single page budget, without changing source data.
  function onePageSection(report,pages,section,rows,metrics) {
    const tasks=section.tasks,codes=taskCodeList(tasks),count=tasks.length;
    const singleSheet=count<=23;
    if(!singleSheet){
      // Beyond the physically supported one-page width, use the old readable
      // multi-page layout, with every column retained rather than clipped.
      readableSection(report,pages,section,rows,metrics);
      return;
    }
    const widths=matrixWidths(count,true,true);
    const header=matrixHeaderSettings(metrics,tasks,widths,codes);
    // Always keep the complete task legend. Choose the largest text that
    // allows the matrix and legend to share the same A4 landscape page.
    const candidates=[];
    for(const size of [6.75,6.45,6.2,5.95,5.75,5.5]){
      for(const cols of [5,6,7,8]){
        const legend=legendShape(metrics,tasks,codes,Math.min(cols,count),size);
        const available=MATRIX.bottom-MATRIX.headY-header.height-MATRIX.totalH-MATRIX.trendH-7-legend.totalHeight;
        const rowHeight=Math.min(10.7,available/Math.max(1,Math.min(45,rows.length)));
        if(rowHeight>=7.45)candidates.push({legend,rowHeight,size,cols});
      }
    }
    if(!candidates.length){
      // Long/unusual teacher-entered titles can exceed the physical sheet.
      // Keep the full student record on one page and use the existing
      // readable renderer only when the full legend cannot print safely.
      readableSection(report,pages,section,rows,metrics);
      return;
    }
    candidates.sort((a,b)=>(b.size-a.size)||(b.rowHeight-a.rowHeight)||(a.cols-b.cols));
    const chosen=candidates[0];
    for(let offset=0;offset<Math.max(1,rows.length);offset+=45){
      const visible=rows.slice(offset,offset+45);
      const page=canvasPage(WIDE,report.scale);pages.push(page);
      const bottom=renderMatrixTable(page,section,report,visible,offset,tasks,
        tasks.map((_,i)=>i),true,widths,header,chosen.rowHeight);
      drawLegend(page.g,bottom+7,chosen.legend);
    }
  }
  function readableSection(report,pages,section,rows,metrics) {
    const tasks=section.tasks;
    for(let first=0;first<tasks.length;){
      let chosen,widths,header,withDone;
      for(let q=Math.min(MATRIX.maxTasks,tasks.length-first);q>=1;q--){
        const last=first+q===tasks.length;
        const candidate=tasks.slice(first,first+q);
        const w=matrixWidths(q,last);
        const h=matrixHeaderSettings(metrics,candidate,w);
        const capacity=Math.floor((MATRIX.bottom-MATRIX.headY-h.height-MATRIX.totalH-(last?MATRIX.trendH:0))/MATRIX.minRow);
        if(capacity>=Math.min(45,rows.length)||q===1){
          chosen=candidate;widths=w;header=h;withDone=last;break;
        }
      }
      const capacity=Math.max(1,Math.min(45,Math.floor((MATRIX.bottom-MATRIX.headY-header.height-MATRIX.totalH-(withDone?MATRIX.trendH:0))/MATRIX.minRow)));
      for(let offset=0;offset<Math.max(1,rows.length);offset+=capacity){
        const visible=rows.slice(offset,offset+capacity);
        const height=visible.length?Math.min(MATRIX.maxRow,(MATRIX.bottom-MATRIX.headY-header.height-MATRIX.totalH-(withDone?MATRIX.trendH:0))/visible.length):MATRIX.maxRow;
        const page=canvasPage(WIDE,report.scale);pages.push(page);
        renderMatrixTable(page,section,report,visible,offset,chosen,
          chosen.map((_,j)=>first+j),withDone,widths,header,height);
      }
      first+=chosen.length;
    }
  }
  // Summary uses the exact task / student cells assembled from published
  // Class Record documents plus server-verified task scores. Null cells mean
  // NOT ASSIGNED, not missing; inclusion and filter rules are identical to the
  // student record pages. A pupil shared by multiple sections counts only once.
  // Count categorical grade movement only; no grades or delta values enter the PDF.
  // Unknown values are not MAINTAIN. Called on already included/filtered rows.
  function countSummaryTrends(rows){
    const result={up:0,same:0,down:0,unavailable:0};
    for(const row of rows){
      const trend=nameStr(row.gradeTrend).toLowerCase();
      if(trend==='up'||trend==='same'||trend==='down')result[trend]++;
      else result.unavailable++;
    }
    return result;
  }
  function summaryData(report) {
    const actual=report.sections.map(section=>({
      section,rows:section.rows.filter(r=>accepted(r.cells,report.filter))
    }));
    const byKey=new Map(actual.map(group=>[group.section.sectionKey,group]));
    const sections=Array.isArray(report.selectedSections) && report.selectedSections.length
      ?report.selectedSections.map(s=>byKey.get(s.key)||{section:{name:s.name,tasks:[]},rows:[]})
      :actual;
    const map=new Map();
    // Always retain EVERY selected task, including tasks with no assignments
    // among the chosen sections. Such cells show N/A instead of disappearing.
    for(const task of report.selectedTasks||[])if(!map.has(task.key))map.set(task.key,{...task});
    for(const group of sections)for(const task of group.section.tasks)
      if(!map.has(task.key))map.set(task.key,{...task});
    const tasks=[...map.values()].sort(taskOrderCompare);
    const taskCells=sections.map(group=>tasks.map(task=>{
      const index=group.section.tasks.findIndex(t=>t.key===task.key);
      if(index<0)return null;
      const applicable=group.rows.map(r=>r.cells[index]).filter(Boolean);
      if(!applicable.length)return null;
      const sub=applicable.filter(c=>c.state!=='missing').length;
      return {sub,miss:applicable.length-sub};
    }));
    // Per-section trends use exactly the rows printed for that section.
    const sectionTrends=sections.map(group=>countSummaryTrends(group.rows));
    const unique=new Map();
    for(const group of sections)for(const row of group.rows){
      const id=nameStr(row.id).toUpperCase().replace(/\s/g,'');
      // A blank ID is never merged with another person's blank ID.
      const key=id || JSON.stringify([group.section.name,row.name]);
      if(!unique.has(key))unique.set(key,{hasApplicable:false,missing:false,validTrends:new Set()});
      const person=unique.get(key);
      const trend=nameStr(row.gradeTrend).toLowerCase();
      if(trend==='up'||trend==='same'||trend==='down')person.validTrends.add(trend);
      for(const cell of row.cells){
        if(!cell)continue;
        person.hasApplicable=true;
        if(cell.state==='missing')person.missing=true;
      }
    }
    const persons=[...unique.values()];
    const overallTrends={up:0,same:0,down:0,unavailable:0};
    // Deduplicate students across selected sections. If duplicate records
    // disagree, do not guess their grade movement; mark them unavailable.
    for(const person of persons){
      if(person.validTrends.size===1)overallTrends[[...person.validTrends][0]]++;
      else overallTrends.unavailable++;
    }
    return {sections,tasks,taskCells,sectionTrends,overallTrends,
      studentCount:persons.length,
      complete:persons.filter(p=>p.hasApplicable&&!p.missing).length,
      missingStudents:persons.filter(p=>p.hasApplicable&&p.missing).length,
      noApplicable:persons.filter(p=>!p.hasApplicable).length};
  }
  function drawCountPair(g,cell,cx,top,colWidth,fs=7.8) {
    if(!cell){text(g,'-',cx,top,fs,COLORS.muted,false,'center');return;}
    const parts=[nameStr(cell.sub),'/',nameStr(cell.miss)];
    font(g,fs,true);
    const widths=parts.map(s=>g.measureText(s).width);
    const total=widths.reduce((a,b)=>a+b,0);
    const adjusted=total>colWidth-3?fs*(colWidth-3)/total:fs;
    font(g,adjusted,true);
    const sw=parts.map(s=>g.measureText(s).width);
    let x=cx-sw.reduce((a,b)=>a+b,0)/2;
    [COLORS.ink,COLORS.muted,COLORS.red].forEach((color,i)=>{
      text(g,parts[i],x,top+(fs-adjusted)/2,adjusted,color,true);
      x+=sw[i];
    });
  }
  function drawSummaryHeader(page,title,subtitle,report){
    const {g}=page,M=19,W=WIDE.w-M*2;
    box(g,0,0,WIDE.w,4,COLORS.navy);
    font(g,15,true);
    let fs=15;
    while(fs>10&&g.measureText(title).width>W){fs-=.4;font(g,fs,true);}
    text(g,title,M,15,fs,COLORS.ink,true);
    text(g,subtitle,M,40,8,COLORS.muted);
    line(g,M,56,W);
    page.matrixCompact=true;page.matrixGenerated=report.generatedAt;
  }
  // Legend entries never contain invented titles. Each line is wrapped, and
  // whole legend rows carry over to a clearly marked continuation page.
  function drawPaginatedLegend(report,pages,entries,title,firstPage) {
    const M=19,W=WIDE.w-2*M,columns=4,gap=8;
    const colW=(W-(columns-1)*gap)/columns;
    const endY=WIDE.h-38;
    let page=firstPage?.page||null, y=firstPage?.y||0;
    const create=()=>{
      page=canvasPage(WIDE,report.scale);pages.push(page);
      drawSummaryHeader(page,title,'TASK LEGEND - CONTINUED',report);
      y=74;
    };
    const header=()=>{
      text(page.g,'TASK LEGEND',M,y,8,COLORS.navy,true);
      line(page.g,M,y+12,W);y+=19;
    };
    if(!page)create();
    if(y+22>endY)create();
    header();
    const size=7.25,leading=9.1;
    for(const group of legendGroups(entries)){
      if(y+30>endY){create();header();}
      box(page.g,M,y,W,12,COLORS.soft);
      text(page.g,GROUP_NAMES[group.group],M+5,y+2.5,7,COLORS.navy,true);
      y+=16;
      for(let i=0;i<group.cells.length;i+=columns){
        const subset=group.cells.slice(i,i+columns);
        const cells=subset.map(c=>({code:c.code,lines:wrap(page.g,c.title,colW-29,size,false)}));
        const maxLines=Math.max(1,...cells.map(c=>c.lines.length));
        if(y+Math.min(maxLines,2)*leading+3>endY){create();header();}
        let start=0;
        while(start<maxLines){
          let capacity=Math.floor((endY-3-y)/leading);
          if(capacity<1){create();header();capacity=Math.floor((endY-3-y)/leading);}
          const take=Math.min(maxLines-start,capacity);
          cells.forEach((entry,j)=>{
            const x=M+j*(colW+gap);
            const lines=entry.lines.slice(start,start+take);
            if(!lines.length)return;
            text(page.g,entry.code,x,y+1,size,COLORS.navy,true);
            lines.forEach((ln,k)=>text(page.g,ln,x+27,y+1+k*leading,size,COLORS.ink));
          });
          y+=Math.max(13,take*leading+3);
          start+=take;
          if(start<maxLines){create();header();}
        }
      }
    }
    return {page,y};
  }
  function summaryLegendShape(g, tasks, codes, style, width) {
    const gap=7;
    const columns=style.legendCols;
    const colW=(width-gap*(columns-1))/columns;
    const fontSize=style.legendFont;
    const leading=style.legendLeading;
    const items=tasks.map((task,i)=>({code:codes[i],title:displayTaskTitle(task.title),group:taskGroup(task),lines:wrap(g,displayTaskTitle(task.title),colW-24,fontSize,false)}));
    const groups=['written','performance','quarterly'].map(group=>({group,items:items.filter(item=>item.group===group)})).filter(group=>group.items.length);
    let totalHeight=0;
    groups.forEach(group=>{
      totalHeight+=13;
      for(let i=0;i<group.items.length;i+=columns){
        const subset=group.items.slice(i,i+columns);
        totalHeight+=Math.max(...subset.map(item=>Math.max(1,item.lines.length)*leading+3));
      }
      totalHeight+=4;
    });
    return {groups,columns,colW,gap,fontSize,leading,totalHeight};
  }
  function drawSummaryLegendCompact(g, x, y, width, legend) {
    let top=y;
    for(const group of legend.groups){
      box(g,x,top,width,11,GROUP_SOFT_FILLS[group.group]||COLORS.soft);
      text(g,GROUP_NAMES[group.group],x+5,top+1.6,6.8,GROUP_FILLS[group.group]||COLORS.navy,true);
      top+=14;
      for(let i=0;i<group.items.length;i+=legend.columns){
        const subset=group.items.slice(i,i+legend.columns);
        const rowH=Math.max(...subset.map(item=>Math.max(1,item.lines.length)*legend.leading+3));
        subset.forEach((item,j)=>{
          const left=x+j*(legend.colW+legend.gap);
          text(g,item.code,left,top+1,legend.fontSize,GROUP_FILLS[item.group]||COLORS.navy,true);
          item.lines.forEach((line,k)=>text(g,line,left+22,top+1+k*legend.leading,legend.fontSize,COLORS.ink));
        });
        top+=rowH;
      }
      top+=4;
    }
    return top;
  }
  function summaryPage(report,pages){
    const sum=summaryData(report);
    if(!sum.sections.length||!sum.tasks.length)return;
    const page=canvasPage(WIDE,report.scale),g=page.g;
    pages.push(page);
    const M=18,W=WIDE.w-2*M;
    const allCodes=taskCodeList(sum.tasks);
    const terms=[...new Set(sum.sections.filter(s=>s.section.tasks.length).map(s=>pdfTerm(s.section)))];
    const title=`ICT 8 - ${terms.length===1?terms[0]:'MULTIPLE TERMS'} - TASK SUBMISSION SUMMARY`;
    drawSummaryHeader(page,title,`${sum.sections.length} sections  |  ${sum.tasks.length} selected tasks  |  ${sum.studentCount} unique students`,report);

    // Reserve three independent status columns without losing task columns.
    // The legend keeps all actual task names and remains on this A4 page
    // for the supported 10-section / 23-task use case.
    const candidates=[
      {sectionW:108,statusW:96,top:74,bandH:12,headH:31,rowH:18,codeFont:7.35,groupFont:6.6,countFont:7.6,statusFont:6.25,legendCols:4,legendFont:6.75,legendLeading:8.05,totalsH:31,trendH:27},
      {sectionW:101,statusW:90,top:74,bandH:11,headH:29,rowH:17,codeFont:7.0,groupFont:6.3,countFont:7.2,statusFont:6,legendCols:5,legendFont:6.35,legendLeading:7.65,totalsH:29,trendH:26},
      {sectionW:94,statusW:84,top:73,bandH:10,headH:27,rowH:15.8,codeFont:6.8,groupFont:6.1,countFont:6.9,statusFont:5.7,legendCols:5,legendFont:6.05,legendLeading:7.25,totalsH:27,trendH:25},
      {sectionW:88,statusW:78,top:72,bandH:9,headH:25,rowH:14.4,codeFont:6.45,groupFont:5.85,countFont:6.5,statusFont:5.45,legendCols:6,legendFont:5.8,legendLeading:6.95,totalsH:26,trendH:24},
      {sectionW:83,statusW:75,top:71,bandH:8,headH:23,rowH:13.2,codeFont:6.1,groupFont:5.5,countFont:6.15,statusFont:5.1,legendCols:6,legendFont:5.55,legendLeading:6.65,totalsH:25,trendH:23}
    ];
    let style=candidates[candidates.length-1],legend=null,colW=0;
    for(const candidate of candidates){
      const trialColW=(W-candidate.sectionW-candidate.statusW)/Math.max(1,sum.tasks.length);
      const trialLegend=summaryLegendShape(g,sum.tasks,allCodes,candidate,W);
      const needed=candidate.top+candidate.headH+sum.sections.length*candidate.rowH+8+candidate.totalsH+6+candidate.trendH+8+(sum.noApplicable?9:0)+16+trialLegend.totalHeight;
      if(trialColW>=14.2 && needed<=WIDE.h-29){style=candidate;legend=trialLegend;colW=trialColW;break;}
      style=candidate;legend=trialLegend;colW=trialColW;
    }

    const top=style.top,bandH=style.bandH,headH=style.headH,rowH=style.rowH,sectionW=style.sectionW;
    const statusX=M+sectionW+sum.tasks.length*colW;
    const statusColW=style.statusW/3;
    const trendItems=[
      {key:'up',name:'TUMAAS',fill:'#e5f5ea',color:STATUS.up},
      {key:'same',name:'MAINTAIN',fill:'#e9edf2',color:STATUS.same},
      {key:'down',name:'BUMABA',fill:'#fbe9eb',color:STATUS.down}
    ];
    box(g,M,top,W,headH,COLORS.navy);
    text(g,'SECTION',M+6,top+(headH-bandH-8)/2+bandH,7.6,'#fff',true);
    for(const run of groupRuns(sum.tasks)){
      const x=M+sectionW+run.start*colW,width=(run.end-run.start)*colW;
      groupBand(g,run.group,x,top,width,bandH,style.groupFont);
    }
    allCodes.forEach((code,k)=>text(g,code,M+sectionW+(k+.5)*colW,top+bandH+((headH-bandH)-style.codeFont)/2-.2,style.codeFont,'#fff',true,'center'));
    box(g,statusX,top,style.statusW,bandH,STATUS.header);
    text(g,'STATUS',statusX+style.statusW/2,top+(bandH-6.3)/2,6.3,'#fff',true,'center');
    trendItems.forEach((item,i)=>{
      const x=statusX+i*statusColW;
      box(g,x,top+bandH,statusColW,headH-bandH,item.fill);
      text(g,item.name,x+statusColW/2,top+bandH+(headH-bandH-style.statusFont)/2,style.statusFont,item.color,true,'center');
    });

    let y=top+headH;
    for(let i=0;i<sum.sections.length;i++){
      const sectionGroup=sum.sections[i];
      const sectionName=nameStr(sectionGroup.section.name||'Unassigned').replace(/^SECTION\s*[:\-]?\s*/i,'');
      let fs=7.2,lines=wrap(g,sectionName,sectionW-10,fs,true);
      while(lines.length>2 && fs>5.8){fs-=.25;lines=wrap(g,sectionName,sectionW-10,fs,true);}
      lines=lines.slice(0,2);
      lines.forEach((part,k)=>text(g,part,M+5,y+(rowH-lines.length*fs*1.08)/2+k*fs*1.08,fs,COLORS.ink,true));
      for(let k=0;k<sum.tasks.length;k++){
        const cell=sum.taskCells[i][k],group=taskGroup(sum.tasks[k]);
        box(g,M+sectionW+k*colW,y,colW,rowH,GROUP_SOFT_FILLS[group]||COLORS.soft);
        drawCountPair(g,cell,M+sectionW+(k+.5)*colW,y+(rowH-style.countFont)/2,colW,style.countFont);
      }
      const trend=sum.sectionTrends[i];
      trendItems.forEach((item,j)=>{
        const left=statusX+j*statusColW;
        box(g,left,y,statusColW,rowH,item.fill);
        text(g,trend[item.key],left+statusColW/2,y+(rowH-8)/2,8,item.color,true,'center');
      });
      line(g,M,y+rowH,W,'#dfe6ef');
      y+=rowH;
    }
    for(let i=1;i<sum.tasks.length;i++){
      const prev=taskGroup(sum.tasks[i-1]),next=taskGroup(sum.tasks[i]);
      const boundary=prev!==next;
      const withinExams=prev==='quarterly' && next==='quarterly' && examKind(sum.tasks[i])!==examKind(sum.tasks[i-1]);
      if(boundary||withinExams)box(g,M+sectionW+i*colW-(boundary?.95:.34),top,boundary?1.9:.68,y-top,
        boundary?'#98aabe':'#b8a6c9');
    }
    box(g,statusX-1,top,2,y-top,STATUS.rule);
    for(let i=1;i<3;i++)box(g,statusX+i*statusColW-.3,top+bandH,.6,y-(top+bandH),'#ccd5dd');

    const totalsY=y+8;
    const cards=[['TOTAL STUDENTS',sum.studentCount,COLORS.navy],['COMPLETE STUDENTS',sum.complete,COLORS.green],['STUDENTS WITH MISSING',sum.missingStudents,COLORS.red]];
    const gap=8,cardW=(W-gap*2)/3;
    cards.forEach(([label,value,color],i)=>{
      const x=M+i*(cardW+gap);
      box(g,x,totalsY,cardW,style.totalsH,COLORS.soft);
      text(g,label,x+8,totalsY+4,7,COLORS.muted,true);
      text(g,value,x+8,totalsY+14,12.2,color,true);
    });
    const trendY=totalsY+style.totalsH+6;
    trendItems.forEach((item,i)=>{
      const x=M+i*(cardW+gap);
      box(g,x,trendY,cardW,style.trendH,item.fill);
      text(g,item.name,x+8,trendY+4,7.2,item.color,true);
      text(g,sum.overallTrends[item.key],x+cardW-10,trendY+4,12,item.color,true,'right');
    });
    let legendY=trendY+style.trendH+8;
    if(sum.noApplicable||sum.overallTrends.unavailable){
      const notes=[];
      if(sum.noApplicable)notes.push(`${sum.noApplicable} with no applicable selected tasks`);
      if(sum.overallTrends.unavailable)notes.push(`${sum.overallTrends.unavailable} unique student(s) without a reliable status`);
      text(g,notes.join('  |  '),M,legendY,6.8,COLORS.muted);
      legendY+=9;
    }
    text(g,'TASK LEGEND',M,legendY,7.6,COLORS.navy,true);
    line(g,M,legendY+11,W);
    drawSummaryLegendCompact(g,M,legendY+16,W,legend);
  }
  function matrixPages(report,pages) {
    const metrics=document.createElement('canvas').getContext('2d');
    if(!metrics)throw Error('Unable to measure PDF task titles.');
    for (const section of report.sections) {
      const rows=section.rows.filter(r=>accepted(r.cells,report.filter))
        .sort(studentOrder);
      if(!section.tasks.length){
        const p=canvasPage(WIDE,report.scale);pages.push(p);matrixFront(p,section,report);
        text(p.g,'No selected tasks are published for this section.',MATRIX.margin,MATRIX.headY+20,10,COLORS.muted);
      }else if(report.mode==='fit')onePageSection(report,pages,section,rows,metrics);
      else readableSection(report,pages,section,rows,metrics);
    }
  }
  function detailedPages(report,pages) {
    const size=TALL,M=34,bottom=size.h-46;
    const widths=[25,168,110,61,65,98];
    const headings=['#','Student','Status','Score','Percent','Result'];
    for(const section of report.sections) {
      if(!section.tasks.length){
        const p=canvasPage(size,report.scale);pages.push(p);const y=base(p,{sectionInfo:section,description:'Detailed Task Report  |  No assigned tasks'},report);
        text(p.g,'No selected tasks are published for this section.',M,y+28,10,COLORS.muted);
        continue;
      }
      for(let ti=0;ti<section.tasks.length;ti++){
        const t=section.tasks[ti];
        const rows=section.rows.filter(r=>accepted([r.cells[ti]],report.filter) && r.cells[ti])
          .sort(studentOrder);
        let p,g,y,n=0;
        const makePage=()=>{
          p=canvasPage(size,report.scale);pages.push(p);g=p.g;
          y=base(p,{sectionInfo:section,description:`Detailed Task Report  |  Task ${section.originalTaskNumber || ti+1} of ${section.originalTaskTotal || section.tasks.length}`},report);
          y+=4;
          y+=wrapText(g,displayTaskTitle(t.title),M,y,size.w-2*M,12,COLORS.navy,true,15)+4;
          y+=wrapText(g,[(taskGroup(t)==='quarterly'?'QUARTERLY EXAM':GROUP_NAMES[taskGroup(t)]),t.type,t.subject,t.termLabel].filter(Boolean).join(' / '),M,y,size.w-2*M,8.5,COLORS.muted,false,11)+6;
          pill(g,`${rows.length} students`,M,y,114); y+=25;
          y=tableHead(g,M,y,widths,headings,8.2);
        };
        makePage();
        if(!rows.length){text(g,'No students match this submission filter.',M,y+18,10,COLORS.muted);continue;}
        for(const r of rows){
          const cell=r.cells[ti];
          const nameLines=wrap(g,r.name,155,9,true);
          const idLines=wrap(g,r.id,155,7.5);
          const rh=Math.max(31,nameLines.length*11.5+idLines.length*9.3+8);
          if(y+rh>bottom){makePage();}
          if(n%2)box(g,M,y,size.w-2*M,rh,COLORS.soft);
          text(g,n+1,M+6,y+9,8.5,COLORS.muted);
          nameLines.forEach((line,i)=>text(g,line,M+32,y+5+i*11.5,9,COLORS.ink,true));
          idLines.forEach((line,i)=>text(g,line,M+32,y+6+nameLines.length*11.5+i*9.3,7.5,COLORS.muted));
          const state=cell.state==='missing'?'Not Submitted':cell.state==='pending'?'Awaiting Score':cell.state==='zero'?'Scored 0':'Scored';
          const tone=cell.state==='missing'?COLORS.red:cell.state==='pending'?COLORS.amber:COLORS.green;
          const xs=[M+25+168,M+25+168+110,M+25+168+110+61,M+25+168+110+61+65];
          text(g,state,xs[0]+4,y+9,8.5,tone,true);
          text(g,cell.score===null?'-':cell.max?`${fmtNum(cell.score)}/${fmtNum(cell.max)}`:fmtNum(cell.score),xs[1]+widths[3]/2,y+9,8.5,COLORS.ink,true,'center');
          text(g,cell.percent===null?'-':`${fmtNum(cell.percent)}%`,xs[2]+widths[4]/2,y+9,8.5,COLORS.ink,false,'center');
          text(g,cell.verdict?cell.verdict.toUpperCase():'-',xs[3]+widths[5]/2,y+9,8.5,cell.verdict==='failed'?COLORS.red:COLORS.green,true,'center');
          if(report.rowBorders)drawStudentRowBorder(g,M,y,size.w-2*M,rh,M+25+168);
          else line(g,M,y+rh,size.w-2*M);
          y+=rh;
          n++;
        }
      }
    }
  }
  async function imageBytes(page) {
    page.pixelWidth=page.canvas.width;page.pixelHeight=page.canvas.height;
    const blob=await new Promise((resolve,reject)=>page.canvas.toBlob(v=>v?resolve(v):reject(Error('PDF page encoding failed.')),'image/jpeg',.90));
    return new Uint8Array(await blob.arrayBuffer());
  }
  function buildPDF(pages,imgs) {
    const encoder=new TextEncoder();
    const bytes=s=>encoder.encode(s);
    const objects=[
      {text:'<< /Type /Catalog /Pages 2 0 R >>'},
      {text:`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_,i)=>`${3+i*3} 0 R`).join(' ')}] >>`}
    ];
    pages.forEach((p,i)=>{
      const id=3+i*3;
      const {w,h}=p.size;
      const stream=`q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q\n`;
      objects.push({text:`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 ${id+2} 0 R >> >> /Contents ${id+1} 0 R >>`});
      objects.push({prefix:`<< /Length ${bytes(stream).length} >>\nstream\n`,binary:bytes(stream),suffix:'endstream'});
      objects.push({prefix:`<< /Type /XObject /Subtype /Image /Width ${p.pixelWidth} /Height ${p.pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgs[i].length} >>\nstream\n`,binary:imgs[i],suffix:'\nendstream'});
    });
    const chunks=[];let length=0;const offsets=[0];
    const write=b=>{chunks.push(b);length+=b.length;};
    const str=s=>write(bytes(s));
    str('%PDF-1.4\n%G8Code A4 report\n');
    objects.forEach((o,i)=>{
      offsets.push(length);str(`${i+1} 0 obj\n`);
      if(o.text)str(o.text+'\n');
      else{str(o.prefix);write(o.binary);str('\n'+o.suffix+'\n');}
      str('endobj\n');
    });
    const xref=length;
    str(`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`);
    offsets.slice(1).forEach(x=>str(`${String(x).padStart(10,'0')} 00000 n \n`));
    str(`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob(chunks,{type:'application/pdf'});
  }
  async function makeBlob(raw,onProgress) {
    if(!raw || !Array.isArray(raw.sections) || !raw.sections.length)throw Error('Select at least one section.');
    if(!raw.sections.some(s=>s.tasks.length))throw Error('No published tasks are assigned to those sections.');
    const orderedSections=raw.sections.map(section=>{
      const indexes=section.tasks.map((_,i)=>i).sort((i,j)=>taskOrderCompare(section.tasks[i],section.tasks[j]));
      return {...section,tasks:indexes.map(i=>section.tasks[i]),
        rows:section.rows.map(row=>({...row,cells:indexes.map(i=>row.cells[i] ?? null)}))};
    });
    const report={...raw,sections:orderedSections,
      scale:2.5,generatedAt:currentManila(),statusLabel:({all:'All Students',missing:'Not Submitted',submitted:'With Submissions'})[raw.filter]||'All Students'};

    // The older exporter held EVERY full-resolution page canvas in memory,
    // then stopped at an arbitrary 250 pages. A tiny first pass gives the
    // exact page count (including legends and student rows), so each final
    // page can be numbered, JPEG-encoded, and released in small batches.
    const preview={...report,scale:0.12};
    const preflight=[];
    if(preview.includeSummary)summaryPage(preview,preflight);
    if(preview.mode==='detailed')detailedPages(preview,preflight);
    else matrixPages(preview,preflight);
    const totalPages=preflight.length;
    preflight.forEach(p=>{p.canvas.width=1;p.canvas.height=1;});
    if(!totalPages)throw Error('No printable report pages were created.');
    // Larger detailed reports use a modest resolution to keep mobile memory
    // stable. A4 dimensions, task values, and printed fonts do not change.
    report.scale=totalPages>200?1.8:totalPages>80?2.1:2.5;
    const images=[],pageInfo=[];
    let completed=0;
    async function savePages(pages) {
      footerNumbers(pages,completed,totalPages);
      for(const page of pages){
        const encoded=await imageBytes(page);
        images.push(encoded);
        pageInfo.push({size:page.size,pixelWidth:page.pixelWidth,pixelHeight:page.pixelHeight});
        page.canvas.width=1;page.canvas.height=1;
        completed++;
        if(onProgress)onProgress(completed,totalPages);
      }
    }
    if(report.includeSummary){
      const summaryPages=[];summaryPage(report,summaryPages);
      await savePages(summaryPages);
    }
    for(const section of report.sections){
      if(report.mode==='detailed' && section.tasks.length){
        for(let i=0;i<section.tasks.length;i++){
          const one={...section,tasks:[section.tasks[i]],
            rows:section.rows.map(row=>({...row,cells:[row.cells[i]]})),
            originalTaskNumber:i+1,originalTaskTotal:section.tasks.length};
          const segment=[];detailedPages({...report,sections:[one]},segment);
          await savePages(segment);
        }
      }else{
        const segment=[];
        if(report.mode==='detailed')detailedPages({...report,sections:[section]},segment);
        else matrixPages({...report,sections:[section]},segment);
        await savePages(segment);
      }
    }
    if(completed!==totalPages)throw Error('PDF pagination changed while rendering. Please retry.');
    return buildPDF(pageInfo,images);
  }
  async function download(report,onProgress) {
    const pdf=await makeBlob(report,onProgress);
    const href=URL.createObjectURL(pdf);
    const a=document.createElement('a');
    const ts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()).replace(/\//g,'-');
    a.href=href;a.download=`G8CODE_Task_Monitor_${report.mode==='detailed'?'Detailed':report.mode==='fit'?'One_Page':'Complete'}_${ts}.pdf`;
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(href),60000);
    return {bytes:pdf.size};
  }
  window.G8CodeTaskMonitorPDF=Object.freeze({makeBlob,download});
})();
