/* G8Code V39: safe UI-only enhancements for Lessons/Activities.
   Does not replace existing click handlers, Firebase reads or filter functions. */
(() => {
  'use strict';
  const actionLabels = {
    lessonPdfMarkDoneBtn: 'Mark lesson done',
    lessonPdfHeartBtn: 'Heart lesson',
    lessonPdfFullscreenBtn: 'Toggle fullscreen lesson',
    lessonPdfOpenBtn: 'Open lesson in a new tab',
    lessonPdfDownloadBtn: 'Download lesson PDF',
    lessonPdfCloseBtn: 'Close lesson',
    givenActivityViewerReadBtn: 'Mark activity as read',
    givenActivityViewerHeartBtn: 'Heart activity',
    givenActivityViewerInstructionsBtn: 'Show activity instructions',
    givenActivityViewerOpenBtn: 'Open activity attachment',
    givenActivityViewerDownloadBtn: 'Download attachment',
    givenActivityViewerCloseBtn: 'Close activity'
  };

  function enhanceActionLabels() {
    Object.entries(actionLabels).forEach(([id, label]) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.add('g8v39-icon-action');
      // Existing scripts still change textContent and active/disabled states.
      // Accessible names and native tooltips remain usable with icon-only CSS.
      if (el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label);
      if (el.getAttribute('title') !== label) el.setAttribute('title', label);
    });
  }

  function enhanceSort(id) {
    const select = document.getElementById(id);
    if (!select || select.dataset.g8v39Enhanced === 'true') return;
    const container = document.createElement('div');
    container.className = 'g8v39-sort-wrap';
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'g8v39-sort-trigger';
    const display = document.createElement('span');
    display.className = 'g8v39-sort-value';
    trigger.appendChild(display);
    const menu = document.createElement('div');
    menu.className = 'g8v39-sort-menu';
    menu.hidden = true;
    menu.setAttribute('role', 'listbox');
    menu.id = id + 'V39Options';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-controls', menu.id);
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-label', select.getAttribute('aria-label') || 'Sort');

    select.parentNode.insertBefore(container, select);
    container.appendChild(select);
    container.appendChild(trigger);
    container.appendChild(menu);
    select.classList.add('g8v39-enhanced-native');
    select.dataset.g8v39Enhanced = 'true';
    select.setAttribute('aria-hidden', 'true');
    select.tabIndex = -1;
    const buttons = [];
    for (const option of select.options) {
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'g8v39-sort-option';
      choice.setAttribute('role', 'option');
      choice.dataset.value = option.value;
      choice.textContent = option.textContent;
      menu.appendChild(choice);
      buttons.push(choice);
    }
    const sync = () => {
      const current = select.selectedOptions[0];
      display.textContent = current ? current.textContent : 'Sort';
      buttons.forEach(btn => btn.setAttribute('aria-selected', String(btn.dataset.value === select.value)));
    };
    const close = (restoreFocus = false) => {
      menu.hidden = true;
      container.classList.remove('is-open');
      trigger.setAttribute('aria-expanded', 'false');
      if (restoreFocus) trigger.focus();
    };
    const open = () => {
      document.querySelectorAll('.g8v39-sort-wrap.is-open').forEach(w => {
        if (w !== container) {
          w.classList.remove('is-open');
          const m = w.querySelector('.g8v39-sort-menu');
          const t = w.querySelector('.g8v39-sort-trigger');
          if (m) m.hidden = true;
          if (t) t.setAttribute('aria-expanded', 'false');
        }
      });
      sync();
      menu.hidden = false;
      container.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
    };
    const selectOption = value => {
      if (select.value !== value) {
        select.value = value;
        // Existing G8Code handlers receive the same native select change event.
        select.dispatchEvent(new Event('input', { bubbles: true }));
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      sync();
      close(true);
    };
    trigger.addEventListener('click', () => menu.hidden ? open() : close());
    buttons.forEach((button, i) => {
      button.addEventListener('click', () => selectOption(button.dataset.value));
      button.addEventListener('keydown', ev => {
        if (ev.key === 'Escape') { ev.preventDefault(); close(true); return; }
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
          ev.preventDefault(); buttons[(i + (ev.key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length].focus();
        }
      });
    });
    trigger.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { if (!menu.hidden) { ev.preventDefault(); close(); } }
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp' || ev.key === 'Enter' || ev.key === ' ') {
        if (ev.key !== 'Enter' && ev.key !== ' ') {
          ev.preventDefault(); open();
          buttons[Math.max(0, buttons.findIndex(b => b.dataset.value === select.value))].focus();
        }
      }
    });
    document.addEventListener('pointerdown', ev => { if (!container.contains(ev.target) && !menu.hidden) close(); });
    select.addEventListener('change', sync);
    sync();
  }

  function init() {
    enhanceActionLabels();
    enhanceSort('lessonLibrarySort');
    enhanceSort('givenActivitiesSort');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once:true});
  else init();
})();
