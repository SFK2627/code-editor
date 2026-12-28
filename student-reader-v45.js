/* G8Code V45 reader shell. UI-only enhancement around the existing PDF/activity viewers.
   Never replaces app's PDF/Activity loader, progress or click handlers. */
(() => {
  'use strict';
  const svg = (name) => {
    const paths = {
      book: '<path d="M12 6.5c-2.7-1.8-5.7-2.2-9-1.4v13.5c3.3-.8 6.3-.4 9 1.4m0-13.5c2.7-1.8 5.7-2.2 9-1.4v13.5c-3.3-.8-6.3-.4-9 1.4zm0 0V20"/>',
      activity: '<rect x="5.5" y="4" width="13" height="17" rx="2"/><path d="M9 4v-1h6v1M9 10h6M9 14h6M9 18h3"/>',
      info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
      close: '<path d="M6 6l12 12M18 6L6 18"/>'
    };
    return `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths[name]}</svg>`;
  };
  function enhance({cardSelector, headerSelector, headingSelector, actionsSelector, closeId, icon, isLesson}) {
    const card = document.querySelector(cardSelector);
    if (!card || card.dataset.v45Reader === 'ready') return;
    const header = card.querySelector(headerSelector);
    const heading = card.querySelector(headingSelector);
    const actions = card.querySelector(actionsSelector);
    const closeButton = document.getElementById(closeId);
    if (!header || !heading || !actions || !closeButton) return;
    card.dataset.v45Reader = 'ready';
    card.classList.add('v45-reader');
    const mark = document.createElement('span');
    mark.className = 'v45-reader-mark';
    mark.setAttribute('aria-hidden','true');
    mark.innerHTML = svg(icon);
    heading.prepend(mark);

    if (!isLesson) {
      // Existing activity metadata and title stay in their original DOM positions.
      const description = card.querySelector('#givenActivityViewerInstructions');
      const resize = () => card.style.setProperty('--v45-header-height', `${Math.ceil(header.getBoundingClientRect().height)}px`);
      if ('ResizeObserver' in window) new ResizeObserver(resize).observe(header);
      resize();
      return;
    }

    // Keep the existing term element, just make it a genuine eyebrow above the title.
    const term = document.getElementById('lessonPdfTerm');
    const headingBody = heading.querySelector(':scope > div');
    const title = document.getElementById('lessonPdfTitle');
    const description = document.getElementById('lessonPdfDescription');
    const progress = document.getElementById('lessonPdfProgressText');
    if (term && headingBody && title) headingBody.insertBefore(term, title);

    // Dedicated secondary details panel - does not shrink the PDF when opened.
    const panel = document.createElement('section');
    panel.className = 'v45-reader-details';
    panel.id = 'v45LessonDetails';
    panel.hidden = true;
    panel.setAttribute('aria-label','Lesson details');
    panel.innerHTML = `
      <div class="v45-reader-details-head"><strong>Lesson details</strong>
        <button type="button" class="v45-reader-details-close" aria-label="Close lesson details" title="Close details">${svg('close')}</button></div>
      <h3 class="v45-reader-details-title"></h3>
      <p class="v45-reader-details-copy"></p>`;
    const detailsTitle = panel.querySelector('.v45-reader-details-title');
    const detailsCopy = panel.querySelector('.v45-reader-details-copy');
    const trigger = document.createElement('button');
    trigger.id = 'v45LessonInfoBtn';
    trigger.className = 'v45-reader-info';
    trigger.type = 'button';
    trigger.setAttribute('aria-label','View lesson details');
    trigger.setAttribute('title','Lesson details');
    trigger.setAttribute('aria-controls',panel.id);
    trigger.setAttribute('aria-expanded','false');
    trigger.innerHTML = svg('info');
    actions.insertBefore(trigger,closeButton);
    card.insertBefore(panel,card.querySelector('.lesson-pdf-body'));
    const close = (focus=false) => {
      panel.hidden = true;
      trigger.classList.remove('is-open');
      trigger.setAttribute('aria-expanded','false');
      if (focus && document.contains(trigger)) trigger.focus({preventScroll:true});
    };
    const open = () => {
      detailsTitle.textContent = title?.textContent?.trim() || 'Lesson';
      detailsCopy.textContent = description?.textContent?.trim() || 'No additional description for this lesson.';
      panel.hidden = false;
      trigger.classList.add('is-open');
      trigger.setAttribute('aria-expanded','true');
    };
    trigger.addEventListener('click', () => panel.hidden ? open() : close());
    panel.querySelector('.v45-reader-details-close').addEventListener('click', () => close(true));
    card.addEventListener('pointerdown', ev => {
      if (!panel.hidden && !panel.contains(ev.target) && !trigger.contains(ev.target)) close();
    });
    card.addEventListener('keydown', ev => {
      if (ev.key === 'Escape' && !panel.hidden) {
        ev.preventDefault();ev.stopImmediatePropagation();close(true);
      }
    },true);
    if ('MutationObserver' in window) {
      const overlay = document.getElementById('lessonPdfOverlay');
      if (overlay) new MutationObserver(() => {if(overlay.classList.contains('hidden'))close();}).observe(overlay,{attributes:true,attributeFilter:['class']});
      if(title)new MutationObserver(() => {
        if(!panel.hidden) close();
        title.setAttribute('title',title.textContent.trim());
      }).observe(title,{childList:true,characterData:true,subtree:true});
    }
    const resize = () => card.style.setProperty('--v45-header-height', `${Math.ceil(header.getBoundingClientRect().height)}px`);
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(header);
    resize();
  }
  function init() {
    enhance({cardSelector:'#lessonPdfCard', headerSelector:'.lesson-pdf-header',headingSelector:'.lesson-pdf-heading',actionsSelector:'.lesson-pdf-actions',closeId:'lessonPdfCloseBtn',icon:'book',isLesson:true});
    enhance({cardSelector:'#givenActivityViewerOverlay .given-activity-viewer-card',headerSelector:'.given-activity-viewer-header',headingSelector:'.given-activity-viewer-heading',actionsSelector:'.given-activity-viewer-actions',closeId:'givenActivityViewerCloseBtn',icon:'activity',isLesson:false});
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();
