/* G8Code Studio — desktop-only single-row toolbar.
 * Move the REAL existing controls instead of cloning buttons. This preserves
 * their original event handlers, disabled flags, permissions and active state.
 * At tablet/phone widths, return each node to its exact original DOM position.
 */
(() => {
  'use strict';
  const start = () => {
    const context = document.querySelector('#studioShell > .context-bar');
    const oldToolbar = document.querySelector('#workspace > .workspace-toolbar');
    const layout = document.getElementById('layoutPicker');
    const routes = context?.querySelector('.context-actions');
    const controls = oldToolbar?.querySelector('.workspace-controls');
    if (!context || !oldToolbar || !layout || !routes || !controls) return;

    const group = document.createElement('div');
    group.className = 'studio-desktop-unified-actions';
    group.setAttribute('role', 'toolbar');
    group.setAttribute('aria-label', 'Workspace layout, projects, collaboration and editor actions');
    group.tabIndex = -1;

    // Mark the original locations without changing the existing mobile markup.
    const anchors = [layout, routes, controls].map((node) => {
      const anchor = document.createComment('original toolbar location');
      node.parentNode.insertBefore(anchor, node);
      return anchor;
    });
    const desktop = window.matchMedia('(min-width: 921px)');

    function positionToolbar() {
      if (desktop.matches) {
        if (group.parentNode !== context) context.appendChild(group);
        [layout, routes, controls].forEach((node) => group.appendChild(node));
        document.body.classList.add('studio-desktop-toolbar-ready');
      } else {
        // Restore the exact original tablet/phone DOM — no duplicate buttons.
        [layout, routes, controls].forEach((node, i) => {
          if (node.parentNode !== anchors[i].parentNode || node.previousSibling !== anchors[i]) {
            anchors[i].parentNode.insertBefore(node, anchors[i].nextSibling);
          }
        });
        group.remove();
        document.body.classList.remove('studio-desktop-toolbar-ready');
      }
    }

    // Desktop Preview: ONE horizontally scrolling header with three groups.
    // Existing controls (not clones) are moved so all editor handlers survive.
    // On phone/tablet, original markup/text/order is restored exactly.
    const previewHeader = document.querySelector('#previewPanel > .pane-header');
    const previewTools = document.querySelector('#previewPanel > .preview-tools');
    const previewHeading = previewHeader?.querySelector('.preview-heading');
    const previewActions = previewHeader?.querySelector('.pane-actions');
    const devicePicker = previewTools?.querySelector('.device-picker');
    const pageSelect = document.getElementById('previewPage');
    const zoomSelect = document.getElementById('previewZoom');
    const refreshBtn = document.getElementById('refreshBtn');
    const previewItems = [previewHeading, devicePicker, pageSelect, zoomSelect, refreshBtn, previewActions];
    const previewAnchors = previewItems.map(node => {
      if (!node?.parentNode) return null;
      const anchor = document.createComment('original preview control location');
      node.parentNode.insertBefore(anchor, node);
      return anchor;
    });
    const previewRow = document.createElement('div');
    previewRow.className = 'studio-preview-desktop-row';
    previewRow.setAttribute('role', 'toolbar');
    previewRow.setAttribute('aria-label', 'Output Preview device, page and playback controls');
    const left = document.createElement('div');
    left.className = 'studio-preview-group studio-preview-left';
    const center = document.createElement('div');
    center.className = 'studio-preview-group studio-preview-center';
    const right = document.createElement('div');
    right.className = 'studio-preview-group studio-preview-right';
    previewRow.append(left, center, right);
    const devices = [...(devicePicker?.querySelectorAll('[data-device]') || [])];
    const deviceText = new Map(devices.map(button => [button, button.textContent]));
    const deviceTitle = new Map(devices.map(button => [button, button.getAttribute('title')]));
    const iconPaths = {
      phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
      tablet: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M11 18h2"/>',
      desktop: '<rect x="2.5" y="4" width="19" height="13" rx="1.5"/><path d="M8 21h8M12 17v4"/>'
    };
    function setDeviceIcon(button, enabled) {
      const name = button.dataset.device;
      if (enabled) {
        const text = deviceText.get(button) || name;
        button.title = text;
        button.setAttribute('aria-label', `${text} preview`);
        button.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || ''}</svg>`;
      } else {
        button.textContent = deviceText.get(button) || name;
        button.removeAttribute('aria-label');
        if (deviceTitle.get(button) === null) button.removeAttribute('title');
        else button.setAttribute('title', deviceTitle.get(button));
      }
    }
    function positionPreviewTools() {
      if (!previewHeader || previewItems.some((node,i) => !node || !previewAnchors[i]?.parentNode)) return;
      if (desktop.matches) {
        if (previewRow.parentNode !== previewHeader) previewHeader.appendChild(previewRow);
        left.append(previewHeading, devicePicker);
        center.append(pageSelect);
        right.append(zoomSelect, refreshBtn, previewActions);
        devices.forEach(button => setDeviceIcon(button, true));
        document.body.classList.add('studio-preview-single-row-ready');
      } else {
        previewItems.forEach((node, i) => {
          const anchor = previewAnchors[i];
          anchor.parentNode.insertBefore(node, anchor.nextSibling);
        });
        devices.forEach(button => setDeviceIcon(button, false));
        previewRow.remove();
        document.body.classList.remove('studio-preview-single-row-ready');
      }
    }
    desktop.addEventListener('change', positionToolbar);
    desktop.addEventListener('change', positionPreviewTools);
    positionToolbar();
    positionPreviewTools();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true});
  else start();
})();
