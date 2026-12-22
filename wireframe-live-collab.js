/* G8Code Wireframe Studio V6 — WebRTC room collaboration.
   Uses EXISTING Firestore sharedSessions/peers permissions only for a room
   announcement and SDP handshake. No Firestore/RTDB document is written for
   edits, cursor motion, participant presence or messages.
   This module intentionally does nothing in the local tester. */
(() => {
  'use strict';
  const root = document.getElementById('wireframeMakerScreen');
  if (!root) return;
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rtcConfig = {iceServers:[
    {urls:'stun:stun.l.google.com:19302'},
    {urls:'stun:stun1.l.google.com:19302'}
  ]};
  const $ = id => document.getElementById(id);
  let room = null, applyingRemote = false, flushTimer = 0, pointerAt = 0;
  let priorMark = null, priorSave = null;
  // Only the host may remove members. The authoritative block is kept on the
  // existing room document, so a removed peer cannot rejoin with the same code.
  const stoppedReason = reason => ['host-ended','removed','disabled','closed'].includes(reason);
  let initialData = null, initialContext = null;
  const emit = (kind, data={}) => root.dispatchEvent(new CustomEvent('wf-live-event',{detail:{kind,...data}}));
  const clone = data => JSON.parse(JSON.stringify(data));
  const cleanData = () => clone(wireframeMakerState.data || {});
  const features = () => typeof isStudentAssistanceFeatureEnabled === 'function' && isStudentAssistanceFeatureEnabled('collaboration');
  const mayEdit = () => features() && isStudentAssistanceFeatureEnabled('collaborationEdit');
  const auth = () => firebaseSync?.auth?.currentUser;
  const name = () => String(appSession?.student?.name || appSession?.student?.studentId || 'Student').slice(0,80);
  const uid = () => auth()?.uid || '';
  function ensureReady(){
    if(window.G8WireframeLocalTest)throw Error('Local tester is offline-only. Use your logged-in student account for live collaboration.');
    if(appSession?.mode!=='student'||!appSession?.student||!uid()||appSession.student.uid!==uid())throw Error('Sign in to your student account to collaborate.');
    if(!features())throw Error('Collaboration is disabled in Admin Settings.');
    if(!firebaseSync?.db||!firebaseSync?.modules?.getDoc||!firebaseSync?.modules?.onSnapshot)throw Error('Firestore signaling is not available.');
    if(typeof RTCPeerConnection!=='function')throw Error('WebRTC is not supported in this browser.');
  }
  const base = () => [firebaseSync.collectionName, firebaseSync.documentId,'sharedSessions'];
  const ref = code => firebaseSync.modules.doc(firebaseSync.db,...base(),code);
  const peerRef = (code,peerUid) => firebaseSync.modules.doc(firebaseSync.db,...base(),code,'peers',peerUid);
  const peersRef = code => firebaseSync.modules.collection(firebaseSync.db,...base(),code,'peers');
  const serverTime = () => firebaseSync.modules.serverTimestamp();
  function color(who){let hash=0;for(const ch of who)hash=(hash*31+ch.charCodeAt(0))>>>0;return `hsl(${hash%360} 64% 44%)`;}
  function member(who,person,role='editor'){return {uid:who,name:String(person||'Classmate').slice(0,80),role,color:color(who),online:true};}
  const notice = message => emit('status',{message});
  const current = () => room;
  const tinyPacket = (type,data={}) => ({type,roomCode:room.code,from:uid(),at:Date.now(),...data});
  async function sendRaw(channel,value){
    if(!channel||channel.readyState!=='open')return false;
    const raw=JSON.stringify(value),length=14000,total=Math.ceil(raw.length/length),chunkId=`${Date.now()}-${Math.random().toString(36).slice(2)}`;
    if(raw.length>5_500_000)throw Error('The wireframe data is too large for this live session.');
    for(let i=0;i<total;i++){
      const payload=total===1?raw:JSON.stringify({chunk:true,id:chunkId,i,n:total,data:raw.slice(i*length,(i+1)*length)});
      // Backpressure prevents large initial snapshot deliveries flooding the RTC buffer.
      const limit=Date.now()+12000;
      while(channel.readyState==='open'&&channel.bufferedAmount>200_000){
        if(Date.now()>limit)throw Error('Connection congested; retry the session.');
        await new Promise(r=>setTimeout(r,60));
      }
      if(channel.readyState!=='open')return false;
      channel.send(payload);
    }
    return true;
  }
  const send = (person,msg) => {const ch=room?.channels.get(person);if(!ch)return Promise.resolve(false);return sendRaw(ch,msg).catch(e=>{notice(e.message);return false;});};
  const broadcast = (msg,except='') => {for(const who of room?.channels.keys()||[])if(who!==except)void send(who,msg);};
  function decode(raw,from){
    let packet;try{packet=JSON.parse(raw);}catch{return null;}
    if(!packet?.chunk)return packet;
    if(!Number.isInteger(packet.n)||packet.n<1||packet.n>420||!Number.isInteger(packet.i)||packet.i<0||packet.i>=packet.n)return null;
    const key=from+':'+String(packet.id),entry=room.chunks.get(key)||{parts:Array(packet.n).fill(null),created:Date.now()};
    if(entry.parts.length!==packet.n||Date.now()-entry.created>20000)return null;
    entry.parts[packet.i]=String(packet.data||'');room.chunks.set(key,entry);
    if(entry.parts.some(part=>part===null))return null;
    room.chunks.delete(key);
    try{return JSON.parse(entry.parts.join(''));}catch{return null;}
  }
  function memberList(){emit('members',{members:Object.values(room?.members||{}).filter(x=>x.online)});}
  function live(){return !!room && (room.host||room.ready);}
  function status(){return {active:live(),connected:!!room?.ready,role:room?.host?'host':'join',code:room?.code||'',access:room?.access||'edit',members:room?.members||{}};}
  async function iceComplete(pc){
    if(pc.iceGatheringState==='complete')return;
    await Promise.race([
      new Promise(resolve=>{const done=()=>{if(pc.iceGatheringState==='complete'){pc.removeEventListener('icegatheringstatechange',done);resolve();}};pc.addEventListener('icegatheringstatechange',done);done();}),
      new Promise(resolve=>setTimeout(resolve,6200))
    ]);
  }
  function closePeer(who){
    try{room.channels.get(who)?.close();}catch(_){}
    try{room.peers.get(who)?.close();}catch(_){}
    room.channels.delete(who);room.peers.delete(who);
    if(room.members[who])room.members[who].online=false;
    memberList();
  }
  function makePeer(who,offerer){
    if(room.peers.has(who))closePeer(who);
    const pc=new RTCPeerConnection(rtcConfig);
    room.peers.set(who,pc);
    if(!offerer)pc.ondatachannel=evt=>wireChannel(who,evt.channel);
    pc.onconnectionstatechange=()=>{
      if(room?.peers.get(who)!==pc)return;
      if(['failed','closed','disconnected'].includes(pc.connectionState)){
        // 'disconnected' is sometimes transient; let the host remain available.
        if(pc.connectionState==='disconnected')return;
        closePeer(who);notice('A participant disconnected. They may rejoin with the room code.');
      }
    };
    return pc;
  }
  function wireChannel(who,ch){
    room.channels.set(who,ch);
    ch.onopen=()=>{
      if(!room||room.channels.get(who)!==ch)return;
      if(room.host){
        if(room.members[who])room.members[who].online=true;
        sendState(who);
        broadcast(tinyPacket('members',{members:room.members}));
      }else{
        room.ready=false; // Wait for the host's authenticated project snapshot.
        send(who,tinyPacket('hello',{member:member(uid(),name(),'editor')}));
      }
      emit('connection',{connected:room.host,role:room.host?'host':'join',code:room.code});
      memberList();notice(room.host?'Classmate joined your session.':'Connected to the host. Opening the shared design…');
    };
    ch.onmessage=evt=>{const msg=decode(evt.data,who);if(msg)receive(who,msg);};
    ch.onclose=()=>{
      if(!room||room.channels.get(who)!==ch)return;
      room.channels.delete(who);
      if(room.members[who])room.members[who].online=false;
        if(!room.host){room.ready=false;notice('Connection lost. Trying to reconnect…');scheduleReconnect();}
      memberList();emit('connection',{connected:room.host,code:room.code});
    };
  }
  function scheduleReconnect(){
    if(!room||room.host||room.reconnectTimer||room.ready)return;
    if(room.attempts>=3){notice('Unable to reconnect. Leave and enter the room code again.');return;}
    const expected=room;
    const delay=1500+room.attempts*1800;
    room.reconnectTimer=setTimeout(async()=>{
      if(room!==expected||room.ready)return;
      room.reconnectTimer=null;
      room.attempts++;
      try{await joinPeer();notice('Reconnecting to the host…');}
      catch(error){notice('Could not reconnect. You can try the room code again.');scheduleReconnect();}
    },delay);
  }
  function patchData(before,after){
    const patch={removePages:[],addPages:[],meta:[],elements:[],start:undefined,order:undefined};
    const oldPages=new Map((before.pages||[]).map(p=>[p.id,p]));
    const newPages=new Map((after.pages||[]).map(p=>[p.id,p]));
    for(const [key,p] of oldPages)if(!newPages.has(key))patch.removePages.push(key);
    for(const [key,p] of newPages){
      const was=oldPages.get(key);
      if(!was){patch.addPages.push(p);continue;}
      if(p.name!==was.name||p.slug!==was.slug||p.canvasBackground!==was.canvasBackground){
        patch.meta.push({pageId:key,name:p.name,slug:p.slug,canvasBackground:p.canvasBackground});
      }
      const oldItems=new Map((was.elements||[]).map(e=>[e.id,e]));
      const newItems=new Map((p.elements||[]).map(e=>[e.id,e]));
      for(const [id] of oldItems)if(!newItems.has(id))patch.elements.push({pageId:key,id,value:null});
      for(const [id,element] of newItems)if(JSON.stringify(oldItems.get(id))!==JSON.stringify(element))patch.elements.push({pageId:key,id,value:element});
    }
    if(before.startPageId!==after.startPageId)patch.start=after.startPageId;
    const previousOrder=(before.pages||[]).map(p=>p.id),nextOrder=(after.pages||[]).map(p=>p.id);
    if(JSON.stringify(previousOrder)!==JSON.stringify(nextOrder))patch.order=nextOrder;
    return patch;
  }
  const hasChanges = p=>p.removePages.length||p.addPages.length||p.meta.length||p.elements.length||p.start!==undefined||p.order!==undefined;
  // Structured element-level optimistic concurrency: all accepted updates go
  // through the host; unrelated elements can be edited concurrently. This is
  // NOT the character CRDT used by Code Editor, but prevents stale page/element
  // mutations from silently replacing newer accepted work.
  const patchKeys=patch=>[
    ...(patch.removePages||[]).map(id=>'page:'+id),
    ...(patch.addPages||[]).map(p=>'page:'+p.id),
    ...(patch.meta||[]).map(p=>'page:'+p.pageId),
    ...(patch.elements||[]).map(p=>'element:'+p.pageId+':'+p.id),
    ...(patch.start!==undefined?['start-page']:[]),
    ...(patch.order!==undefined?['page-order']:[])
  ];
  function sendState(who){
    if(!room?.host)return;
    void send(who,tinyPacket('state',{data:cleanData(),pageId:wireframeMakerState.pageId,
      access:room.access,members:room.members,revision:room.revision||0}));
  }
  function acceptHostPatch(patch,who,baseRevision){
    if(!room?.host||!patch||!Array.isArray(patch.removePages)||!Array.isArray(patch.addPages)||!Array.isArray(patch.elements)||!Array.isArray(patch.meta))return false;
    const keys=patchKeys(patch),rev=Number(baseRevision);
    if(!Number.isSafeInteger(rev)||rev<0||rev>room.revision||keys.length>200)return false;
    const conflict=keys.some(key=>(room.changed.get(key)||0)>rev);
    // A short soft edit lock also protects an actively selected component.
    const now=Date.now();
    const locked=keys.some(key=>{
      const lockedBy=room.locks.get(key);return lockedBy&&lockedBy.uid!==who&&now-lockedBy.at<2800;
    });
    if(conflict||locked){
      sendState(who);
      notice('Someone else updated that element. The latest shared version was restored.');
      return false;
    }
    if(!applyPatch(patch,who))return false;
    room.revision++;
    for(const key of keys)room.changed.set(key,room.revision);
    broadcast(tinyPacket('patch',{patch,revision:room.revision,actor:who}));
    return true;
  }

  function applyPatch(data,source){
    if(!data||!Array.isArray(data.removePages)||!Array.isArray(data.addPages)||!Array.isArray(data.elements)||!Array.isArray(data.meta))return false;
    if(data.addPages.length>15||data.elements.length>160||data.removePages.length>20||data.meta.length>40||
      (data.order!==undefined&&(!Array.isArray(data.order)||data.order.length>40||data.order.some(id=>typeof id!=='string'))))return false;
    const base=cleanData();
    const remove=new Set(data.removePages);
    if(remove.size)base.pages=base.pages.filter(page=>!remove.has(page.id));
    for(const page of data.addPages){if(!page?.id||base.pages.some(row=>row.id===page.id))continue;base.pages.push(page);}
    for(const row of data.meta){const p=base.pages.find(x=>x.id===row.pageId);if(!p)continue;
      p.name=row.name;p.slug=row.slug;p.canvasBackground=row.canvasBackground;
    }
    for(const row of data.elements){
      const p=base.pages.find(x=>x.id===row.pageId);if(!p||!row.id)continue;
      // The host applies granular element updates in receive order, then echoes
      // the accepted result to all peers. No full-project overwrite here.
      const idx=p.elements.findIndex(item=>item.id===row.id);
      if(row.value===null){if(idx!==-1)p.elements.splice(idx,1);}
      else if(idx>=0)p.elements[idx]=row.value;
      else p.elements.push(row.value);
    }
    if(data.order){
      const desired=new Map(base.pages.map(page=>[page.id,page]));
      const ordered=[];
      for(const id of data.order){if(desired.has(id)){ordered.push(desired.get(id));desired.delete(id);}}
      base.pages=[...ordered,...desired.values()];
    }
    if(data.start)base.startPageId=data.start;
    if(!base.pages.length)return false;
    applyingRemote=true;
    try{
      wireframeMakerState.data=normalizeWireframeData(base);
      if(!wireframeMakerState.data.pages.some(p=>p.id===wireframeMakerState.pageId))wireframeMakerState.pageId=wireframeMakerState.data.startPageId;
      // Preserve the user's current selection through remote edits. Only
      // elements truly deleted by the patch lose selection.
      const selected = [...(wireframeMakerState.selectedIds || [])];
      const primary = wireframeMakerState.selectedId;
      if (typeof setWireframeSelection === 'function') setWireframeSelection(selected, primary);
      renderWireframeCanvas();
      room.baseline=cleanData();
      if(room.host&&typeof markWireframeDirty==='function')markWireframeDirty('remote-collaboration');
    }finally{applyingRemote=false;}
    return true;
  }
  function showRemote(who,presence){
    if(!room)return;
    room.remote.set(who,{...presence,at:Date.now()});
    drawRemote();
  }
  function drawRemote(){
    const canvas=$('wireframeCanvas');if(!canvas||!room)return;
    let layer=$('wfRemotePresence');
    if(!layer){layer=document.createElement('div');layer.id='wfRemotePresence';layer.className='wf-remote-presence';canvas.append(layer);}
    layer.replaceChildren();
    const clock=Date.now();
    for(const [who,p] of room.remote){
      if(clock-p.at>14000||p.pageId!==wireframeMakerState.pageId||p.device!==wireframeMakerState.device)continue;
      const whoName=room.members[who]?.name||'Classmate',c=color(who);
      const cursor=document.createElement('div');cursor.className='wf-remote-cursor';cursor.style.cssText=`left:${Math.max(0,Math.min(100,p.x))}%;top:${Math.max(0,Math.min(100,p.y))}%;--wf-peer:${c}`;
      const glyph=document.createElement('span');glyph.textContent='➤';
      const label=document.createElement('span');label.className='wf-remote-name';label.textContent=whoName;
      cursor.append(glyph,label);layer.append(cursor);
      if(p.selectedId){const element=canvas.querySelector(`[data-wireframe-element-id="${CSS.escape(p.selectedId)}"]`);
        if(element){const selection=document.createElement('div');selection.className='wf-remote-selected';selection.style.cssText=`left:${element.style.left};top:${element.style.top};width:${element.style.width};height:${element.style.height};--wf-peer:${c}`;
          const tag=document.createElement('span');tag.textContent=`${whoName} · editing`;selection.append(tag);layer.append(selection);
        }
      }
    }
  }
  function receive(who,msg){
    if(!room||msg?.roomCode!==room.code||msg.from!==who)return;
    if(!room.host&&who!==room.hostUid)return;
    if(room.host&&(!room.members[who]||room.blocked?.has(who)))return;
    switch(msg.type){
      case 'hello':
        if(room.host){room.members[who]=member(who,room.members[who]?.name||msg.member?.name,'editor');
          memberList();broadcast(tinyPacket('members',{members:room.members}));}
        break;
      case 'state':
        if(room.host||!msg.data?.pages)return;
        applyingRemote=true;
        try{
          wireframeMakerState.data=normalizeWireframeData(msg.data);
          wireframeMakerState.pageId=wireframeMakerState.data.pages.some(p=>p.id===msg.pageId)?msg.pageId:wireframeMakerState.data.startPageId;
          clearWireframeSelection();renderWireframeCanvas();resetWireframeHistory();
          room.baseline=cleanData();room.ready=true;room.attempts=0;room.access=msg.access==='view'?'view':'edit';
          room.revision=Number.isSafeInteger(msg.revision)?msg.revision:0;
          room.members={...msg.members,[uid()]:member(uid(),name())};
        }finally{applyingRemote=false;}
        applyAccess();memberList();emit('connected',{code:room.code,role:'join'});
        notice(room.access==='view'?'Connected · View-only access':'Shared wireframe loaded · Live editing enabled');
        break;
      case 'members':
        if(!room.host&&msg.members){room.members={...msg.members,[uid()]:member(uid(),name())};memberList();}
        break;
      case 'patch':
        if(room.host){
          if(!mayEdit()||room.access!=='edit'||!room.members[who]?.online)return;
          acceptHostPatch(msg.patch,who,msg.baseRevision);
          return;
        }
        if(who!==room.hostUid)return;
        if(applyPatch(msg.patch,who))room.revision=Math.max(room.revision||0,Number(msg.revision)||0);
        break;
      case 'cursor':
        {const actor=room.host?who:(room.members[msg.actor]?.online?msg.actor:who);
        if(room.host&&msg.presence?.selectedId&&msg.presence?.pageId){
          room.locks.set('element:'+msg.presence.pageId+':'+msg.presence.selectedId,{uid:who,at:Date.now()});
        }
        if(!msg.presence||typeof msg.presence.x!=='number'||typeof msg.presence.y!=='number')return;
        showRemote(actor,msg.presence);
        if(room.host)broadcast(tinyPacket('cursor',{presence:msg.presence,actor:who}),who);}
        break;
      case 'chat':
        if(!msg.text||String(msg.text).length>500)return;
        {const actor=room.host?who:(room.members[msg.actor]?.online?msg.actor:who);
        emit('message',{message:{from:actor,name:room.members[actor]?.name||msg.actorName||'Classmate',text:String(msg.text),at:new Date(msg.at||Date.now())}});
        if(room.host)broadcast(tinyPacket('chat',{text:msg.text,at:msg.at,actor:who,actorName:room.members[who]?.name||'Classmate'}),who);}
        break;
      case 'stop':
        if(!room.host&&who===room.hostUid){
          const reason=msg.reason==='removed'?'removed':'host-ended';
          notice(reason==='removed'?'The host removed you from this session.':'The host ended the session.');
          void stop(false,reason);
        }
        break;
      case 'access':
        if(!room.host){room.access=msg.access==='view'?'view':'edit';applyAccess();notice(room.access==='view'?'Host enabled view-only access.':'Host enabled editing.');}
        break;
    }
  }
  function applyAccess(){
    if(!room||room.host)return;
    const readonly=room.access==='view'||!mayEdit();
    wireframeMakerState.preview=readonly;
    root.classList.toggle('wf-live-viewonly',readonly);
    renderWireframeCanvas();
    emit('access',{readonly});
  }
  function snapshotNotice(){
    const canvas=$('wireframeCanvas');if(!canvas)return;
    new MutationObserver(()=>{if(room)requestAnimationFrame(drawRemote);}).observe(canvas,{childList:true});
    canvas.addEventListener('pointermove',evt=>{
      if(!room?.ready||Date.now()-pointerAt<110)return;
      pointerAt=Date.now();const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;
      const p={x:Math.round(1000*(evt.clientX-r.left)/r.width)/10,y:Math.round(1000*(evt.clientY-r.top)/r.height)/10,
        pageId:wireframeMakerState.pageId,device:wireframeMakerState.device,
        selectedId:wireframeMakerState.selectedId||''};
      if(room.host){
        if(p.selectedId)room.locks.set('element:'+p.pageId+':'+p.selectedId,{uid:uid(),at:Date.now()});
        broadcast(tinyPacket('cursor',{presence:p}));
      }else void send(room.hostUid,tinyPacket('cursor',{presence:p}));
    },{passive:true});
  }
  function wrapEngine(){
    if(priorMark||typeof markWireframeDirty!=='function')return;
    priorMark=markWireframeDirty;priorSave=saveWireframeProject;
    window.markWireframeDirty=function(reason){
      if(!room||applyingRemote)return priorMark(reason);
      if(room.host){priorMark(reason);queuePatch();return;}
      // A joined student is editing the HOST'S shared project in memory;
      // never checkpoint it to their own Firestore project.
      wireframeMakerState.revision++;
      wireframeMakerState.dirty=false;
      setWireframeSaveState('Shared session · Host saves','saved');
      queuePatch();
    };
    window.saveWireframeProject=async function(options={}){
      if(room&&!room.host){
        setWireframeSaveState('Shared live · Owner saves','saved');
        if(options.reason==='manual'||options.silent===false){
          const message='Only the project owner can save. Your edits are shared live with the host.';
          notice(message);
          if(typeof setStatus==='function')setStatus(message);
          if(typeof appAlert==='function')appAlert(message,{title:'Save unavailable'});
        }
        return false;
      }
      return priorSave(options);
    };
  }
  function queuePatch(){
    if(!room||applyingRemote||(!room.host&&(!room.ready||room.access==='view'||!mayEdit())))return;
    clearTimeout(flushTimer);
    flushTimer=setTimeout(()=>{
      if(!room||applyingRemote)return;
      const after=cleanData(),delta=patchData(room.baseline||after,after);
      room.baseline=after;
      if(!hasChanges(delta))return;
      const baseRevision=room.revision||0;
      if(room.host){
        room.revision++;
        for(const key of patchKeys(delta))room.changed.set(key,room.revision);
        broadcast(tinyPacket('patch',{patch:delta,revision:room.revision,actor:uid()}));
      }else void send(room.hostUid,tinyPacket('patch',{patch:delta,baseRevision}));
    },130);
  }
  async function receiveOffer(change){
    if(!room?.host)return;
    const d=change.data()||{},person=change.id;
    if(!person||person===uid()||room.blocked?.has(person)||d.uid!==person||d.hostUid!==uid()||!d.offer?.sdp)return;
    const nonce=d.offerNonce||d.offer.sdp;
    if(room.offers.get(person)===nonce)return;
    room.offers.set(person,nonce);
    try{
      const pc=makePeer(person,false);
      room.members[person]={...member(person,d.name||'Classmate','editor'),online:false};memberList();
      await pc.setRemoteDescription(d.offer);
      const answer=await pc.createAnswer();await pc.setLocalDescription(answer);await iceComplete(pc);
      if(!room?.host||room.peers.get(person)!==pc)return;
      await firebaseSync.modules.setDoc(change.ref,{uid:person,hostUid:uid(),answer:{type:pc.localDescription.type,sdp:pc.localDescription.sdp},state:'answered',updatedAt:serverTime()},{merge:true});
    }catch(error){room?.offers.delete(person);notice(`Could not connect to ${d.name||'a participant'}: ${error.message}`);}
  }
  async function joinPeer(){
    if(room.answerUnsub){try{room.answerUnsub();}catch(_){}room.answerUnsub=null;}
    const target=room.hostUid,pc=makePeer(target,true);
    const ch=pc.createDataChannel('wireframe-live-v1',{ordered:true});wireChannel(target,ch);
    const offer=await pc.createOffer();await pc.setLocalDescription(offer);await iceComplete(pc);
    if(room?.peers.get(target)!==pc)return;
    const pref=peerRef(room.code,uid());
    await firebaseSync.modules.setDoc(pref,{
      uid:uid(),hostUid:target,name:name(),offer:{type:pc.localDescription.type,sdp:pc.localDescription.sdp},
      offerNonce:`${Date.now()}-${Math.random().toString(36).slice(2)}`,state:'offered',createdAtMs:Date.now(),updatedAt:serverTime()
    });
    const unsub=firebaseSync.modules.onSnapshot(pref,async snap=>{
      if(!room||room.host||!snap.exists())return;
      const data=snap.data();if(!data?.answer?.sdp||pc.remoteDescription)return;
      try{await pc.setRemoteDescription(data.answer);}catch(error){notice('Could not complete the host connection: '+error.message);}
    },error=>notice('Could not connect to this session. Please retry.'));
    room.answerUnsub=unsub;
    room.unsubs.push(unsub);
  }
  function roomDocListener(){
    room.unsubs.push(firebaseSync.modules.onSnapshot(ref(room.code),snap=>{
      if(!room||room.closing)return;
      const data=snap.data();
      if(!room.host&&data?.blockedUids?.[uid()]){
        notice('The host removed you from this session.');void stop(false,'removed');return;
      }
      if(!snap.exists()||data?.active===false||data?.status==='closed'){
        if(!room.host){notice('The host ended the session.');void stop(false,'host-ended');}
        else void stop(false,'closed');
        return;
      }
      if(room.host)room.blocked=new Set(Object.keys(data?.blockedUids||{}).filter(k=>data.blockedUids[k]));
      if(!room.host&&data?.access!==room.access){room.access=data.access==='view'?'view':'edit';applyAccess();}
    },error=>notice('Room status temporarily unavailable: '+error.message)));
  }
  async function host(access='edit'){
    ensureReady();if(room)await stop(room.host);
    let code='',document;
    for(let tries=0;tries<6;tries++){
      const b=new Uint8Array(6);crypto.getRandomValues(b);code=Array.from(b,n=>alphabet[n%alphabet.length]).join('');
      document=ref(code);
      if(!(await firebaseSync.modules.getDoc(document)).exists())break;
      code='';
    }
    if(!code)throw Error('Unable to allocate a room code. Try again.');
    const chosen=access==='view'||!mayEdit()?'view':'edit';
    const entry={type:'wireframe',version:1,shareCode:code,hostUid:uid(),hostName:name(),
      projectName:appSession.currentProject?.name||'Wireframe',projectId:wireframeMakerState.projectId,
      active:true,status:'active',access:chosen,allowEdit:chosen==='edit',expiresAtMs:Date.now()+2*60*60*1000,createdAt:serverTime(),updatedAt:serverTime()};
    await firebaseSync.modules.setDoc(document,entry);
    room={code,host:true,hostUid:uid(),access:chosen,ready:true,members:{[uid()]:member(uid(),name(),'host')},
      peers:new Map(),channels:new Map(),offers:new Map(),chunks:new Map(),locks:new Map(),remote:new Map(),changed:new Map(),revision:0,reconnectTimer:null,attempts:0,unsubs:[],blocked:new Set(),baseline:cleanData()};
    roomDocListener();
    room.unsubs.push(firebaseSync.modules.onSnapshot(peersRef(code),snap=>{
      for(const change of snap.docChanges())if(change.type!=='removed')void receiveOffer(change.doc);
    },error=>notice('Could not listen for classmates: '+error.message)));
    memberList();notice('Live room ready. Share your room code with classmates.');
    emit('room',{role:'host',code,access:chosen});
    return code;
  }
  async function join(code){
    ensureReady();if(room)await stop(room.host);
    code=String(code||'').trim().toUpperCase();
    if(!/^[A-Z0-9]{6}$/.test(code))throw Error('Enter the six-character room code.');
    const snap=await firebaseSync.modules.getDoc(ref(code)),data=snap.data();
    if(!snap.exists()||data?.type!=='wireframe'||data.active!==true||data.status==='closed'||Number(data.expiresAtMs||0)<Date.now())throw Error('No active Wireframe room uses that code.');
    if(data.hostUid===uid())throw Error('This is your own room. Use Host a Session.');
    if(data.blockedUids?.[uid()])throw Error('You do not have access to this session.');
    // Finish any personal-project cloud save before the shared design replaces
    // the working canvas. The joiner must never save shared state to that ID.
    if(wireframeMakerState.savePromise){
      try{await wireframeMakerState.savePromise;}catch(_){}
    }
    initialData=cleanData();
    initialContext={
      projectId:wireframeMakerState.projectId||'',pageId:wireframeMakerState.pageId||'',
      device:wireframeMakerState.device,zoom:wireframeMakerState.zoom,
      selectedId:wireframeMakerState.selectedId||'',selectedIds:[...(wireframeMakerState.selectedIds||[])],
      dirty:!!wireframeMakerState.dirty,revision:wireframeMakerState.revision||0,
      lastSavedRevision:wireframeMakerState.lastSavedRevision||0,
      lastSavedSignature:wireframeMakerState.lastSavedSignature||'',
      historyPast:clone(wireframeMakerState.historyPast||[]),
      historyFuture:clone(wireframeMakerState.historyFuture||[]),
      historyMergeKey:wireframeMakerState.historyMergeKey||'',
      historyMergeAt:wireframeMakerState.historyMergeAt||0
    };
    // An autosave that was scheduled before joining must not run against the
    // remote collaborative canvas. Re-arm it only for an unsaved personal copy.
    clearTimeout(wireframeMakerState.saveTimer);
    wireframeMakerState.saveTimer=null;
    room={code,host:false,hostUid:data.hostUid,access:data.access==='view'?'view':'edit',ready:false,
      members:{[uid()]:member(uid(),name(),'editor'),[data.hostUid]:{...member(data.hostUid,data.hostName||'Host','host'),online:false}},
      peers:new Map(),channels:new Map(),offers:new Map(),chunks:new Map(),locks:new Map(),remote:new Map(),changed:new Map(),revision:0,reconnectTimer:null,attempts:0,unsubs:[],blocked:new Set(),baseline:null};
    roomDocListener();
    await joinPeer();
    const expected=room;
    setTimeout(()=>{if(room===expected&&!room.ready){notice('Cannot reach the host yet. Check your connection, then try again or ask for a new code.');scheduleReconnect();}},19000);
    memberList();notice('Connecting to the host directly…');emit('room',{role:'join',code,access:room.access});
    return code;
  }
  function sendChat(text){
    text=String(text||'').trim().slice(0,500);
    if(!text||!room?.ready)return false;
    if(!room.host&&room.channels.get(room.hostUid)?.readyState!=='open')return false;
    const at=new Date();
    emit('message',{message:{from:uid(),name:name(),text,at}});
    const msg=tinyPacket('chat',{text,at:at.getTime()});
    if(room.host)broadcast(msg);else void send(room.hostUid,msg);
    return true;
  }
  async function access(next){
    if(!room?.host)return false;
    const value=next==='view'||!mayEdit()?'view':'edit';room.access=value;
    await firebaseSync.modules.setDoc(ref(room.code),{access:value,allowEdit:value==='edit',updatedAt:serverTime()},{merge:true});
    broadcast(tinyPacket('access',{access:value}));emit('access',{readonly:false});return true;
  }
  async function removeParticipant(person){
    if(!room?.host)throw Error('Only the host can remove classmates.');
    if(!features())throw Error('Collaboration is disabled in Admin Settings.');
    person=String(person||'');
    if(!person||person===uid()||!room.members[person]||!room.members[person].online)
      throw Error('This participant is no longer connected.');
    if(room.blocked?.has(person))return false;
    const currentRoom=room;
    // Persist the restriction FIRST. Until it succeeds the participant stays.
    await firebaseSync.modules.setDoc(ref(currentRoom.code),
      {blockedUids:{[person]:true},updatedAt:serverTime()}, {merge:true});
    if(room!==currentRoom)return false;
    room.blocked.add(person);
    await send(person,tinyPacket('stop',{reason:'removed'}));
    closePeer(person);
    room.remote.delete(person);
    room.locks.forEach((lock,key)=>{if(lock.uid===person)room.locks.delete(key);});
    broadcast(tinyPacket('members',{members:room.members}));
    drawRemote();memberList();notice('Participant removed from the session.');
    return true;
  }
  async function stop(closeHosted=true, reason='left'){
    const old=room;if(!old)return;
    // Persist session closure before destroying the host connection; if the
    // network write fails, keep the session alive so the host can retry.
    if(old.host&&closeHosted){
      if(old.closing)return;
      old.closing=true;
      try{
        await firebaseSync.modules.setDoc(ref(old.code),
          {active:false,status:'closed',updatedAt:serverTime()}, {merge:true});
      }catch(error){
        old.closing=false;
        notice('Could not end the room. Check your connection and retry.');
        throw error;
      }
    }
    if(room!==old)return;
    room=null;clearTimeout(flushTimer);flushTimer=0;clearTimeout(old.reconnectTimer);
    if(old.host&&closeHosted){
      for(const who of old.channels.keys()){
        try{await sendRaw(old.channels.get(who),{type:'stop',from:uid(),roomCode:old.code,reason:'host-ended'});}catch(_){}
      }
    }
    for(const unsub of old.unsubs)try{unsub();}catch(_){}
    for(const pc of old.peers.values())try{pc.close();}catch(_){}
    for(const ch of old.channels.values())try{ch.close();}catch(_){}
    if(!old.host){
      const personal=initialContext;
      applyingRemote=true;
      try{
        if(initialData){
          wireframeMakerState.data=normalizeWireframeData(initialData);
          wireframeMakerState.pageId=wireframeMakerState.data.pages?.some(page=>page.id===personal?.pageId)
            ?personal.pageId:wireframeMakerState.data.startPageId;
        }
        if(personal){
          wireframeMakerState.projectId=personal.projectId;
          wireframeMakerState.device=personal.device;
          wireframeMakerState.zoom=personal.zoom;
          wireframeMakerState.revision=personal.revision;
          wireframeMakerState.lastSavedRevision=personal.lastSavedRevision;
          wireframeMakerState.lastSavedSignature=personal.lastSavedSignature;
          wireframeMakerState.dirty=personal.dirty;
          wireframeMakerState.selectedIds=[...personal.selectedIds];
          wireframeMakerState.selectedId=personal.selectedId;
          wireframeMakerState.historyPast=personal.historyPast;
          wireframeMakerState.historyFuture=personal.historyFuture;
          wireframeMakerState.historyMergeKey=personal.historyMergeKey;
          wireframeMakerState.historyMergeAt=personal.historyMergeAt;
        }else clearWireframeSelection();
        wireframeMakerState.preview=false;
        root.classList.remove('wf-live-viewonly');
        renderWireframeCanvas();
        if(typeof syncWireframeHistoryControls==='function')syncWireframeHistoryControls();
      }finally{applyingRemote=false;initialData=null;initialContext=null;}
      // Resume checkpointing only when the original personal project had
      // unsaved changes. Never create a project for join-only participants.
      if(personal?.dirty&&personal.projectId&&!window.G8WFJoinOnly&&typeof markWireframeDirty==='function')
        markWireframeDirty('restored-own-project');
      else if(personal?.projectId&&typeof setWireframeSaveState==='function')
        setWireframeSaveState('Your project restored','saved');
    }
    if(old.host)wireframeMakerState.dirty&&notice('Remember to save your wireframe project.');
    $('wfRemotePresence')?.remove();
    emit('stopped',{reason,remote:!old.host&&stoppedReason(reason),role:old.host?'host':'join'});
  }
  function init(){
    wrapEngine();snapshotNotice();
    document.addEventListener('studentAssistanceSettingsChanged',()=>{
      if(room&&!features()){notice('Collaboration was disabled by the administrator.');void stop(room.host);}
    });
    window.addEventListener('pagehide',()=>{if(room){const active=room;for(const pc of active.peers.values())try{pc.close();}catch(_){};}});
    root.addEventListener('pointerdown',event=>{
      if(!room||room.host||room.access!=='view'&&mayEdit())return;
      const isEdit=event.target.closest('[data-wireframe-add],.wireframe-element,.wireframe-properties,.wireframe-selection-tools,.wireframe-stage-actions');
      if(isEdit){event.preventDefault();event.stopImmediatePropagation();}
    },true);
  }
  init();
  window.G8WireframeLive={host,join,stop,removeParticipant,access,sendChat,status,active:()=>!!room,canEdit:()=>!!room?.host||(!!room?.ready&&room.access==='edit'&&mayEdit()),_test:{patchData,hasChanges}};
})();
