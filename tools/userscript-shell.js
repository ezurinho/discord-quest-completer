/* ---- userscript shell ------------------------------------------------- */
// The console panel is 344 px and shows every chart. In the web app that is
// too much; this keeps the same panel, makes it narrower, hides the secondary
// charts and keeps it inside the viewport after a resize. Labels are shown in
// lowercase as the rest of the project asks; the text itself is unchanged.
(() => {
  const panel = document.getElementById('dqc-panel');
  if (!panel) return;
  const style = document.createElement('style');
  style.id = 'dqc-userscript-style';
  style.textContent = [
    '#dqc-panel{top:56px;right:12px;width:300px;max-width:calc(100vw - 24px);max-height:min(560px, calc(100vh - 220px))}',
    '#dqc-panel header{padding:10px 12px}',
    '#dqc-panel #dqc-body{padding:8px 8px 2px}',
    '#dqc-panel .dqc-card{padding:8px}',
    '#dqc-panel #dqc-log{max-height:84px}',
    '#dqc-panel .dqc-chart-key,#dqc-panel .dqc-month,#dqc-panel .dqc-mix{display:none}',
    // The browser panel reports progress in text; the per-quest goal bar is
    // noise in a 300 px card and the product asks for none inside cards.
    '#dqc-panel .dqc-track{display:none}',
    '#dqc-panel button,#dqc-panel .dqc-chart-head,#dqc-panel .dqc-meta,#dqc-panel .dqc-week,#dqc-panel #dqc-foot,#dqc-panel .dqc-pill,#dqc-panel #dqc-queue,#dqc-panel #dqc-update-note{text-transform:lowercase}',
    '@media (max-width:480px){#dqc-panel{width:260px;max-width:calc(100vw - 92px)}}',
    '#dqc-panel.dqc-hide-done .dqc-card.done{display:none}',
    '#dqc-hide-done{margin-left:auto;border:1px solid #343a46;border-radius:6px;padding:4px 7px;font:600 10px/1 system-ui,sans-serif;background:#22262e;color:#98a1b0;cursor:pointer}',
    '#dqc-hide-done[aria-pressed="true"]{color:#d9dde6;border-color:#5b74ff}',
  ].join('');
  document.head.appendChild(style);
  // A long list is mostly done after a few minutes. One small toggle hides
  // those cards; the count and the queue keep the full picture.
  const header = panel.querySelector('header');
  const title = panel.querySelector('#dqc-title');
  const actions = panel.querySelector('#dqc-actions');
  if (header && title && actions) {
    const toggle = document.createElement('button');
    toggle.id = 'dqc-hide-done';
    toggle.type = 'button';
    toggle.textContent = 'hide done';
    toggle.setAttribute('aria-pressed', 'false');
    toggle.setAttribute('aria-label', 'hide completed quests');
    toggle.addEventListener('click', () => {
      const hidden = panel.classList.toggle('dqc-hide-done');
      toggle.setAttribute('aria-pressed', String(hidden));
      toggle.textContent = hidden ? 'show done' : 'hide done';
      toggle.setAttribute('aria-label', hidden ? 'show completed quests' : 'hide completed quests');
    });
    if (typeof header.insertBefore === 'function') header.insertBefore(toggle, actions);
    else header.appendChild(toggle);
  }
  const clamp = () => {
    const width = Number(window.innerWidth) || 0;
    const height = Number(window.innerHeight) || 0;
    if (!width || !height) return;
    const box = panel.getBoundingClientRect ? panel.getBoundingClientRect() : null;
    const panelWidth = (box && box.width) || panel.offsetWidth || 300;
    const panelHeight = (box && box.height) || panel.offsetHeight || 200;
    // offsetLeft is 0 for a fixed element with `right`, so the first clamp
    // used to move the panel to the left edge and over the guild rail. The
    // client rect is the position the user actually sees.
    const startLeft = box ? box.left : Number(panel.offsetLeft) || 0;
    // Discord's guild rail is 72 px; a narrow window must not put the panel
    // on top of it. Wide windows keep the normal right-edge clamp.
    const floorLeft = width <= 480 ? 80 : 0;
    const startTop = box ? box.top : Number(panel.offsetTop) || 0;
    const left = Math.min(Math.max(floorLeft, startLeft), Math.max(floorLeft, width - panelWidth));
    const top = Math.min(Math.max(0, startTop), Math.max(0, height - panelHeight));
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
    panel.style.right = 'auto';
  };
  clamp();
  if (typeof window.addEventListener === 'function') window.addEventListener('resize', clamp);
})();
