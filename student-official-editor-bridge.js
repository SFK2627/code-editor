/* G8Code Studio -> main SPA: verified, one-time deep navigation.
   A Firebase user alone is not enough: we validate the matching student profile
   before activating the Student session. Never silently sign in another account. */
(() => {
  'use strict';
  const KEY = 'g8code.officialStudio.return.v1';
  const ROUTES = new Set(['home', 'projects', 'activities', 'lessons', 'explorer', 'logout', 'admin', 'wireframe']);
  const loadingClass = 'studio-return-pending';
  const stopLoading = () => document.documentElement.classList.remove(loadingClass, 'studio-admin-return-pending');
  let pending;
  try { pending = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (_) { pending = null; }
  if (!pending || !ROUTES.has(pending.route) ||
      Date.now() - Number(pending.at || 0) > 3 * 60 * 1000 ||
      Number(pending.at || 0) > Date.now() + 10000) {
    try { sessionStorage.removeItem(KEY); } catch (_) {}
    stopLoading();
    return;
  }
  const finish = () => {
    try { sessionStorage.removeItem(KEY); } catch (_) {}
    stopLoading();
  };
  const bounded = (promise, timeoutMs, label) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(label)), timeoutMs);
    Promise.resolve(promise).then(
      value => { clearTimeout(timer); resolve(value); },
      error => { clearTimeout(timer); reject(error); }
    );
  });
  const showRecovery = message => {
    if (document.getElementById('studioReturnRecovery')) return;
    const overlay = document.createElement('div');
    overlay.id = 'studioReturnRecovery';
    overlay.setAttribute('role', 'alertdialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'My Projects could not finish opening');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483600;background:rgba(9,16,31,.78);display:flex;align-items:center;justify-content:center;padding:20px;font:15px/1.5 system-ui,sans-serif;color:#18243a';
    const card = document.createElement('div');
    card.style.cssText = 'max-width:410px;width:100%;border-radius:16px;padding:24px;background:#fff;box-shadow:0 16px 45px #0004';
    const title = document.createElement('h2');
    title.textContent = 'My Projects did not finish loading';
    title.style.cssText = 'font-size:19px;line-height:1.35;margin:0 0 10px';
    const details = document.createElement('p');
    details.textContent = message || 'The student session could not be restored. Your saved projects have not been deleted.';
    details.style.cssText = 'margin:0 0 18px;overflow-wrap:anywhere';
    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px';
    const retry = document.createElement('button');
    retry.type = 'button'; retry.textContent = 'Retry My Projects';
    retry.style.cssText = 'background:#375fe0;color:#fff;border:0;border-radius:9px;padding:11px 15px;font:inherit;cursor:pointer';
    retry.onclick = () => {
      try { sessionStorage.setItem(KEY, JSON.stringify({route:'projects',uid:String(pending.uid || ''),at:Date.now()})); } catch (_) {}
      window.location.replace('index.html');
    };
    const login = document.createElement('button');
    login.type = 'button'; login.textContent = 'Student Login';
    login.style.cssText = 'background:#eef1f7;color:#1c2f51;border:0;border-radius:9px;padding:11px 15px;font:inherit;cursor:pointer';
    login.onclick = () => {
      overlay.remove();
      try { if (typeof showEntryGate === 'function') showEntryGate(); } catch (_) {}
    };
    actions.append(retry, login); card.append(title, details, actions); overlay.append(card);
    document.body.append(overlay);
  };
  const fail = message => {
    console.warn('[Studio navigation] ' + message);
    if (window.G8WireframeStandalone) window.G8WFShowLaunchError?.(message);
    finish();
    // V8: before this fix, a failure after activateStudentSession() left the
    // body signed-in but with NO visible destination (endless loading). When
    // the authenticated in-memory profile is verified, show My Projects.
    if (!window.G8WireframeStandalone && pending.route === 'projects') {
      try {
        if (appSession?.mode === 'student' && appSession.student?.uid === pending.uid &&
            getFirebaseActiveUser?.()?.uid === pending.uid) {
          Promise.resolve(showStudentDashboard({suppressStatusReminder:true, deferRefresh:true, skipProjectFlush:true}))
            .then(() => { document.getElementById('studioReturnRecovery')?.remove(); })
            .catch(error => showRecovery(error?.message || message));
          return;
        }
      } catch (_) {}
      try { if (typeof showEntryGate === 'function') showEntryGate(); } catch (_) {}
      showRecovery(message);
      return;
    }
    if (typeof showEntryGate === 'function' &&
        !document.body.classList.contains('student-session-active')) showEntryGate();
  };

  // A Studio admin shortcut opens the *existing protected Admin modal*, not
  // the student entry/login gate. The guest and signed-in routes intentionally
  // behave identically here: teacher authentication is still required.
  if (pending.route === 'admin') {
    try {
      if (typeof openAdminPanel !== 'function' || !document.getElementById('adminOverlay')) {
        throw new Error('Admin workspace is not ready');
      }
      // The entry gate is z-index:12000 while the Admin overlay is z-index:9000.
      // Leaving it visible used to cover the modal and look like a login redirect.
      // Also dismiss any student-only screens/overlays before opening Admin.
      if (typeof hideAllStudentScreens === 'function') hideAllStudentScreens();
      if (typeof hideEntryGate === 'function') hideEntryGate();
      const loadingAdmin = openAdminPanel();
      const overlay = document.getElementById('adminOverlay');
      if (overlay.classList.contains('hidden') || !document.body.classList.contains('admin-open')) {
        throw new Error('Admin workspace did not open');
      }
      // Make the PIN / teacher sign-in visible immediately. The asynchronous
      // Firebase initialization inside openAdminPanel may finish afterwards.
      // Record the exact Studio origin only AFTER the protected Admin overlay
      // is actually open. Closing it can then return to Studio V2 reliably.
      try {
        sessionStorage.setItem('g8code.studio.adminReturn.v1', JSON.stringify({
          at: Date.now(), uid: String(pending.uid || ''),
          guest: pending.guest === true || !pending.uid,
          projectId: String(pending.projectId || '').slice(0, 200)
        }));
      } catch (_) {}
      finish();
      Promise.resolve(loadingAdmin).catch(error => {
        console.error('[Studio Admin shortcut] Failed to initialize Admin', error);
        if (typeof showTeacherLoginError === 'function') {
          showTeacherLoginError('Admin services could not initialize. Please retry or check your connection.');
        }
      });
    } catch (error) {
      fail(error?.message || 'Could not open protected Admin access');
    }
    return;
  }
  // Studio already signed out before navigating to the main app.
  if (pending.route === 'logout') { finish(); return; }

  const openGuestDestination = async () => {
    // Returning to Guest Home must NOT bounce back into Studio V2.
    try { sessionStorage.setItem('g8code.officialStudio.guestHomeOnce', '1'); } catch (_) {}
    if (typeof continueAsGuest !== 'function') throw new Error('Guest mode is not ready');
    continueAsGuest();
    switch (pending.route) {
      case 'home': showGuestHome(); break;
      case 'projects': openStudentLogin(); break; // My Projects requires an account.
      case 'activities': await openGivenActivitiesLibrary('home'); break;
      case 'lessons': await openLessonLibrary('home'); break;
      case 'explorer':
        if (typeof window.openCodeExplorer === 'function') await window.openCodeExplorer();
        else showGuestHome();
        break;
    }
  };

  const getRestoredUser = async () => {
    if (typeof initFirebaseSync !== 'function' || !await bounded(initFirebaseSync(), 17500, 'Firebase connection took too long. Check your connection and retry.')) {
      throw new Error('Firebase authentication is unavailable');
    }
    const authInstance = firebaseSync?.auth;
    const observeAuth = firebaseSync?.authModule?.onAuthStateChanged;
    if (!authInstance || typeof observeAuth !== 'function') throw new Error('Auth is not ready');
    // Reuse Firebase's already-restored signed-in identity. The UID and cloud
    // student profile are still checked by openStudentDestination below.
    if (authInstance.currentUser?.uid) return authInstance.currentUser;
    // currentUser is often null before Firebase has restored its persisted
    // identity. Wait for the FIRST authoritative auth-state notification.
    return await new Promise((resolve, reject) => {
      let ended = false, unsubscribe = null, timeout;
      const done = (error, user) => {
        if (ended) return;
        ended = true;
        clearTimeout(timeout);
        try { unsubscribe?.(); } catch (_) {}
        if (error) reject(error); else resolve(user || null);
      };
      timeout = setTimeout(() => done(new Error('Auth restoration timed out')), 10000);
      try {
        unsubscribe = observeAuth(authInstance, user => done(null, user), error => done(error));
        if (ended) unsubscribe?.(); // handles synchronous observer implementations
      } catch (error) { done(error); }
    });
  };

  const openStudentDestination = async () => {
    const expectedUid = String(pending.uid || '');
    if (window.G8WireframeStandalone) window.G8WFSetLaunchStage?.('Checking your session');
    const user = await getRestoredUser();
    if (!user?.uid || user.uid !== expectedUid ||
        (typeof isTeacherUser === 'function' && isTeacherUser(user))) {
      throw new Error('Saved student session is missing or belongs to another user');
    }
    if (window.G8WireframeStandalone) window.G8WFSetLaunchStage?.('Checking student access');
    const profile = await bounded(loadStudentProfile(user.uid), 10000, 'Student profile verification took too long. Check your connection and retry.');
    if (!profile || profile.accountStatus === 'disabled' ||
        getFirebaseActiveUser()?.uid !== user.uid) {
      throw new Error('Saved student profile could not be verified');
    }
    // Re-establish the actual SPA session silently, without the login gate,
    // Continue button, post-login reminder, or unnecessary Home detour.
    // Mandatory password-change policy remains enforced by the original app.
    if (window.G8WireframeStandalone && profile.mustChangePassword !== false) {
      // The mandatory password-change screen is part of the main app and is
      // hidden by the standalone launch cover. Never silently skip this policy.
      throw new Error('Please complete your required password change in G8Code before opening Wireframe Studio.');
    }
    if (window.G8WireframeStandalone) window.G8WFSetLaunchStage?.('Preparing your workspace');
    if (typeof activateStudentSession !== 'function') throw new Error('Student session activation unavailable');
    await activateStudentSession(profile, {
      showDashboard: false,
      suppressStatusReminder: true,
      resumeSession: true
    });
    if (profile.mustChangePassword !== false) {
      // The original app has opened the required password-change screen.
      return;
    }
    if (getFirebaseActiveUser()?.uid !== user.uid || appSession.mode !== 'student') {
      throw new Error('Student session changed during return navigation');
    }
    switch (pending.route) {
      case 'wireframe': {
        if (!window.G8WireframeStandalone) throw new Error('Invalid Wireframe route');
        if (pending.joinCode) {
          const code = String(pending.joinCode).trim().toUpperCase();
          if (!/^[A-Z0-9]{6}$/.test(code)) throw new Error('Invalid room code');
          if (!isStudentAssistanceFeatureEnabled('collaboration')) throw new Error('Collaboration is disabled by your teacher');
          if (window.G8WireframeStandalone) window.G8WFSetLaunchStage?.('Finding your shared session');
          const { doc, getDoc } = firebaseSync.modules;
          const roomRef = doc(firebaseSync.db, firebaseSync.collectionName, firebaseSync.documentId, 'sharedSessions', code);
          const snap = await bounded(getDoc(roomRef), 10000, 'Could not check the room. Retry when your connection is stable.');
          const data = snap.exists() ? snap.data() : null;
          if (!data || data.type !== 'wireframe' || data.active !== true || data.status === 'closed' ||
              (Number(data.expiresAtMs) > 0 && Number(data.expiresAtMs) < Date.now())) {
            throw new Error('This Wireframe room does not exist or has ended');
          }
          if (!data.hostUid || data.hostUid === user.uid) throw new Error('You cannot join your own room here');
          if (data.blockedUids?.[user.uid]) throw new Error('You do not have access to this Wireframe session');
          // A remote room has no student-owned project ID. The host's snapshot
          // arrives over the authenticated peer channel, never as a new project.
          window.G8WFJoinOnly = true;
          const temporary = {id:'',name:String(data.projectName||'Shared Wireframe').slice(0,100),projectType:'wireframe',liveCollaboration:true};
          appSession.currentProjectId = '';
          appSession.currentProject = temporary;
          await openWireframeMaker(temporary);
          // The bridge runs before the bottom-of-page UI scripts. DOM ready
          // guarantees the Join adapter and P2P layer are installed.
          if (document.readyState === 'loading') await bounded(new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, {once:true})), 10000, 'Studio interface did not finish loading');
          if (typeof window.G8WFStartJoinFromProjects !== 'function') throw new Error('Wireframe collaboration is not ready');
          await bounded(window.G8WFStartJoinFromProjects(code), 18000, 'Unable to connect to this session');
        } else {
          if (!pending.projectId) throw new Error('Wireframe project is missing');
          window.G8WFSetLaunchStage?.('Loading your wireframe project');
          const project = await getStudentProject(pending.projectId);
          if (!project || String(project.projectType).toLowerCase() !== 'wireframe') throw new Error('Wireframe not found');
          window.G8WFSetLaunchStage?.('Building your design canvas');
          // getStudentProject already caches the authenticated exact cloud copy.
          // openStudentProject reuses that copy; do not make another server read.
          await openStudentProject(pending.projectId);
        }
        if (document.getElementById('wireframeMakerScreen')?.classList.contains('hidden')) throw new Error('Wireframe could not open');
        break;
      }
      case 'home': await showStudentHome({ suppressStatusReminder: true, deferRefresh: true }); break;
      case 'projects': await showStudentDashboard({ suppressStatusReminder: true, deferRefresh: true, skipProjectFlush: true }); break;
      case 'activities': await openGivenActivitiesLibrary('home'); break;
      case 'lessons': await openLessonLibrary('home'); break;
      case 'explorer':
        if (typeof window.openCodeExplorer !== 'function') throw new Error('Code Explorer is not ready');
        await window.openCodeExplorer();
        break;
    }
  };

  (async () => {
    try {
      if (!pending.uid) await openGuestDestination();
      else await openStudentDestination();
      finish();
    } catch (error) {
      fail(error?.message || String(error));
    }
  })();
})();
