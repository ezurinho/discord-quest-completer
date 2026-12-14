  // ---- panel ------------------------------------------------------------
  const CSS = [
    "#dqc-panel{position:fixed;right:20px;top:64px;width:344px;max-width:calc(100vw - 40px);z-index:2147483000;color:#e6e8ee;font:13px/1.5 \"Inter\",system-ui,sans-serif;border-radius:12px;border:1px solid #2e333d;background:#17191f;overflow:hidden;display:flex;flex-direction:column;max-height:calc(100vh - 84px)}#dqc-panel header{display:flex;align-items:center;gap:10px;padding:12px 14px;background:#1e222a;border-bottom:1px solid #2e333d;cursor:grab;user-select:none;min-width:0;flex-wrap:wrap}#dqc-panel header>div:nth-child(2){min-width:0;flex:1 1 auto}#dqc-panel header:active{cursor:grabbing}#dqc-logo{width:28px;height:28px;border-radius:8px;background:#262b35;border:1px solid #343a46;color:#94a7ff;display:grid;place-items:center;flex:0 0 28px}#dqc-title{font-weight:650;font-size:14px;letter-spacing:0;line-height:1.2;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#dqc-ver{font-size:11px;color:#8e96a6;letter-spacing:0;margin-top:2px}#dqc-actions{flex:1 1 100%;margin-left:0;display:flex;justify-content:flex-end;gap:6px}.dqc-btn{border:1px solid #343a46;border-radius:7px;padding:7px 10px;font:600 11px/1 system-ui,sans-serif;letter-spacing:0;cursor:pointer;background:#22262e;color:#d9dde6;transition:background .12s,border-color .12s}",
    ".dqc-btn:hover{background:#2a2f39;border-color:#414858}.dqc-btn:active{background:#1c2027}.dqc-btn:disabled{opacity:.45;cursor:default}#dqc-start{background:#5b74ff;border-color:#5b74ff;color:#fff}#dqc-start:hover{background:#6c83ff;border-color:#6c83ff}#dqc-stop{background:#22262e;color:#d9dde6}#dqc-hide,#dqc-copy,#dqc-diag,#dqc-doctor-open{background:transparent;border-color:transparent;color:#a7aebe;padding:7px 8px}#dqc-hide:hover,#dqc-copy:hover,#dqc-diag:hover,#dqc-doctor-open:hover{background:#262b35;border-color:#343a46;color:#e6e8ee}#dqc-doctor{position:absolute;inset:0;z-index:2;background:#17191f;padding:14px;overflow:auto}#dqc-doctor h2{font-size:14px;margin:0 0 10px}.dqc-doctor-row{display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-top:1px solid #2b303a;font-size:11px}.dqc-doctor-row b{text-align:right;color:#d9dde6;font-weight:600}#dqc-doctor-close{margin-top:12px}.dqc-mix{margin-top:9px;padding-top:8px;border-top:1px solid #2b303a}#dqc-chart{padding:12px 14px 10px;background:#191c23;border-bottom:1px solid #2e333d}",
    ".dqc-chart-head{display:flex;justify-content:space-between;align-items:baseline;font-size:11px;color:#8e96a6;margin-bottom:7px}.dqc-chart-head b{color:#d9dde6;font-weight:600}.dqc-chart-bar{display:flex;height:8px;background:#262b35;border-radius:4px;overflow:hidden}.dqc-chart-bar span{display:block;height:100%;width:0}.dqc-chart-bar [data-seg=\"done\"]{background:#3fbf83}.dqc-chart-bar [data-seg=\"ready\"]{background:#e0a54a}.dqc-chart-bar [data-seg=\"running\"]{background:#6b82ff}.dqc-chart-bar [data-seg=\"waiting\"]{background:#4a515f}.dqc-chart-bar [data-mixseg=\"video\"]{background:#3fbf83}.dqc-chart-bar [data-mixseg=\"game\"]{background:#e0a54a}.dqc-chart-bar [data-mixseg=\"other\"]{background:#6b82ff}.dqc-chart-key{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:7px;font-size:11px;color:#8e96a6}",
    ".dqc-chart-key span:before{content:\"\";display:inline-block;width:7px;height:7px;border-radius:2px;margin-right:5px;vertical-align:1px}.dqc-chart-key [data-key=\"done\"]:before{background:#3fbf83}.dqc-chart-key [data-key=\"ready\"]:before{background:#e0a54a}.dqc-chart-key [data-key=\"running\"]:before{background:#6b82ff}.dqc-chart-key [data-key=\"waiting\"]:before{background:#4a515f}#dqc-body{padding:10px 10px 4px;min-height:0;overflow:auto;flex:1 1 auto}.dqc-pick{accent-color:#5b74ff;margin:2px 0 0;cursor:pointer}.dqc-pick:disabled{cursor:not-allowed;opacity:.35}.dqc-card{display:flex;gap:10px;align-items:center;padding:10px;border-radius:8px;background:#1d2027;border:1px solid #2b303a;margin-bottom:8px}",
    ".dqc-card.done{background:#1b2420;border-color:#2c4237}.dqc-card.live{background:#1c2130;border-color:#34406a}.dqc-icon{width:30px;height:30px;flex:0 0 30px;border-radius:7px;display:grid;place-items:center;background:#252a34;color:#98a0b0}.dqc-card.live .dqc-icon{color:#aab6ff;background:#272f45}.dqc-card.done .dqc-icon{color:#66d49c;background:#203029}.dqc-main{flex:1;min-width:0}.dqc-name{font-weight:600;font-size:12px;line-height:1.35;white-space:normal;overflow-wrap:anywhere}.dqc-pill{float:right;margin-left:8px;font-size:9px;font-weight:700;letter-spacing:.3px;padding:3px 6px;border-radius:4px;background:#282d37;color:#a3aab9}.dqc-card.live .dqc-pill{background:#2a3350;color:#c3ccff}",
    ".dqc-card.done .dqc-pill{background:#22352c;color:#7fe4b3}.dqc-track{height:5px;border-radius:3px;background:#2a2f39;margin-top:7px;overflow:hidden}.dqc-fill{height:100%;width:0;background:#5b74ff;transition:width .3s ease}.dqc-card.done .dqc-fill{background:#3fbf83}.dqc-pill[data-id]{cursor:pointer}.dqc-pill[data-id]:hover{background:#343a46}.dqc-btn:focus-visible,.dqc-pill[data-id]:focus-visible,.dqc-claim:focus-visible,#dqc-bubble:focus-visible,#dqc-foot [data-lanes]:focus-visible,#dqc-foot [data-pause-all]:focus-visible,.dqc-pick:focus-visible{outline:2px solid #8fa2ff;outline-offset:2px}.dqc-pause{background:#333944!important;color:#c9d0dd!important}#dqc-foot [data-lanes],#dqc-foot [data-pause-all]{cursor:pointer;color:#98a1b0}",
    ".dqc-month{margin-top:9px;padding-top:8px;border-top:1px solid #2b303a}.dqc-month .dqc-chart-head{margin-bottom:5px}.dqc-month-bars{display:flex;align-items:flex-end;gap:8px;height:48px}.dqc-month-col{display:flex;flex:1;min-width:0;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px}.dqc-month-col b{font:600 10px/1 ui-monospace,SFMono-Regular,Consolas,monospace;color:#d9dde6}.dqc-month-col i{display:block;width:100%;max-width:42px;background:#5b74ff;border-radius:2px}.dqc-month-col span{font:10px/1 ui-monospace,SFMono-Regular,Consolas,monospace;color:#8e96a6}",
    "#dqc-foot [data-lanes]:hover,#dqc-foot [data-pause-all]:hover{color:#c3ccff}.dqc-week{display:flex;align-items:center;gap:8px;margin-top:7px;font-size:11px;color:#8e96a6}.dqc-week-bars{display:flex;align-items:flex-end;gap:3px;height:16px}.dqc-week-bars i{display:block;width:7px;background:#5b74ff;border-radius:2px}.dqc-claim{cursor:pointer;background:#3a3020!important;color:#f0c27a!important}.dqc-claim:hover{background:#4a3c27!important}.dqc-queue{padding:9px 14px;border-bottom:1px solid #2e333d;background:#171a20;font-size:11px;color:#8e96a6}.dqc-queue-head{display:flex;justify-content:space-between;margin-bottom:6px}.dqc-queue-head b{color:#d9dde6;font-weight:600}.dqc-queue-row{display:flex;gap:8px;overflow:hidden}.dqc-queue-item{min-width:0;flex:1;padding:6px 7px;border:1px solid #2b303a;border-radius:6px;background:#1d2027}.dqc-queue-item strong{display:block;color:#d9dde6;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dqc-queue-item em{display:block;color:#98a0b0;font-style:normal;margin-top:2px}.dqc-queue-item[data-state=RUNNING] em{color:#aab6ff}.dqc-queue-item[data-state=CLAIM] em{color:#f0c27a}.dqc-queue-item[data-state=DONE] em{color:#7fe4b3}.dqc-meta{font-size:11px;color:#8e96a6;margin-top:5px;letter-spacing:0}#dqc-log{margin:8px 10px 0;padding:9px 10px;max-height:124px;flex:0 0 auto;overflow:auto;border-radius:7px;background:#111319;border:1px solid #262b35;font:11px/1.6 ui-monospace,SFMono-Regular,Consolas,monospace;color:#98a0b0;white-space:pre-wrap}#dqc-log .ok{color:#7fe4b3}#dqc-log .err{color:#ff9aa4}#dqc-log .time{color:#737c8d}#dqc-bubble{position:fixed;right:20px;bottom:20px;z-index:2147483000;width:44px;height:44px;border:1px solid #343a46;border-radius:8px;background:#1e222a;color:#d9dde6;font:700 12px/1 system-ui,sans-serif;cursor:pointer;letter-spacing:.3px}",
    "#dqc-bubble:hover{background:#2a2f39}#dqc-foot{padding:10px 14px 12px;font-size:10px;color:#8e96a6;letter-spacing:0;display:flex;flex-wrap:wrap;gap:4px 10px;justify-content:space-between}#dqc-foot b{color:#a7aebe;font-weight:600}.dqc-made{color:#737c8d;letter-spacing:.02em}@media (max-width:359px){.dqc-pill{float:none;display:block;width:max-content;margin:0 0 4px}.dqc-name{font-size:11.5px}}"
  ].join('');
  const ICON = {
    bolt: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4.5 13.5H11l-1 8.5 9-12h-6l1-8z"/></svg>',
    video: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M4 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm15.5 3.4 3.1-2a.7.7 0 0 1 1.1.6v10a.7.7 0 0 1-1.1.6l-3.1-2z"/></svg>',
    game: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M7 8h10a5 5 0 0 1 0 10H7A5 5 0 0 1 7 8zm1 3v1.5H6.5V14H8v1.5h1.5V14H11v-1.5H9.5V11zm6.5.8a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm2 2.2a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/></svg>',
    clock: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 5v5.6l4 2.3-1 1.7-5-2.9V7z"/></svg>'
  };
  function esc(text) { return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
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
  // A per-account journal keeps done/skipped/failed and the latest 200; copying it is what makes the panel useful when something fails.
  function journalRows() { return Array.from(state.journal.entries()).sort((a, b) => b[1].at - a[1].at).slice(0, SAVED_LIMIT); }
  function journalText() {
    const rows = journalRows().map(([id, entry]) => new Date(entry.at).toISOString() + ' ' + entry.state + ' ' + id);
    // The queue line answers "was there work left?" in a pasted report.
    const queue = totalLeftSeconds() ? totalEtaText() + finishClockText() : '';
    const cool = (coolDownLeft() ? ' · cooldown ' + coolDownLabel(coolDownLeft()) + ' · ends ' + coolDownClock(Date.now() + coolDownLeft()) + (coolDownStrike() ? ' · strike ' + coolDownStrike() : '') : '') + ' · lanes video ' + (state.video ? 1 : 0) + '/1 · game ' + activeGames.size + '/' + gameLimit();
    return ['quest journal: ' + rows.length + ' entries · ' + paused.size + ' paused · ' + dailyCapText(state.quests, Date.now(), journalDoneRows()) + cool + (queue ? ' ' + queue : '') + ' · v' + VERSION].concat(rows).join('\n');
  }
  async function copyJournal() {
    const text = journalText();
    const rows = journalRows().length;
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        // writeText returns a promise: without await it logged "copied"
        // even when the clipboard refused.
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch (err) { copied = false; }
    log(copied
      ? 'Journal copied to the clipboard: ' + rows + ' entries'
      : 'Clipboard unavailable; the journal has ' + rows + ' entries');
  }
  const INSTALL_URL = 'https://github.com/ezurinho/discord-quest-completer/raw/master/discord-quest-completer.user.js';
  // The panel never overwrites itself: it names the release, shows a short
  // changelog and opens the install page. Tampermonkey does the rest.
  function updateLine(current, latest, body) {
    if (!latest) return 'check failed · retry';
    if (latest === current) return 'up to date · v' + current;
    const note = String(body || '').replace(/[#*_`>\[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 110);
    return 'v' + latest + ' available · ' + (note || 'open the install page');
  }
  function checkUpdate() {
    const button = state.ui && state.ui.querySelector('#dqc-update');
    const note = state.ui && state.ui.querySelector('#dqc-update-note');
    if (!button || !note) return;
    const show = (text, install) => {
      note.textContent = text; note.hidden = false;
      button.textContent = install ? 'install' : 'update';
      button.dataset.install = install ? '1' : '';
    };
    if (button.dataset.install === '1') { window.open(INSTALL_URL, '_blank', 'noopener'); return; }
    show('checking…', false);
    fetch('https://api.github.com/repos/ezurinho/discord-quest-completer/releases/latest', { cache: 'no-store', signal: AbortSignal.timeout(8000) })
      .then((response) => response.ok ? response.json() : null)
      .then((release) => {
        const latest = release && release.tag_name ? String(release.tag_name).replace(/^v/, '') : '';
        const newer = latest && latest !== VERSION;
        show(updateLine(VERSION, latest, release && release.body), Boolean(newer));
      })
      .catch(() => show(updateLine(VERSION, '', ''), false));
  }
  function mount() {
    if (state.ui) return state.ui;
    const style = document.createElement('style'); style.id = 'dqc-style';
    style.textContent = CSS;
    document.head.appendChild(style);
    const panel = document.createElement('section');
    panel.id = 'dqc-panel'; panel.setAttribute('aria-label', NAME);
    panel.innerHTML = [
      '<header data-drag><div id="dqc-logo">' + ICON.bolt + '</div>',
      '<div><h1 id="dqc-title">' + NAME + '</h1><div id="dqc-ver">v' + VERSION + '</div></div>',
      '<div id="dqc-actions">',
      '<button class="dqc-btn" id="dqc-update" title="Check for a newer release and open its install page">update</button>',
      '<button class="dqc-btn" id="dqc-start">Start</button>',
      '<button class="dqc-btn" id="dqc-stop" disabled>Stop</button>',
      '<button class="dqc-btn" id="dqc-copy" title="Copy the quest journal to the clipboard">Copy</button>',
      '<button class="dqc-btn" id="dqc-diag" title="Show what the client sees in the log" aria-label="Show client details in the log">Info</button>',
      '<button class="dqc-btn" id="dqc-hide" title="Hide the panel" aria-label="Hide the panel">Hide</button>',
      '</div><div id="dqc-update-note" class="dqc-meta" hidden></div></header>',
      '<div id="dqc-chart" data-chart aria-label="Quest status summary"><div class="dqc-chart-head"><span>Quest status</span><button class="dqc-btn" id="dqc-doctor-open" title="Check this setup without an account">Check my setup</button><b data-chart-total>0 / 0</b></div><div class="dqc-meta" data-daily title="Discord limits accounts aged 13 to 17 to three quests per day">Daily 0 completed · teen cap 3</div><div class="dqc-chart-bar" data-chart-bar role="img" aria-label="No quests"><span data-seg="done"></span><span data-seg="ready"></span><span data-seg="running"></span><span data-seg="waiting"></span></div><div class="dqc-chart-key"><span data-key="done">Claimed 0</span><span data-key="ready">Ready 0</span><span data-key="running">Running 0</span><span data-key="waiting">Waiting 0</span></div><div class="dqc-week"><span class="dqc-week-bars" data-week-bars role="img" aria-label="Last 7 days: no completed quests"></span><span data-week>Last 7 days: 0 completed · best 0 in a day · streak 0 days · avg 0/day</span></div><div class="dqc-mix"><div class="dqc-chart-head"><span>Quest mix by type</span><b data-mix-total>0 quests</b></div><div class="dqc-chart-bar" data-mix-bar role="img" aria-label="No quests"><span data-mixseg="video"></span><span data-mixseg="game"></span><span data-mixseg="other"></span></div><div class="dqc-chart-key"><span data-mixkey="video">Video 0</span><span data-mixkey="game">Game 0</span><span data-mixkey="other">Other 0</span></div></div><div class="dqc-month"><div class="dqc-chart-head"><span>Quests per week</span><b data-month-total>0 in 4 weeks</b></div><div class="dqc-month-bars" data-month-bars role="img" aria-label="Last 4 weeks: no completed quests"></div></div></div>',
      '<div id="dqc-queue" data-queue aria-label="Quest queue"><div class="dqc-queue-head"><span>Quest queue</span><b data-queue-count>0 active</b></div><div class="dqc-queue-row" data-queue-row></div><div class="dqc-meta" data-retry-note></div></div>',
      '<div id="dqc-doctor" hidden aria-label="Setup check"><h2>Check my setup</h2><div data-doctor></div><button class="dqc-btn" id="dqc-doctor-close">Close</button></div>',
      '<div id="dqc-body"><div data-list aria-label="Quests"></div></div>',
      '<div id="dqc-log" data-log role="log" aria-live="polite" aria-label="Activity log" tabindex="0"></div>',
      '<div id="dqc-foot"><span data-count>—</span><span data-lanes role="button" tabindex="0" aria-label="Change the game lane limit" title="Click to change the game lane limit"></span><span data-pause-all role="button" tabindex="0" aria-label="Pause or resume every quest" title="Pause or resume every quest">pause all</span><span class="dqc-made">made by ezur</span><span><b>Ctrl+Shift+I</b> to reopen</span></div>'
    ].join('');
    document.body.appendChild(panel);
    state.ui = panel;
    panel.querySelector('#dqc-update').addEventListener('click', () => checkUpdate());
    panel.querySelector('#dqc-start').addEventListener('click', () => run());
    panel.querySelector('#dqc-stop').addEventListener('click', () => stop());
    panel.querySelector('#dqc-copy').addEventListener('click', () => copyJournal());
    panel.querySelector('#dqc-doctor-open').addEventListener('click', () => openDoctor());
    panel.querySelector('#dqc-doctor-close').addEventListener('click', () => { panel.querySelector('#dqc-doctor').hidden = true; });
    panel.querySelector('#dqc-diag').addEventListener('click', () => diagnose());
    panel.querySelector('#dqc-hide').addEventListener('click', () => hide());
    try {
      const saved = JSON.parse(localStorage.getItem('dqc-pos') || 'null');
      if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) { const pos = clampPanelPos(saved.left, saved.top, window.innerWidth, window.innerHeight, panel.offsetWidth || 344, panel.offsetHeight || 180); panel.style.left = pos.left + 'px'; panel.style.top = pos.top + 'px'; panel.style.right = 'auto'; }
    } catch (err) { try { localStorage.removeItem('dqc-pos'); } catch (e) { /* private mode */ } }
    panel.querySelector('[data-list]').addEventListener('click', (event) => {
      const closest = event.target && event.target.closest ? event.target.closest.bind(event.target) : null;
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
    if (laneBox) { const nextLimit = () => setGameLimit(gameLimit() % 3 + 1); laneBox.addEventListener('click', nextLimit); laneBox.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); nextLimit(); } }); }
    const pauseAll = panel.querySelector('[data-pause-all]'); if (pauseAll) { pauseAll.addEventListener('click', pauseAllToggle); pauseAll.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pauseAllToggle(); } }); }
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
    // Any path but this one closes the panel and takes the hooks with it.
    route.path = window.location.pathname;
    for (const name of ['pushState', 'replaceState']) { const real = name === 'pushState' ? route.push : route.replace; window.history[name] = function () { const out = real.apply(this, arguments); onRoute(); return out; }; }
    window.addEventListener('popstate', onRoute);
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
  // The panel belongs to the channel where it was opened. Discord changes the
  // channel through the history API, not a page load, so a path change closes
  // the panel: timers stop, the style and chip go, and the hooks come off.
  const route = { path: window.location.pathname, push: window.history.pushState, replace: window.history.replaceState };
  function closePanel() {
    if (!state.ui && !state.running) return;
    stop();
    window.history.pushState = route.push; window.history.replaceState = route.replace; window.removeEventListener('popstate', onRoute);
    for (const id of ['dqc-panel', 'dqc-style', 'dqc-bubble']) { const node = document.getElementById(id); if (node) node.remove(); }
    state.ui = null; state.sig = ''; if (state.tick) { clearTimeout(state.tick); state.tick = null; }
  }
  function onRoute() { if (state.ui && window.location.pathname !== route.path) closePanel(); }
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
      if (moving) { const pos = clampPanelPos(event.clientX - ox, event.clientY - oy, window.innerWidth, window.innerHeight, panel.offsetWidth || 344, panel.offsetHeight || 180); panel.style.left = pos.left + 'px'; panel.style.top = pos.top + 'px'; panel.style.right = 'auto'; }
    });
    handle.addEventListener('pointerup', () => {
      moving = false;
      try { localStorage.setItem('dqc-pos', JSON.stringify({ left: panel.offsetLeft, top: panel.offsetTop })); } catch (err) { /* private mode */ }
    });
  }