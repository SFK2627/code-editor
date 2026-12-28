/* V53: Read-only inbox presentation controls for the user's uploaded working site.
   Does not touch Firebase, grading, project saves, core startup, or source records.
   Important: observe only childList in list + overlay's class; mutation callbacks
   never modify those observed properties (prevents V51 observer feedback loop). */
(() => {
  'use strict';
  const setup = () => {
    const overlay = document.getElementById('codeInboxOverlay');
    const list = document.getElementById('codeInboxList');
    const detail = document.getElementById('codeInboxDetail');
    const input = document.getElementById('v53InboxSearch');
    const empty = document.getElementById('v53InboxNoResults');
    const back = document.getElementById('v53InboxBack');
    if (!overlay || !list || !detail || !input || !empty || !back || overlay.dataset.v53Installed === '1') return;
    overlay.dataset.v53Installed = '1';
    let filter = 'all';
    let lastSource = null;

    function applyFilters() {
      const query = input.value.trim().toLocaleLowerCase();
      let total = 0;
      let shown = 0;
      list.querySelectorAll('.code-inbox-item').forEach(item => {
        total++;
        const matchesText = !query || (item.textContent || '').toLocaleLowerCase().includes(query);
        const matchesUnread = filter !== 'unread' || item.classList.contains('unread');
        const show = matchesText && matchesUnread;
        if (item.hidden === show) item.hidden = !show;
        if (show) shown++;
      });
      empty.hidden = total === 0 || shown !== 0;
      if (!empty.hidden) empty.textContent = filter === 'unread'
        ? 'No unread messages match your search.' : 'No messages match your search.';
    }

    input.addEventListener('input', applyFilters);
    overlay.querySelectorAll('[data-v53-filter]').forEach(button => {
      button.addEventListener('click', () => {
        filter = button.dataset.v53Filter === 'unread' ? 'unread' : 'all';
        overlay.querySelectorAll('[data-v53-filter]').forEach(option => {
          const active = option === button;
          option.classList.toggle('is-active', active);
          option.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        applyFilters();
      });
    });

    // Existing script.js owns the item click handler and async fetch. We only
    // switch the mobile view, without intercepting or replacing its event.
    list.addEventListener('click', event => {
      const item = event.target.closest('[data-code-inbox-id]');
      if (!item || item.hidden) return;
      lastSource = item;
      overlay.dataset.v53View = 'detail';
      detail.scrollTop = 0;
    });

    function showList(restoreFocus = true) {
      if (overlay.dataset.v53View !== 'detail') return;
      overlay.dataset.v53View = 'list';
      if (restoreFocus) {
        const source = lastSource?.isConnected ? lastSource : list.querySelector('.code-inbox-item:not([hidden])');
        source?.focus({preventScroll:true});
      }
    }
    back.addEventListener('click', () => showList());
    // Capture only while a mobile detail is visible; otherwise the original
    // Escape handler remains untouched (and can close the modal normally).
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || event.defaultPrevented || overlay.classList.contains('hidden')) return;
      if (overlay.dataset.v53View !== 'detail' || window.innerWidth > 720) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      showList();
    }, true);

    // The original renderer replaces list children after incoming Firestore
    // snapshots. Only childList changes are observed; hidden, aria, and class
    // updates we make here are NOT observed, avoiding recursive callbacks.
    const listObserver = new MutationObserver(applyFilters);
    listObserver.observe(list, {childList:true});

    // Reset mobile page when the *original* modal closes. This callback sets
    // data-v53-view, but only class mutations are observed: no feedback loop.
    const overlayObserver = new MutationObserver(() => {
      if (overlay.classList.contains('hidden')) {
        if (overlay.dataset.v53View !== 'list') overlay.dataset.v53View = 'list';
      }
    });
    overlayObserver.observe(overlay, {attributes:true,attributeFilter:['class']});
    applyFilters();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup, {once:true});
  else setup();
})();
