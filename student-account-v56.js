/* G8Code V56 | Account Settings focused sections.
 * This UI enhancement does not replace the existing auth, push or logout
 * handlers and intentionally uses no MutationObserver or polling loops.
 */
(() => {
  'use strict';
  function init() {
    const overlay = document.getElementById('studentAccountSettingsOverlay');
    if (!overlay || overlay.dataset.v56Initialized) return;
    const body = overlay.querySelector('.sh-settings-body');
    const notifications = overlay.querySelector('.v55-notifications-group');
    const passwordButton = document.getElementById('shSettingsChangeButton');
    const passwordForm = document.getElementById('shSettingsPasswordForm');
    if (!body || !notifications || !passwordButton || !passwordForm) return;
    overlay.dataset.v56Initialized = '1';
    const setMode = mode => {
      overlay.dataset.v56Mode = mode;
      body.scrollTop = 0;
    };
    function ensureVisible(element) {
      if (!element || overlay.classList.contains('hidden')) return;
      const a = element.getBoundingClientRect();
      const b = body.getBoundingClientRect();
      if (a.bottom > b.bottom - 8) body.scrollTop += a.bottom - b.bottom + 12;
      if (a.top < b.top + 8) body.scrollTop -= b.top + 8 - a.top;
    }
    function focusSection(mode, target) {
      setMode(mode);
      requestAnimationFrame(() => {
        body.scrollTop = 0;
        if (target) ensureVisible(target);
      });
    }
    notifications.addEventListener('toggle', () => {
      if (overlay.classList.contains('hidden')) return;
      if (notifications.open) {
        focusSection('notifications', notifications);
      } else if (overlay.dataset.v56Mode === 'notifications') {
        setMode('overview');
      }
    });
    passwordButton.addEventListener('click', () => {
      // The existing script.js listener runs first and updates the form. Read
      // the resulting state; do not toggle the form ourselves.
      if (passwordForm.classList.contains('hidden')) {
        setMode('overview');
      } else {
        focusSection('password', document.getElementById('shSettingsCurrentPassword'));
      }
    });
    document.getElementById('shSettingsCancelChange')?.addEventListener('click', () => {
      if (passwordForm.classList.contains('hidden')) {
        setMode('overview');
        requestAnimationFrame(() => ensureVisible(passwordButton));
      }
    });
    // When a field is focused by touch or Tab, keep it clear of the pinned
    // footer. This handles mobile keyboard viewport adjustments without loops.
    passwordForm.addEventListener('focusin', event => {
      if (overlay.dataset.v56Mode === 'password') {
        requestAnimationFrame(() => ensureVisible(event.target));
      }
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => {
        if (overlay.dataset.v56Mode === 'password' && !overlay.classList.contains('hidden')) {
          requestAnimationFrame(() => ensureVisible(document.activeElement));
        }
      }, { passive: true });
    }
    // Reset view after close/reopen; never observe or mutate app-owned classes.
    document.getElementById('shSettingsClose')?.addEventListener('click', () => setMode('overview'));
    document.getElementById('studentHomeAccountBtn')?.addEventListener('click', () => {
      setMode('overview');
      notifications.open = false;
    }, { capture: true });
    overlay.addEventListener('keydown', event => {
      if (event.key === 'Escape') setMode('overview');
    });
    overlay.addEventListener('click', event => {
      if (event.target === overlay) setMode('overview');
    });
    // For very short viewports, let the user scroll the *settings content*
    // safely. Do not force autofocus, because script.js already handles it.
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
