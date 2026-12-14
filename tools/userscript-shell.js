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
    '#dqc-panel button,#dqc-panel .dqc-chart-head,#dqc-panel .dqc-meta,#dqc-panel .dqc-week,#dqc-panel #dqc-foot{text-transform:lowercase}',
  ].join('');
  document.head.appendChild(style);
  const clamp = () => {
    const width = Number(window.innerWidth) || 0;
    const height = Number(window.innerHeight) || 0;
    if (!width || !height) return;
    const box = panel.getBoundingClientRect ? panel.getBoundingClientRect() : null;
    const panelWidth = (box && box.width) || panel.offsetWidth || 300;
    const panelHeight = (box && box.height) || panel.offsetHeight || 200;
    const left = Math.min(Math.max(0, Number(panel.offsetLeft) || 0), Math.max(0, width - panelWidth));
    const top = Math.min(Math.max(0, Number(panel.offsetTop) || 0), Math.max(0, height - panelHeight));
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
    panel.style.right = 'auto';
  };
  clamp();
  if (typeof window.addEventListener === 'function') window.addEventListener('resize', clamp);
})();
