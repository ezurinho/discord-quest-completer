  // ---- panel ------------------------------------------------------------
  const CSS = [
    '#dqc-panel{position:fixed;right:20px;top:64px;width:344px;z-index:2147483000;color:#e7e9ee;font:13px/1.45 "Inter",system-ui,sans-serif;border-radius:16px;border:1px solid rgba(255,255,255,.09);background:linear-gradient(180deg,rgba(32,34,40,.97),rgba(22,23,28,.98));box-shadow:0 24px 60px -12px rgba(0,0,0,.7),0 0 0 1px rgba(0,0,0,.4);overflow:hidden;backdrop-filter:blur(14px)}',
    '#dqc-panel header{display:flex;align-items:center;gap:10px;padding:14px 14px 12px;background:linear-gradient(120deg,#6d4bff 0%,#4468ff 55%,#2f9dff 100%);cursor:grab;user-select:none}',
    '#dqc-panel header:active{cursor:grabbing}',
    '#dqc-logo{width:28px;height:28px;border-radius:9px;background:rgba(255,255,255,.16);display:grid;place-items:center;box-shadow:inset 0 1px 0 rgba(255,255,255,.28)}',
    '#dqc-title{font-weight:700;font-size:13px;letter-spacing:.2px;line-height:1.1;margin:0}',
    '#dqc-ver{font-size:10px;color:rgba(255,255,255,.72);letter-spacing:.4px}',
    '#dqc-actions{margin-left:auto;display:flex;gap:6px}',
    '.dqc-btn{border:0;border-radius:8px;padding:6px 11px;font:600 11px/1 system-ui,sans-serif;letter-spacing:.4px;cursor:pointer;transition:transform .12s,filter .12s}',
    '.dqc-btn:active{transform:scale(.96)}',
    '.dqc-btn:disabled{opacity:.45;cursor:default;filter:grayscale(.3)}',
    '#dqc-start{background:#fff;color:#2a2c33}',
    '#dqc-stop{background:rgba(0,0,0,.22);color:#fff}',
    '#dqc-hide,#dqc-copy{background:transparent;color:rgba(255,255,255,.8);padding:6px 6px}',
    '#dqc-body{padding:10px 10px 4px;max-height:340px;overflow:auto}',
    '.dqc-pick{accent-color:#5865f2;margin:2px 0 0;cursor:pointer}',
    '.dqc-pick:disabled{cursor:not-allowed;opacity:.35}',
    '.dqc-card{display:flex;gap:10px;align-items:center;padding:9px 10px;border-radius:11px;background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.05);margin-bottom:7px}',
    '.dqc-card.done{background:rgba(45,190,120,.1);border-color:rgba(45,190,120,.28)}',
    '.dqc-card.live{background:rgba(96,120,255,.14);border-color:rgba(120,140,255,.42);box-shadow:0 0 0 1px rgba(120,140,255,.18) inset}',
    '.dqc-icon{width:30px;height:30px;flex:0 0 30px;border-radius:9px;display:grid;place-items:center;background:rgba(255,255,255,.07);color:#a7b0c0}',
    '.dqc-card.live .dqc-icon{color:#aab6ff;background:rgba(120,140,255,.18)}',
    '.dqc-card.done .dqc-icon{color:#5bdba0;background:rgba(45,190,120,.16)}',
    '.dqc-main{flex:1;min-width:0}',
    '.dqc-name{font-weight:600;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.dqc-pill{float:right;margin-left:8px;font-size:9px;font-weight:700;letter-spacing:.6px;padding:2px 6px;border-radius:5px;background:rgba(255,255,255,.08);color:#98a1b0}',
    '.dqc-card.live .dqc-pill{background:rgba(120,140,255,.22);color:#c3ccff}',
    '.dqc-card.done .dqc-pill{background:rgba(45,190,120,.2);color:#7fe4b3}',
    '.dqc-track{height:5px;border-radius:99px;background:rgba(255,255,255,.08);margin-top:6px;overflow:hidden}',
    '.dqc-fill{height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,#6d4bff,#3ea8ff);transition:width .45s ease}',
    '.dqc-card.done .dqc-fill{background:linear-gradient(90deg,#2dbe78,#7fe4b3)}',
    '.dqc-pill[data-id]{cursor:pointer}',
    '.dqc-pill[data-id]:hover{filter:brightness(1.35)}',
    '.dqc-btn:focus-visible,.dqc-pill[data-id]:focus-visible,.dqc-claim:focus-visible,#dqc-bubble:focus-visible,#dqc-foot [data-lanes]:focus-visible,.dqc-pick:focus-visible{outline:2px solid #9fb0ff;outline-offset:2px}',
    '.dqc-pause{background:rgba(255,255,255,.16)!important;color:#c9d0dd!important}',
    '#dqc-foot [data-lanes]{cursor:pointer;color:#98a1b0}',
    '#dqc-foot [data-lanes]:hover{color:#c3ccff}',
    '.dqc-claim{cursor:pointer;background:rgba(255,170,60,.26)!important;color:#ffd08a!important}',
    '.dqc-claim:hover{background:rgba(255,170,60,.4)!important}',
    '.dqc-meta{font-size:10px;color:#8b93a3;margin-top:4px;letter-spacing:.2px}',
    '#dqc-log{margin:2px 4px 0;padding:9px 10px;max-height:124px;overflow:auto;border-radius:10px;background:rgba(0,0,0,.34);border:1px solid rgba(255,255,255,.05);font:11px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;color:#8f97a6;white-space:pre-wrap}',
    '#dqc-log .ok{color:#7fe4b3}',
    '#dqc-log .err{color:#ff8f9a}',
    '#dqc-log .time{color:#5d6472}',
    '#dqc-bubble{position:fixed;right:20px;bottom:20px;z-index:2147483000;width:44px;height:44px;border:0;border-radius:14px;background:linear-gradient(120deg,#6d4bff,#2f9dff);color:#fff;font:700 12px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 12px 30px -8px rgba(0,0,0,.7);letter-spacing:.5px}',
    '#dqc-foot{padding:9px 12px 11px;font-size:10px;color:#6f7787;letter-spacing:.3px;display:flex;justify-content:space-between}',
    '#dqc-foot b{color:#98a1b0;font-weight:600}'
  ].join('');

  const ICON = {
    bolt: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4.5 13.5H11l-1 8.5 9-12h-6l1-8z"/></svg>',
    video: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M4 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm15.5 3.4 3.1-2a.7.7 0 0 1 1.1.6v10a.7.7 0 0 1-1.1.6l-3.1-2z"/></svg>',
    game: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M7 8h10a5 5 0 0 1 0 10H7A5 5 0 0 1 7 8zm1 3v1.5H6.5V14H8v1.5h1.5V14H11v-1.5H9.5V11zm6.5.8a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm2 2.2a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/></svg>',
    clock: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 5v5.6l4 2.3-1 1.7-5-2.9V7z"/></svg>'
  };

  function esc(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function log(text, kind) {
    state.lines.push({ text, kind: kind || '' });
    if (state.lines.length > 140) state.lines.shift();
    const box = state.ui && state.ui.querySelector('[data-log]');
    if (!box) return;
    const row = document.createElement('div');
    row.className = kind || '';
    const time = document.createElement('span');
    time.className = 'time';
    time.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + '  ';
    row.appendChild(time);
    row.appendChild(document.createTextNode(text));
    box.appendChild(row);
    while (box.childElementCount > 140) box.removeChild(box.firstChild);
    box.scrollTop = box.scrollHeight;
  }

  // Un journal por cuenta guarda done/skipped/failed y conserva los 200 mas recientes; copiarlo es lo que hace util el panel cuando algo falla.
  function journalRows() {
    return Array.from(state.journal.entries())
      .sort((a, b) => b[1].at - a[1].at)
      .slice(0, SAVED_LIMIT);
  }

  function journalText() {
    const rows = journalRows()
      .map(([id, entry]) => new Date(entry.at).toISOString() + ' ' + entry.state + ' ' + id);
    return ['quest journal: ' + rows.length + ' entries'].concat(rows).join('\n');
  }

  async function copyJournal() {
    const text = journalText();
    const rows = journalRows().length;
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        // writeText devuelve una promesa: sin await se registraba "copiado"
        // aunque el portapapeles dijera que no.
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch (err) { copied = false; }
    log(copied
      ? 'Journal copied to the clipboard: ' + rows + ' entries'
      : 'Clipboard unavailable; the journal has ' + rows + ' entries');
  }

  function mount() {
    if (state.ui) return state.ui;
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const panel = document.createElement('section');
    panel.id = 'dqc-panel'; panel.setAttribute('aria-label', NAME);
    panel.innerHTML = [
      '<header data-drag><div id="dqc-logo">' + ICON.bolt + '</div>',
      '<div><h1 id="dqc-title">' + NAME + '</h1><div id="dqc-ver">v' + VERSION + '</div></div>',
      '<div id="dqc-actions">',
      '<button class="dqc-btn" id="dqc-start">Start</button>',
      '<button class="dqc-btn" id="dqc-stop" disabled>Stop</button>',
      '<button class="dqc-btn" id="dqc-copy" title="Copy the quest journal to the clipboard">Copy</button>',
      '<button class="dqc-btn" id="dqc-diag" title="Print what the client sees" aria-label="Print client diagnostics">?</button>',
    '<button class="dqc-btn" id="dqc-hide" title="Hide the panel" aria-label="Hide the panel">×</button>',
      '</div></header>',
      '<div id="dqc-body"><div data-list aria-label="Quests"></div></div>',
      '<div id="dqc-log" data-log role="log" aria-live="polite" aria-label="Activity log" tabindex="0"></div>',
      '<div id="dqc-foot"><span data-count>—</span><span data-lanes role="button" tabindex="0" aria-label="Change the game lane limit" title="Click to change the game lane limit"></span><span><b>Ctrl+Shift+I</b> to reopen</span></div>'
    ].join('');
    document.body.appendChild(panel);
    state.ui = panel;
    panel.querySelector('#dqc-start').addEventListener('click', () => run());
    panel.querySelector('#dqc-stop').addEventListener('click', () => stop());
    panel.querySelector('#dqc-copy').addEventListener('click', () => copyJournal());
    panel.querySelector('#dqc-diag').addEventListener('click', () => diagnose());
    panel.querySelector('#dqc-hide').addEventListener('click', () => hide());
    try {
      const saved = JSON.parse(localStorage.getItem('dqc-pos') || 'null');
      if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
        panel.style.left = saved.left + 'px';
        panel.style.top = saved.top + 'px';
        panel.style.right = 'auto';
      }
    } catch (err) { try { localStorage.removeItem('dqc-pos'); } catch (e) { /* private mode */ } }
    panel.querySelector('[data-list]').addEventListener('click', (event) => {
      const closest = event.target && event.target.closest;
      const claimHit = closest && closest('.dqc-claim');
      if (claimHit) {
        const quest = state.quests.find((q) => q.id === claimHit.dataset.id);
        if (quest) claim(quest, true);
        return;
      }
      const pill = closest && closest('.dqc-pill[data-id]');
      if (pill) togglePause(pill.dataset.id);
    });
    const laneBox = panel.querySelector('[data-lanes]');
    if (laneBox) {
      const nextLimit = () => setGameLimit(gameLimit() % 3 + 1);
      laneBox.addEventListener('click', nextLimit);
      laneBox.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); nextLimit(); } });
    }
    panel.querySelector('[data-list]').addEventListener('keydown', (event) => {
      const target = (event.key === 'Enter' || event.key === ' ') && event.target.closest ? event.target.closest('.dqc-pill[data-id], .dqc-claim[data-id]') : null; if (target) { event.preventDefault(); target.click(); }
    });
    panel.querySelector('[data-list]').addEventListener('change', (event) => {
      const box = event.target;
      if (!box || !box.classList || !box.classList.contains('dqc-pick')) return;
      syncAccount();
      if (box.checked) { state.selected.add(box.dataset.id); state.optedOut.delete(box.dataset.id); }
      else { state.selected.delete(box.dataset.id); state.optedOut.add(box.dataset.id); }
      saveIds(accountKey('dqc-opted-out'), state.optedOut);
      if (box.checked && state.mods) { const quest = state.quests.find((q) => q.id === box.dataset.id); if (quest) beatIfDriven(state.mods, quest); }
    });
    // The quests can be configured before Start: render this account's list now.
    try {
      const mods = modules();
      if (mods.questStore) { state.mods = mods; state.quests = allQuests(mods); syncAccount(); render(); chooseDefaults(); }
    } catch (err) { /* the list stays empty until Start */ }
    drag(panel, panel.querySelector('[data-drag]'));
    return panel;
  }

  // Hiding used to leave a re-paste as the only way back. A small chip in the corner brings the same panel back, so there is still exactly one copy running.
  function bubble() {
    if (document.getElementById('dqc-bubble')) return;
    const chip = document.createElement('button');
    chip.id = 'dqc-bubble';
    chip.textContent = 'QC';
    chip.title = 'Quest Completer';
    chip.addEventListener('click', () => {
      chip.remove();
      const panel = mount();
      panel.style.display = '';
    });
    document.body.appendChild(chip);
  }

  function hide() {
    const panel = state.ui;
    if (!panel) return;
    panel.style.display = 'none';
    bubble();
  }

  function drag(panel, handle) {
    let ox = 0, oy = 0, moving = false;
    handle.addEventListener('pointerdown', (event) => {
      if (event.target.closest('button')) return;
      moving = true;
      ox = event.clientX - panel.offsetLeft;
      oy = event.clientY - panel.offsetTop;
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener('pointermove', (event) => {
      if (!moving) return;
      panel.style.left = (event.clientX - ox) + 'px';
      panel.style.top = (event.clientY - oy) + 'px';
      panel.style.right = 'auto';
    });
    handle.addEventListener('pointerup', () => {
      moving = false;
      try { localStorage.setItem('dqc-pos', JSON.stringify({ left: panel.offsetLeft, top: panel.offsetTop })); } catch (err) { /* private mode */ }
    });
  }

