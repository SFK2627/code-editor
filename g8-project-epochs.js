/* V103: optional RTDB project-inventory revision protocol. No project content or tokens are stored here. */
(function (global) {
  'use strict';
  const token = () => global.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  const valid = value => typeof value === 'string' && /^[A-Za-z0-9-]{10,100}$/.test(value);
  const safeKey = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
  const root = doc => `g8ProjectInventoryV1/${doc}`;
  async function request(path, user, options = {}) {
    const base = global.MCS_FIREBASE_DATABASE_URL;
    if (!base) throw new Error('Project revision service is unavailable.');
    const url = new URL(`${base.replace(/\/$/, '')}/${path.split('/').map(encodeURIComponent).join('/')}.json`);
    if (user) url.searchParams.set('auth', await user.getIdToken());
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const headers = options.etag ? {'If-Match': options.etag} : options.compare ? {'X-Firebase-ETag': 'true'} : {};
      if (options.method) headers['Content-Type'] = 'application/json';
      const response = await fetch(url.toString(), {method:options.method || 'GET', headers, body: options.method ? JSON.stringify(options.value) : undefined, cache:'no-store', signal:controller.signal});
      if (response.status === 412) return { conflict:true };
      if ((response.status === 401 || response.status === 403) && options.optional) return { denied:true, value:null };
      if (!response.ok) throw new Error('Project revision request failed (' + response.status + ').');
      return {value:await response.json(), etag:response.headers.get('ETag')};
    } finally { clearTimeout(timeout); }
  }
  const inFlight = new Map();
  function control(doc) {
    if (!safeKey(doc)) return Promise.reject(new Error('Invalid project workspace.'));
    // Share only simultaneous GETs; never cache a control state across writes.
    if (inFlight.has(doc)) return inFlight.get(doc);
    const pending = request(`${root(doc)}/control`, null, {optional:true}).then(r => valid(r.value) ? r.value : '').finally(() => inFlight.delete(doc));
    inFlight.set(doc,pending); return pending;
  }
  async function read(doc, uid, user) {
    try {
      if (!safeKey(uid) || !user || user.uid !== uid) return null;
      const generation = await control(doc);
      if (!generation) return {disabled:true};
      const state = (await request(`${root(doc)}/students/${uid}`,user)).value;
      if (state && (!valid(state.version) || !valid(state.generation) || Object.keys(state.pending || {}).length)) return {unverified:true};
      // Null is a valid baseline only while the rollout generation is unchanged.
      if (await control(doc) !== generation) return {unverified:true};
      return {generation,version:state?.generation === generation ? state.version : 'initial'};
    } catch (_) { return {unverified:true}; }
  }
  async function mutate(doc, uid, user, updater) {
    const path = `${root(doc)}/students/${uid}`;
    for(let i=0;i<8;i++) {
      const current = await request(path,user,{compare:true});
      if (!current.etag) throw new Error('Project revision ETag unavailable.');
      const value = updater(current.value);
      if (!value) throw new Error('Project revision changed; try again.');
      const saved = await request(path,user,{method:'PUT',value,etag:current.etag});
      if (!saved.conflict) return;
    }
    throw new Error('Concurrent project updates; retry saving.');
  }
  async function write(doc, uid, user, operation) {
    if (!safeKey(uid) || !user) throw new Error('Project account is unavailable.');
    const generation = await control(doc);
    if (!generation) return operation(); // legacy mode until teacher explicitly enables it
    const id = token();
    await mutate(doc,uid,user,state => ({generation,version:token(),pending:{...(state?.generation===generation ? state.pending || {} : {}),[id]:true}}));
    // A failed/interrupted Firestore write deliberately leaves a pending token.
    const result = await operation();
    try {
      await mutate(doc,uid,user,state => {
        if (state?.generation !== generation || !state?.pending?.[id]) return null;
        const pending = {...state.pending}; delete pending[id];
        return {generation,version:token(),...(Object.keys(pending).length ? {pending}: {})};
      });
    } catch (err) { console.warn('Project saved; inventory version remains unverified.',err?.message); }
    return result;
  }
  async function enable(doc,user) {
    const existing=await control(doc);
    if(existing) return existing;
    const value=token();
    await request(`${root(doc)}/control`,user,{method:'PUT',value}); return value;
  }
  async function disable(doc,user) { await request(`${root(doc)}/control`,user,{method:'PUT',value:null}); }
  // Rollout is intentionally bounded: legacy clients or direct console edits
  // can bypass a browser-side protocol. Force a canonical scan every 24 hours.
  global.G8ProjectEpochs = Object.freeze({read,write,enable,disable,control});
})(window);
