G8Code Wireframe Studio — Mobile More Actions Toolbar Fix
=========================================================
Base: latest G8CODEEE.zip uploaded December 22, 2026.

Needed updated files (4):
  wireframe-v2.css
  wireframe-v2.js
  wireframe-v2.html
  service-worker.js

INSTALL
1. Back up your current G8Code website files.
2. Extract these 4 updated files into your existing G8Code root folder.
3. Overwrite matching files. Keep the rest of your website files unchanged.
4. Deploy, then reload the site/PWA. If the old styling persists, close/reopen the PWA and refresh so the newer service worker/cache takes effect.
5. Open your Wireframe project's mobile More Actions menu to test.

FIXES
- Only the icons/action list scroll vertically. The Close button remains fixed at top.
- Icons are centered across the full 68px rail; scrollbar is hidden visually but finger scrolling still works.
- Last action can be reached on short screens. There is no sideways scrolling.
- Long press for action names now distinguishes swipe movement; swipe-to-dismiss gesture was removed to avoid conflicts with menu scrolling.
- Changes apply only to the Wireframe Studio More Actions menu and its asset cache version; editing features, projects, admin controls, and backend rules are unchanged.

VALIDATION
- JavaScript syntax and ZIP integrity checked.
- Isolated responsive CSS/layout checks at 320x450, 320x700, 390x500, 390x760, 768x650, 980x700.
- Simulated mobile touch swipe at 390x500 confirmed native menu scrolling.
- The complete logged-in G8Code application on a physical mobile device was not tested.
