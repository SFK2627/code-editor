/* G8Code V61 SAFE — optional, per-track trailing silence detection for the
   post-login student music player and its Student Home handoff.
   This script runs AFTER the original script.js; it never rewrites Firebase
   settings, changes audio source URLs, or touches the Code Explorer player.

   Audio analysis is best effort. CORS/autoplay/seek failures preserve the
   original playback and native ended/loop transitions. */
(() => {
  'use strict';
  const originalCreate = window.createLoginReminderAudio;
  if (typeof originalCreate !== 'function' || typeof window.advanceLoginReminderTrack !== 'function' ||
      typeof window.measureLoginReminderProbeAt !== 'function' ||
      typeof window.loginReminderMetricHasAnySignal !== 'function') return;
  if (window.G8CodeSmartSilenceV61?.installed || window.G8CodeSmartSilenceV63?.installed) return;

  const CACHE_KEY = 'studentCodeStudio.loginReminderOutroTrim.v63';
  const MAX_CACHE_ENTRIES = 120;
  const MIN_TRACK_SECONDS = 12;
  const MAX_OUTRO_SCAN_SECONDS = 30;
  const MIN_SILENCE_TO_SKIP = 1.45;
  const OUTRO_SAFETY_PAD = 0.70;
  const SCAN_DEADLINE_MS = 14000;
  const FAILED_RETRY_MS = 10 * 60 * 1000;
  const cutoffCache = new Map();
  const unsuccessful = new Map();
  let scanBusy = false; // At most ONE silent analysis stream at a time.

  try {
    const old = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
    if (old && typeof old === 'object' && !Array.isArray(old)) {
      Object.entries(old).slice(-MAX_CACHE_ENTRIES).forEach(([url, item]) => {
        const end = Number(item?.end), duration = Number(item?.duration);
        if (url && /^https?:\/\//i.test(url) && Number.isFinite(end) && Number.isFinite(duration) &&
            duration >= MIN_TRACK_SECONDS && end >= 0 && end <= duration) {
          cutoffCache.set(url, { end, duration });
        }
      });
    }
  } catch (_) { /* Private browsing or unavailable storage: memory-only. */ }

  const isAllowed = (audio, token) => {
    try {
      return loginReminderAudio === audio &&
        isLoginReminderMusicSessionActive(token) &&
        !studentHomeMusic.off;
    } catch (_) { return false; }
  };
  const measuredDuration = audio => Number(audio?.duration);
  const validEntry = (url, duration) => {
    const entry = cutoffCache.get(url);
    if (!entry || !Number.isFinite(duration) || duration < MIN_TRACK_SECONDS ||
        Math.abs(duration - entry.duration) > 0.75) return null;
    return entry;
  };
  function remember(url, entry) {
    cutoffCache.delete(url);
    cutoffCache.set(url, {
      end: Math.round(entry.end * 1000) / 1000,
      duration: Math.round(entry.duration * 1000) / 1000
    });
    while (cutoffCache.size > MAX_CACHE_ENTRIES) cutoffCache.delete(cutoffCache.keys().next().value);
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(cutoffCache))); } catch (_) {}
  }
  function shouldUse(entry) {
    return entry && entry.duration - entry.end >= MIN_SILENCE_TO_SKIP;
  }

  async function probeTrailingSilence(url) {
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor || !/^https?:\/\//i.test(url)) return null;
    let context = null;
    let probe = null;
    const deadline = Date.now() + SCAN_DEADLINE_MS;
    try {
      context = new AudioContextCtor();
      probe = new Audio();
      probe.preload = 'auto';
      probe.playsInline = true;
      probe.crossOrigin = 'anonymous';
      probe.src = url;
      const source = context.createMediaElementSource(probe);
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0;
      const silentOutput = context.createGain();
      silentOutput.gain.value = 0;
      source.connect(analyser);
      analyser.connect(silentOutput);
      silentOutput.connect(context.destination);
      try { await context.resume(); } catch (_) { return null; }
      if (probe.readyState < 1) await waitLoginReminderMediaEvent(probe, 'loadedmetadata', 1700);
      const duration = measuredDuration(probe);
      if (!Number.isFinite(duration) || duration < MIN_TRACK_SECONDS) return null;
      if (probe.readyState < 2) await waitLoginReminderMediaEvent(probe, 'canplay', 1700);
      // A blocked probe MUST NEVER cause the real song to pause or skip.
      try { await probe.play(); } catch (_) { return null; }
      const samples = new Float32Array(analyser.fftSize);
      const measure = async at => {
        if (Date.now() > deadline) return null;
        const metric = await measureLoginReminderProbeAt(probe, analyser, at, samples);
        if (!metric || !Number.isFinite(metric.at) ||
            Math.abs(Number(probe.currentTime) - at) > 0.75 ||
            probe.error || context.state !== 'running') return null;
        return loginReminderMetricHasAnySignal(metric);
      };

      // Search BACKWARD only from the actual end. Silence in the middle of a
      // song can never trigger a skip; audible material later wins.
      const reach = Math.min(MAX_OUTRO_SCAN_SECONDS, duration * 0.35);
      const checks = [];
      for (let fromEnd = 0.6; fromEnd < reach; fromEnd += fromEnd < 8 ? 0.55 : 0.85) {
        checks.push(Math.max(0, duration - fromEnd));
      }
      let nearestSilentTime = duration - 0.1;
      let lastAudible = null;
      for (const at of checks) {
        const heard = await measure(at);
        if (heard === null) return null; // CORS, seek or decoding failure.
        if (heard) { lastAudible = at; break; }
        nearestSilentTime = at;
      }
      if (lastAudible === null) return null; // Unknown; never guess where audio ends.
      if (duration - lastAudible <= MIN_SILENCE_TO_SKIP) {
        return { end: duration, duration }; // A normal end: no trim.
      }

      // Guard against a single isolated click or false analyser sample. We
      // need at least one other audible window immediately BEFORE the last.
      // One probe can seek to only one timestamp at a time; do not run
      // competing measurements concurrently.
      const earlier1 = await measure(Math.max(0.1, lastAudible - 0.24));
      const earlier2 = await measure(Math.max(0.1, lastAudible - 0.58));
      if (earlier1 !== true && earlier2 !== true) return null;

      // Boundary refinement: low is audible, high is near-silent. The safety
      // pad preserves breath, quiet instrumental tails and gentle fade-outs.
      let low = lastAudible;
      let high = nearestSilentTime;
      for (let pass = 0; pass < 5 && high - low > 0.10; pass += 1) {
        const mid = (low + high) / 2;
        const heard = await measure(mid);
        if (heard === null) return null;
        if (heard) low = mid;
        else high = mid;
      }
      const end = Math.min(duration, low + OUTRO_SAFETY_PAD);
      if (duration - end < MIN_SILENCE_TO_SKIP) return { end: duration, duration };
      return { end, duration };
    } catch (_) {
      return null;
    } finally {
      if (probe) {
        try { probe.pause(); } catch (_) {}
        try { probe.removeAttribute('src'); probe.load(); } catch (_) {}
      }
      if (context) try { await context.close(); } catch (_) {}
    }
  }

  function setupOutroDetection(audio, rawUrl, settings, options = {}) {
    const url = String(rawUrl || '');
    if (!audio || !url) return;
    const token = Number(options.sessionToken || loginReminderMusicSessionToken);
    let cutoff = null;
    let advanced = false;
    let requested = false;
    let lastAttempt = 0;
    const refreshCached = () => {
      const entry = validEntry(url, measuredDuration(audio));
      cutoff = shouldUse(entry) ? entry.end : null;
    };
    const scheduleScan = () => {
      if (requested || !isAllowed(audio, token) || audio.paused || audio.ended) return;
      const duration = measuredDuration(audio);
      if (!Number.isFinite(duration) || duration < MIN_TRACK_SECONDS) return;
      const cached = validEntry(url, duration);
      if (cached) { refreshCached(); return; }
      if (scanBusy || (unsuccessful.get(url) || 0) > Date.now()) return;
      requested = true;
      scanBusy = true;
      lastAttempt = Date.now();
      // Reuse the source app's existing leading-silence probe first. This
      // prevents two analysis streams for the SAME song running in parallel.
      Promise.resolve().then(async () => {
        try { await getLoginReminderAudibleStart(url); } catch (_) {}
        if (!isAllowed(audio, token) || audio.paused || audio.ended) return null;
        return probeTrailingSilence(url);
      }).then(result => {
        if (result) remember(url, result);
        else unsuccessful.set(url, Date.now() + FAILED_RETRY_MS);
        if (isAllowed(audio, token)) refreshCached();
      }).catch(() => {
        unsuccessful.set(url, Date.now() + FAILED_RETRY_MS);
      }).finally(() => { scanBusy = false; });
    };
    audio.addEventListener('loadedmetadata', refreshCached);
    audio.addEventListener('play', scheduleScan);
    audio.addEventListener('timeupdate', () => {
      if (!isAllowed(audio, token) || audio.paused || audio.seeking || audio.ended || advanced) return;
      if (cutoff === null) {
        refreshCached();
        if (!requested && !scanBusy && (!lastAttempt || Date.now() - lastAttempt > 30000)) scheduleScan();
      }
      if (cutoff === null || !Number.isFinite(audio.currentTime) || audio.currentTime < cutoff) return;
      advanced = true;
      if (audio.loop) {
        // In Single Song mode, replay this song from its independently learned
        // audible start; do not convert looping into 'Next' navigation.
        let beginning = 0;
        try { beginning = Number(loginReminderAudibleStartCache.get(url)) || 0; } catch (_) {}
        try { audio.currentTime = Math.max(0, Math.min(beginning, cutoff - 1)); } catch (_) {}
        advanced = false;
        return;
      }
      // Same one-step queue advance as the native 'ended' handler. Pausing
      // before advancing avoids a second 'ended' event from the old audio.
      try { audio.pause(); } catch (_) {}
      try { loginReminderPlayback.lastUrl = url; } catch (_) {}
      Promise.resolve(advanceLoginReminderTrack(1, settings, {
        autoplay: true, fromEnded: true, sessionToken: token
      })).catch(() => {});
    });
    refreshCached();
  }

  window.createLoginReminderAudio = function v61CreateLoginReminderAudio(url, settings, options) {
    const audio = originalCreate.apply(this, arguments);
    try { setupOutroDetection(audio, url, settings, options || {}); } catch (_) {}
    return audio;
  };
  window.G8CodeSmartSilenceV61 = Object.freeze({
    installed: true,
    version: '61-music-addon',
    getCachedOutro(url) {
      return cutoffCache.get(String(url || '')) || null;
    }
  });
})();
