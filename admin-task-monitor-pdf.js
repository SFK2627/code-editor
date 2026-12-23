/* G8Code Task Monitor: standalone A4 PDF generator, no remote dependencies.
   Browser canvas renders Unicode student names, and a small PDF image writer
   embeds each page. Data stays in memory; no data is uploaded to a service. */
(() => {
  'use strict';
  const WIDE = { w: 841.89, h: 595.28, orientation: 'landscape' };
  const TALL = { w: 595.28, h: 841.89, orientation: 'portrait' };
  const COLORS = {ink:'#182438', muted:'#617086', line:'#dbe2ed', paper:'#ffffff', soft:'#f3f6fa', navy:'#172b4d', blue:'#3567bb', green:'#136b50', red:'#a43744', amber:'#916000'};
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
  function footerNumbers(pages) {
    pages.forEach((p,i)=>{
      if(p.matrixCompact){
        line(p.g,MATRIX.margin,p.size.h-26,p.size.w-2*MATRIX.margin);
        text(p.g,'Printed '+p.matrixGenerated,MATRIX.margin,p.size.h-20,7,COLORS.muted);
        text(p.g,`Page ${i+1} of ${pages.length}`,p.size.w-MATRIX.margin,p.size.h-20,7.5,COLORS.muted,true,'right');
      }else{
        text(p.g,`Page ${i+1} of ${pages.length}`,p.size.w-34,p.size.h-28,8,COLORS.muted,true,'right');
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
  const MATRIX = {margin:25,headY:59,bottom:564,minRow:8.8,maxRow:11.6,totalH:16,maxTasks:8};
  function matrixWidths(taskCount,showDone,compact=false) {
    // Keep DONE and MISSING together at the far right, on the last task page only.
    const number=19,done=showDone?44:0,missing=showDone?48:0;
    const name=compact?(taskCount>=12?201:taskCount>=8?218:235):(taskCount>=7?225:taskCount>=5?238:255);
    const available=WIDE.w-MATRIX.margin*2-number-name-done-missing;
    return [number,name,...Array.from({length:taskCount},()=>available/taskCount),...(showDone?[done,missing]:[])];
  }
  function matrixHeaderSettings(g,chosen,widths,codes=null) {
    const size=codes?7.3:chosen.length>=7?6.8:chosen.length>=5?7.1:7.6;
    const leading=size*1.15;
    const lines=chosen.map((task,i)=>codes? [codes[i]]:wrap(g,displayTaskTitle(task.title),widths[i+2]-9,size,true));
    const height=codes?23:Math.max(25,Math.ceil(9+Math.max(1,...lines.map(a=>a.length))*leading));
    return {size,leading,lines,height};
  }
  function matrixColumns(g,x,y,widths,header,showDone) {
    box(g,x,y,widths.reduce((a,b)=>a+b,0),header.height,COLORS.navy);
    const columns=[['#'],['STUDENT NAME'],...header.lines,...(showDone?[['DONE'],['MISSING']]:[])];
    let left=x;
    columns.forEach((lines,i)=>{
      const w=widths[i],center=i!==1;
      const fs=i===1?8:i===0?7:showDone && i>=widths.length-2?7:header.size;
      const leading=i===1?9:header.leading;
      const top=y+(header.height-lines.length*leading)/2;
      lines.forEach((v,j)=>text(g,v,center?left+w/2:left+7,top+j*leading,fs,'#fff',true,center?'center':'left'));
      left+=w;
    });
    return y+header.height;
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
  function reportStatus(cell) {return maybeRowStatus(cell);}
  function renderMatrixTable(page,section,report,rows,offset,chosen,indices,withDone,widths,header,rowHeight) {
    const {g}=page,M=MATRIX.margin;
    matrixFront(page,section,report);
    let y=matrixColumns(g,M,MATRIX.headY,widths,header,withDone);
    const fullWidth=WIDE.w-2*M,bodyFont=Math.min(8.2,Math.max(6.3,rowHeight-1.6));
    if(!rows.length)text(g,'No students match this submission filter.',M+6,y+13,9,COLORS.muted);
    rows.forEach((r,i)=>{
      if(i%2)box(g,M,y,fullWidth,rowHeight,COLORS.soft);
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
        const doneWidth=widths[widths.length-2];
        const missingWidth=widths[widths.length-1];
        text(g,`${completed}/${assigned.length}`,x+doneWidth/2-(full?4:0),baseline,bodyFont,COLORS.ink,true,'center');
        if(full)completionCheck(g,x+doneWidth-8.1,baseline+bodyFont*.51);
        text(g,missing,x+doneWidth+missingWidth/2,baseline,bodyFont,
          missing>0?COLORS.red:COLORS.green,true,'center');
      }
      if(report.rowBorders){
        drawStudentRowBorder(g,M,y,fullWidth,rowHeight,M+widths[0]+widths[1]);
      }else{line(g,M,y+rowHeight,fullWidth,'#e6ebf1');}
      y+=rowHeight;
    });
    if(y+MATRIX.totalH>MATRIX.bottom+.2)throw Error('A4 report would overflow the page. Use fewer selected tasks.');
    box(g,M,y,fullWidth,MATRIX.totalH,'#e3ebf5');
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
      const doneWidth=widths[widths.length-2],missingWidth=widths[widths.length-1];
      text(g,`${allComplete}/${rows.length}`,x+doneWidth/2,y+3.5,7,COLORS.navy,true,'center');
      text(g,totalMissing,x+doneWidth+missingWidth/2,y+3.5,7,
        totalMissing>0?COLORS.red:COLORS.green,true,'center');
    }
    return y+MATRIX.totalH;
  }
  function taskCodeList(tasks) {
    const counts={W:0,P:0,O:0};
    return tasks.map(t=>{
      const group=t.categoryGroup==='written'?'W':t.categoryGroup==='performance'?'P':'O';
      const explicit=/^\s*[QO]\s*([12])\s*$/i.exec(nameStr(t.title));
      // In the compact report, the first two Other task codes are MT / ET,
      // never O1 / O2. Keep O3+ for additional Other tasks, if any.
      if(group==='O') {
        const ordinal=++counts.O;
        if(explicit)return explicit[1]==='1'?'MT':'ET';
        return ordinal===1?'MT':ordinal===2?'ET':`O${ordinal}`;
      }
      if(explicit)return explicit[1]==='1'?'MT':'ET';
      return group+(++counts[group]);
    });
  }
  function legendShape(g,tasks,codes,colCount,size) {
    const W=WIDE.w-2*MATRIX.margin;
    const gap=11,column=(W-gap*(colCount-1))/colCount;
    const fontSize=size,leading=size*1.16;
    const cells=tasks.map((task,i)=>({code:codes[i],title:displayTaskTitle(task.title),
      lines:wrap(g,displayTaskTitle(task.title),column-30,fontSize,false)}));
    let totalHeight=18;
    for(let i=0;i<tasks.length;i+=colCount){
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
        text(g,c.code,x,y,legend.size,COLORS.navy,true);
        c.lines.forEach((part,k)=>text(g,part,x+27,y+k*legend.leading,legend.size,COLORS.ink));
      });
      y+=height;
    }
  }
  function onePageSection(report,pages,section,rows,metrics) {
    const tasks=section.tasks,codes=taskCodeList(tasks);
    const widths=matrixWidths(tasks.length,true,true);
    const taskWidth=widths[2];
    if(taskWidth<21)throw Error('Too many selected tasks for a readable one-page A4 report. Choose Readable Multi-Page Layout.');
    const header=matrixHeaderSettings(metrics,tasks,widths,codes);
    for(let offset=0;offset<Math.max(1,rows.length);offset+=45){
      const visible=rows.slice(offset,offset+45);
      let best=null;
      for(const fontSize of [7.1,6.8,6.5,6.2]){
        for(let cols=Math.min(2,tasks.length);cols<=Math.min(6,tasks.length);cols++){
          const legend=legendShape(metrics,tasks,codes,cols,fontSize);
          const available=MATRIX.bottom-MATRIX.headY-header.height-MATRIX.totalH-9-legend.totalHeight;
          const rowHeight=Math.min(10.9,visible.length?available/visible.length:10.9);
          if(rowHeight>=7.7){best={legend,rowHeight};break;}
        }
        if(best)break;
      }
      if(!best)throw Error('Full task titles will not fit in a readable one-page legend. Choose Readable Multi-Page Layout or select fewer tasks.');
      const page=canvasPage(WIDE,report.scale);pages.push(page);
      const bottom=renderMatrixTable(page,section,report,visible,offset,tasks,tasks.map((_,i)=>i),true,widths,header,best.rowHeight);
      drawLegend(page.g,bottom+9,best.legend);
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
        const capacity=Math.floor((MATRIX.bottom-MATRIX.headY-h.height-MATRIX.totalH)/MATRIX.minRow);
        if(capacity>=Math.min(45,rows.length)||q===1){
          chosen=candidate;widths=w;header=h;withDone=last;break;
        }
      }
      const capacity=Math.max(1,Math.min(45,Math.floor((MATRIX.bottom-MATRIX.headY-header.height-MATRIX.totalH)/MATRIX.minRow)));
      for(let offset=0;offset<Math.max(1,rows.length);offset+=capacity){
        const visible=rows.slice(offset,offset+capacity);
        const height=visible.length?Math.min(MATRIX.maxRow,(MATRIX.bottom-MATRIX.headY-header.height-MATRIX.totalH)/visible.length):MATRIX.maxRow;
        const page=canvasPage(WIDE,report.scale);pages.push(page);
        renderMatrixTable(page,section,report,visible,offset,chosen,
          chosen.map((_,j)=>first+j),withDone,widths,header,height);
      }
      first+=chosen.length;
    }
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
          y=base(p,{sectionInfo:section,description:`Detailed Task Report  |  Task ${ti+1} of ${section.tasks.length}`},report);
          y+=4;
          y+=wrapText(g,displayTaskTitle(t.title),M,y,size.w-2*M,12,COLORS.navy,true,15)+4;
          y+=wrapText(g,[t.type,t.subject,t.termLabel].filter(Boolean).join(' / '),M,y,size.w-2*M,8.5,COLORS.muted,false,11)+6;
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
    const report={...raw,scale:2.5,generatedAt:currentManila(),statusLabel:({all:'All Students',missing:'Not Submitted',submitted:'With Submissions'})[raw.filter]||'All Students'};
    const pages=[];
    if(report.mode==='detailed')detailedPages(report,pages);
    else matrixPages(report,pages);
    if(pages.length>250)throw Error('The report is too large for a single PDF. Export fewer sections or tasks.');
    footerNumbers(pages);
    const images=[];
    for(let i=0;i<pages.length;i++){
      images.push(await imageBytes(pages[i]));
      pages[i].canvas.width=1;pages[i].canvas.height=1;
      if(onProgress)onProgress(i+1,pages.length);
    }
    return buildPDF(pages,images);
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
