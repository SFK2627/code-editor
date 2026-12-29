/* G8Code V62 - best-effort MP3 ID3 song titles for Student Login Reminder.
   Standalone, admin-only network requests on input/click. No Firebase writes.
   Preserve teacher-supplied titles and existing music URLs/playback controls. */
(() => {
  'use strict';
  const MAX_TAG_BYTES = 262144;
  const FETCH_TIMEOUT_MS = 4200;
  const FAILURE_CACHE_MS = 12 * 60 * 1000;
  const MAX_CONCURRENT = 2;
  const cached = new Map();
  let scanSerial = 0;
  let autoTimer = 0;
  let isScanning = false;

  const byId = id => document.getElementById(id);
  const textClean = value => String(value || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);

  function safeUrlLabel(rawUrl, index) {
    try {
      const parsed = new URL(String(rawUrl), location.href);
      const pathname = parsed.pathname;
      const leaf = decodeURIComponent(pathname.split('/').filter(Boolean).pop() || '');
      if (/(?:^|\.)jukehost\.co\.uk$/i.test(parsed.hostname) &&
          !/\.(mp3|m4a|aac|ogg|oga|wav|webm|flac)$/i.test(leaf)) return `Track ${index + 1}`;
      const original = leaf.replace(/\.(mp3|m4a|aac|ogg|oga|wav|webm|flac)$/i, '');
      const readable = textClean(original.replace(/[_-]+/g, ' '));
      const generic = /^(?:stream|file|audio|download|media|track|song)(?:\s*\d+)?$/i.test(readable);
      const looksLikeId = /^[a-z0-9_-]{15,}$/i.test(original) ||
        /^(?=.*[a-z])(?=.*[0-9])[a-z0-9]{8,14}$/i.test(original) ||
        /^(?:[0-9a-f]{6,}[-_]?){2,}$/i.test(original) ||
        /^[0-9a-f]{8}-[0-9a-f-]{12,}$/i.test(original) ||
        /^[a-z0-9+\/]{20,}={0,2}$/i.test(original);
      if (readable && !generic && !looksLikeId && /[a-z\p{L}]{2,}/iu.test(readable)) {
        return readable.replace(/\b\w/g, char => char.toUpperCase());
      }
    } catch (_) {}
    return `Track ${index + 1}`;
  }

  // Existing player and admin preview call this global fallback. A JukeHost ID
  // must never masquerade as the actual song title.
  if (typeof window.loginReminderMusicTrackLabel === 'function') {
    window.loginReminderMusicTrackLabel = safeUrlLabel;
  }

  const synchsafe = (data, pos) => ((data[pos] & 127) << 21) |
    ((data[pos + 1] & 127) << 14) | ((data[pos + 2] & 127) << 7) | (data[pos + 3] & 127);
  const be32 = (data, pos) => (data[pos] * 16777216) + (data[pos + 1] << 16) +
    (data[pos + 2] << 8) + data[pos + 3];

  function decodeFrameText(bytes) {
    if (!bytes || bytes.length < 2) return '';
    const encoding = bytes[0];
    let input = bytes.subarray(1);
    try {
      if (encoding === 0) return textClean(new TextDecoder('windows-1252').decode(input).split('\u0000')[0]);
      if (encoding === 3) return textClean(new TextDecoder('utf-8').decode(input).split('\u0000')[0]);
      if (encoding === 1 || encoding === 2) {
        let littleEndian = encoding === 1;
        if (input.length > 1 && input[0] === 255 && input[1] === 254) {
          littleEndian = true; input = input.subarray(2);
        } else if (input.length > 1 && input[0] === 254 && input[1] === 255) {
          littleEndian = false; input = input.subarray(2);
        }
        const evenLen = input.length - input.length % 2;
        let clean = input.subarray(0, evenLen);
        if (!littleEndian) {
          const swapped = new Uint8Array(evenLen);
          for (let i = 0; i < evenLen; i += 2) { swapped[i] = clean[i + 1]; swapped[i + 1] = clean[i]; }
          clean = swapped;
        }
        return textClean(new TextDecoder('utf-16le').decode(clean).split('\u0000')[0]);
      }
    } catch (_) {}
    return '';
  }

  function parseId3(bytes) {
    const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (data.length < 10 || data[0] !== 73 || data[1] !== 68 || data[2] !== 51) return null;
    const major = data[3];
    if (![2, 3, 4].includes(major)) return null;
    const maxEnd = Math.min(data.length, 10 + synchsafe(data, 6));
    const flags = data[5];
    let pos = 10;
    if (major > 2 && (flags & 0x40)) {
      if (pos + 4 > maxEnd) return null;
      const ext = major === 4 ? synchsafe(data, pos) : be32(data, pos) + 4;
      pos += ext;
    }
    let title = '';
    let artist = '';
    while (pos < maxEnd) {
      const old = major === 2;
      const headerSize = old ? 6 : 10;
      if (pos + headerSize > maxEnd) break;
      const id = String.fromCharCode(...data.subarray(pos, pos + (old ? 3 : 4)));
      if (!/^[A-Z0-9]{3,4}$/.test(id)) break;
      const frameSize = old
        ? (data[pos + 3] << 16) + (data[pos + 4] << 8) + data[pos + 5]
        : major === 4 ? synchsafe(data, pos + 4) : be32(data, pos + 4);
      if (!frameSize || frameSize > 10000000) break;
      const end = pos + headerSize + frameSize;
      if (end > maxEnd) break;
      const isTitle = id === (old ? 'TT2' : 'TIT2');
      const isArtist = id === (old ? 'TP1' : 'TPE1');
      // Compressed/encrypted ID3 frames are deliberately not decoded.
      const protectedFrame = !old && (data[pos + 9] & 0x0c) !== 0;
      if (!protectedFrame && (isTitle || isArtist)) {
        let frame = data.subarray(pos + headerSize, end);
        if (flags & 0x80) { // remove ID3 unsynchronisation padding
          const fixed = [];
          for (let i = 0; i < frame.length; i++) {
            fixed.push(frame[i]);
            if (frame[i] === 255 && frame[i + 1] === 0) i++;
          }
          frame = new Uint8Array(fixed);
        }
        const text = decodeFrameText(frame);
        if (isTitle && text) title = text;
        if (isArtist && text) artist = text;
      }
      if (title && artist) break;
      pos = end;
    }
    return (title || artist) ? { title, artist } : null;
  }

  async function tryReadId3(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    let reader = null;
    try {
      const response = await fetch(url, {
        method: 'GET', mode: 'cors', credentials: 'omit',
        headers: { Range: `bytes=0-${MAX_TAG_BYTES - 1}` },
        referrerPolicy: 'no-referrer', signal: controller.signal
      });
      if (!response.ok || response.type === 'opaque' || !response.body) return null;
      reader = response.body.getReader();
      const pieces = [];
      let size = 0;
      while (size < MAX_TAG_BYTES) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value?.length) continue;
        const chunk = value.subarray(0, Math.min(MAX_TAG_BYTES - size, value.length));
        pieces.push(chunk);
        size += chunk.length;
        // Most ID3v2 headers are at the beginning. Once the declared tag
        // has arrived, there is no reason to download further audio bytes.
        if (size >= 10) {
          const first = pieces[0];
          if (first.length >= 10 && first[0] === 73 && first[1] === 68 && first[2] === 51) {
            const needed = 10 + synchsafe(first, 6);
            if (size >= needed) break;
          } else if (first.length >= 10) break;
        }
      }
      const result = new Uint8Array(size);
      let at = 0;
      for (const piece of pieces) { result.set(piece, at); at += piece.length; }
      return parseId3(result);
    } catch (_) { // host CORS rejection, offline, timeout: not fatal
      return null;
    } finally {
      if (reader) try { await reader.cancel(); } catch (_) {}
      controller.abort();
      clearTimeout(timer);
    }
  }

  function settingsSafe() {
    try {
      return typeof getLoginReminderSettingsFromControls === 'function'
        ? getLoginReminderSettingsFromControls() : null;
    } catch (_) { return null; }
  }
  function listedUrls(settings) {
    if (!settings) return [];
    return settings.musicMode === 'playlist' ? (settings.musicPlaylist || []) :
      (settings.musicUrl ? [settings.musicUrl] : []);
  }
  function setStatus(message, type = '') {
    const status = byId('g8AutoSongStatus');
    if (status) { status.textContent = message; status.dataset.state = type; }
  }
  function readFields(url) {
    const rows = byId('loginReminderMusicMetadataRows');
    if (!rows) return {};
    const inputs = [...rows.querySelectorAll('input[data-song-url][data-song-field]')]
      .filter(input => input.dataset.songUrl === url);
    return Object.fromEntries(inputs.map(input => [input.dataset.songField, input]));
  }

  function applyDetected(url, result, serial) {
    if (!result || serial !== scanSerial) return false;
    const settings = settingsSafe();
    if (!listedUrls(settings).includes(url)) return false;
    const inputs = readFields(url);
    let changed = false;
    for (const field of ['title', 'artist']) {
      const control = inputs[field];
      const safeValue = textClean(result[field]);
      if (control && !control.value.trim() && safeValue) {
        control.value = safeValue;
        changed = true;
      }
    }
    if (changed && typeof persistLoginReminderSettings === 'function') {
      // Uses the existing per-URL metadata store, preserving manual entries.
      persistLoginReminderSettings(getLoginReminderSettingsFromControls());
    }
    return changed;
  }

  async function scan({ retry = false } = {}) {
    const settings = settingsSafe();
    if (!settings) return;
    const urls = listedUrls(settings);
    if (!urls.length) { setStatus('Paste an audio link to detect a song title.'); return; }
    const serial = ++scanSerial;
    isScanning = true;
    const button = byId('g8AutoSongButton');
    if (button) button.disabled = true;
    let examined = 0;
    let found = 0;
    let unavailable = 0;
    let alreadyNamed = 0;
    const pending = urls.filter(url => {
      const fields = readFields(url);
      if ((fields.title?.value || '').trim() && (fields.artist?.value || '').trim()) {
        alreadyNamed++; return false;
      }
      const stored = cached.get(url);
      if (!retry && stored && Date.now() - stored.at < FAILURE_CACHE_MS && !stored.result) {
        unavailable++; return false;
      }
      return true;
    });
    setStatus(`Checking audio metadata… 0/${pending.length}`,'loading');
    let cursor = 0;
    async function worker() {
      while (serial === scanSerial && cursor < pending.length) {
        const url = pending[cursor++];
        const old = cached.get(url);
        let result = !retry && old?.result ? old.result : null;
        if (!result) {
          const resolved = typeof resolveLoginReminderMusicUrl === 'function'
            ? resolveLoginReminderMusicUrl(url) : url;
          result = resolved ? await tryReadId3(resolved) : null;
          cached.set(url, { result, at: Date.now() });
        }
        if (serial !== scanSerial) return;
        if (result) {
          applyDetected(url, result, serial);
          found++;
        } else unavailable++;
        examined++;
        setStatus(`Reading song tags… ${examined}/${pending.length} (${found} found)`,'loading');
      }
    }
    try { await Promise.all(Array.from({ length: Math.min(MAX_CONCURRENT, pending.length) }, worker)); }
    finally {
      if (serial === scanSerial) {
        isScanning = false;
        if (button) button.disabled = false;
        const named = alreadyNamed + found;
        if (found) setStatus(`${found} song${found === 1 ? '' : 's'} detected. Review and click Save to publish titles.${unavailable ? ` ${unavailable} unavailable (may be blocked by host).` : ''}`, 'success');
        else if (named) setStatus(`Existing titles preserved. ${unavailable} song${unavailable === 1 ? '' : 's'} could not be read; enter titles manually if needed.`, 'warn');
        else setStatus(`No readable song tags. JukeHost may block metadata access (CORS), or files lack ID3 tags. Add titles manually if needed.`, 'warn');
      }
    }
  }

  function scheduleAutoScan() {
    clearTimeout(autoTimer);
    // Bump generation so results from an older URL list never apply to a new one.
    scanSerial++;
    autoTimer = setTimeout(() => { scan().catch(() => { setStatus('Automatic detection unavailable. Manual title entry remains available.', 'warn'); }); }, 850);
  }
  function init() {
    const editor = byId('loginReminderMusicMetadataEditor');
    const rows = byId('loginReminderMusicMetadataRows');
    if (!editor || !rows || editor.querySelector('#g8AutoSongButton')) return;
    const toolbar = document.createElement('div');
    toolbar.className = 'g8-auto-song-toolbar';
    const button = document.createElement('button');
    button.type = 'button'; button.id = 'g8AutoSongButton';
    button.textContent = 'Detect song titles';
    button.title = 'Retry MP3 ID3 title and artist detection (when the host permits it)';
    const status = document.createElement('span');
    status.id = 'g8AutoSongStatus'; status.className = 'g8-auto-song-status';
    status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    status.textContent = 'Automatically checks new links. Existing titles are kept.';
    toolbar.append(button, status);
    editor.querySelector('.login-music-metadata-head')?.after(toolbar);
    button.addEventListener('click', () => {
      clearTimeout(autoTimer);
      scan({ retry: true }).catch(() => setStatus('Detection unavailable. Your manual titles are safe.', 'warn'));
    });
    for (const id of ['loginReminderMusicUrlInput', 'loginReminderMusicPlaylistText']) {
      byId(id)?.addEventListener('input', scheduleAutoScan);
      byId(id)?.addEventListener('change', scheduleAutoScan);
    }
    byId('loginReminderMusicModeSelect')?.addEventListener('change', scheduleAutoScan);
  }
  // Only safe one-time listeners. Never attach MutationObservers or alter login startup timers.
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
  // Testable, read-only parsing helpers. No cloud / account access.
  window.G8CodeMusicAutoTitlesV62 = Object.freeze({ parseId3, safeUrlLabel, scan });
})();
