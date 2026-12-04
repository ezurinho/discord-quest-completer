  // ---- lanes -----------------------------------------------------------
  // Two lanes, the way the client itself splits these tasks. Video is a single cadence for
  // the whole account and stays at one: five parallel loops are five times the request rate
  // against the same bucket, which is what earns a 34-minute 429. Game is bounded by how
  // many stand-ins are alive at once, because the client schedules a heartbeat per process.
  const activeGames = new Set();
  const gameApp = new Map();
  const paused = new Set();
  const GAME_LIMIT_KEY = 'dqc-game-limit';

  function gameLimit() {
    try {
      const saved = Number(localStorage.getItem(GAME_LIMIT_KEY));
      if (saved >= 1 && saved <= 3) return saved;
    } catch (err) { /* private mode */ }
    return 1;
  }

  function setGameLimit(next) {
    try { localStorage.setItem(GAME_LIMIT_KEY, String(next)); } catch (err) { /* private mode */ }
    if (state.mods) pumpGames(state.mods);
    state.sig = '';
    render();
  }

  function pausedLoad() {
    paused.clear();
    const key = accountKey('dqc-paused');
    if (!key) return;
    const legacy = loadIds('dqc-paused'); // the old global list, adopted once
    if (localStorage.getItem(key) === null && legacy.size) { saveIds(key, legacy); saveIds('dqc-paused', new Set()); }
    loadIds(key).forEach((id) => paused.add(id));
  }
  function pausedSave() { saveIds(accountKey('dqc-paused'), paused); }

  // Pausing one quest is not stopping the run: the other lane keeps its cadence and the
  // game lane backfills the freed slot with the next quest in the queue.
  function togglePause(id) {
    const quest = state.quests.find((q) => q.id === id);
    if (!quest) return;
    if (!paused.has(id) && (!state.selected.has(id) || !isSupported(taskOf(quest), quest) || startsAt(quest) || (quest.userStatus && quest.userStatus.completedAt))) { log('not a quest this script drives', 'warn'); return; }
    const name = taskOf(quest) ? taskOf(quest).name : id;
    if (paused.has(id)) {
      paused.delete(id); log('resumed ' + name, 'ok');
      if (state.mods) beatIfDriven(state.mods, quest);
    } else {
      paused.add(id);
      log('paused ' + name + ' · the rest keeps running');
    }
    pausedSave();
    if (state.mods) pumpGames(state.mods);
    state.sig = '';
    render();
  }

  function releaseGame(mods, id) {
    const appId = gameApp.get(id);
    gameApp.delete(id);
    activeGames.delete(id);
    if (!appId || !mods) return;
    // Two quests can name the same application; the process stays while another quest on
    // this lane still wants it.
    if (Array.from(gameApp.values()).indexOf(appId) >= 0) return;
    const game = standIns.get(appId);
    if (!game) return;
    standIns.delete(appId);
    dispatchGames(mods, [], [game]);
  }

  function activateGame(mods, quest, task) {
    if (!task.appId) return;
    const game = fakeGame(task.appId);
    gameApp.set(quest.id, task.appId);
    activeGames.add(quest.id);
    if (game.__dqcLive) return;
    game.__dqcLive = true;
    dispatchGames(mods, [game], []);
  }

  // Retire what no longer belongs on the lane, then fill the free slots up to the limit.
  function pumpGames(mods) {
    if (!mods) return;
    for (const id of Array.from(activeGames)) {
      const quest = state.quests.find((q) => q.id === id);
      const task = quest && taskOf(quest);
      const alive = Boolean(quest) && !(quest.userStatus && quest.userStatus.completedAt)
        && !blocked.has(id) && !paused.has(id) && state.selected.has(id)
        && task && isSupported(task, quest);
      if (!alive) releaseGame(mods, id);
    }
    if (!state.running) return;
    const limit = gameLimit();
    for (const quest of state.quests) {
      if (activeGames.size >= limit) break;
      if (activeGames.has(quest.id) || paused.has(quest.id) || blocked.has(quest.id)) continue;
      if (!state.selected.has(quest.id)) continue;
      if (quest.userStatus && quest.userStatus.completedAt) continue;
      const task = taskOf(quest);
      if (!task || (task.type !== 'GAME' && task.type !== 'STREAM')) continue;
      if (!isSupported(task, quest)) continue;
      activateGame(mods, quest, task);
    }
  }

  async function run() {
    try {
      await runOnce();
    } catch (err) {
      log('crash: ' + errorText(err), 'err');
      console.error('[dqc]', err);
      stop();
    }
  }

  async function runOnce() {
    if (state.running) return;
    const panel = mount();
    panel.querySelector('#dqc-start').disabled = true;
    panel.querySelector('#dqc-stop').disabled = false;
    coolDownLoad(); if (pauseUntil > Date.now()) log('cooldown from a previous paste: ' + Math.round((pauseUntil - Date.now()) / 60000) + ' min left', 'err');
    log('reading the client modules');
    const mods = modules();
    blocked.clear();
    // The journal's fresh skips survive the new run: a reload must not retry one.
    for (const [id, entry] of state.journal) {
      if (entry.state === 'skipped' && journalFresh(entry)) blocked.add(id);
    }
    if (!mods.questStore || !mods.api) {
      log('modules not found: reload (Ctrl+R) and paste again', 'err');
      stop();
      return;
    }
    // Suspended access is the harsher of the two states and it locks every task type. The
    // client refuses to start a quest in it; sending heartbeats anyway is the loudest
    // thing this script could do with an account Discord already flagged.
    const suspended = suspendedUntil(mods.questStore);
    if (suspended) {
      log('Discord suspended quest access ' + (suspended.getTime() === 0 ? 'on this account' : 'until ' + suspended.toLocaleString()) + ' · not starting', 'err');
      stop();
      return;
    }
    state.running = true;
    sent.clear();
    stalls.clear();
    videoClock.clear();
    state.sig = '';
    traffic.post = mods.api.post.bind(mods.api);
    state.mods = mods;
    state.key = streamKey(mods); state.chosen = false; // re-evaluate once a call can be keyed
    syncAccount(); pausedLoad(); // a pause belongs to its account
    patchRunStore(mods);
    state.quests = allQuests(mods);
    render();
    log(state.quests.length + ' quests on this account');
    const resumedNote = journalNote();
    if (resumedNote) log(resumedNote + ' from the saved journal', 'ok');
    // While the block is live every enrolment answers the same refusal. Asking once per
    // quest anyway is how a warning turns into a longer block; joined quests still run.
    const blockedUntil = mods.questStore && mods.questStore.questEnrollmentBlockedUntil;
    enrollClosed = Boolean(blockedUntil && new Date(blockedUntil).getTime() > Date.now());
    if (enrollClosed) log('Discord blocked enrolment until ' + new Date(blockedUntil).toLocaleString() + ' · driving joined quests only', 'err');
    // Nothing here waits for the network. The old version enrolled every quest first
    // and only then logged anything, so one request the client never settled hid the
    // whole run behind an empty panel. Enrolment is now fire-and-forget and the
    // store refresh picks up the result.
    chooseDefaults();
    for (const quest of state.quests) {
      if (quest.userStatus && quest.userStatus.completedAt) {
        if (!quest.userStatus.claimedAt && !claimed.has(quest.id) && !claimFailed.has(quest.id)) claim(quest).catch(() => {});
        continue;
      }
      const task = taskOf(quest);
      if (!task) continue;
      if (!state.selected.has(quest.id)) continue;
      // A fresh skip from the journal is not retried; the card still says why.
      if (blocked.has(quest.id)) continue;
      // A quest that has not started (or has nothing to drive it) is never enrolled: the
      // request only comes back 404 and puts the quest on the block list.
      if (!isSupported(task, quest)) continue;
      const value = questValue(quest, task.key);
      const joined = Boolean(quest.userStatus && quest.userStatus.enrolledAt);
      if (!joined) {
        joinOrRetry(quest, task);
      } else {
        log(task.name + ' · ' + task.type + ' · ' + value + '/' + task.target);
      }
      if (task.type === 'ACTIVITY') beat(mods, quest, task).catch(() => {});
    }
    pumpGames(mods);
    startVideos();
    function pulse() {
      if (!state.running) return;
      state.quests = allQuests(mods);
      // The block can lift while the run is alive; read it again instead of trusting
      // the value captured when Start was pressed.
      const blockedUntil = mods.questStore && mods.questStore.questEnrollmentBlockedUntil;
      enrollClosed = Boolean(blockedUntil && new Date(blockedUntil).getTime() > Date.now());
      // Adopt every quest not handled yet, not only the ids absent from the previous
      // list: a future quest or one waiting for an application id becomes eligible
      // in place, and a quest discovered mid-run must be enrolled as well as ticked.
      for (const quest of state.quests) {
        if (state.seen.has(quest.id)) continue;
        const task = taskOf(quest);
        if (!task || (quest.userStatus && quest.userStatus.completedAt)) {
          state.seen.add(quest.id);
          continue;
        }
        if (state.optedOut.has(quest.id)) {
          state.seen.add(quest.id);
          continue;
        }
        if (blocked.has(quest.id)) {
          state.seen.add(quest.id);
          continue;
        }
        if (!isSupported(task, quest)) continue;
        const joined = Boolean(quest.userStatus && quest.userStatus.enrolledAt);
        // Enrolment is blocked: leave it unseen so the first pulse after the block
        // lifts can still join it, instead of dropping it forever.
        if (!joined && enrollClosed) continue;
        state.seen.add(quest.id);
        state.selected.add(quest.id);
        log('new quest: ' + task.name + ' · added to the run', 'ok');
        if (!joined) joinOrRetry(quest, task);
      }
      const pending = state.quests.filter((q) => !(q.userStatus && q.userStatus.completedAt));
      for (const quest of pending) beatIfDriven(mods, quest);
      pumpGames(mods);
      startVideos();
      // A quest that completes while the run is live has to be claimed here: the
      // old loop iterated `pending`, which excludes exactly those quests.
      for (const quest of state.quests) {
        if (!quest.userStatus || !quest.userStatus.completedAt || quest.userStatus.claimedAt) continue;
        if (claimed.has(quest.id) || claimFailed.has(quest.id)) continue;
        claimed.add(quest.id);
        claim(quest).catch(() => {});
      }
      render();
      if (!pending.length) stop();
    }
    state.pulseFn = pulse;
    state.pulse = setInterval(pulse, 60000);
    log('running: leave the app open', 'ok');
  }

  function stop() {
    state.running = false;
    state.key = null;
    traffic.queue.splice(0).forEach((queued) => queued.reject({ status: 0, message: 'stopped' }));
    // Withdraw the stand-ins before restoring the store, so the client stops scheduling
    // heartbeats for a process that no longer exists.
    if (state.mods && standIns.size) dispatchGames(state.mods, [], Array.from(standIns.values()));
    activeGames.clear();
    gameApp.clear();
    unpatchRunStore(state.mods);
    if (state.video) clearTimeout(state.video);
    state.video = null;
    for (const id of Array.from(state.timers.keys())) stopVideo(id);
    if (state.pulse) clearInterval(state.pulse);
    state.pulse = null;
    state.pulseFn = null;
    const panel = state.ui;
    if (panel) {
      panel.querySelector('#dqc-start').disabled = false;
      panel.querySelector('#dqc-stop').disabled = true;
      render();
    }
    log('stopped');
  }

  window.addEventListener('unhandledrejection', (event) => {
    log('unhandled: ' + errorText(event.reason), 'err');
    console.error('[dqc]', event.reason);
  });

  window.__dqcStop = stop;
  // The console is the interface here, so the lanes are readable and drivable from it too.
  window.__dqc = {
    stop,
    pause: (id) => { if (!paused.has(id)) togglePause(id); },
    resume: (id) => { if (paused.has(id)) togglePause(id); },
    lanes: () => ({
      video: state.video ? 1 : 0,
      videoLimit: 1,
      game: activeGames.size,
      gameLimit: gameLimit(),
      active: Array.from(activeGames),
      paused: Array.from(paused)
    }),
    // The smoke suite drives the timer without waiting a minute for it.
    pulse: () => { if (state.pulseFn) state.pulseFn(); },
    selected: () => Array.from(state.selected)
  };
  pausedLoad();
  mount();
  log(NAME + ' ' + VERSION + ' ready · press Start', 'ok');
  state.ui.querySelector('#dqc-foot span:last-child').textContent = 'Ctrl+Shift+I to reopen';
  window.addEventListener('beforeunload', stop);
})();
