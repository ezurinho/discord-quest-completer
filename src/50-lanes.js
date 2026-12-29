  // ---- lanes -----------------------------------------------------------
  // Two lanes, the way the client itself splits these tasks. Video is a single cadence for the whole account and stays at one: five parallel loops are five times the request rate against the same bucket, which is what earns a 34-minute 429. Game is bounded by how many stand-ins are alive at once, because the client schedules a heartbeat per process.
  const activeGames = new Set();
  const gameApp = new Map();
  // A finished game quest keeps its process for a random tail: real play overshoots, and closing on the exact second the quest completes is a pattern.
  // Discord beats a running game quest every 60 s. Three beats with no progress means the client is not counting the stand-in, so the lane closes it and moves on.
  // A shared game credits its quests in turns: a quest waits while another quest on the same app got credit after its last credit. The 3 min stall clock starts fresh when a quest gets its turn; the 25 min credit limit counts from its last credit.
  const gameTail = new Map(), gameStall = new Map(), GAME_STALL_MS = 180000, GAME_CREDIT_MS = 1500000;
  function gameWaiting(quest) { const id = quest && quest.id, stall = id && gameStall.get(id), appId = id && gameApp.get(id); if (!stall || !appId) return false; const task = taskOf(quest), target = task ? Number(task.target) : 0; if (!task || (target > 0 && questValue(quest, task.key) >= target)) return false; return Array.from(gameApp.entries()).some(([qid, app]) => { if (qid === id || app !== appId) return false; const other = state.quests.find((q) => q.id === qid), otherTask = other && taskOf(other), otherStall = gameStall.get(qid); if (!other || !otherTask || !otherStall || (other.userStatus && other.userStatus.completedAt)) return false; return questValue(other, otherTask.key) < Number(otherTask.target) && (otherStall.creditAt || 0) > stall.since; }); } function gameTailMs(rand = Math.random) { const r = Math.min(1, Math.max(0, Number(rand()) || 0)); return 48000 + Math.round(r * 72000); }
  const paused = new Set(), pauseAllKept = new Set();
  const GAME_LIMIT_KEY = 'dqc-game-limit';
  const HIDE_KEY = 'dqc-hide-activity', RESTORE_KEY = 'dqc-activity-restore'; let activityOff = false, activitySaved = null;
  function hideActivityOn() { try { return localStorage.getItem(HIDE_KEY) === '1'; } catch (err) { return false; } }
  function activityActions() {
    let actions = null, fallback = null, delay = 0, pickDelay = 0, Bool = null;
    for (const e of allModules()) { if (!e || (typeof e !== 'object' && typeof e !== 'function')) continue;
      for (const key of Object.keys(e)) { let p; try { p = e[key]; } catch (err) { continue; } if (!p || (typeof p !== 'object' && typeof p !== 'function')) continue;
        if (!Bool && typeof p.create === 'function' && String(p.typeName || '').indexOf('Bool') >= 0) Bool = p;
        if (typeof p.updateAsync === 'function') { const d = (e.UserSettingsDelay && e.UserSettingsDelay.INFREQUENT_USER_ACTION) || 0; if (p.ProtoClass && String(p.ProtoClass.typeName || '').endsWith('.PreloadedUserSettings')) { actions = p; delay = d; } else if (!fallback && p.type === 1) { fallback = p; pickDelay = d; } } }
      if (actions && Bool) break; }
    actions = actions || fallback; if (!actions) return null; if (!delay) delay = pickDelay;
    return { read: () => { try { const cur = actions.getCurrentValue && actions.getCurrentValue(); return cur && cur.status && cur.status.showCurrentGame ? cur.status.showCurrentGame.value : undefined; } catch (err) { return undefined; } }, write: (value) => actions.updateAsync('status', (settings) => { if (settings.showCurrentGame && typeof settings.showCurrentGame.value === 'boolean') settings.showCurrentGame.value = value; else if (Bool) settings.showCurrentGame = Bool.create({ value }); else throw new Error('BoolValue proto type not found'); }, delay) };
  }
  function activitySync(force) {
    if (!hideActivityOn() && !activityOff) return;
    const want = !force && hideActivityOn() && standIns.size > 0, mark = (on) => { try { if (on) localStorage.setItem(RESTORE_KEY, '1'); else localStorage.removeItem(RESTORE_KEY); } catch (err) { /* private mode */ } };
    if (want && !activityOff) { const api = activityActions(); if (!api) { log('hide activity needs the Discord desktop settings · skipped', 'warn'); return; } const prev = api.read(); activitySaved = prev !== false; activityOff = true; if (!activitySaved) return; try { Promise.resolve(api.write(false)).then(() => { if (!activityOff) return; mark(true); log('activity hidden while quests run · Stop puts it back', 'ok'); }).catch((err) => { if (activityOff) activityOff = false; log('could not hide activity: ' + errorText(err), 'warn'); }); } catch (err) { activityOff = false; log('could not hide activity: ' + errorText(err), 'warn'); } }
    else if (!want && activityOff) { activityOff = false; const restore = activitySaved; activitySaved = null; if (!restore) { mark(false); return; } const api = activityActions(); if (!api) return; try { Promise.resolve(api.write(true)).then(() => { mark(false); log('activity setting restored', 'ok'); }).catch((err) => log('could not put activity back: ' + errorText(err), 'err')); } catch (err) { log('could not put activity back: ' + errorText(err), 'err'); } }
  }
  function restoreHiddenActivity() { let mark = null; try { mark = localStorage.getItem(RESTORE_KEY); } catch (err) { return; } if (mark !== '1') return; const api = activityActions(); if (!api) return; try { Promise.resolve(api.write(true)).then(() => { try { localStorage.removeItem(RESTORE_KEY); } catch (err) { /* private mode */ } log('activity setting restored after the last run', 'ok'); }).catch(() => {}); } catch (err) { /* try next load */ } }

  // One rule for the stored limit: a value outside 1..3 is replaced by the
  // nearest one the lanes can run, and the repaired value goes back to storage
  // so the panel and the lanes cannot read different numbers.
  function clampLimit(value) { return Math.min(3, Math.max(1, Math.round(Number(value)) || 1)); }
  function gameLimit() { const raw = prefRead(GAME_LIMIT_KEY); if (raw === null) return 1; const limit = clampLimit(raw); if (raw !== String(limit)) prefWrite(GAME_LIMIT_KEY, limit); return limit; }
  function setGameLimit(next) { prefWrite(GAME_LIMIT_KEY, clampLimit(next)); if (state.mods) pumpGames(state.mods); state.sig = ''; render(); }
  function pausedLoad() {
    paused.clear(); pauseAllKept.clear();
    const key = accountKey('dqc-paused');
    if (!key) return;
    const legacy = loadIds('dqc-paused'); // the old global list, adopted once
    try { if (localStorage.getItem(key) === null && legacy.size) { saveIds(key, legacy); saveIds('dqc-paused', new Set()); } } catch (err) { /* storage off: the session still runs */ }
    loadIds(key).forEach((id) => paused.add(id));
    loadIds(accountKey('dqc-pause-kept')).forEach((id) => pauseAllKept.add(id));
  }
  function pausedSave() { saveIds(accountKey('dqc-paused'), paused); saveIds(accountKey('dqc-pause-kept'), pauseAllKept); }
  // Pausing one quest is not stopping the run: the other lane keeps its cadence and the game lane backfills the freed slot with the next quest in the queue.
  function togglePause(id) {
    const quest = state.quests.find((q) => q.id === id);
    if (!quest) return;
    if (!paused.has(id) && (!state.selected.has(id) || !isSupported(taskOf(quest), quest) || startsAt(quest) || (quest.userStatus && quest.userStatus.completedAt))) { log('not a quest this script drives', 'warn'); return; }
    const name = taskOf(quest) ? taskOf(quest).name : id;
    if (paused.has(id)) {
      paused.delete(id); pauseAllKept.delete(id); log('resumed ' + name, 'ok');
      if (state.mods) beatIfDriven(state.mods, quest);
      const task = taskOf(quest);
      if (state.running && task && !(quest.userStatus && quest.userStatus.enrolledAt)) queueJoin(quest, task);
    } else {
      paused.add(id); pauseAllKept.add(id);
      log('paused ' + name + ' · the rest keeps running');
    }
    pausedSave();
    if (state.mods) pumpGames(state.mods);
    state.sig = '';
    render();
  }
  // Pause all parks every selected quest without stopping the run; a second press resumes the ones it parked and keeps a hand pause.
  function pauseAllToggle() {
    const live = state.quests.filter((quest) => state.selected.has(quest.id) && !(quest.userStatus && quest.userStatus.completedAt) && isSupported(taskOf(quest), quest));
    if (!live.length) { log('no quest to pause or resume', 'warn'); return; }
    const parking = live.some((quest) => !paused.has(quest.id)); let resumed = 0;
    if (parking) { for (const quest of live) { if (!paused.has(quest.id)) paused.add(quest.id); else pauseAllKept.add(quest.id); } }
    else { for (const quest of live) { if (pauseAllKept.has(quest.id) || !paused.has(quest.id)) continue; paused.delete(quest.id); resumed += 1; if (state.mods) beatIfDriven(state.mods, quest); if (state.running) { const task = taskOf(quest); if (task && !(quest.userStatus && quest.userStatus.enrolledAt)) queueJoin(quest, task); } } pauseAllKept.clear(); }
    pausedSave(); if (state.mods) pumpGames(state.mods); log((parking ? 'paused ' + live.length : 'resumed ' + resumed) + ' quest' + (live.length === 1 ? '' : 's') + ' · the run keeps its place'); state.sig = ''; render();
  }
  function releaseGame(mods, id) {
    const appId = gameApp.get(id);
    gameApp.delete(id);
    activeGames.delete(id);
    gameTail.delete(id);
    gameStall.delete(id);
    if (!appId || !mods) return;
    // Two quests can name the same application; the process stays while another quest on this lane still wants it.
    if (Array.from(gameApp.values()).indexOf(appId) >= 0) return;
    const game = standIns.get(appId);
    if (!game) return;
    standIns.delete(appId);
    dispatchGames(mods, [], [game]);
    activitySync();
  }
  function activateGame(mods, quest, task) {
    if (!task.appId) return;
    const game = fakeGame(task.appId, task.appName || task.name);
    gameApp.set(quest.id, task.appId);
    activeGames.add(quest.id);
    gameTail.delete(quest.id);
    { const now = Date.now(); gameStall.set(quest.id, { at: now, value: questValue(quest, task.key), creditAt: 0, since: now, wait: false }); }
    log('game started: ' + task.name, 'ok');
    const shared = Array.from(gameApp.values()).filter((value) => value === task.appId).length;
    if (shared > 1) log('same game: ' + task.name + ' · ' + shared + ' quests on one stand-in', 'ok');
    if (game.__dqcLive) { if (shared > 1) dispatchGames(mods, [], []); return; }
    game.__dqcLive = true;
    dispatchGames(mods, [game], []);
    activitySync();
    loadGameData(mods, task.appId, task.appName || task.name).then((data) => { if (data && standIns.get(task.appId) === game) { const changed = data.name !== game.name || data.exeName !== game.exeName || data.exePath !== game.exePath; applyGameData(game, data); state.sig = ''; render(); if (changed && data.known !== false) dispatchGames(mods, [], []); } });
  }
  // Retire what no longer belongs on the lane, then fill the free slots up to the limit.
  function pumpGames(mods) {
    if (!mods) return;
    if (suspendedStop(mods)) return;
    // Record every fresh credit first, so a quest that just got credit counts as the current turn for its shared stand-in.
    for (const id of Array.from(activeGames)) { const quest = state.quests.find((q) => q.id === id), task = quest && taskOf(quest), stall = gameStall.get(id); if (!quest || !task || (quest.userStatus && quest.userStatus.completedAt)) continue; const value = questValue(quest, task.key), now = Date.now(); if (!stall || value > stall.value) gameStall.set(id, { at: now, value, creditAt: now, since: now, wait: false }); }
    for (const id of Array.from(activeGames)) {
      const quest = state.quests.find((q) => q.id === id);
      const task = quest && taskOf(quest);
      const done = Boolean(quest && quest.userStatus && quest.userStatus.completedAt);
      if (done && !gameTail.has(id)) { const tail = gameTailMs(); gameTail.set(id, Date.now() + tail); log((task ? task.name : id) + ' done · keeping the game open for ' + Math.round(tail / 1000) + 's', 'ok'); }
      const holding = done && state.selected.has(id) && !isHidden(id) && Date.now() < (gameTail.get(id) || 0);
      const alive = Boolean(quest) && (holding || (!done && !blocked.has(id) && !paused.has(id) && !isHidden(id) && state.selected.has(id) && task && isSupported(task, quest)));
      if (alive && !done && task) { const value = questValue(quest, task.key), stall = gameStall.get(id), now = Date.now();
        if (stall && value < task.target) { const waiting = gameWaiting(quest); if (waiting || stall.wait) { stall.at = now; stall.wait = waiting; }
          if (now - stall.since >= GAME_CREDIT_MS) { blocked.add(id); log('no progress from Discord for ' + task.name + ' in 25 min · skipped', 'err'); releaseGame(mods, id); continue; } if (now - stall.at >= GAME_STALL_MS && !gameWaiting(quest)) { blocked.add(id); log('no progress from Discord for ' + task.name + ' · game closed', 'err'); releaseGame(mods, id); continue; } } }
      if (!alive) { if (done) log((task ? task.name : id) + ' · game closed', 'ok'); releaseGame(mods, id); }
    }
    if (!state.running) return;
    const limit = gameLimit(), apps = new Set(Array.from(gameApp.values()));
    for (const quest of state.quests) {
      if (activeGames.has(quest.id) || paused.has(quest.id) || blocked.has(quest.id) || isHidden(quest.id)) continue;
      if (!state.selected.has(quest.id) || !(quest.userStatus && quest.userStatus.enrolledAt)) continue;
      if (quest.userStatus && quest.userStatus.completedAt) continue;
      const task = taskOf(quest);
      if (!task || (task.type !== 'GAME' && task.type !== 'STREAM')) continue;
      if (!isSupported(task, quest)) continue;
      // One stand-in for one game: a second quest on the same app joins it without taking another lane slot.
      const shared = Boolean(task.appId) && apps.has(task.appId);
      if (!shared && apps.size >= limit) continue;
      activateGame(mods, quest, task);
      if (task.appId) apps.add(task.appId);
    }
  }
  async function retryRead() { if (!state.running || !state.mods) { run(); return; } state.questsLoading = true; state.questsRead = null; render(); state.quests = await loadQuests(state.mods); state.questsRead = questReadInfo(); state.questsLoading = false; await syncClaimed(state.mods); render(); if (state.quests.length) { log(state.quests.length + ' quests read', 'ok'); chooseDefaults(); pumpGames(state.mods); } else log(state.questsRead.ok ? 'no quests on this account' : 'could not read quests · retry', state.questsRead.ok ? 'ok' : 'err'); }
  const autoStart = { timer: null, tries: 0, began: false }; function questPageAuto() { const isQ = () => /^\/quests?(-home)?(\/|$)/.test(window.location.pathname || ''); if (state.running || autoStart.timer || !isQ()) return; if (autoStart.began) return; autoStart.began = true; const tick = () => { autoStart.timer = null; if (state.running || !isQ()) { autoStart.began = false; return; } const mods = modules(); if (mods.questStore || mods.api || domQuests().length) { log('quest page open · starting automatically', 'ok'); run(); return; } autoStart.tries += 1; if (autoStart.tries > 20) { autoStart.began = false; autoStart.tries = 0; log('quest page open but the client is not ready · press Start', 'warn'); return; } autoStart.timer = setTimeout(tick, 1500); }; autoStart.timer = setTimeout(tick, 800); }
  async function run() {
    try { await runOnce(); } catch (err) { log('crash: ' + errorText(err), 'err'); console.error('[dqc]', err); stop(); }
  }
  async function runOnce() {
    if (state.running) return; state.runAt = Date.now(); state.lastSession = ''; resetApiState();
    const panel = mount();
    panel.querySelector('#dqc-start').disabled = true;
    panel.querySelector('#dqc-stop').disabled = false;
    coolDownRead(); const left = coolDownLeft(); if (left) log('cooldown from a previous paste: ' + coolDownLabel(left), 'err');
    // A saved window parks the whole start until it expires.
    if (left) {
      state.running = true;
      const parked = modules();
      if (parked && parked.questStore) state.quests = refreshQuests(parked);
      traffic.post = parked && parked.api ? parked.api.post.bind(parked.api) : null;
      render();
      // One timer for its window: Stop cancels it and Start arms it again.
      state.park = ownedTimeout(() => { state.park = null; if (state.running) { stop(); run(); } }, left + 100);
      return;
    }
    log('reading the client modules');
    const mods = modules();
    blocked.clear();
    // Fresh journal skips survive: a reload does not retry them.
    for (const [id, entry] of state.journal) {
      if (entry.state === 'skipped' && journalFresh(entry)) blocked.add(id);
    }
    if (!mods.questStore && !mods.api && !domQuests().length) {
      log('modules not found: reload (Ctrl+R) and paste again' + (moduleSource === 'none' ? ' · Discord Phoenix has no webpack · use the Electron client or the web userscript' : ''), 'err');
      stop();
      return;
    } if (!mods.api) { log('no client API · cannot send progress · reload the page or use the desktop app', 'err'); stop(); return; }
    // A suspended account blocks every task lane: no heartbeat runs on it.
    const suspended = suspendedUntil(mods);
    if (suspended) {
      log('Discord suspended quest access ' + (suspended.getTime() === 0 ? 'on this account' : 'until ' + suspended.toLocaleString()) + ' · not starting', 'err');
      stop();
      return;
    }
    resetRetryState(); state.running = true; state.waitingNext = false; state.pulseAt = 0;
    sent.clear();
    stalls.clear();
    videoClock.clear();
    state.sig = '';
    traffic.post = mods.api ? mods.api.post.bind(mods.api) : null;
    state.mods = mods;
    state.key = streamKey(mods); state.chosen = false; // re-evaluate once a call can be keyed
    syncAccount(); pausedLoad(); // a pause belongs to its account
    patchRunStore(mods);
    state.questsLoading = true; state.questsRead = null; state.quests = await loadQuests(mods); state.questsRead = questReadInfo(); state.questsLoading = false;
    await syncClaimed(mods);
    if (suspendedStop(mods)) return;
    render();
    log(state.quests.length + ' quests on this account' + (state.quests.some((q) => q.fromDom) ? ' · read from the page' : ''));
 if (state.questsRead && state.questsRead.ok === false && !state.quests.length) log('could not read quests · retry', 'err');
    const resumedNote = journalNote();
    if (resumedNote) log(resumedNote, 'ok');
    // While the block is live every enrolment answers the same: ask once.
    const blockedUntil = enrollBlockedUntil(mods);
    enrollClosed = Boolean(blockedUntil);
    if (enrollClosed) log('Discord blocked enrolment until ' + new Date(blockedUntil).toLocaleString() + ' · driving joined quests only', 'err');
    chooseDefaults();
    const joins = []; let waitingBlock = 0;
    for (const quest of state.quests) {
      if (quest.userStatus && quest.userStatus.completedAt) {
        if (!quest.userStatus.claimedAt && !journalSettled(quest.id) && !isHidden(quest.id)) queueClaim(quest);
        continue;
      }
      const task = taskOf(quest);
      if (!task) continue;
      if (!state.selected.has(quest.id) || isHidden(quest.id)) continue;
      // A fresh skip from the journal is not retried; the card still says why.
      if (blocked.has(quest.id)) continue;
      // No task or no support means no enrolment: it only returns 404 and blocks.
      if (!isSupported(task, quest)) continue;
      const value = questValue(quest, task.key);
      const joined = Boolean(quest.userStatus && quest.userStatus.enrolledAt);
      if (!joined) { if (enrollClosed) waitingBlock += 1; else joins.push({ quest, task }); }
      else log(task.name + ' · ' + task.type + ' · ' + value + '/' + task.target);
      if (task.type === 'ACTIVITY') beat(mods, quest, task).catch(() => {});
    }
    // The quest that ends first is joined first; the queue keeps a random gap between joins.
    joins.sort((a, b) => { const ea = deadlineKey(a.quest), eb = deadlineKey(b.quest); return ea === eb ? 0 : ea < eb ? -1 : 1; });
    if (joins.length > 1) log('joining ' + joins.length + ' quests one by one · a few seconds apart', 'ok');
    joins.forEach((row) => queueJoin(row.quest, row.task)); if (waitingBlock) log(waitingBlock + ' quest' + (waitingBlock === 1 ? '' : 's') + ' waiting for Discord to accept new quests again', 'warn');
    // Read the real game name and exe before a stand-in starts, so Discord sees the right process.
    const gameRows = state.quests.filter((q) => state.selected.has(q.id) && !isHidden(q.id) && !(q.userStatus && q.userStatus.completedAt)).map((q) => taskOf(q)).filter((t) => t && t.appId && (t.type === 'GAME' || t.type === 'STREAM'));
    if (gameRows.length) await Promise.all(gameRows.map((t) => loadGameData(mods, t.appId, t.appName || t.name)));
    pumpGames(mods);
    startVideos();
    function pulse() {
      if (!state.running) return; state.pulseAt = Date.now() + 60000;
      if (suspendedStop(mods)) return;
      const fresh = refreshQuests(mods); if (fresh.length) state.quests = mergeRefresh(state.quests, fresh); enrichDomQuests().catch(() => {});
      // "Join a voice channel first" is the card's remedy: re-read the key
      // every pulse so joining after Start unlocks activity quests.
      state.key = streamKey(mods);
      // The block may lift: read it again on every heartbeat.
      const blockedUntil = enrollBlockedUntil(mods);
      const wasClosed = enrollClosed; enrollClosed = Boolean(blockedUntil); if (wasClosed && !enrollClosed) { log('Discord accepts new quests again · joining waiting quests', 'ok'); for (const quest of state.quests) { const task = taskOf(quest); if (!task || !state.selected.has(quest.id) || isHidden(quest.id) || paused.has(quest.id) || blocked.has(quest.id) || (quest.userStatus && (quest.userStatus.completedAt || quest.userStatus.enrolledAt)) || !isSupported(task, quest)) continue; state.seen.add(quest.id); queueJoin(quest, task); } }
      // Adopt every new quest, not only the ones missing from the previous list.
      for (const quest of state.quests) {
        if (state.seen.has(quest.id)) continue;
        const task = taskOf(quest);
        if (!task || (quest.userStatus && quest.userStatus.completedAt)) {
          state.seen.add(quest.id);
          continue;
        }
        if (state.optedOut.has(quest.id) || isHidden(quest.id)) {
          state.seen.add(quest.id);
          continue;
        }
        if (blocked.has(quest.id)) {
          state.seen.add(quest.id);
          continue;
        }
        if (!isSupported(task, quest)) continue;
        const joined = Boolean(quest.userStatus && quest.userStatus.enrolledAt);
        // Blocked: it stays unseen so the first heartbeat after the block picks it up.
        if (!joined && enrollClosed) continue;
        state.seen.add(quest.id);
        state.selected.add(quest.id);
        log('new quest: ' + task.name + ' · added to the run', 'ok');
        if (!joined) queueJoin(quest, task);
      }
      const pending = state.quests.filter((q) => !(q.userStatus && q.userStatus.completedAt));
      for (const quest of pending) beatIfDriven(mods, quest);
      pumpGames(mods);
      startVideos();
      // A quest that finishes live is claimed here: `pending` excludes it.
      for (const quest of state.quests) {
        if (!quest.userStatus || !quest.userStatus.completedAt || quest.userStatus.claimedAt) continue;
        if (isHidden(quest.id) || journalSettled(quest.id)) continue;
        queueClaim(quest);
      }
      render();
      // Auto next: a finished run stays armed for the next batch; Stop is the way out.
      if (!pending.length) {
        if (!state.waitingNext) { state.waitingNext = true; log('every quest is done · waiting for the next ones', 'ok'); notifyReady('All quests done', 'Waiting for new quests. Stop when you are done.', 'dqc-done'); render(); }
      } else if (state.waitingNext) { state.waitingNext = false; log('new quests arrived · driving again', 'ok'); render(); }
    }
    state.pulseFn = pulse;
    state.pulse = ownedRepeat(pulse, 60000);
    log('running: leave the app open', 'ok');
  }
  function stop() {
    state.running = false; state.waitingNext = false; state.pulseAt = 0; state.key = state.mods ? streamKey(state.mods) : null;
    if (state.park) cancelOwned(state.park); state.park = null;
    // An in-flight request must unwind even when its reply never arrives.
    if (traffic.abort) { const abort = traffic.abort; traffic.abort = null; abort({ status: 0, message: 'stopped' }); }
    traffic.queue.splice(0).forEach((queued) => queued.reject({ status: 0, message: 'stopped' }));
    // Stand-ins are removed before restoring the store: nobody beats for a dead process.
    if (state.mods && standIns.size) dispatchGames(state.mods, [], Array.from(standIns.values()));
    activeGames.clear(); gameApp.clear(); gameTail.clear(); standIns.clear(); gameStall.clear(); activitySync(); unpatchRunStore(state.mods);
    if (state.video) cancelOwned(state.video); state.video = null;
    if (state.pulse) cancelOwned(state.pulse); state.pulse = null; state.pulseFn = null;
    actionGen += 1; actionBusy = false; actionQueue.length = 0; if (actionTimer) { cancelOwned(actionTimer); actionTimer = null; }
    // Waits inside the lanes (heartbeat, retry, queue gap) are timers too.
    clearOwnedTimers();
    const panel = state.ui;
    if (panel) {
      panel.querySelector('#dqc-start').disabled = false;
      panel.querySelector('#dqc-stop').disabled = true;
      render();
    }
    { const startedAt = state.runAt; state.runAt = 0; if (startedAt) { const line = sessionSummary(startedAt, Date.now(), histLoad(), state.journal); if (line) { state.lastSession = line; log(line, 'ok'); } } } log('stopped');
  }
  window.addEventListener('unhandledrejection', (event) => {
    log('unhandled: ' + errorText(event.reason), 'err');
    console.error('[dqc]', event.reason);
  });
  window.__dqcStop = closePanel;
  // The console is the interface here, so the lanes are readable and drivable from it too.
  window.__dqc = {
    stop, pause: (id) => { if (!paused.has(id)) togglePause(id); }, resume: (id) => { if (paused.has(id)) togglePause(id); },
    lanes: () => ({ video: state.video ? 1 : 0, videoLimit: 1, game: new Set(Array.from(gameApp.values())).size, quests: activeGames.size, gameLimit: gameLimit(), active: Array.from(activeGames), paused: Array.from(paused) }),
    pulse: () => { if (state.pulseFn) state.pulseFn(); }, running: () => state.running, waitingNext: () => Boolean(state.waitingNext), selected: () => Array.from(state.selected)
  };
  pausedLoad();
  mount();
  restoreHiddenActivity();
  if (storageProbe()) log('storage is off: pauses and cooldowns reset on reload', 'warn');
  checkUpdate(); refreshBalance(false); if (document.addEventListener) document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'hidden' && Date.now() - (state.updateCheckedAt || 0) >= 300000 && document.getElementById('dqc-panel') === state.ui) checkUpdate(); }); window.addEventListener('focus', () => { if (Date.now() - (state.updateCheckedAt || 0) >= 300000 && document.getElementById('dqc-panel') === state.ui) checkUpdate(); });
  log(NAME + ' ' + VERSION + ' ready · press Start', 'ok');
  state.ui.querySelector('#dqc-foot span:last-child').textContent = 'Ctrl+Shift+I to reopen'; questPageAuto();
  // The timer test drives the real heartbeat, not a copy of it.
  if (window.__dqcHarness) window.__dqcTest = {     debugText, copyDebug, mount, cardFor, render, modeName, applyMode, cycleMode, domQuests, apiQuests, refreshQuests, loadQuests, fetchQuestConfig, enrichQuests, enrichDomQuests, questReadInfo, streamKey, apiQuestsState, resetApiState, mergeStatus, claimByText, allQuests, modules, storeIn, apiIn, questList, togglePause, pauseAllToggle, clampPanelPos, journalText, totalLeftSeconds, coolDown, blocked, desktopAccepted, suspendedStop, gameTail, gameTailMs, actionGapMs, queueJoin, queueClaim, rewardInfo, rewardText, rewardMeta, orbsOf, nitroOrbsOf, nitroTotalOf, claimedOrbsOf, claimByAt, rewardExpiryText, taskNote, rewardsConfigOf, rewardList, orbPair, taskOf, questValue, videoTick, orbGoal, setOrbGoal, focusQuest, focusCard, openDoctor, state, toggleHidden, clearHidden, togglePinned, readyClaimable, claimAllReady, summaryText, copySummary, dayText, copyDay, nextDeadlineText, planText, copyPlan, csvText, copyCsv, prefsData, prefsJson, prefsFill, exportPrefs, importPrefsText, importPrefs, togglePrefs, densityMode, cycleDensity, applyDensity, armAudio, beepReady, alertOn, videoDelay, paceMode, cyclePace, gameLimit, setGameLimit, setQuests(quests) { state.quests = quests; render(); }, beat: (quest) => beat(state.mods, quest, taskOf(quest)), setPost: (post) => { traffic.post = post; }, questType, setQuestType, cycleType, selectableQuests, toggleSelectVisible, questReward, setQuestReward, cycleReward, rewardKind, minOrbs, minOrbsNext, setMinOrbs, cycleMinOrbs, isExpanded, questDetails, toggleDetails, resetFilters, toggleKeys, autoOnly, fitOnly, drivableQuest, fitsDeadline, toggleAuto, toggleFit, hideDone, toggleHideDone, workLeft, sortMode, sortLabel, budgetMinutes, budgetNext, budgetLabel, cycleBudget, budgetPlan, applyBudget, budgetApply, checkUpdate, applyUpdate, notifyOn, notifyReady, toggleNotify, paintNotify, historyWhen, historyRows, historyText, paintHistory, toggleHistory, copyHistory, clearHistory, armClearHistory, orbBalanceValue, orbBalanceOf, orbsText, paintBalance, refreshBalance, sealedFor, enrollBlockedUntil, fetchRewardCode, codeMetaText, platformsText, redeemText, codeMetaOf, gameDataNote, pickExecutable, gameDataFrom, loadGameData, applyGameData, cleanGameName, claimedQuests, syncClaimed, syncHistory, suspendedUntil, claimCode, afterClaimCode, allModules, moduleSource: () => moduleSource, pumpGames, gameStall, GAME_STALL_MS, GAME_CREDIT_MS, gameWaiting, mergeRefresh, gameDataAt, GAME_DATA_RETRY_MS, ctaLink, copyCta, brandColor, questIcon, rewardFacts, claimBody, claimModalKind, claimOutcome, hideActivityOn, activityActions, activitySync, restoreHiddenActivity, paintActivity, rewardIcon };
  window.addEventListener('beforeunload', stop); window.addEventListener('pagehide', () => { if (activityOff) activitySync(true); });
})();