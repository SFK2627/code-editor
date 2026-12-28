/* G8Code V50 - stable and readable project metadata (My Projects only).
   No Firestore access. Does not change or replace the project's handlers/data.
   Intentionally relocates existing Recovery/Teacher-feedback badges INSIDE the
   card's header so no legacy absolute-positioned alert row can overlap content.
   Handles repeated renderStudentProjects() calls without modifying script.js. */
(() => {
  'use strict';
  const STYLE_ID = 'g8-project-card-v50-styles';
  const GRID_ID = 'studentProjectsGrid';
  const css = `
  /* V49: scoped to My Projects, override V42/V47/V48 and legacy project layout. */
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card {
    position: relative !important;
    display: flex !important;
    flex-direction: column !important;
    align-self: stretch !important;
    align-items: stretch !important;
    width: 100% !important;
    min-width: 0 !important;
    height: 100% !important;
    min-height: 0 !important;
    max-height: none !important;
    padding: 13px !important;
    gap: 0 !important;
    overflow: hidden !important;
    animation: none !important;
    opacity: 1 !important;
    transform: none !important;
    transition: border-color .15s ease, box-shadow .15s ease !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-top {
    display: grid !important;
    grid-template-columns: 36px minmax(0, 1fr) !important;
    align-items: start !important;
    justify-content: stretch !important;
    gap: 8px !important;
    min-height: 36px !important;
    height: auto !important;
    max-height: none !important;
    margin: 0 !important;
    padding: 0 !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-icon {
    width: 36px !important;
    min-width: 36px !important;
    height: 36px !important;
    min-height: 36px !important;
    flex: none !important;
    border-radius: 11px !important;
    font-size: 15px !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-top-badges {
    display: flex !important;
    flex-direction: row !important;
    flex-wrap: wrap !important;
    align-items: flex-start !important;
    align-content: center !important;
    justify-content: flex-end !important;
    min-width: 0 !important;
    width: auto !important;
    max-width: 100% !important;
    height: auto !important;
    gap: 5px !important;
    margin: 0 !important;
    padding: 0 !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-top-badges > .project-status-pill,
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-top-badges > .project-alert-pill {
    position: static !important;
    inset: auto !important;
    z-index: auto !important;
    float: none !important;
    transform: none !important;
    display: inline-flex !important;
    flex: 0 0 auto !important;
    align-items: center !important;
    justify-content: center !important;
    box-sizing: border-box !important;
    width: auto !important;
    max-width: 100% !important;
    min-width: 0 !important;
    height: 24px !important;
    min-height: 24px !important;
    max-height: 24px !important;
    margin: 0 !important;
    padding: 3px 8px !important;
    border-radius: 999px !important;
    font-size: 10px !important;
    font-weight: 800 !important;
    line-height: 1.1 !important;
    white-space: nowrap !important;
    overflow: visible !important;
    text-overflow: clip !important;
    pointer-events: auto !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-top-badges > .project-alert-pill {
    gap: 3px !important;
    order: 1 !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-top-badges > .project-status-pill {
    order: 0 !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-top-badges > .project-alert-pill .project-alert-text-full {
    display: inline !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-top-badges > .project-alert-pill .project-alert-text-short {
    display: none !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card h3 {
    display: block !important;
    min-height: 0 !important;
    height: auto !important;
    max-height: none !important;
    margin: 7px 0 3px !important;
    padding: 0 !important;
    font-size: 15px !important;
    line-height: 1.26 !important;
    overflow-wrap: anywhere !important;
    white-space: normal !important;
    overflow: visible !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-activity {
    display: block !important;
    min-height: 0 !important;
    max-height: none !important;
    margin: 0 0 6px !important;
    padding: 0 !important;
    font-size: 11px !important;
    line-height: 1.35 !important;
    overflow-wrap: anywhere !important;
    white-space: normal !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-meta-row {
    display: flex !important;
    flex-wrap: wrap !important;
    align-items: center !important;
    justify-content: space-between !important;
    gap: 3px 9px !important;
    min-height: 0 !important;
    height: auto !important;
    max-height: none !important;
    margin: 2px 0 4px !important;
    padding: 0 !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-meta,
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-run-attempts {
    display: inline-flex !important;
    align-items: center !important;
    min-width: 0 !important;
    max-width: 100% !important;
    margin: 0 !important;
    padding: 0 !important;
    font-size: 10px !important;
    line-height: 1.3 !important;
    white-space: normal !important;
    overflow-wrap: anywhere !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-score-row {
    display: flex !important;
    justify-content: space-between !important;
    align-items: center !important;
    gap: 6px !important;
    margin: auto 0 0 !important;
    padding: 7px 0 6px !important;
    height: auto !important;
    min-height: 0 !important;
    white-space: normal !important;
    overflow: visible !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-actions {
    display: grid !important;
    grid-template-columns: minmax(0, 1fr) 34px 34px !important;
    gap: 6px !important;
    align-items: center !important;
    margin: 7px 0 0 !important;
    padding: 0 !important;
    min-width: 0 !important;
    min-height: 0 !important;
    height: auto !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-actions button {
    height: 36px !important;
    min-height: 36px !important;
    max-height: 36px !important;
    padding: 5px 6px !important;
    margin: 0 !important;
    line-height: 1.15 !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-actions button:not(:first-child) {
    width: 34px !important;
    min-width: 34px !important;
    max-width: 34px !important;
    padding: 0 !important;
  }

  /* V50: Never turn project metadata into a play bubble or tiny badge.
     The original values remain visible as plain, readable text. */
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-meta-row {
    display: flex !important;
    flex-direction: row !important;
    flex-wrap: wrap !important;
    align-items: baseline !important;
    justify-content: space-between !important;
    gap: 3px 12px !important;
    margin: 4px 0 5px !important;
    padding: 0 !important;
    min-height: 0 !important;
    height: auto !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-meta-row .project-card-meta {
    flex: 1 1 130px !important;
    width: auto !important;
    max-width: 100% !important;
    min-width: 0 !important;
    display: block !important;
    overflow: visible !important;
    white-space: normal !important;
    text-overflow: clip !important;
    font-size: 10.5px !important;
    line-height: 1.38 !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-meta-row .project-run-attempts {
    position: static !important;
    display: inline-flex !important;
    flex: 0 1 auto !important;
    width: auto !important;
    max-width: 100% !important;
    min-width: 0 !important;
    height: auto !important;
    min-height: 0 !important;
    max-height: none !important;
    margin: 0 !important;
    padding: 0 !important;
    gap: 0 !important;
    border: 0 !important;
    border-radius: 0 !important;
    box-shadow: none !important;
    outline: 0 !important;
    background: transparent !important;
    background-image: none !important;
    color: var(--mp-ink, currentColor) !important;
    font-size: 11px !important;
    line-height: 1.38 !important;
    font-weight: 700 !important;
    letter-spacing: 0 !important;
    text-align: left !important;
    white-space: normal !important;
    overflow-wrap: anywhere !important;
    transform: none !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-meta-row .wireframe-project-meta {
    color: var(--mp-muted, #64748b) !important;
    font-weight: 650 !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-activity {
    margin: 0 0 4px !important;
  }
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-run-icon {
    display: none !important;
  }
  /* Preserve score/value and button alignment for every row. */
  #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-score-row {
    padding: 6px 0 !important;
  }
  @media (max-width: 620px) {
    #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-meta-row {
      display: flex !important;
      flex-wrap: wrap !important;
      gap: 2px 10px !important;
      margin: 3px 0 5px !important;
    }
    #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-meta-row .project-card-meta {
      flex: 1 1 145px !important;
      overflow: visible !important;
      white-space: normal !important;
      text-overflow: clip !important;
      font-size: 10.5px !important;
    }
    #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-meta-row .project-run-attempts {
      min-width: 0 !important;
      height: auto !important;
      padding: 0 !important;
      border: 0 !important;
      background: transparent !important;
      border-radius: 0 !important;
      font-size: 10.8px !important;
    }
  }

  @media (max-width: 620px) {
    #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card { padding: 12px !important; }
    #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-top { grid-template-columns: 34px minmax(0,1fr) !important; min-height: 34px !important; }
    #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-icon { width: 34px !important; min-width: 34px !important; height: 34px !important; min-height: 34px !important; }
    #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-top-badges > .project-status-pill,
    #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-top-badges > .project-alert-pill { font-size: 9.5px !important; height: 22px !important; min-height: 22px !important; max-height: 22px !important; padding: 3px 7px !important; }
    #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-actions { grid-template-columns: minmax(0,1fr) 35px 35px !important; }
    #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card .project-card-actions button:not(:first-child) { width: 35px !important; min-width: 35px !important; max-width: 35px !important; }
  }
  @media (prefers-reduced-motion: reduce) {
    #studentDashboard #studentProjectsGrid.mp-project-grid > .student-project-card { transition: none !important; }
  }
  `;

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);
  }

  function upgradeCard(card) {
    if (!(card instanceof Element)) return;
    const row = card.querySelector(':scope > .project-alert-row');
    const header = card.querySelector(':scope > .project-card-top .project-card-top-badges');
    if (row && header) {
      // Move the existing DOM nodes, not their text or click handlers.
      // This removes the legacy alert row that CSS used to position absolutely.
      for (const pill of [...row.querySelectorAll('.project-alert-pill')]) header.appendChild(pill);
      row.remove();
    }
    // Keep all original project information but render readable metadata instead
    // of the legacy phone-only play-circle and tiny outlined Wireframe pill.
    // This uses the existing DOM result, not the Firestore objects or actions.
    const run = card.querySelector('.project-card-meta-row .project-run-attempts');
    if (run && !run.dataset.g8Readable) {
      if (run.classList.contains('wireframe-project-meta')) {
        // Keep the full device/page information. The old default subtitle
        // duplicated Desktop + Phone, so show it once in the metadata row.
        const summary = card.querySelector('.project-card-activity');
        if (summary && summary.textContent.trim() === 'Wireframe · Desktop + Phone') {
          summary.textContent = 'Wireframe project';
        }
        run.textContent = 'Multi-page · Desktop + Phone';
        run.setAttribute('aria-label', 'Multi-page wireframe, Desktop and Phone');
      } else {
        // Original count is read from the project's own rendered field.
        const raw = run.querySelector('.project-run-count')?.textContent?.trim() || '0';
        const count = /^\d+$/.test(raw) ? raw : '0';
        run.textContent = `Runs: ${count}`;
        run.setAttribute('aria-label', `Run attempts: ${count}`);
        run.title = `Run attempts: ${count}`;
      }
      run.dataset.g8Readable = '1';
    }
    card.classList.add('g8-project-card-v50');
  }

  function init() {
    ensureStyles();
    const grid = document.getElementById(GRID_ID);
    if (!grid) return;
    let pending = false;
    const update = () => {
      pending = false;
      grid.querySelectorAll(':scope > .student-project-card:not(.g8-project-card-v50)').forEach(upgradeCard);
    };
    const schedule = () => {
      if (pending) return;
      pending = true;
      // Runs within the same task turn. No animation and no artificial loading.
      queueMicrotask(update);
    };
    update();
    // When Firebase/search/filter rerenders the list with innerHTML, upgrade
    // each freshly created card automatically without resetting any state.
    const observer = new MutationObserver(records => {
      if (records.some(record => [...record.addedNodes].some(node => node.nodeType === 1 && (node.matches?.('.student-project-card') || node.querySelector?.('.student-project-card'))))) schedule();
    });
    observer.observe(grid, {childList: true, subtree: true});
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, {once: true});
  } else {
    init();
  }
})();
