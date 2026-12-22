/* G8Code V20: mobile coding layout when the on-screen keyboard is visible.
   Additive to the existing editor: it never changes code, saves, or routing. */
(() => {
  'use strict';
  const input = document.getElementById('codeInput');
  if (!input) return;

  const body = document.body;
  const mobile = window.matchMedia('(max-width: 700px)');
  const viewport = window.visualViewport;
  const keyboardClass = 'studio-mobile-keyboard-open';
  const minimumKeyboardHeight = 120; // Ignore collapsing browser toolbars.
  let unfocusedHeight = 0;
  let heightAtFocus = 0;
  let frame = 0;
  let orientationTimer = 0;

  const height = () => Math.max(0, viewport ? viewport.height : window.innerHeight);
  const focusedOnCode = () => document.activeElement === input;
  const canUseMobileLayout = () => mobile.matches && body.dataset.immersive !== 'preview';

  function clearKeyboardLayout() {
    body.classList.remove(keyboardClass);
    body.style.removeProperty('--studio-keyboard-visible-height');
  }

  function updateLayout() {
    frame = 0;
    const visibleHeight = height();

    if (!focusedOnCode() || !canUseMobileLayout()) {
      clearKeyboardLayout();
      if (!focusedOnCode()) {
        unfocusedHeight = Math.max(unfocusedHeight, visibleHeight);
        heightAtFocus = 0;
      }
      return;
    }

    // Chrome Android can shrink EITHER the visual viewport alone or both
    // the layout and visual viewports, depending on the browser setting.
    // Comparing only innerHeight and visualViewport.height misses case two.
    const beforeKeyboard = Math.max(unfocusedHeight, heightAtFocus);
    const heightLost = Math.max(0, beforeKeyboard - visibleHeight);
    const viewportGap = viewport
      ? Math.max(0, window.innerHeight - viewport.height - Math.max(0, viewport.offsetTop))
      : 0;
    const virtualKeyboardHeight = window.navigator.virtualKeyboard?.boundingRect?.height || 0;
    const keyboardOpen = heightLost >= minimumKeyboardHeight ||
      viewportGap >= minimumKeyboardHeight ||
      virtualKeyboardHeight >= minimumKeyboardHeight;

    body.classList.toggle(keyboardClass, keyboardOpen);
    if (keyboardOpen) {
      // This avoids placing the editor below an overlaying keyboard on
      // browsers that do not resize the layout viewport automatically.
      body.style.setProperty('--studio-keyboard-visible-height', `${Math.max(160, visibleHeight)}px`);
    } else {
      body.style.removeProperty('--studio-keyboard-visible-height');
    }
  }

  function scheduleUpdate() {
    if (!frame) frame = window.requestAnimationFrame(updateLayout);
  }

  function onFocus() {
    // Capture the height from BEFORE the Android keyboard starts opening.
    heightAtFocus = Math.max(unfocusedHeight, height());
    scheduleUpdate();
  }
  function onBlur() {
    clearKeyboardLayout();
    scheduleUpdate();
  }
  function onOrientationChange() {
    clearKeyboardLayout();
    unfocusedHeight = height();
    heightAtFocus = unfocusedHeight;
    window.clearTimeout(orientationTimer);
    orientationTimer = window.setTimeout(() => {
      unfocusedHeight = height();
      heightAtFocus = unfocusedHeight;
      scheduleUpdate();
    }, 350);
    scheduleUpdate();
  }

  unfocusedHeight = height();
  input.addEventListener('focus', onFocus);
  input.addEventListener('blur', onBlur);
  viewport?.addEventListener('resize', scheduleUpdate);
  viewport?.addEventListener('scroll', scheduleUpdate);
  window.addEventListener('resize', scheduleUpdate);
  window.addEventListener('orientationchange', onOrientationChange);
  const onBreakpointChange = () => {
    if (!mobile.matches) clearKeyboardLayout();
    else unfocusedHeight = Math.max(unfocusedHeight, height());
    scheduleUpdate();
  };
  if (mobile.addEventListener) mobile.addEventListener('change', onBreakpointChange);
  else mobile.addListener?.(onBreakpointChange);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) scheduleUpdate();
  });
  // Full Editor and the normal workspace share the same textarea.
  // Listen to both tab/mode changes without interfering with their handlers.
  document.addEventListener('click', scheduleUpdate);
  scheduleUpdate();
})();
