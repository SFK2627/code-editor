/* G8Code smooth navigation: public static document warming only.
 * Never prefetch Firebase data, sign in, restore protected data, or intercept forms.
 * The browser and existing app keep ownership of navigation and authorization.
 */
(()=>{
 'use strict';
 const ROUTES=new Set(['index.html','admin-v2.html','admin-notifications.html','messages.html','announcements.html','editor-v2.html']);
 const ROUTE_ASSETS={"messages.html":["messages.css?v=526-watermark-only-v4c21a","messages-chat-styles.css?v=5-1-discord-actions-20261107","messages.js?v=20261231-v99-perf"],"announcements.html":["announcements.css?v=810-scheduled-publish","announcements-post-modal.css?v=837-mobile-comments-navigation","announcements.js?v=20261231-v99-perf"],"admin-notifications.html":["admin-notifications.css?v=20261108-v11","admin-notifications.js?v=20261231-v99-perf"],"editor-v2.html":["editor-v2.css?v=20261231-v88-seamless","editor-v2-desktop-toolbar.css?v=20261222-unified-v2","editor-v2-desktop-toolbar.js?v=20261222-v18-preview-groups","editor-v2-refinements.css?v=20261222-v20-keyboard-space","editor-v2.js?v=20261231-v99-perf"]};

 const visitedKey='g8code.smooth.visited.v1';
 const navKey='g8code.smooth.destination.v1';
 const studentReturnKey='g8code.smooth.studentHomeReturn.v2';
 const canWarm=location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1';
 const sent=new Set();
 const doc=location.pathname.split('/').pop()||'index.html';
 let destinationAuthUid='';
 // A proven same-tab entry is required before traversing back in browser history.
 // A deep link, reload, login redirect or unrelated tab must never jump to an
 // arbitrary prior site. This marker stores route and UID, never credentials.
 const provenance=(()=>{
  try{
   const item=JSON.parse(sessionStorage.getItem(navKey)||'null');
   sessionStorage.removeItem(navKey);
   const type=performance.getEntriesByType?.('navigation')?.[0]?.type;
   if(type==='reload'||!item||item.path!==doc||!ROUTES.has(item.from)||
      !Number.isFinite(item.at)||Date.now()-item.at>120000||item.at>Date.now()+10000)return null;
   return item;
  }catch(_){return null;}
 })();
 function route(href){
  try{
   const u=new URL(href,location.href);
   if(u.origin!==location.origin||u.pathname.replace(/[^/]*$/,'')!==location.pathname.replace(/[^/]*$/,''))return null;
   const name=u.pathname.split('/').pop()||'index.html';
   return ROUTES.has(name)?{name,url:u}:null;
  }catch(_){return null;}
 }
 function mark(href){
  const found=route(href);if(!found)return;
  // In-page identity is already established by the original Firebase Auth.
  // The opaque UID is a return safety check, never an authorization token.
  let uid='';
  try { uid=String(window.getFirebaseActiveUser?.()?.uid||''); }catch(_){}
  try{sessionStorage.setItem(navKey,JSON.stringify({path:found.name,from:doc,uid,at:Date.now()}));}catch(_){}
 }
 function markStudentHomeReturn(href){
  const target=route(href);
  if(!target||target.name!=='index.html'||target.url.searchParams.get('g8mBack')!=='student' ||
     !['messages.html','announcements.html'].includes(doc)||!destinationAuthUid)return;
  try{
   sessionStorage.setItem(studentReturnKey,JSON.stringify({
    destination:'index.html',source:doc,uid:destinationAuthUid,at:Date.now()
   }));
  }catch(_){}
 }
 function warm(names){
  if(!canWarm||document.visibilityState==='hidden'||navigator.connection?.saveData||/^(slow-2g|2g|3g)$/.test(navigator.connection?.effectiveType||'')||navigator.onLine===false)return;
  const unique=[...new Set(names)].filter(name=>ROUTES.has(name)&&name!==doc&&!sent.has(name));
  if(!unique.length)return;
  unique.forEach(name=>sent.add(name));
  const sw=navigator.serviceWorker?.controller;
  if(sw){
   try{sw.postMessage({type:'G8_WARM_ROUTES',routes:unique});return;}catch(_){}
  }
  // Native prefetch helps the first visit, before a worker controls the page.
  // Only public same-origin HTML documents; it never executes scripts or reads records.
  unique.forEach(name=>{
   for(const url of [name,...(ROUTE_ASSETS[name]||[])]){
    const link=document.createElement('link');link.rel='prefetch';link.href=url;
    // Browsers decide if/when to fetch a hint, without executing its scripts.
    document.head.appendChild(link);
   }
  });
 }
 let hovered=null;
 function candidate(event){
  const a=event.target?.closest?.('a[href]');
  if(!a||a.target&&a.target!=='_self'||a.hasAttribute('download'))return null;
  return route(a.href);
 }
 document.addEventListener('pointerover',event=>{
  if(event.pointerType==='touch')return;
  const target=candidate(event);if(!target)return;
  if(hovered)clearTimeout(hovered);
  hovered=setTimeout(()=>warm([target.name]),100);
 },{passive:true});
 document.addEventListener('focusin',event=>{const target=candidate(event);if(target)warm([target.name]);},{passive:true});
 document.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const target=candidate(event);if(target && !(event.target?.closest?.('a[data-g8code-return]') && canReturnTo(target.url.href)))mark(target.url.href);
 },true);
 function setVerifiedUser(uid){destinationAuthUid=String(uid||'');}
 function canReturnTo(href){
  const target=route(href);
  if(!target||!provenance||provenance.from!==target.name||history.length<=1)return false;
  // A different student can sign into Messages after leaving Home. Never
  // resurrect the previous student's private cached dashboard for them.
  if(['index.html','admin-v2.html'].includes(provenance.from)){
   return Boolean(provenance.uid&&destinationAuthUid&&provenance.uid===destinationAuthUid);
  }
  return true;
 }
 // Return to the *existing* previous app document instead of creating a new
 // index.html. In browsers supporting BFCache, Student/Admin Home restores with
 // its DOM and verified session already active. guardEntries counts only
 // same-document history entries deliberately added by that module.
 function returnTo(href,guardEntries=0){
  if(!canReturnTo(href))return false;
  // BFCache is not guaranteed. If the browser reloads the previous index.html
  // during history.go(), this short-lived verified ticket preserves the intent
  // to resume Student Home instead of showing the Continue/login gate.
  markStudentHomeReturn(href);
  const depth=Math.min(30,Math.max(0,Math.floor(Number(guardEntries)||0)));
  try{
   window.ICT8AppExitGuard?.allowNextUnload?.();
   // On browsers with the Navigation API, locate the actual earlier document,
   // even after opening many in-page post/chat views. No guessing how many
   // history entries were pushed before the Back button was clicked.
   const entries=window.navigation?.entries?.();
   const currentKey=window.navigation?.currentEntry?.key;
   const currentIndex=Array.isArray(entries)?entries.findIndex(item=>item.key===currentKey):-1;
   if(currentIndex>0){
    for(let i=currentIndex-1;i>=0;i--){
     if(route(entries[i].url)?.name===provenance.from){
      history.go(i-currentIndex);
      return true;
     }
    }
   }
   history.go(-(depth+1));
   return true;
  }catch(_){return false;}
 }
 function go(href,replace=false){
  const target=route(href);
  if(!target){console.warn('G8Code navigation only accepts app pages.');return;}
  markStudentHomeReturn(target.url.href);
  mark(target.url.href);
  try{window.ICT8AppExitGuard?.allowNextUnload?.();}catch(_){}
  if(replace)location.replace(target.url.href);else location.assign(target.url.href);
 }
 window.G8CodeFastNav=Object.freeze({go,warm,mark,route,canReturnTo,returnTo,setVerifiedUser});
 // A successful BFCache restoration already contains the verified visible
 // Student Home, so the reload fallback ticket is no longer needed.
 if(doc==='index.html')window.addEventListener('pageshow',event=>{
  if(event.persisted){try{sessionStorage.removeItem(studentReturnKey);}catch(_){}}
 },{once:true});
 // Marked return links have a safe BFCache path without changing every page's
 // button handlers. The attribute is only used on non-auth navigation links.
 document.addEventListener('click',event=>{
  const a=event.target?.closest?.('a[data-g8code-return][href]');
  if(!a||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||a.target&&a.target!=='_self')return;
  if(returnTo(a.href,Number(a.dataset.g8codeReturnDepth)||0))event.preventDefault();
 },true);
 try{sessionStorage.setItem(visitedKey,'1');}catch(_){}
 const initial=doc==='admin-v2.html'||doc==='admin-notifications.html'
  ? ['messages.html','announcements.html','admin-notifications.html']
  : doc==='index.html' ? ['messages.html','announcements.html']
  : doc==='editor-v2.html' ? ['index.html']
  : doc==='messages.html' ? ['index.html','admin-v2.html']
  : doc==='announcements.html' ? ['index.html','admin-v2.html']
  : ['admin-v2.html'];
 function idleWarm(deadline){
  // On constrained hardware, reserve CPU/network for actual page requests.
  if((navigator.deviceMemory&&navigator.deviceMemory<=4)||(navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=4))return;
  if(deadline&&deadline.didTimeout)return;
  warm(initial.slice(0,1));
 }
 if(typeof requestIdleCallback==='function')requestIdleCallback(idleWarm,{timeout:3500});
 else setTimeout(idleWarm,1800);
})();
