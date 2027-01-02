/* G8Code V129 shared source-only rubric evaluator. Source inspection only; never intentionally executes student JS or requests external resources. */
(function(root){'use strict';
const rubricLevels=[{key:'excellent',label:'Excellent'},{key:'good',label:'Good'},{key:'fair',label:'Fair'},{key:'needsImprovement',label:'Needs Improvement'}];
const defaultLevelDescriptions={excellent:'Complete, correct, and well-organized work.',good:'Mostly complete with minor mistakes or missing details.',fair:'Partially complete but needs more improvement.',needsImprovement:'Incomplete or does not meet the requirement yet.'};
const clean=v=>String(v??'').replace(/<!--[\s\S]*?-->/g,'');
const norm=v=>String(v??'').replace(/\s+/g,' ').trim();
function normalize(c){const pts=Object.values(c.levels||{}).map(v=>Number(v?.points)).filter(Number.isFinite);const points=Math.max(0,Number(c.points)||Number(c.maxPoints)||0,...pts,1);const defaults=[points,Math.round(points*.75),Math.round(points*.5),0];return {...c,title:c.title||c.name||'Untitled criterion',rule:c.rule||'smart_rubric',points,levels:Object.fromEntries(rubricLevels.map(({key,label},i)=>[key,{label,description:String(c.levels?.[key]?.description||defaultLevelDescriptions[key]).trim(),points:c.levels?.[key]?.points!=null&&c.levels[key].points!==''&&Number.isFinite(Number(c.levels[key].points))?Number(c.levels[key].points):defaults[i]}]))};}
function empty(files){return !['html','css','js'].flatMap(l=>files(l).map(x=>x[1])).join('\n').replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g,'').replace(/(^|\n)\s*\/\/[^\n]*/g,'').trim();}
function create(store,rubric){const maps={html:store.pages,css:store.cssFiles,js:store.jsFiles};const files=l=>Object.entries(maps[l]||{[l==='html'?'index.html':l==='css'?'style.css':'script.js']:store[l]||''}).map(([n,v])=>[n,String(v||'')]);
 const docs=files('html').filter(([,v])=>clean(v).trim()).map(([name,v])=>{const source=clean(v);return {name,source,doc:new DOMParser().parseFromString(source,'text/html')};});
 const criteria=(rubric?.criteria||[]).map(normalize);const descriptions=new Map();for(const [i,c] of criteria.entries())for(const {key} of rubricLevels){const d=norm(c.levels[key].description).toLowerCase();if(d.length>35&&!Object.values(defaultLevelDescriptions).map(x=>x.toLowerCase()).includes(d)){const entries=descriptions.get(d)||[];entries.push({i,key});descriptions.set(d,entries);}}
 const duplicates=criteria.map((c,i)=>rubricLevels.flatMap(({key})=>{const d=norm(c.levels[key].description).toLowerCase();return (descriptions.get(d)||[]).some(x=>x.i!==i&&x.key===key)?[key]:[];}));
 const result=(key,evidence,checks=[],verified=!!key)=>({key,evidence,checks,verified});
 const check=(label,passed,filename='')=>({label,passed,filename,line:0});
 const missing=checks=>checks.filter(c=>!c.passed).map(c=>c.label);
 const tags=s=>[...s.matchAll(/<([a-z][\w-]*)\b[^>]*>/gi)].map(m=>m[1].toLowerCase());
 // Strictly explicit nesting check; unsupported optional-close patterns remain review-only.
 function balanced(source,doc){const stack=[],pairs=[];const voids=new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));const raw=source.replace(/(<(?:script|style|textarea|title)\b[^>]*>)[\s\S]*?(<\/(?:script|style|textarea|title)\s*>)/gi,'$1$2');for(const m of raw.matchAll(/<(\/?)([a-z][\w:-]*)\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi)){const t=m[2].toLowerCase();if(m[1]){if(voids.has(t)||stack.pop()!==t)return false;}else{pairs.push(t+'@'+(stack[stack.length-1]||''));if(!voids.has(t))stack.push(t);}}if(stack.length)return false;const actual=[...doc.querySelectorAll('*')].map(el=>el.localName+'@'+(el.parentElement?.localName||''));return JSON.stringify(pairs.sort())===JSON.stringify(actual.sort());}
 const hrefs=t=>[...new Set([...t.matchAll(/#[a-zA-Z][\w-]*/g)].map(m=>m[0]))];
 function anchors(doc,expected){return expected.map(h=>check('Navigation href '+h+' connects to exactly one target', [...doc.querySelectorAll('nav a[href]')].filter(a=>a.getAttribute('href')===h).length===1&&[...doc.querySelectorAll('[id]')].filter(el=>el.id===h.slice(1)).length===1));}
 function structure(c,t){if(!/^complete html5? structure present\b/i.test(t)||! /required containers/i.test(t)||! /nested/i.test(t))return null;
  const required=[...new Set(tags(t))];if(!required.length||!/<html\b/i.test(t)||!/^(?:complete html5? structure present:[\s\S]+?properly closed tags[^.]*\.\s*contains required containers:[\s\S]+?\.\s*code is properly arranged and nested\.?)$/i.test(t))return null;const checks=[];for(const d of docs){for(const tag of required){const sourceHas=new RegExp('<'+tag+'\\b','i').test(d.source);const node=d.doc.querySelector(tag);checks.push(check('Required <'+tag+'>',sourceHas&&!!node,d.name));}if(/<!doctype html>/i.test(t))checks.push(check('Explicit HTML5 doctype',/^\s*<!doctype\s+html\s*>/i.test(d.source),d.name));const lang=t.match(/<html\s+lang=["']([^"']+)["']/i);if(lang)checks.push(check('HTML language '+lang[1],d.doc.documentElement.lang===lang[1],d.name));checks.push(check('Explicit opening/closing tags are balanced',balanced(d.source,d.doc),d.name));checks.push(check('Explicit head and body are inside HTML in correct order',/<html\b[^>]*>\s*<head\b[^>]*>[\s\S]*?<\/head\s*>\s*<body\b[^>]*>[\s\S]*?<\/body\s*>\s*<\/html\s*>\s*$/i.test(d.source),d.name));checks.push(check('Required containers are in document body',required.filter(x=>!['html','head','body','title','meta','link'].includes(x)).every(x=>d.doc.body.querySelector(x)),d.name));}
  return result(checks.length&&!missing(checks).length?'excellent':null,missing(checks).length?'Review: '+missing(checks).join('; '):'Explicit required HTML elements, language, doctype and balanced nesting verified in saved source.',checks);
 }
 function navigation(c,t){if(!/header contains all required elements/i.test(t)||! /navigation contains exactly/i.test(t))return null;const expected=hrefs(t), count=t.match(/exactly\s+(\d+|five|four|three|two|six)\s+<a>/i);const n=count?({five:5,four:4,three:3,two:2,six:6}[count[1].toLowerCase()]||Number(count[1])):0;if(!n||expected.length!==n||docs.length!==1)return null;const {doc,name}=docs[0],h=doc.querySelector('header'), checks=[];
  const required=[...new Set(tags(t))].filter(tag=>tag!=='a');for(const tag of required)checks.push(check('Header contains <'+tag+'>',tag==='header'?!!h:!!h?.querySelector(tag),name));
  const src=t.match(/<img\s+src=["']([^"']+)["']/i),alt=t.match(/\balt=["']([^"']*)["']/i),title=t.match(/exact text\s+["“]([^"”]+)["”]/i);
  if(!src||!alt||!title)return null;const imgs=[...(h?.querySelectorAll('figure img')||[])];checks.push(check('Required image source and alt on same image',imgs.some(el=>el.getAttribute('src')===src[1]&&el.getAttribute('alt')===alt[1]),name));checks.push(check('Exact H1 title',norm(h?.querySelector('h1')?.textContent)===norm(title[1]),name));checks.push(check('Nonempty header description',!!norm(h?.querySelector('p')?.textContent),name));checks.push(check('Exactly '+n+' navigation links',doc.querySelectorAll('nav a').length===n,name));
  const aChecks=anchors(doc,expected);checks.push(...aChecks);const failures=missing(checks);const good=c.levels.good.description;
  if(!failures.length)return result('excellent','All explicit header requirements and internal destinations verified in source; external image loading not tested.',checks);
  if(failures.length===1&&aChecks.some(x=>!x.passed)&&/one href or label error/i.test(good)&&doc.querySelectorAll('nav a').length===n)return result('good','One required internal navigation destination is incorrect: '+failures[0]+'.',checks);
  return result(null,'Review: '+failures.join('; '),checks);
 }
 function content(c,t,dup){if(!/<main>/i.test(t)||! /contains exactly/i.test(t)||! /<section>/i.test(t)||! /<article>/i.test(t))return null;const checks=[];const ids=[...new Set([...t.matchAll(/\bid=["']([^"']+)["']/g)].map(m=>m[1]))];if(!ids.length||docs.length!==1)return null;const {doc,name}=docs[0];checks.push(check('Main contains exactly '+ids.length+' sections',doc.querySelectorAll('main section').length===ids.length,name));for(const id of ids){const sections=[...doc.querySelectorAll('main section')].filter(x=>x.id===id);const a=sections[0]?.querySelector('article');checks.push(check('Section #'+id+' has unique ID and article',sections.length===1&&!!a,name));checks.push(check('Section #'+id+' has H2 and paragraph',!!norm(a?.querySelector('h2')?.textContent)&&!!norm(a?.querySelector('p')?.textContent),name));}
 if(/<ul>/i.test(t)&&/<li>/i.test(t)){const listTitle=t.match(/(?:^|[.]\s*)([^.<>]+?)\s+contains\s+<ul>/i)?.[1]?.trim();const sections=[...doc.querySelectorAll('main section')].filter(sec=>!listTitle||norm(sec.querySelector('h2')?.textContent).toLowerCase()===listTitle.toLowerCase());checks.push(check('Required unordered list with multiple items'+(listTitle?' in '+listTitle:''), sections.some(sec=>[...sec.querySelectorAll('article ul')].some(el=>el.querySelectorAll('li').length>=2)),name));}checks.push(...anchors(doc,ids.map(x=>'#'+x)));const fails=missing(checks);return result(!dup.length&&!fails.length?'excellent':null,[dup.length?'Rubric warning: duplicated '+dup.join(', ')+' description in another criterion; duplicated wording makes this an estimate.':'',fails.length?'Review: '+fails.join('; '):'Explicit section and link checks passed.'].filter(Boolean).join(' '),checks);
 }
 // Parse only explicit selector: property:value groups. No invented required property list.
 function css(c,t){if(!/external css connected/i.test(t)||! /required selectors and properties/i.test(t)||docs.length!==1)return null;const link=t.match(/href=["']([^"']+)["']/i), groups=[...t.matchAll(/(?:^|[;,:]\s*|\.\s*)([a-z][\w-]*)\s*:\s*(?=[a-z][\w-]*\s*:)/gi)];if(!link||!groups.length)return null;const {doc,name}=docs[0];const file=files('css').find(([n])=>n===link[1]||'./'+n===link[1]);const checks=[check('External stylesheet '+link[1],!!file&&[...doc.querySelectorAll('link[rel~="stylesheet" i]')].some(el=>el.getAttribute('href')===link[1]),name)];if(!checks[0].passed)return result(null,'Required stylesheet connection missing or cannot be verified.',checks);
 if(doc.querySelector('script,style,[style]')||files('js').some(([,v])=>v.trim())||doc.querySelectorAll('link[rel~="stylesheet" i]').length!==1||/@|\b(?:var\(|all\s*:)/i.test(file[1]))return result(null,'Complex cascade or dynamic styling requires review.',checks);
 try{const sheet=new CSSStyleSheet();sheet.replaceSync(file[1]);const rules=[...sheet.cssRules];if(rules.some(r=>!r.selectorText||!r.style))return result(null,'Complex CSS rules require review.',checks);
 const canonical=(p,v)=>{const st=document.createElement('span').style;st.setProperty(p,v);let x=st.getPropertyValue(p);if(!x)return '';if(/color|^background$/.test(p)){const col=st.getPropertyValue(p==='background'?'background-color':p);if(col&&/^(?:inherit|initial|unset|revert|currentcolor|var\()/i.test(col))return '';if(col&&(!/^background$/.test(p)||!st.backgroundImage||['none','initial'].includes(st.backgroundImage))){const ctx=document.createElement('canvas').getContext('2d');ctx.fillStyle=col;x=ctx.fillStyle;}}return x.replace(/\b0(?:px|em|rem|%)\b/g,'0').replace(/\s+/g,' ').trim().toLowerCase();};
 for(const [i,m] of groups.entries()){const selector=m[1], raw=t.slice(m.index+m[0].length,groups[i+1]?.index??t.length).replace(/[.;,\s]+$/,'');const properties=[...raw.matchAll(/(?:^|[;,]\s*)([a-z][\w-]*)\s*:\s*([^;,]+)/gi)];if(!properties.length)return null;const elements=[...doc.querySelectorAll(selector)];for(const prop of properties){const p=prop[1],wanted=canonical(p,prop[2].trim());if(!wanted)return result(null,'Unsupported rubric CSS value: '+p+': '+prop[2],checks);let ambiguous=false;const ok=elements.length>0&&elements.every(el=>{const matching=rules.filter(r=>el.matches(r.selectorText));const expectedStyle=document.createElement('span').style;expectedStyle.setProperty(p,prop[2].trim());const components={background:['background-color','background-image','background-position','background-size','background-repeat','background-origin','background-clip','background-attachment'],margin:['margin-top','margin-right','margin-bottom','margin-left'],padding:['padding-top','padding-right','padding-bottom','padding-left'],'border-radius':['border-top-left-radius','border-top-right-radius','border-bottom-left-radius','border-bottom-right-radius']}[p]||[];const values=matching.map(r=>r.style.getPropertyValue(p)).filter(Boolean).map(v=>canonical(p,v));if(new Set(values).size>1||matching.some(r=>components.some(part=>{const v=r.style.getPropertyValue(part), exp=expectedStyle.getPropertyValue(part);return v&&exp&&canonical(part,v)!==canonical(part,exp);}))) {ambiguous=true;return false;}return values.length>0&&values[0]===wanted;});if(ambiguous)return result(null,'Conflicting CSS declarations require cascade verification: '+selector+' '+p,checks);checks.push(check(selector+' { '+p+': '+prop[2].trim()+' }',ok,file[0]));}}
 const fails=missing(checks);return result(!fails.length?'excellent':null,fails.length?'Review: '+fails.join('; '):'All '+(checks.length-1)+' explicitly listed selector/property checks match applicable CSS declarations. Static source only.',checks);
 }catch(_){return result(null,'CSS parsing or selector matching requires review.',checks);}}
 function evaluate(c,index){c=normalize(c);const dup=duplicates[index]||[];const t=c.levels.excellent.description;if(c.points<0||rubricLevels.some(({key})=>c.levels[key].points<0||c.levels[key].points>c.points))return result(null,'Invalid rubric points.');if(empty(files))return result('needsImprovement','No non-comment source code found. Lowest defined rubric level.');if(!docs.length)return result(null,'No nonempty HTML source; review the required files.');
 const specialized=structure(c,t)||navigation(c,t)||content(c,t,dup)||css(c,t);if(specialized){if(dup.length && !(/header contains all required elements/i.test(t)&&specialized.key))return {...specialized,key:null,verified:false,evidence:'Rubric warning: duplicated level description ('+dup.join(', ')+'). '+specialized.evidence};return dup.length?{...specialized,evidence:specialized.evidence+' Rubric note: a level description is duplicated in another criterion.'}:specialized;}
 if(dup.length)return result(null,'Rubric warning: duplicated level description ('+dup.join(', ')+'). Estimate may be uncertain.');
 if(/all links work|final appearance|webpage successfully displays|final output quality/i.test(t+' '+c.title)){const expected=[...new Set(criteria.flatMap(x=>/navigation contains exactly/i.test(x.levels.excellent.description)?hrefs(x.levels.excellent.description):[]))];const checks=docs.length===1?anchors(docs[0].doc,expected):[];const linked=criteria.map((x,i)=>({x,i})).filter(({x})=>/complete html5? structure present|header contains all required elements|external css connected|<main> contains exactly/i.test(x.levels.excellent.description));for(const {x,i} of linked){const a=structure(x,x.levels.excellent.description)||navigation(x,x.levels.excellent.description)||content(x,x.levels.excellent.description,duplicates[i])||css(x,x.levels.excellent.description);if(a?.checks?.length)checks.push(...a.checks.filter(ch=>!ch.label.startsWith('Navigation href')));}return result(null,'Rendered output, external resources and behavior not tested.'+(missing(checks).length?' Source issues: '+missing(checks).join('; '):' Source checks only.'),checks);}
 return narrow(c,docs,files);
 }
 return {evaluate,criteria};}
 function fingerprint(store,rubric){const files=['pages','cssFiles','jsFiles'].map(k=>Object.entries(store[k]||{}).map(([n,v])=>[n,String(v||'')]).sort(([a],[b])=>a<b?-1:a>b?1:0));const criteria=(rubric?.criteria||[]).map(raw=>{const c=normalize(raw);return {title:c.title,points:c.points,rule:c.rule,target:String(c.target||''),levels:c.levels};});const text=JSON.stringify({version:129,id:String(rubric?.id||''),title:String(rubric?.title||''),description:String(rubric?.description||''),term:String(rubric?.term||'TERM_1').toUpperCase().replace(/^TERM([123])$/,'TERM_$1'),passingScore:Number(rubric?.passingScore)||75,criteria,files});let hash=2166136261;for(let i=0;i<text.length;i++){hash^=text.charCodeAt(i);hash=Math.imul(hash,16777619);}return (hash>>>0).toString(36);}
 // Estimates are not verified outcomes. Use explicit failed checks where available;
 // never award Excellent on unsupported evidence. Generic prose has a disclosed Fair
 // fallback for nonempty submissions, not a fabricated claim of requirement completion.
 function estimatedLevel(c,a,store){
  const checks=a.checks||[], passed=checks.filter(x=>x.passed).length, failed=checks.length-passed;
  const text=c.levels.excellent.description+' '+c.title;
  const output=/all links work|final appearance|webpage successfully displays|final output quality/i.test(text);
  const css=/external css connected/i.test(text)&&/required selectors and properties/i.test(text);
  const hasCode=['pages','cssFiles','jsFiles'].some(k=>Object.values(store[k]||{}).some(v=>String(v||'').replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g,'').trim()));
  let key='fair', reason='Rubric is not fully machine-verifiable; Fair is a low-confidence fallback, not proof of partial completion.';
  if(!hasCode){key='needsImprovement';reason='No saved source evidence.';}
  else if(css&&checks.length&&checks[0].label.startsWith('External stylesheet')&&!checks[0].passed){key='needsImprovement';reason='Required external stylesheet connection is missing.';}
  else if(checks.length>1){
   if(!passed){key='needsImprovement';reason='None of the explicit source checks passed.';}
   else if(failed<=2&&passed/checks.length>=0.65){key='good';reason='Most explicit source checks passed; '+failed+' failed. Estimated rubric level.';}
   else if(css&&failed<=3&&/1[–—-]3 properties|one to three properties/i.test(c.levels.good.description)&&passed/checks.length>=0.65){key='good';reason='One to three required CSS properties are missing or incorrect.';}
   else if(passed/checks.length<0.35){key='needsImprovement';reason='Few explicit source checks passed.';}
   else {key='fair';reason='Some explicit source checks passed; '+failed+' failed. Estimated rubric level.';}
   if(output)reason+=' Output has not been executed or visually verified.';
  }
  return {key,reason,confidence:checks.length>1?'medium':'low'};
 }
 const assessmentCache=new Map();let cacheChars=0;
 function assess(store,rubric){
  const cacheKey=JSON.stringify([store,rubric]);const cached=assessmentCache.get(cacheKey);if(cached){assessmentCache.delete(cacheKey);assessmentCache.set(cacheKey,cached);return JSON.parse(cached);}
  const ctx=create(store,rubric);const results=ctx.criteria.map((c,i)=>{const a=ctx.evaluate(c,i);const invalid=/^Invalid rubric points/.test(a.evidence||'');const estimate=!a.key&&!invalid?estimatedLevel(c,a,store):null;const key=a.key||estimate?.key||null,level=key?c.levels[key]:null,earned=level?level.points:0;return {...c,earned,progress:level&&c.points?earned/c.points:0,levelKey:key||'unreviewed',levelLabel:level?.label||'Invalid rubric',levelDescription:level?.description||'',passed:!!level&&['excellent','good'].includes(key),needsReview:!level,verified:!!a.verified,provisional:!!estimate,confidence:estimate?.confidence||(a.verified?'high':'low'),evidence:[a.evidence,estimate?.reason].filter(Boolean).join(' '),checks:a.checks||[],improvement:estimate?'Automatic estimate; exact performance may differ.':level?'':'Correct the rubric configuration.'};});
  const possible=results.reduce((n,x)=>n+x.points,0),score=Math.round(results.reduce((n,x)=>n+x.earned,0)*100)/100,unresolved=results.filter(x=>x.needsReview).length,estimated=results.filter(x=>x.provisional).length,percent=possible?Math.round(score/possible*100):0,needsReview=unresolved>0||!results.length;const out={results,score,possible,percent,unresolved,estimated,provisional:estimated>0,needsReview,passed:!needsReview&&percent>=Number(rubric.passingScore??75),assessmentVersion:129,feedback:needsReview?'Invalid or empty rubric: correct its configuration.':estimated?`${estimated} criterion/criteria are source-based estimates, not verified performance. Automatic score ${score}/${possible}.`:'All rubric levels assigned from available source evidence.'};
  const value=JSON.stringify(out);if(cacheKey.length+value.length<500000){assessmentCache.set(cacheKey,value);cacheChars+=cacheKey.length+value.length;while(assessmentCache.size>40||cacheChars>2000000){const k=assessmentCache.keys().next().value;cacheChars-=k.length+assessmentCache.get(k).length;assessmentCache.delete(k);}}return out;
 }

function narrow(c, docs, files) {
  const result = (ok, evidence) => ({key: ok ? 'excellent' : 'needsImprovement', evidence, verified: true});
  const unknown = evidence => ({key: null, evidence, verified: false});
  if (!docs.length || docs.some(p => !p.doc)) return unknown('HTML could not be parsed. Inspect the source manually.');
  if (empty(files)) return result(false, 'No non-comment source code was found in any saved file.');
  const excellent = String(c.levels?.excellent?.description || '').trim();
  const rule = c.rule;
  const selectors = {has_heading:'h1,h2,h3,h4,h5,h6',has_paragraph:'p',has_button:'button',has_link:'a',has_button_or_link:'button,a',has_image:'img',has_list:'ul,ol'};
  // Source presence is not a runtime test. No automatic grade for vague, composite or dynamic requirements.
  const simple = /^(?:include|add|use|contains?|has|create|display)\s+(?:an?\s+|the\s+)?(?:html\s+)?(?:<)?(h[1-6]|p|paragraph|heading|button|img|image|ul|ol|unordered list|ordered list|a|link|form|input|table|textarea|select)(?:>)?(?:\s+(?:heading|element|tag))?[.!]?$/i.exec(excellent);
  const tagMap = {paragraph:'p',heading:selectors.has_heading,image:'img','unordered list':'ul','ordered list':'ol',link:'a'};
  const generic = excellent === defaultLevelDescriptions.excellent;
  const absent = c.levels?.needsImprovement?.description === defaultLevelDescriptions.needsImprovement || /^(?:no|missing|does not (?:include|contain|use|have)|fails to (?:include|use|add))\b/i.test(String(c.levels?.needsImprovement?.description||''));
  const sourceCount = selector => docs.reduce((n,p)=>n+p.doc.querySelectorAll(selector).length,0);
  // Explicit numerical descriptors: select the highest level whose stated count is met.
  const countDescriptor = /^(?:includes?|contains?|uses?|adds?|has)\s+(?:(at least|exactly)\s+)?(\d+)\s+(paragraphs?|headings?|h[1-6](?:\s+tags?)?|list items?|images?|buttons?|links?)[.!]?$/i;
  const countTag = term => ({paragraph:'p',heading:selectors.has_heading,'list item':'li',image:'img',button:'button',link:'a'})[term.toLowerCase().replace(/s$/,'')] || term.toLowerCase().split(' ')[0];
  const countSpec = countDescriptor.exec(excellent);
  if (countSpec) {
    const selector=countTag(countSpec[3]);
    const count=sourceCount(selector);
    for (const {key} of rubricLevels) {
      const description=String(c.levels?.[key]?.description||''); const spec=countDescriptor.exec(description);
      if (spec && countTag(spec[3])===selector) {
        if (spec[1]?.toLowerCase()==='at least'?count>=Number(spec[2]):count===Number(spec[2])) return {key,evidence:`${count} ${selector} element(s) across saved HTML files; matches ${description}`,verified:true};
      } else if (key==='needsImprovement' && /^no\s+/i.test(description) && count===0) return result(false,`No ${selector} elements found.`);
      else return unknown(`${count} ${selector} element(s) found. Rubric level “${key}” requires interpretation.`);
    }
    return unknown(`${count} ${selector} element(s) found; no explicit level matched.`);
  }
  if (generic && ['html_contains','css_contains','js_contains'].includes(rule) && String(c.target||'').trim()) {
    const lang=rule.split('_')[0], target=String(c.target).trim();
    const found=files(lang).filter(([,source])=>source.replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g,'').includes(target));
    return found.length ? result(true,`Explicit source target “${target}” found in ${found.map(([name])=>name).join(', ')}. Presence only.`) : absent ? result(false,`Explicit source target “${target}” was not found.`) : unknown('Target not found; choose the applicable rubric level.');
  }
  if (generic && rule==='full_html_structure') {
    const complete=docs.every(p=>/^\s*<!doctype\s+html[^>]*>/i.test(p.source)&&['html','head','title','body'].every(tag=>new RegExp('<'+tag+'\\b[^>]*>','i').test(p.source)&&new RegExp('</'+tag+'\\s*>','i').test(p.source))&&p.doc.title.trim());
    return complete ? result(true,'Every saved HTML page has an explicit doctype, html, head, title and body.') : unknown('One or more saved HTML pages lack the requested explicit document structure. Review the applicable partial-credit level.');
  }
  if (simple || (selectors[rule] && (generic || /^\s*(?:excellent|fully meets the criterion|meets all requirements)?\.?\s*$/i.test(excellent)))) {
    const selector = simple ? (tagMap[simple[1].toLowerCase()] || simple[1].toLowerCase()) : selectors[rule];
    const matches = docs.filter(p => p.doc.querySelector(selector));
    if (matches.length) return result(true, `Source element ${selector} found in ${matches.map(p=>p.name).join(', ')}. This verifies presence only.`);
    if (absent) return result(false, `No ${selector} element found in the saved HTML files.`);
    return unknown(`No ${selector} element found. Choose the applicable rubric level.`);
  }
  const color = /^(?:apply|set|use)\s+(?:the\s+)?(?:text\s+)?color\s*(?::|to)?\s*([#\w]+|rgba?\([^)]*\))\s+(?:to|on|for)\s+(?:the\s+)?(h[1-6]|p|body|a|button)(?:\s+heading)?[.!]?$/i.exec(excellent);
  if (color) {
    // The app preview combines all CSS files. Only simple, unambiguous declarations are auto-verified.
    const target = color[2].toLowerCase(); const expected = document.createElement('span').style; expected.color = color[1];
    if (!expected.color || docs.length !== 1) return unknown('Color requirement needs review across pages or unsupported value.');
    const doc = docs[0].doc, elements = [...doc.querySelectorAll(target)];
    const css = [...files('css').map(([,v])=>v), ...[...doc.querySelectorAll('style')].map(e=>e.textContent)].join('\n').replace(/\/\*[\s\S]*?\*\//g,'');
    if (!elements.length) return absent ? result(false,`No ${target} element found.`) : unknown(`No ${target} element found.`);
    if (/@|\ball\s*:/i.test(css) || [...doc.querySelectorAll('link[rel~="stylesheet" i]')].some(el=>!files('css').some(([name])=>name===el.getAttribute('href')||'./'+name===el.getAttribute('href'))) || doc.querySelector('[style], script') || files('js').some(([,v])=>v.trim())) return unknown('Cascade, inline style, external stylesheet or script requires manual verification.');
    try {
      const sheet = new CSSStyleSheet(); sheet.replaceSync(css);
      const rules = [...sheet.cssRules];
      if (rules.some(r=>!r.selectorText || !r.style)) return unknown('Complex CSS rules require manual review.');
      const values = elements.map(el=>rules.filter(r=>el.matches(r.selectorText)&&r.style.color).map(r=>r.style.color));
      const normalizeColor=value=>{const ctx=document.createElement('canvas').getContext('2d');if(!ctx || /^(?:inherit|initial|unset|revert|currentcolor|var\()/i.test(value))return null;ctx.fillStyle='#010203';ctx.fillStyle=value;const first=ctx.fillStyle;ctx.fillStyle='#040506';ctx.fillStyle=value;return first===ctx.fillStyle?first:null;};
      const normalizedExpected=normalizeColor(expected.color);
      if (normalizedExpected && values.every(v=>v.length===1 && normalizeColor(v[0])===normalizedExpected)) return result(true, `Matching color declaration ${expected.color} applies to every ${target} in ${docs[0].name}; static source evidence only.`);
      return unknown(`Expected ${expected.color} on ${target}. No single unambiguous matching declaration was verified.`);
    } catch (_) { return unknown('CSS parser or selector verification unavailable.'); }
  }
  return unknown('This rubric description needs interpretation, output verification, or functional testing. No automatic level was assigned.');
}
root.G8RubricAssessment=Object.freeze({create,assess,fingerprint,version:129});
})(globalThis);
