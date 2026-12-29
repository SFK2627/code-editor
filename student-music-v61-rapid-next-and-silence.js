/*
 * G8Code V61 • music-only stability + intro/outro silence enhancement
 * Installs after the original V61 script.js. No HTML/CSS/Firestore changes.
 * IMPORTANT: replaces the older V61 stability and V61/V62/V63 silence add-ons.
 * Does not remove songs from the teacher's published playlist.
 */
(() => {
  'use strict';
  if (window.G8CodeV61MusicFix?.installed) return;
  if (typeof window.advanceLoginReminderTrack !== 'function' ||
      typeof window.createLoginReminderAudio !== 'function' ||
      typeof window.renderStudentHomeMusic !== 'function' ||
      typeof loginReminderSelectedResolvedTracks !== 'function' ||
      typeof loginReminderPlaylistSignature !== 'function') return;

  const originalAdvance = window.advanceLoginReminderTrack;
  const originalCreate = window.createLoginReminderAudio;
  const originalRender = window.renderStudentHomeMusic;
  const autoHandled = new WeakSet();
  const autoRecent = [];
  let queueRepairs = 0;
  let blockedAutomatic = 0;
  let ignoredStaleErrors = 0;
  let lastBlockReason = '';
  let restoring = false;

  function selected() {
    try { return loginReminderSelectedResolvedTracks(loginReminderSettings) || []; }
    catch (_) { return []; }
  }
  function clearFailureExclusions() {
    try { loginReminderPlayback.failedUrls?.clear(); } catch (_) {}
  }
  function restoreFullQueue() {
    if (restoring) return false;
    restoring = true;
    try {
      const state = loginReminderPlayback;
      if (!state || !Array.isArray(state.order)) return false;
      const all = selected();
      if (!all.length || state.signature !== loginReminderPlaylistSignature(loginReminderSettings)) return false;
      const allowed = new Set(all), seen = new Set();
      const retained = state.order.filter(url => {
        if (!allowed.has(url) || seen.has(url)) return false;
        seen.add(url);
        return true;
      });
      if (retained.length === all.length && retained.length === state.order.length) return false;
      const was = state.order[Math.max(0, Number(state.position) || 0)] || '';
      const shuffle = loginReminderSettings.musicMode === 'playlist' &&
        loginReminderSettings.musicPlayback === 'shuffle';
      if (shuffle) {
        const missing = all.filter(url => !seen.has(url));
        for (let i = missing.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [missing[i], missing[j]] = [missing[j], missing[i]];
        }
        state.order = retained.concat(missing);
      } else {
        state.order = all.slice();
      }
      state.position = was && state.order.includes(was)
        ? state.order.indexOf(was)
        : Math.min(Math.max(0, Number(state.position) || 0), state.order.length - 1);
      state.previousCycles = [];
      state.futureCycles = [];
      queueRepairs++;
      return true;
    } catch (_) { return false; }
    finally { restoring = false; }
  }
  function sameUrl(a, b) {
    if (!a || !b) return false;
    try { return new URL(a, location.href).href === new URL(b, location.href).href; }
    catch (_) { return String(a) === String(b); }
  }
  function stopAutomatic(reason) {
    blockedAutomatic++;
    lastBlockReason = reason;
    clearFailureExclusions();
    restoreFullQueue();
    try { studentHomeMusic.userPaused = true; } catch (_) {}
    try { loginReminderAudio?.pause(); } catch (_) {}
    try { originalRender(); } catch (_) {}
    return false;
  }
  function isActiveMusic() {
    try { return !!loginReminderAudio && !studentHomeMusic.off &&
      isLoginReminderMusicSessionActive(loginReminderMusicSessionToken); }
    catch (_) { return false; }
  }

  // The original V61 playLoginReminderUrl() can reject AFTER a rapid manual
  // Next has already replaced its audio. That stale catch marks the old URL as
  // failed and calls advanceLoginReminderTrack(fromError), shrinking the queue.
  // Filter stale errors and never let fromError remove a playlist entry.
  window.advanceLoginReminderTrack = async function guardedAdvance(direction = 1, settings = loginReminderSettings, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const error = opts.fromError === true;
    const ended = opts.fromEnded === true;
    const silent = opts.fromSmartSilence === true;
    const automatic = error || ended || silent;
    const activeAudio = loginReminderAudio;
    if (automatic) {
      if (!isActiveMusic()) return false;
      if (opts.sessionToken != null && !isLoginReminderMusicSessionActive(opts.sessionToken)) return false;
      if (error) {
        const failedUrl = String(opts.failedUrl || '');
        const playingUrl = activeAudio?.currentSrc || activeAudio?.src || '';
        if (failedUrl && !sameUrl(failedUrl, playingUrl)) {
          // Late play() rejection from the audio instance we already replaced.
          ignoredStaleErrors++;
          clearFailureExclusions();
          restoreFullQueue();
          return false;
        }
      }
      if (ended && !activeAudio?.ended) return false;
      if (silent && (opts.expectedAudio !== activeAudio ||
          !sameUrl(opts.expectedUrl, activeAudio?.currentSrc || activeAudio?.src))) return false;
      if (autoHandled.has(activeAudio)) return false; // Only one transition per audio element.
      const now = Date.now();
      while (autoRecent.length && now - autoRecent[0].at > 9000) autoRecent.shift();
      if (autoRecent.length >= 2 || (error && autoRecent.some(row => row.error))) {
        return stopAutomatic(error ? 'consecutive-audio-errors' : 'rapid-automatic-transitions');
      }
      autoHandled.add(activeAudio);
      autoRecent.push({ at: now, error });
    } else {
      // Every explicit Next/Previous is respected; it moves exactly one slot.
      // Automatic failure history must not disable subsequent manual controls.
      autoRecent.length = 0;
      try { if (!studentHomeMusic.off) studentHomeMusic.userPaused = false; } catch (_) {}
    }

    clearFailureExclusions();
    restoreFullQueue();
    const safeOptions = error ? { ...opts, fromError: false } : opts;
    try { return await originalAdvance.call(this, direction, settings, safeOptions); }
    finally {
      clearFailureExclusions();
      restoreFullQueue();
    }
  };
  window.renderStudentHomeMusic = function safeMusicRender() {
    // Recover from a shortened queue already left in this browser session.
    clearFailureExclusions();
    restoreFullQueue();
    return originalRender.apply(this, arguments);
  };

  // KEEP V61's built-in per-song leading-silence detection untouched.
  // Add only a separate, conservative trailing-silence probe. Silent intros
  // remain managed by getLoginReminderAudibleStart() from the original app.
  const outroCache = new Map();
  const temporarilyUnavailable = new Map();
  const CACHE_KEY = 'studentCodeStudio.loginReminderOutroTrim.v61-safeguarded-2';
  const MAX_CACHE = 120;
  const MIN_TRACK_SECONDS = 12;
  const MIN_SILENCE_SECONDS = 2.0;
  const MIN_AUDIBLE_PLAY_SECONDS = 6;
  const SAFETY_PAD = 0.8;
  const MAX_SCAN_BACK = 26;
  let probeBusy = false;
  let verifiedOutros = 0;
  let silenceNexts = 0;
  try {
    const previous = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
    if (previous && typeof previous === 'object' && !Array.isArray(previous)) {
      for (const [url, item] of Object.entries(previous).slice(-MAX_CACHE)) {
        const end = Number(item?.end), duration = Number(item?.duration);
        if (/^https?:\/\//.test(url) && Number.isFinite(end) &&
            Number.isFinite(duration) && duration >= MIN_TRACK_SECONDS &&
            end >= MIN_AUDIBLE_PLAY_SECONDS && duration - end >= MIN_SILENCE_SECONDS) {
          outroCache.set(url, {end, duration});
        }
      }
    }
  } catch (_) {}
  function validOutro(url, duration) {
    const data = outroCache.get(url);
    return data && Number.isFinite(duration) && Math.abs(duration - data.duration) < 0.75 &&
      duration - data.end >= MIN_SILENCE_SECONDS && data.end >= MIN_AUDIBLE_PLAY_SECONDS
      ? data : null;
  }
  function storeOutro(url, data) {
    if (!data || !Number.isFinite(data.end) || !Number.isFinite(data.duration)) return;
    if (data.duration - data.end < MIN_SILENCE_SECONDS) {
      // Still remember a full-length verified track so it isn't rescanned.
      data = { end: data.duration, duration: data.duration };
    }
    outroCache.delete(url);
    outroCache.set(url, {end: Math.round(data.end * 1000) / 1000,
      duration: Math.round(data.duration * 1000) / 1000});
    while (outroCache.size > MAX_CACHE) outroCache.delete(outroCache.keys().next().value);
    verifiedOutros++;
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(outroCache))); } catch (_) {}
  }
  function isCurrent(audio, token) {
    try { return loginReminderAudio === audio && !studentHomeMusic.off &&
      isLoginReminderMusicSessionActive(token); }
    catch (_) { return false; }
  }
  async function probeOutro(url) {
    if (typeof window.measureLoginReminderProbeAt !== 'function' ||
        typeof window.loginReminderMetricHasAnySignal !== 'function' ||
        typeof window.waitLoginReminderMediaEvent !== 'function') return null;
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context || !/^https?:\/\//i.test(url)) return null;
    let context, probe;
    const deadline = Date.now() + 14500;
    try {
      context = new Context();
      probe = new Audio();
      probe.preload = 'auto';
      probe.playsInline = true;
      probe.crossOrigin = 'anonymous';
      probe.src = url;
      const source = context.createMediaElementSource(probe);
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0;
      const output = context.createGain();
      output.gain.value = 0;
      source.connect(analyser);
      analyser.connect(output);
      output.connect(context.destination);
      try { await context.resume(); } catch (_) { return null; }
      if (probe.readyState < 1) await waitLoginReminderMediaEvent(probe, 'loadedmetadata', 1600);
      const duration = Number(probe.duration);
      if (!Number.isFinite(duration) || duration < MIN_TRACK_SECONDS) return null;
      if (probe.readyState < 2) await waitLoginReminderMediaEvent(probe, 'canplay', 1600);
      try { await probe.play(); } catch (_) { return null; }
      const samples = new Float32Array(analyser.fftSize);
      const measure = async at => {
        if (Date.now() > deadline) return null;
        const metric = await measureLoginReminderProbeAt(probe, analyser, at, samples);
        if (!metric || probe.error || context.state !== 'running' ||
            Math.abs(Number(probe.currentTime) - at) > 0.75) return null;
        return loginReminderMetricHasAnySignal(metric);
      };
      let lastAudible = null, firstSilent = duration - 0.08;
      const scanWindow = Math.min(MAX_SCAN_BACK, duration * 0.4);
      for (let back = 0.55; back < scanWindow; back += back < 8 ? 0.50 : 0.90) {
        const at = duration - back;
        const hasSound = await measure(at);
        if (hasSound === null) return null;
        if (hasSound) { lastAudible = at; break; }
        firstSilent = at;
      }
      if (lastAudible == null) return null; // Never assume fully silent audio is trimmed.
      if (duration - lastAudible <= MIN_SILENCE_SECONDS + SAFETY_PAD) return {end:duration,duration};
      const check1 = await measure(Math.max(0.2, lastAudible - 0.3));
      const check2 = await measure(Math.max(0.2, lastAudible - 0.65));
      if (check1 !== true && check2 !== true) return null;
      let low = lastAudible, high = firstSilent;
      for (let pass = 0; pass < 5 && high - low > 0.09; pass++) {
        const mid = (low + high) / 2;
        const sounding = await measure(mid);
        if (sounding === null) return null;
        if (sounding) low = mid;
        else high = mid;
      }
      const end = Math.min(duration, low + SAFETY_PAD);
      if (end < MIN_AUDIBLE_PLAY_SECONDS) return null;
      return {end, duration};
    } catch (_) { return null; }
    finally {
      if (probe) {
        try { probe.pause(); } catch (_) {}
        try { probe.removeAttribute('src'); probe.load(); } catch (_) {}
      }
      if (context) try { await context.close(); } catch (_) {}
    }
  }
  function attachOutro(audio, url, settings, options = {}) {
    if (!audio || !url) return;
    const token = Number(options.sessionToken || loginReminderMusicSessionToken);
    let cutoff = null, started = false, scanning = false;
    let transitioned = false, loopCooldown = 0;
    const refresh = () => {
      const data = validOutro(url, Number(audio.duration));
      cutoff = data ? data.end : null;
    };
    const beginScan = () => {
      if (started || scanning || probeBusy || !isCurrent(audio, token) ||
          audio.paused || audio.ended) return;
      const duration = Number(audio.duration);
      if (!Number.isFinite(duration) || duration < MIN_TRACK_SECONDS) return;
      if (outroCache.has(url)) { refresh(); return; }
      if ((temporarilyUnavailable.get(url) || 0) > Date.now()) return;
      started = scanning = probeBusy = true;
      Promise.resolve().then(async () => {
        // The V61 intro analyzer may already be running for this exact URL;
        // wait for it rather than opening two analysis streams simultaneously.
        try { await getLoginReminderAudibleStart(url); } catch (_) {}
        if (!isCurrent(audio, token) || audio.paused) return null;
        return probeOutro(url);
      }).then(result => {
        if (result) storeOutro(url, result);
        else temporarilyUnavailable.set(url, Date.now() + 10 * 60 * 1000);
        if (isCurrent(audio, token)) refresh();
      }).catch(() => temporarilyUnavailable.set(url, Date.now() + 10 * 60 * 1000))
        .finally(() => { scanning = probeBusy = false; });
    };
    audio.addEventListener('loadedmetadata', refresh);
    audio.addEventListener('play', beginScan);
    audio.addEventListener('timeupdate', () => {
      if (!isCurrent(audio, token) || audio.paused || audio.ended || audio.seeking || transitioned) return;
      if (!started && !probeBusy && !outroCache.has(url)) beginScan();
      if (cutoff == null) refresh();
      const now = Number(audio.currentTime);
      if (cutoff == null || !Number.isFinite(now) || now < cutoff ||
          now < MIN_AUDIBLE_PLAY_SECONDS || Date.now() < loopCooldown) return;
      if (audio.loop) {
        let startAt = 0;
        try { startAt = Number(loginReminderAudibleStartCache.get(url)) || 0; } catch (_) {}
        loopCooldown = Date.now() + 900;
        try { audio.currentTime = Math.max(0, Math.min(startAt, cutoff - 1.1)); } catch (_) {}
        return;
      }
      transitioned = true;
      try { audio.pause(); } catch (_) {}
      try { loginReminderPlayback.lastUrl = url; } catch (_) {}
      silenceNexts++;
      Promise.resolve(advanceLoginReminderTrack(1, settings, {
        autoplay: true, fromSmartSilence: true, expectedAudio: audio,
        expectedUrl: url, sessionToken: token
      })).catch(() => {});
    });
    refresh();
  }
  window.createLoginReminderAudio = function safeMusicCreateAudio(url, settings, options = {}) {
    const audio = originalCreate.apply(this, arguments);
    // Strong race fix: when a rapid Next pauses an OLD audio.play() promise,
    // suppress that stale AbortError *before* the original V61 catch executes.
    // Otherwise its catch can mistake the error for the NEW active track,
    // including when the same URL appears again after a shuffle cycle.
    try {
      const nativePlay = audio.play.bind(audio);
      const token = Number(options.sessionToken || loginReminderMusicSessionToken);
      audio.play = function guardedPlay() {
        let promise;
        try { promise = nativePlay.apply(audio, arguments); }
        catch (error) { promise = Promise.reject(error); }
        return Promise.resolve(promise).catch(error => {
          if (loginReminderAudio !== audio || !isLoginReminderMusicSessionActive(token)) {
            ignoredStaleErrors++;
            return undefined; // Original V61 checks identity after await.
          }
          throw error;
        });
      };
    } catch (_) { /* Leave native play untouched if the platform forbids wrapping. */ }
    try { attachOutro(audio, String(url || ''), settings, options); } catch (_) {}
    return audio;
  };
  clearFailureExclusions();
  restoreFullQueue();
  window.G8CodeV61MusicFix = {
    installed: true, version: '61-music-stable-rapid-next-and-both-silences',
    inspect() { return {
      configuredTracks: selected().length,
      activeTracks: loginReminderPlayback.order?.length || 0,
      queueRepairs, blockedAutomatic, ignoredStaleErrors,
      analyzedOutros: verifiedOutros, smartOutroTransitions: silenceNexts,
      lastBlockReason
    }; },
    getOutro(url) { return outroCache.get(String(url || '')) || null; }
  };
})();
