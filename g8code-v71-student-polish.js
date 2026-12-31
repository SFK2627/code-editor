/* G8Code V71 — strictly student UI affordances.
   No audio/playlist/grade data manipulation. */
(() => {
  'use strict';
  const progressCard = document.getElementById('loginReminderProgressWidget');
  const progressToggle = document.getElementById('loginReminderProgressToggle');
  if (progressCard && progressToggle && !progressCard.dataset.v71ClickReady) {
    progressCard.dataset.v71ClickReady = 'true';
    // Preserve the original button and its established grade/progress logic.
    // Pressing the rest of the card should delegate exactly one click.
    progressCard.addEventListener('click', (event) => {
      if (event.target.closest('#loginReminderProgressToggle')) return;
      if (event.target.closest('a,button,input,select,textarea')) return;
      progressToggle.click();
    });
  }
})();


/* Mobile title ticker: keep the full title in a fixed-height viewport, instead
   of growing the whole modal. Only moves when the actual text overflows. */
(() => {
  'use strict';
  const title = document.getElementById('studentHomeMusicTitle');
  if (!title || title.parentElement?.classList.contains('sh-music-title-window')) return;
  const slot = document.createElement('span');
  slot.className = 'sh-music-title-window';
  title.parentNode.insertBefore(slot,title);
  slot.appendChild(title);
  let pending = false;
  function measure() {
    pending = false;
    const travel = Math.max(0,Math.ceil(title.scrollWidth - slot.clientWidth + 3));
    slot.classList.toggle('is-overflowing', travel > 4);
    slot.style.setProperty('--g8-title-travel', travel + 'px');
    slot.style.setProperty('--g8-title-duration', Math.max(9,Math.min(55,7 + travel / 25)).toFixed(1) + 's');
  }
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(measure);
  }
  new MutationObserver(schedule).observe(title,{subtree:true,childList:true,characterData:true});
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(schedule).observe(slot);
  } else window.addEventListener('resize', schedule, {passive:true});
  schedule();
})();


/* V86: the mobile mini-player body opens the existing full player.
   Do not attach a handler to the parent or the Play/Pause button: the
   dedicated native buttons cannot accidentally trigger one another. */
(() => {
  'use strict';
  const open = document.getElementById('studentHomeMusicMiniOpen');
  const panel = document.getElementById('studentHomeMusicPanel');
  const toggle = document.getElementById('studentHomeMusicPlaylistToggle');
  const play = document.getElementById('studentHomeMusicPlay');
  if (!open || !panel || !toggle) return;
  const phone = window.matchMedia('(max-width:700px)');
  open.addEventListener('click', () => {
    if (!phone.matches || panel.classList.contains('hidden') || panel.dataset.view !== 'playlist') return;
    // Reuse the established view switch: do not touch playback, audio, queue,
    // search value, current track, or Anti-Silence settings.
    toggle.click();
    if (panel.dataset.view === 'player') play?.focus({preventScroll:true});
  });
  open.hidden = false;
})();
