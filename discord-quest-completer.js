/* Discord Quest Completer 4.3.69 — paste into the Discord app's DevTools console (Ctrl+Shift+I),
 * press Enter, then Start. https://github.com/ezurinho/discord-quest-completer
 * Chromium blocks pasting until you type `allow pasting`; automating your account against
 * Discord's Terms of Service is your risk. */
(() => {
  'use strict';  const NAME = 'Quest Completer';
  const VERSION = '4.3.69';
  // A real player posts every 7-9.5 s; 5 s every 900 ms was five times too fast.
  const VIDEO_MIN_MS = 7000;
  const VIDEO_MAX_MS = 9500;
  // Progress may never outrun the clock. A store that lags a climbing `sent` is how a timestamp ends up ahead of the player it claims to be, which is what the endpoint answers with "not accepting progress".
  const VIDEO_SLACK_S = 3;
  // Pasted twice? The old panel goes, not a second one: two copies would double every progress request and its timers (two video loops, two queues).
  const previous = document.getElementById('dqc-panel');
  if (previous) previous.remove();
  // The old stylesheet and chip go with the old panel: a second paste must not leave two copies of either.
  for (const old of ['dqc-style', 'dqc-bubble']) { const node = document.getElementById(old); if (node) node.remove(); }
  if (typeof window.__dqcStop === 'function') {
    try { window.__dqcStop(); } catch (err) { /* the old copy is already gone */ }
  }
  const state = { key: null, account: null, running: false, quests: [], lines: [], timers: new Map(), pulse: null, ui: null, video: null, cursor: 0, selected: new Set(), seen: new Set(), optedOut: new Set(), journal: new Map(), retries: new Map(), retryUntil: new Map(), retryLog: [], chosen: false, park: null };
  // Saved ids are scoped to the account and capped; a new account inherits none.
  const SAVED_LIMIT = 200;
  function loadIds(key) {
    if (!key) return new Set();
    try {
      const raw = JSON.parse(localStorage.getItem(key) || '[]');
      return new Set(Array.isArray(raw) ? raw.slice(-SAVED_LIMIT).map(String) : []);
    } catch (err) { return new Set(); }
  }
  function saveIds(key, ids) {
    if (!key) return;
    try { localStorage.setItem(key, JSON.stringify(Array.from(ids).slice(-SAVED_LIMIT))); } catch (err) { /* private mode */ }
  }
  // One journal per account owns done/failed/skipped and keeps the 200 newest.
  const JOURNAL_KEY = 'dqc-journal';
  const JOURNAL_STATES = ['done', 'skipped', 'failed'];
  const JOURNAL_TTL_MS = 12 * 60 * 60 * 1000;
  const journalRecent = (list) => list.sort((a, b) => b[1].at - a[1].at).slice(0, SAVED_LIMIT);
  function journalLoad() {
    state.journal = new Map();
    const key = accountKey(JOURNAL_KEY); if (!key) return;
    let raw = {};
    try { raw = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (err) { raw = {}; }
    const saved = journalRecent(Object.keys(raw).map((id) => [id, raw[id]]).filter(([, entry]) => entry && JOURNAL_STATES.indexOf(entry.state) >= 0 && Number(entry.at) > 0));
    saved.forEach(([id, entry]) => state.journal.set(id, { state: entry.state, at: Number(entry.at) }));
    // The old done/failed lists are imported once and retired.
    let imported = false;
    for (const [base, stateName] of [['dqc-claimed', 'done'], ['dqc-claim-failed', 'failed']]) {
      const legacy = accountKey(base), ids = loadIds(legacy); if (!ids.size) continue;
      imported = true;
      // An old list must not overwrite a newer journal result.
      ids.forEach((id) => {
        if (!state.journal.has(id)) state.journal.set(id, { state: stateName, at: Date.now() });
      });
      saveIds(legacy, new Set());
    }
    if (imported) journalSave();
  }
  function journalSave() {
    const key = accountKey(JOURNAL_KEY);
    if (!key) return;
    const out = {}; journalRecent(Array.from(state.journal.entries())).forEach(([id, entry]) => { out[id] = { state: entry.state, at: entry.at }; });
    try { localStorage.setItem(key, JSON.stringify(out)); } catch (err) { /* private mode */ }
  }
  function journalMark(id, stateName) {
    if (!id || JOURNAL_STATES.indexOf(stateName) < 0) return;
    state.journal.set(id, { state: stateName, at: Date.now() });
    if (stateName === 'failed') state.retries.set(id, (state.retries.get(id) || 0) + 1);
    else if (stateName === 'done') state.retries.delete(id);
    journalSave();
  }
  function journalFresh(entry) { return Boolean(entry) && Date.now() - entry.at < JOURNAL_TTL_MS; }
  function journalNote() {
    const live = new Set(state.quests.map((quest) => quest.id));
    const counts = { done: 0, skipped: 0, failed: 0 };
    for (const [id, entry] of state.journal) {
      if (live.has(id) && (entry.state !== 'skipped' || journalFresh(entry))) counts[entry.state] += 1;
    }
    const parts = JOURNAL_STATES.filter((name) => counts[name]).map((name) => counts[name] + ' ' + name);
    return parts.length ? 'saved journal: ' + parts.join(', ') : '';
  }
  // Resolve the account before Start too: the checkbox can be used while the panel is only being configured, and that choice still needs an owner.
  function resolveAccount() {
    try {
      const mods = state.mods || modules();
      const user = mods.userStore && mods.userStore.getCurrentUser && mods.userStore.getCurrentUser();
      if (user && user.id) return String(user.id);
    } catch (err) { /* no user store */ }
    return state.account;
  }
  // No stable account id means no key: sharing a bare key is worse than not persisting.
  function accountKey(base) { const account = resolveAccount(); return account ? `${base}:${account}` : null; }
  function syncAccount() {
    const next = resolveAccount(); if (next === state.account) return;
    state.selected.clear(); state.seen.clear(); state.chosen = false;
    if (state.account) state.optedOut.clear(); state.account = next;
    blocked.clear();
    hydrateSaved(); coolDownRead();
  }
  // The boxes must mean something before Start: checked means "drive this one".
  function chooseDefaults() {
    if (state.chosen) return;
    state.chosen = true;
    for (const quest of state.quests) {
      const task = taskOf(quest);
      // A persisted opt-out is the user's choice, not a first-run default.
      if (isSupported(task, quest) && !state.optedOut.has(quest.id)) {
        state.selected.add(quest.id);
        state.seen.add(quest.id);
      }
    }
    render();
  }
  // 404 is permanent; a 429 pauses every video, and its cooldown and strikes are saved per account.
  const blocked = new Set();
  let pauseUntil = 0, limits = 0, enrollClosed = false;
  // The deadline, its strikes and the key have one owner: callers only ask here.
  function coolDownLeft() { return Math.max(0, pauseUntil - Date.now()); }
  function coolDownStrike() { return limits; } function coolDownLabel(ms) { const left = Math.max(0, Number(ms) || 0); return left ? Math.max(1, Math.ceil(left / 60000)) + ' min left' : ''; }
  function coolDownClock(until) { const d = new Date(until); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function coolDownRead() {
    const key = accountKey('dqc-pause'), raw = key ? localStorage.getItem(key) : null;
    let saved = null; try { saved = raw ? JSON.parse(raw) : null; } catch (err) { saved = raw ? Number(raw) : null; }
    const until = Number(saved && saved.until !== undefined ? saved.until : saved) || 0;
    pauseUntil = until > Date.now() ? until : 0; limits = pauseUntil ? Math.max(0, Math.floor(Number(saved && saved.strikes) || 0)) : 0;
    if (!pauseUntil) coolDownClear(); // the same owner drops a stale key
  }
  function coolDownSave() { try { const key = accountKey('dqc-pause'); if (key) localStorage.setItem(key, JSON.stringify({ until: pauseUntil, strikes: limits })); } catch (err) { /* private */ } }
  function coolDownClear() { pauseUntil = 0; limits = 0; try { const key = accountKey('dqc-pause'); if (key) localStorage.removeItem(key); } catch (err) { /* private */ } }
  function coolDown(waitMs) {
    limits += 1;
    pauseUntil = Math.max(pauseUntil, Date.now() + waitMs * (limits > 1 ? Math.min(8, Math.pow(2, limits - 1)) : 1));
    coolDownSave(); return limits;
  }
  // Discord sends seconds in both the body and the headers; clamp to one hour.
  function retryAfterMs(err) {
    const body = (err && err.body) || {}, headers = (err && err.headers) || {};
    const raw = Number(body.retry_after !== undefined ? body.retry_after : body.retryAfter), header = Number(headers['retry-after'] !== undefined ? headers['retry-after'] : headers['x-ratelimit-reset-after']);
    const bodyMs = Number.isFinite(raw) && raw > 0 ? raw * 1000 : 0;
    const headerMs = Number.isFinite(header) && header > 0 ? header * 1000 : 0;
    return Math.min(Math.max(bodyMs, headerMs) || 5000, 3600000);
  }
  // A scaled or coarse timer can fire early; the cooldown ends on the clock.
  async function waitCooldown() {
    while (Date.now() < pauseUntil) {
      // A cancelled sleep returns false. Stop the wait, or it would spin.
      if (!(await sleep(Math.max(16, Math.min(1000, pauseUntil - Date.now()))))) return false;
    }
    return true;
  }
  function errorText(err) {
    if (!err) return 'unknown error';
    if (err.body && err.body.message) return err.body.message;
    if (err.message) return err.message;
    return String(err);
  }
  // Every timer this paste owns is in this table. Stop and a channel switch
  // cancel them all, so no callback wakes after the panel is gone.
  const ownedTimers = new Map();
  function own(id, cancel) { ownedTimers.set(id, cancel); return id; }
  function ownedTimeout(fn, ms) {
    let id;
    id = setTimeout(() => { ownedTimers.delete(id); fn(); }, ms);
    return own(id, () => clearTimeout(id));
  }
  function ownedRepeat(fn, ms) { const id = setInterval(fn, ms); return own(id, () => clearInterval(id)); }
  function cancelOwned(id) {
    if (!id) return;
    const cancel = ownedTimers.get(id);
    if (!cancel) { clearTimeout(id); clearInterval(id); return; }
    ownedTimers.delete(id); cancel();
  }
  // A cancelled sleep resolves false at once, so the caller unwinds and sees
  // `state.running` false. A plain clear would leave the promise waiting.
  function sleep(ms) {
    return new Promise((resolve) => {
      const id = setTimeout(() => { ownedTimers.delete(id); resolve(true); }, ms);
      ownedTimers.set(id, () => { clearTimeout(id); resolve(false); });
    });
  }
  function clearOwnedTimers() {
    const list = Array.from(ownedTimers.values());
    ownedTimers.clear();
    for (const cancel of list) cancel();
  }  // ---- client internals -------------------------------------------------
  // The mangled export keys (A, Bo, h, Ay) change between Discord builds, so each module is found by a method that cannot be anything else, and the key is read from the object that actually has it.
  function allModules() {
    const chunk = window.webpackChunkdiscord_app;
    if (!chunk) return [];
    const req = chunk.push([[Symbol()], {}, (r) => r]);
    chunk.pop();
    return Object.values(req.c || {}).map((mod) => mod && mod.exports);
  }
  // Minified keys change between builds; the class name survives.
  function byDisplayName(exports, name) {
    if (!exports) return null;
    return Object.keys(exports).map((key) => exports[key]).find((value) => {
      try { return value && value.constructor && value.constructor.displayName === name; } catch (err) { return false; }
    }) || null;
  }
  function pick(exports, keys, protoMethod) {
    if (!exports) return null;
    for (const key of keys) {
      const value = exports[key];
      // A normal property lookup walks the prototype chain, so this covers both class instances and plain objects that carry the method directly.
      if (value && typeof value[protoMethod] === 'function') return value;
    }
    return null;
  }
  function modules() {
    const all = allModules();
    const find = (predicate) => all.find((e) => { try { return predicate(e); } catch (err) { return false; } }) || null;
    const stream = find((e) => pick(e, ['A', 'Z'], 'getStreamerActiveStreamMetadata'));
    // Either signal is enough: a prototype method, or the class name when the method was renamed along with the export key.
    const quests = find((e) => pick(e, ['A', 'Z'], 'getQuest') || byDisplayName(e, 'QuestStore'));
    const dispatcher = find((e) => pick(e, ['h', 'Z'], 'flushWaitQueue'));
    const games = find((e) => (e && e.Ay && typeof e.Ay.getRunningGames === 'function') || (e && e.ZP && typeof e.ZP.getRunningGames === 'function'));
    const api = find((e) => (e && e.Bo && typeof e.Bo.get === 'function') || (e && e.tn && typeof e.tn.get === 'function'));
    const users = find((e) => pick(e, ['A', 'Z'], 'getCurrentUser'));
    const chans = find((e) => pick(e, ['A', 'Z'], 'getSortedPrivateChannels'));
    const guilds = find((e) => pick(e, ['A', 'Z'], 'getAllGuilds'));
    return {
      questStore: pick(quests, ['A', 'Z'], 'getQuest') || byDisplayName(quests, 'QuestStore'),
      runStore: (games && games.Ay) || (games && games.ZP),
      dispatcher: pick(dispatcher, ['h', 'Z'], 'flushWaitQueue'),
      api: (api && api.Bo) || (api && api.tn),
      streamStore: pick(stream, ['A', 'Z'], 'getStreamerActiveStreamMetadata'),
      userStore: pick(users, ['A', 'Z'], 'getCurrentUser'),
      chanStore: pick(chans, ['A', 'Z'], 'getSortedPrivateChannels'),
      guildChanStore: pick(guilds, ['A', 'Z'], 'getAllGuilds')
    };
  }
  // An expired quest answers 404 on every endpoint, so it never enters the list; a completed quest keeps its place even past its expiry, because the reward is claimable.
  function isExpired(quest) {
    if (quest && quest.userStatus && quest.userStatus.completedAt) return false;
    const config = (quest && quest.config) || {};
    const raw = config.expiresAt || config.expires_at || (quest && quest.expiresAt) || null;
    const at = raw ? new Date(raw).getTime() : 0;
    return Number.isFinite(at) && at > 0 && at < Date.now();
  }
  // A quest that has not started yet answers 404 on enrol and reads as "cannot join". The client itself refuses to start one, so it is listed as SOON and left alone.
  function startsAt(quest) {
    const config = (quest && quest.config) || {};
    const raw = config.startsAt || config.starts_at || null;
    const at = raw ? new Date(raw).getTime() : 0;
    return Number.isFinite(at) && at > Date.now() ? at : 0;
  }
  // Orbs are what most of these quests pay, and the sum is the only number worth putting on a card next to the progress.
  function orbsOf(quest) {
    const config = (quest && quest.config) || {};
    const rewards = config.rewards;
    const list = Array.isArray(rewards) ? rewards : (rewards && rewards.rewards) || [];
    return list.reduce((sum, reward) => sum + (Number(reward && (reward.orbQuantity || reward.orb_quantity)) || 0), 0);
  }
  // Enrolment being blocked stops new quests; access being suspended stops every task type, video included. Reading only the first hammered a suspended account.
  function suspendedUntil(store) {
    if (!store) return null;
    const raw = store.questAccessSuspendedUntil;
    const at = raw ? new Date(raw).getTime() : 0;
    if (Number.isFinite(at) && at > Date.now()) return new Date(at);
    return store.isQuestAccessSuspended === true ? new Date(0) : null;
  }
  function allQuests(mods) {
    const raw = mods.questStore && mods.questStore.quests;
    if (!raw) throw new Error('Discord Quest API changed: questStore or quests is missing');
    const list = raw instanceof Map ? Array.from(raw.values()) : Object.values(raw);
    const valid = list.filter((q) => q && typeof q.id === 'string' && q.config && q.userStatus && taskKeysOf(configOf(q).tasks).length);
    if (valid.length !== list.length) throw new Error('Discord Quest API changed: a quest does not carry id, config, userStatus and tasks');
    return valid.filter((quest) => !isExpired(quest));
  }
  function taskKeysOf(tasks) {
    return tasks instanceof Map ? Array.from(tasks.keys()) : Object.keys(tasks || {});
  }
  function taskAt(tasks, key) {
    return tasks instanceof Map ? tasks.get(key) : tasks && tasks[key];
  }
  // Discord hands the same payload back as a Map on some builds; Object.keys on a Map is empty, which read as "quest without tasks" and skipped every one of them.
  function configOf(quest) {
    const config = (quest && quest.config) || {};
    const current = config.taskConfigV2;
    if (current && taskKeysOf(current.tasks).length) return current;
    const legacy = config.taskConfig;
    if (legacy && taskKeysOf(legacy.tasks).length) return legacy;
    return current || legacy || {};
  }
  function taskOf(quest) {
    const config = configOf(quest);
    const tasks = (config && config.tasks) || {};
    const keys = taskKeysOf(tasks);
    if (!keys.length) return null;
    const has = (needle) => keys.find((key) => key.indexOf(needle) >= 0);
    // Video works reliably, so a quest that offers it is driven as video.
    const video = has('VIDEO') || has('WATCH');
    // PLAY_ACTIVITY contains PLAY, and matching PLAY first classified every activity quest as a game: it was registered as a process and never sent a heartbeat.
    const activity = keys.find((key) => key.indexOf('ACTIVITY') >= 0 && key.indexOf('ACHIEVEMENT') < 0);
    // Credited by the game, not by this script; a drivable key still wins.
    const achievement = has('ACHIEVEMENT');
    // Console keys contain PLAY too, and only a linked console credits them.
    const consoleKey = keys.find((key) => /^PLAY_ON_(XBOX|PLAYSTATION)$/.test(key));
    const play = keys.find((key) => key.startsWith('PLAY') && key !== consoleKey);
    const key = video || activity || play || consoleKey || achievement || has('STREAM') || keys[0];
    const type = video ? 'VIDEO' : activity ? 'ACTIVITY' : play ? 'GAME' : consoleKey ? 'CONSOLE' : achievement ? 'ACHIEVEMENT' : has('STREAM') ? 'STREAM' : 'GAME';
    const messages = (quest.config && quest.config.messages) || {};
    const app = (quest.config && quest.config.application) || {};
    // July 2026: the application id moved from config.application.id to taskConfigV2.tasks.<KEY>.applications[0].id. Reading only the old path returned undefined and every play quest silently did nothing.
    const task = taskAt(tasks, key) || {};
    const firstApp = (task.applications && task.applications[0]) || {};
    const appId = firstApp.id || app.id || null;
    const name = messages.questName || app.name || task.name || quest.id;
    return { key, name, type, appId, target: Number(task.target) || 0 };
  }
  function questValue(quest, key) {
    const progress = quest.userStatus && quest.userStatus.progress;
    return Number(progress && progress[key] && progress[key].value) || 0;
  }
  // One request at a time, and a 429 pauses the whole queue: Discord answers with retry_after in ms, and ignoring it turns a warning into a ban.
  const traffic = { queue: [], busy: false, post: null, abort: null };
  async function enqueue(url, body) {
    return new Promise((resolve, reject) => {
      // The deadline belongs to the attempt, not the queue: waiting on a 429 does not expire the caller.
      traffic.queue.push({ url, body, resolve, reject });
      drain();
    });
  }
  async function drain() {
    if (traffic.busy) return;
    if (!traffic.post) {
      const pending = traffic.queue.splice(0);
      pending.forEach((req) => req.reject({ status: 0, message: 'no http client' }));
      return;
    }
    traffic.busy = true;
    while (traffic.queue.length) {
      if (!state.running) { traffic.queue.splice(0).forEach((queued) => queued.reject({ status: 0, message: 'stopped' })); break; }
      const req = traffic.queue.shift();
      // A stuck post must not leave the queue waiting for it: the deadline still runs.
      let timer;
      const deadline = new Promise((_, reject) => {
        // Stop aborts the attempt too: the reply may never come, and a busy
        // queue would block the next Start.
        traffic.abort = reject;
        timer = ownedTimeout(() => reject({ status: 0, message: 'request timed out' }), 12000);
      });
      try {
        req.resolve(await Promise.race([traffic.post({ url: req.url, body: req.body }), deadline]));
        traffic.abort = null; cancelOwned(timer);
        if (!coolDownLeft()) coolDownClear(); // a claim must not wipe a saved 429 window
      } catch (err) {
        traffic.abort = null;
        const transient = err && (err.status === 500 || err.status === 502 || err.status === 503 || err.status === 504);
        if (transient && !req.retried) {
          req.retried = true; cancelOwned(timer);
          traffic.queue.unshift(req);
          log('server hiccup, retrying in 2s', 'err');
          await sleep(2000);
          continue;
        }
        if (err && err.status === 429) {
          const waitMs = retryAfterMs(err), strike = coolDown(waitMs + 500);
          traffic.queue.unshift(req); cancelOwned(timer);
          log('rate limited: waiting ' + (waitMs / 1000).toFixed(1) + 's (strike ' + strike + ')', 'err');
          render(); // the countdown has to be visible while the request waits
          await waitCooldown();
        } else {
          req.reject(err); cancelOwned(timer);
        }
      }
      // A stopped run does not start another gap timer.
      if (!state.running) break;
      // Jittered gaps: a fixed 300 ms between calls is a signature of its own.
      await sleep(250 + Math.random() * 250);
    }
    traffic.busy = false;
  }  // ---- panel ------------------------------------------------------------
  const CSS = [
    "#dqc-panel{position:fixed;right:20px;top:64px;width:344px;z-index:2147483000;color:#e6e8ee;font:13px/1.5 \"Inter\",system-ui,sans-serif;border-radius:12px;border:1px solid #2e333d;background:#17191f;overflow:hidden;display:flex;flex-direction:column;max-height:calc(100vh - 84px)}#dqc-panel header{display:flex;align-items:center;gap:10px;padding:12px 14px;background:#1e222a;border-bottom:1px solid #2e333d;cursor:grab;user-select:none;min-width:0;flex-wrap:wrap}#dqc-panel header>div:nth-child(2){min-width:0;flex:1 1 auto}#dqc-panel header:active{cursor:grabbing}#dqc-logo{width:28px;height:28px;border-radius:8px;background:#262b35;border:1px solid #343a46;color:#94a7ff;display:grid;place-items:center;flex:0 0 28px}#dqc-title{font-weight:650;font-size:14px;letter-spacing:0;line-height:1.2;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#dqc-ver{font-size:11px;color:#8e96a6;letter-spacing:0;margin-top:2px}#dqc-actions{flex:1 1 100%;margin-left:0;display:flex;justify-content:flex-end;gap:6px}.dqc-btn{border:1px solid #343a46;border-radius:7px;padding:7px 10px;font:600 11px/1 system-ui,sans-serif;letter-spacing:0;cursor:pointer;background:#22262e;color:#d9dde6;transition:background .12s,border-color .12s}",
    ".dqc-btn:hover{background:#2a2f39;border-color:#414858}.dqc-btn:active{background:#1c2027}.dqc-btn:disabled{opacity:.45;cursor:default}#dqc-start{background:#5b74ff;border-color:#5b74ff;color:#fff}#dqc-start:hover{background:#6c83ff;border-color:#6c83ff}#dqc-stop{background:#22262e;color:#d9dde6}#dqc-hide,#dqc-copy,#dqc-diag{background:transparent;border-color:transparent;color:#a7aebe;padding:7px 8px}#dqc-hide:hover,#dqc-copy:hover,#dqc-diag:hover{background:#262b35;border-color:#343a46;color:#e6e8ee}#dqc-chart{padding:12px 14px 10px;background:#191c23;border-bottom:1px solid #2e333d}",
    ".dqc-chart-head{display:flex;justify-content:space-between;align-items:baseline;font-size:11px;color:#8e96a6;margin-bottom:7px}.dqc-chart-head b{color:#d9dde6;font-weight:600}.dqc-chart-bar{display:flex;height:8px;background:#262b35;border-radius:4px;overflow:hidden}.dqc-chart-bar span{display:block;height:100%;width:0}.dqc-chart-bar [data-seg=\"done\"]{background:#3fbf83}.dqc-chart-bar [data-seg=\"ready\"]{background:#e0a54a}.dqc-chart-bar [data-seg=\"running\"]{background:#6b82ff}.dqc-chart-bar [data-seg=\"waiting\"]{background:#4a515f}.dqc-chart-key{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:7px;font-size:11px;color:#8e96a6}",
    ".dqc-chart-key span:before{content:\"\";display:inline-block;width:7px;height:7px;border-radius:2px;margin-right:5px;vertical-align:1px}.dqc-chart-key [data-key=\"done\"]:before{background:#3fbf83}.dqc-chart-key [data-key=\"ready\"]:before{background:#e0a54a}.dqc-chart-key [data-key=\"running\"]:before{background:#6b82ff}.dqc-chart-key [data-key=\"waiting\"]:before{background:#4a515f}#dqc-body{padding:10px 10px 4px;min-height:0;overflow:auto;flex:1 1 auto}.dqc-pick{accent-color:#5b74ff;margin:2px 0 0;cursor:pointer}.dqc-pick:disabled{cursor:not-allowed;opacity:.35}.dqc-card{display:flex;gap:10px;align-items:center;padding:10px;border-radius:8px;background:#1d2027;border:1px solid #2b303a;margin-bottom:8px}",
    ".dqc-card.done{background:#1b2420;border-color:#2c4237}.dqc-card.live{background:#1c2130;border-color:#34406a}.dqc-icon{width:30px;height:30px;flex:0 0 30px;border-radius:7px;display:grid;place-items:center;background:#252a34;color:#98a0b0}.dqc-card.live .dqc-icon{color:#aab6ff;background:#272f45}.dqc-card.done .dqc-icon{color:#66d49c;background:#203029}.dqc-main{flex:1;min-width:0}.dqc-name{font-weight:600;font-size:12px;line-height:1.35;white-space:normal;overflow-wrap:anywhere}.dqc-pill{float:right;margin-left:8px;font-size:9px;font-weight:700;letter-spacing:.3px;padding:3px 6px;border-radius:4px;background:#282d37;color:#a3aab9}.dqc-card.live .dqc-pill{background:#2a3350;color:#c3ccff}",
    ".dqc-card.done .dqc-pill{background:#22352c;color:#7fe4b3}.dqc-track{height:5px;border-radius:3px;background:#2a2f39;margin-top:7px;overflow:hidden}.dqc-fill{height:100%;width:0;background:#5b74ff;transition:width .3s ease}.dqc-card.done .dqc-fill{background:#3fbf83}.dqc-pill[data-id]{cursor:pointer}.dqc-pill[data-id]:hover{background:#343a46}.dqc-btn:focus-visible,.dqc-pill[data-id]:focus-visible,.dqc-claim:focus-visible,#dqc-bubble:focus-visible,#dqc-foot [data-lanes]:focus-visible,.dqc-pick:focus-visible{outline:2px solid #8fa2ff;outline-offset:2px}.dqc-pause{background:#333944!important;color:#c9d0dd!important}#dqc-foot [data-lanes]{cursor:pointer;color:#98a1b0}",
    ".dqc-month{margin-top:9px;padding-top:8px;border-top:1px solid #2b303a}.dqc-month .dqc-chart-head{margin-bottom:5px}.dqc-month-bars{display:flex;align-items:flex-end;gap:8px;height:48px}.dqc-month-col{display:flex;flex:1;min-width:0;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px}.dqc-month-col b{font:600 10px/1 ui-monospace,SFMono-Regular,Consolas,monospace;color:#d9dde6}.dqc-month-col i{display:block;width:100%;max-width:42px;background:#5b74ff;border-radius:2px}.dqc-month-col span{font:10px/1 ui-monospace,SFMono-Regular,Consolas,monospace;color:#8e96a6}",
    "#dqc-foot [data-lanes]:hover{color:#c3ccff}.dqc-week{display:flex;align-items:center;gap:8px;margin-top:7px;font-size:11px;color:#8e96a6}.dqc-week-bars{display:flex;align-items:flex-end;gap:3px;height:16px}.dqc-week-bars i{display:block;width:7px;background:#5b74ff;border-radius:2px}.dqc-claim{cursor:pointer;background:#3a3020!important;color:#f0c27a!important}.dqc-claim:hover{background:#4a3c27!important}.dqc-queue{padding:9px 14px;border-bottom:1px solid #2e333d;background:#171a20;font-size:11px;color:#8e96a6}.dqc-queue-head{display:flex;justify-content:space-between;margin-bottom:6px}.dqc-queue-head b{color:#d9dde6;font-weight:600}.dqc-queue-row{display:flex;gap:8px;overflow:hidden}.dqc-queue-item{min-width:0;flex:1;padding:6px 7px;border:1px solid #2b303a;border-radius:6px;background:#1d2027}.dqc-queue-item strong{display:block;color:#d9dde6;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dqc-queue-item em{display:block;color:#98a0b0;font-style:normal;margin-top:2px}.dqc-queue-item[data-state=RUNNING] em{color:#aab6ff}.dqc-queue-item[data-state=CLAIM] em{color:#f0c27a}.dqc-queue-item[data-state=DONE] em{color:#7fe4b3}.dqc-meta{font-size:11px;color:#8e96a6;margin-top:5px;letter-spacing:0}#dqc-log{margin:8px 10px 0;padding:9px 10px;max-height:124px;flex:0 0 auto;overflow:auto;border-radius:7px;background:#111319;border:1px solid #262b35;font:11px/1.6 ui-monospace,SFMono-Regular,Consolas,monospace;color:#98a0b0;white-space:pre-wrap}#dqc-log .ok{color:#7fe4b3}#dqc-log .err{color:#ff9aa4}#dqc-log .time{color:#737c8d}#dqc-bubble{position:fixed;right:20px;bottom:20px;z-index:2147483000;width:44px;height:44px;border:1px solid #343a46;border-radius:8px;background:#1e222a;color:#d9dde6;font:700 12px/1 system-ui,sans-serif;cursor:pointer;letter-spacing:.3px}",
    "#dqc-bubble:hover{background:#2a2f39}#dqc-foot{padding:10px 14px 12px;font-size:10px;color:#8e96a6;letter-spacing:0;display:flex;flex-wrap:wrap;gap:4px 10px;justify-content:space-between}#dqc-foot b{color:#a7aebe;font-weight:600}.dqc-made{color:#737c8d;letter-spacing:.02em}@media (max-width:359px){.dqc-pill{float:none;display:block;width:max-content;margin:0 0 4px}.dqc-name{font-size:11.5px}}"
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
  // A per-account journal keeps done/skipped/failed and the latest 200; copying it is what makes the panel useful when something fails.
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
      '<button class="dqc-btn" id="dqc-start">Start</button>',
      '<button class="dqc-btn" id="dqc-stop" disabled>Stop</button>',
      '<button class="dqc-btn" id="dqc-copy" title="Copy the quest journal to the clipboard">Copy</button>',
      '<button class="dqc-btn" id="dqc-diag" title="Show what the client sees in the log" aria-label="Show client details in the log">Info</button>',
      '<button class="dqc-btn" id="dqc-hide" title="Hide the panel" aria-label="Hide the panel">Hide</button>',
      '</div></header>',
      '<div id="dqc-chart" data-chart aria-label="Quest status summary"><div class="dqc-chart-head"><span>Quest status</span><b data-chart-total>0 / 0</b></div><div class="dqc-meta" data-daily title="Discord limits accounts aged 13 to 17 to three quests per day">Daily 0 completed · teen cap 3</div><div class="dqc-chart-bar" data-chart-bar role="img" aria-label="No quests"><span data-seg="done"></span><span data-seg="ready"></span><span data-seg="running"></span><span data-seg="waiting"></span></div><div class="dqc-chart-key"><span data-key="done">Claimed 0</span><span data-key="ready">Ready 0</span><span data-key="running">Running 0</span><span data-key="waiting">Waiting 0</span></div><div class="dqc-week"><span class="dqc-week-bars" data-week-bars role="img" aria-label="Last 7 days: no completed quests"></span><span data-week>Last 7 days: 0 completed · best 0 in a day · streak 0 days · avg 0/day</span></div><div class="dqc-month"><div class="dqc-chart-head"><span>Quests per week</span><b data-month-total>0 in 4 weeks</b></div><div class="dqc-month-bars" data-month-bars role="img" aria-label="Last 4 weeks: no completed quests"></div></div></div>',
      '<div id="dqc-queue" data-queue aria-label="Quest queue"><div class="dqc-queue-head"><span>Quest queue</span><b data-queue-count>0 active</b></div><div class="dqc-queue-row" data-queue-row></div><div class="dqc-meta" data-retry-note></div></div>',
      '<div id="dqc-body"><div data-list aria-label="Quests"></div></div>',
      '<div id="dqc-log" data-log role="log" aria-live="polite" aria-label="Activity log" tabindex="0"></div>',
      '<div id="dqc-foot"><span data-count>—</span><span data-lanes role="button" tabindex="0" aria-label="Change the game lane limit" title="Click to change the game lane limit"></span><span class="dqc-made">made by ezur</span><span><b>Ctrl+Shift+I</b> to reopen</span></div>'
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
    state.ui = null; state.sig = '';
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
      if (!moving) return;
      panel.style.left = (event.clientX - ox) + 'px';
      panel.style.top = (event.clientY - oy) + 'px';
      panel.style.right = 'auto';
    });
    handle.addEventListener('pointerup', () => {
      moving = false;
      try { localStorage.setItem('dqc-pos', JSON.stringify({ left: panel.offsetLeft, top: panel.offsetTop })); } catch (err) { /* private mode */ }
    });
  }  // ---- work: 5 s of video per 900 ms: the only honest ETA is that ratio, not a guess.
  const SPEED = 1;
  function etaText(value, target) { const left = Math.max(0, target - value); if (!left) return ''; const seconds = Math.ceil(left / SPEED); if (seconds < 60) return '· ~' + seconds + 's left'; return '· ~' + Math.ceil(seconds / 60) + ' min left'; }
  function totalLeftSeconds() { return state.quests.reduce((sum, quest) => { const task = taskOf(quest), target = Number(task && task.target); return sum + (task && Number.isFinite(target) && state.selected.has(quest.id) && !(quest.userStatus && quest.userStatus.completedAt) && !paused.has(quest.id) && isSupported(task, quest) ? Math.max(0, target - questValue(quest, task.key)) : 0); }, 0); }
  function totalEtaText() { const left = totalLeftSeconds(); return left ? etaText(0, left).replace(' left', ' total') : ''; } function finishClockText(now = Date.now()) { const left = totalLeftSeconds(); if (!left) return ''; const done = new Date(now + Math.ceil(left / SPEED) * 1000); return ' · done by ' + String(done.getHours()).padStart(2, '0') + ':' + String(done.getMinutes()).padStart(2, '0'); }
  function dailyQuestCount(quests, now = Date.now()) { const start = new Date(now); start.setHours(0, 0, 0, 0); const end = new Date(start); end.setDate(end.getDate() + 1); const ids = new Set(); for (const quest of quests || []) { const at = Date.parse(quest && quest.userStatus && quest.userStatus.completedAt); if (Number.isFinite(at) && at >= start.getTime() && at < end.getTime()) ids.add(quest.id); } return ids.size; } function dailyCapText(quests, now = Date.now()) { const done = dailyQuestCount(quests, now); return 'Daily ' + done + ' completed · teen cap 3' + (done >= 3 ? ' · cap reached' : ''); } function weeklyQuestCounts(quests, now = Date.now()) { const today = new Date(now); today.setHours(0, 0, 0, 0); const counts = [0, 0, 0, 0, 0, 0, 0]; const ids = new Set(); for (const quest of quests || []) { const at = Date.parse(quest && quest.userStatus && quest.userStatus.completedAt); if (!Number.isFinite(at) || at >= today.getTime() + 864e5) continue; const day = new Date(at); day.setHours(0, 0, 0, 0); const back = Math.round((today.getTime() - day.getTime()) / 864e5); if (back < 0 || back > 6) continue; const key = String(quest.id || '') + ':' + back; if (ids.has(key)) continue; ids.add(key); counts[6 - back] += 1; } return counts; }   function weeklyStreak(counts) { let index = 6; if (!counts[index]) index -= 1; let streak = 0; while (index >= 0 && counts[index] > 0) { streak += 1; index -= 1; } return streak; }   function weeklyQuestText(quests, now = Date.now()) { const counts = weeklyQuestCounts(quests, now); const total = counts.reduce((sum, value) => sum + value, 0); const best = Math.max.apply(null, counts); const streak = weeklyStreak(counts); const active = counts.filter((value) => value > 0).length; const average = active ? Math.round(total / active) : 0; return 'Last 7 days: ' + total + ' completed · best ' + best + ' in a day · streak ' + streak + (streak === 1 ? ' day' : ' days') + ' · avg ' + average + '/day'; }
  function monthlyQuestCounts(quests, journal, now = Date.now()) { const today = new Date(now); today.setHours(0, 0, 0, 0); const first = today.getTime() - 27 * 864e5; const counts = [0, 0, 0, 0]; const seen = new Set(); const add = (id, at) => { if (!Number.isFinite(at) || at < first || at >= today.getTime() + 864e5) return; const day = new Date(at); day.setHours(0, 0, 0, 0); const back = Math.round((today.getTime() - day.getTime()) / 864e5); if (back < 0 || back > 27) return; const key = String(id || '') + ':' + back; if (seen.has(key)) return; seen.add(key); counts[3 - Math.floor(back / 7)] += 1; }; for (const quest of quests || []) add(quest.id, Date.parse(quest && quest.userStatus && quest.userStatus.completedAt)); for (const row of journal || []) add(row.id, row.at); return counts; }
  // Streams need a real Go Live plus someone else in the channel, and achievements are validated by the game or the activity backend. Offering them a checkbox would promise work the client cannot do.
  function isSupported(task, quest) {
    if (!task) return false;
    if (quest && startsAt(quest)) return false;
    // A game without an application id has nothing to be: the stand-in would announce a process Discord cannot match to the quest, and it would sit at 0 % either way.
    if (task.type === 'GAME') return Boolean(task.appId);
    if (task.type === 'VIDEO') return true;
    // An activity only progresses while the client can key a call, so it is offered only when that key can be built right now.
    return task.type === 'ACTIVITY' && Boolean(state.key);
  }
  // Active first by progress, then the ones this script cannot drive, then the finished.
  function orderKey(quest) {
    if (quest.userStatus && quest.userStatus.completedAt) return 3;
    const task = taskOf(quest); if (!task || blocked.has(quest.id) || !isSupported(task, quest)) return 2;
    return 1;
  }
  function pctOf(quest) {
    const task = taskOf(quest); const target = Number(task && task.target);
    if (!Number.isFinite(target) || target <= 0) return 0;
    return Math.min(100, Math.max(0, (questValue(quest, task.key) / target) * 100));
  }
  // Label, tooltip, data-id, ETA and pill class come from the same decision.
  function pillState(quest, task = taskOf(quest)) {
    const done = Boolean(quest.userStatus && quest.userStatus.completedAt), ok = isSupported(task, quest), later = startsAt(quest) > 0;
    const off = paused.has(quest.id), claim = journalState(quest.id) === 'failed', no = blocked.has(quest.id), pick = state.selected.has(quest.id), enrolled = Boolean(quest.userStatus && quest.userStatus.enrolledAt);
    const live = state.running && !done && task && task.type === 'VIDEO' && pick;
    const label = off ? 'PAUSED' : claim ? 'CLAIM' : no ? 'UNAVAILABLE' : later ? 'SOON' : task && task.type === 'ACTIVITY' && !state.key ? 'NEEDS VOICE' : !ok && !done ? 'MANUAL' : done ? 'DONE' : live ? 'RUNNING' : enrolled ? 'QUEUE' : 'NOT JOINED';
    return { label, title: off ? 'Resume this quest' : claim ? 'Claim the reward again' : done ? 'Done' : later ? 'Not started yet' : label === 'NEEDS VOICE' ? 'Join a voice channel first' : !ok ? (task && task.type === 'CONSOLE' ? 'Needs a linked console' : task && task.type === 'ACHIEVEMENT' ? 'Credited by the game' : 'Finish this quest by hand') : !pick ? 'Not selected' : 'Pause this quest', usable: off || claim || (pick && !done && !later && ok && !no), done, supported: ok, later, showEta: (label === 'RUNNING' || (state.running && !done && !no && enrolled)) && pctOf(quest) < 100, kind: off ? ' dqc-pause' : claim ? ' dqc-claim' : '' };
  }
  function cardFor(quest) {
    const task = taskOf(quest);
    const value = task ? questValue(quest, task.key) : 0;
    const target = task ? task.target : 0;
    const pill = pillState(quest, task);
    const rawPct = target ? Math.min(100, (value / target) * 100) : pill.done ? 100 : 0; const pct = target && rawPct < 100 ? Math.min(99, Math.round(rawPct)) : Math.round(rawPct);
    const showEta = pill.showEta;
    const icon = task && task.type === 'VIDEO' ? ICON.video : task && (task.type === 'GAME' || task.type === 'ACTIVITY') ? ICON.game : ICON.clock;
    const orbs = orbsOf(quest);
    const card = document.createElement('div');
    card.className = 'dqc-card' + (pill.done ? ' done' : pill.label === 'RUNNING' ? ' live' : '');
    const questName = task ? task.name : quest.id;
    const pillAction = pill.usable ? ' data-id="' + quest.id + '" role="button" tabindex="0" aria-label="' + esc(pill.title + ': ' + questName) + '"' : '';
    const pillHtml = '<span class="dqc-pill' + pill.kind + '"' + pillAction + ' title="' + pill.title + '">' + pill.label + '</span>';
    card.innerHTML = '<input type="checkbox" class="dqc-pick" data-id="' + quest.id + '" aria-label="' + esc('Select ' + questName) + '"' +
      (pill.supported ? '' : ' disabled') + (state.selected.has(quest.id) ? ' checked' : '') + '>' +
      '<div class="dqc-icon">' + icon + '</div>' +
      '<div class="dqc-main"><div class="dqc-name">' + pillHtml +
      esc(task ? task.name : quest.id) + '</div>' +
      '<div class="dqc-track"><div class="dqc-fill" style="width:' + pct + '%"></div></div>' +
      '<div class="dqc-meta">' + (target ? Math.round(value) + ' / ' + Math.round(target) + ' s' + (pct ? ' · ' + pct + '%' : '') + (showEta ? ' ' + etaText(value, target) : '') : 'waiting for a task config') + (orbs ? ' · ' + orbs + ' Orbs' : '') + '</div></div>';
    return card;
  }
  // A signature of what is already on screen decides whether to touch the list.
  function signature() {
    return state.quests.map((quest) => {
      const task = taskOf(quest);
      return [
        quest.id,
        task && task.type,
        task && task.target,
        task ? questValue(quest, task.key) : 0,
        quest.userStatus && quest.userStatus.completedAt ? 1 : 0,
        blocked.has(quest.id) ? 1 : 0,
        state.selected.has(quest.id) ? 1 : 0,
        journalState(quest.id) === 'failed' ? 1 : 0,
        paused.has(quest.id) ? 1 : 0,
        startsAt(quest) ? 1 : 0,
        state.running ? 1 : 0,
        state.key ? 1 : 0,
        state.retries.get(quest.id) || 0
      ].join('|');
    }).join(',');
  }
  function tally() {
    const count = state.ui && state.ui.querySelector('[data-count]');
    if (!count) return;
    const done = state.quests.filter((q) => q.userStatus && q.userStatus.claimedAt).length;
    const orbs = state.quests.reduce((sum, quest) => sum + orbsOf(quest), 0);
    const wait = Math.round(coolDownLeft() / 1000), mmss = Math.floor(wait / 60) + ':' + String(wait % 60).padStart(2, '0');
    const suspended = suspendedUntil(state.mods && state.mods.questStore);
    count.textContent = done + ' / ' + state.quests.length + ' claimed'
      + (orbs ? ' · ' + orbs + ' Orbs' : '')
      + (wait ? ' · rate limited, ' + mmss + ' left · until ' + coolDownClock(Date.now() + coolDownLeft()) + (coolDownStrike() ? ' · strike ' + coolDownStrike() : '') : '')
      + (suspended ? ' · QUEST ACCESS SUSPENDED' : '')
      + (journalNote() ? ' · ' + journalNote() : '');
    const laneBox = state.ui.querySelector('[data-lanes]');
    if (laneBox) {
      laneBox.textContent = 'Video ' + (state.video ? 1 : 0) + '/1 · Game ' + activeGames.size + '/' + gameLimit() + (paused.size ? ' · ' + paused.size + ' paused' : '');
      laneBox.setAttribute('aria-label', 'Video ' + (state.video ? 1 : 0) + ' of 1, game lane limit ' + activeGames.size + ' of ' + gameLimit() + (paused.size ? ', ' + paused.size + ' paused' : '') + '. Activate to change the game lane limit.');
    }
    const queue = state.ui.querySelector('[data-queue]');
    if (queue) {
      const rows = state.quests.filter((quest) => !(quest.userStatus && quest.userStatus.claimedAt) && (state.selected.has(quest.id) || Boolean(quest.userStatus && quest.userStatus.completedAt))).slice(0, 3);
      const row = queue.querySelector('[data-queue-row]'), count = queue.querySelector('[data-queue-count]');
      row.textContent = '';
      rows.forEach((quest) => {
        const task = taskOf(quest), pill = pillState(quest, task), retries = state.retries.get(quest.id) || 0;
        const left = Math.max(0, Math.ceil(((state.retryUntil.get(quest.id) || 0) - Date.now()) / 1000));
        const item = document.createElement('div'); item.className = 'dqc-queue-item'; item.dataset.state = pill.label; item.innerHTML = '<strong>' + esc(task ? task.name : quest.id) + '</strong><em>' + pill.label
          + (retries ? ' · retry ' + retries + (left ? ' in ' + left + 's' : '') : '') + '</em>';
        row.appendChild(item);
      });
      if (!rows.length) { const empty = document.createElement('div'); empty.className = 'dqc-queue-item'; empty.innerHTML = '<strong>No active quest</strong><em>WAITING</em>'; row.appendChild(empty); }
      count.textContent = rows.length + ' active ' + totalEtaText() + finishClockText();
      queue.setAttribute('aria-label', 'Next ' + rows.length + ' quest' + (rows.length === 1 ? '' : 's') + ': ' + rows.map((quest) => {
        const task = taskOf(quest); return (task ? task.name : quest.id) + ' ' + pillState(quest, task).label;
      }).join(', '));
    }
    const retryNote = queue && queue.querySelector('[data-retry-note]'); if (retryNote) retryNote.textContent = state.retryLog.length ? 'Retry history: ' + state.retryLog.slice(0, 3).map((entry) => entry.name + ' x' + entry.tries + ' at ' + coolDownClock(entry.at)).join(' · ') : '';
    const chart = state.ui.querySelector('[data-chart]');
    if (chart) {
      const total = state.quests.length;
      const claimed = state.quests.filter((q) => q.userStatus && q.userStatus.claimedAt).length;
      const ready = state.quests.filter((q) => {
        if (q.userStatus && q.userStatus.claimedAt) return false;
        return Boolean(q.userStatus && q.userStatus.completedAt) || journalState(q.id) === 'failed';
      }).length;
      const running = state.quests.filter((q) => pillState(q).label === 'RUNNING').length;
      const waiting = Math.max(0, total - claimed - ready - running);
      const counts = { done: claimed, ready, running, waiting };
      const names = { done: 'Claimed', ready: 'Ready', running: 'Running', waiting: 'Waiting' };
      for (const key of Object.keys(counts)) {
        const seg = chart.querySelector('[data-seg="' + key + '"]');
        const label = chart.querySelector('[data-key="' + key + '"]');
        const pct = total ? Math.round(counts[key] / total * 100) : 0;
        if (seg) {
          seg.setAttribute('style', 'width:' + pct + '%;display:' + (counts[key] ? 'block' : 'none'));
          seg.setAttribute('aria-label', names[key] + ' ' + counts[key]);
        }
        if (label) label.textContent = names[key] + ' ' + counts[key];
      }
      const totalBox = chart.querySelector('[data-chart-total]');
      if (totalBox) totalBox.textContent = claimed + ' / ' + total + ' claimed'; const dailyBox = chart.querySelector('[data-daily]'); if (dailyBox) { const daily = dailyQuestCount(state.quests); dailyBox.textContent = dailyCapText(state.quests); dailyBox.setAttribute('aria-label', daily + ' quest' + (daily === 1 ? '' : 's') + ' completed today. Discord limits accounts aged 13 to 17 to three quests per day.'); } const weekBox = chart.querySelector('[data-week]'); const weekBars = chart.querySelector('[data-week-bars]'); if (weekBox) { const counts = weeklyQuestCounts(state.quests); const label = weeklyQuestText(state.quests); weekBox.textContent = label;         weekBox.setAttribute('aria-label', label + '. A streak counts consecutive days with at least one completed quest. The seven bars are the last seven local days, oldest first.'); if (weekBars) { if (weekBars.children.length !== 7) { weekBars.textContent = ''; for (let i = 0; i < 7; i += 1) weekBars.appendChild(document.createElement('i')); } const peak = Math.max(1, Math.max.apply(null, counts)); for (let i = 0; i < 7; i += 1) { const bar = weekBars.children[i]; bar.setAttribute('style', 'height:' + (4 + Math.round(counts[i] / peak * 12)) + 'px'); bar.setAttribute('title', (i === 6 ? 'Today' : (6 - i) + ' days ago') + ': ' + counts[i] + ' completed'); bar.setAttribute('aria-label', (i === 6 ? 'Today' : (6 - i) + ' days ago') + ': ' + counts[i] + ' completed'); } } }
      const monthBox = chart.querySelector('[data-month-total]'), monthBars = chart.querySelector('[data-month-bars]'); if (monthBox) { const history = []; state.journal.forEach((entry, id) => { if (entry.state === 'done') history.push({ id, at: entry.at }); }); const monthCounts = monthlyQuestCounts(state.quests, history); const monthTotal = monthCounts.reduce((sum, value) => sum + value, 0); const monthLabels = ['4w', '3w', '2w', '7d']; monthBox.textContent = monthTotal + ' in 4 weeks'; if (monthBars) { if (monthBars.children.length !== 4) { monthBars.textContent = ''; for (let i = 0; i < 4; i += 1) { const col = document.createElement('div'); col.className = 'dqc-month-col'; col.appendChild(document.createElement('b')); col.appendChild(document.createElement('i')); col.appendChild(document.createElement('span')); monthBars.appendChild(col); } } const monthPeak = Math.max(1, Math.max.apply(null, monthCounts)); for (let i = 0; i < 4; i += 1) { const col = monthBars.children[i]; col.children[0].textContent = String(monthCounts[i]); col.children[1].setAttribute('style', 'height:' + (monthCounts[i] ? 6 + Math.round(monthCounts[i] / monthPeak * 20) : 0) + 'px'); col.children[2].textContent = monthLabels[i]; col.setAttribute('title', monthLabels[i] + ': ' + monthCounts[i] + ' completed'); col.setAttribute('aria-label', monthLabels[i] + ': ' + monthCounts[i] + ' completed'); } monthBars.setAttribute('aria-label', 'Completed quests per week, oldest first: ' + monthCounts.join(', ')); } }
      const bar = chart.querySelector('[data-chart-bar]');
      if (bar) bar.setAttribute('aria-label', 'Claimed ' + claimed + ', ready ' + ready + ', running ' + running + ', waiting ' + waiting + ' of ' + total + ' quests');
      chart.setAttribute('aria-label', 'Quest status: ' + claimed + ' claimed, ' + ready + ' ready, ' + running + ' running, ' + waiting + ' waiting');
    }
  }
  function render() {
    const list = state.ui && state.ui.querySelector('[data-list]');
    if (!list) return;
    state.quests = state.quests.slice().sort((a, b) => (orderKey(a) - orderKey(b)) || (pctOf(b) - pctOf(a)));
    const sig = signature();
    if (sig !== state.sig) {
      state.sig = sig;
      const keep = list.scrollTop || 0;
      list.textContent = '';
      if (!state.quests.length) {
        const empty = document.createElement('div');
        empty.className = 'dqc-meta';
        empty.style.padding = '14px 6px';
        empty.textContent = 'No quests on this account right now.';
        list.appendChild(empty);
      } else {
        for (const quest of state.quests) list.appendChild(cardFor(quest));
      }
      list.scrollTop = keep;
    }
    tally();
  }
  // Discord seals an attribution blob per quest and echoes it back on every enroll and claim. Our old body sent `{ location: 1 }` and nothing else, which is why every enroll answered 404 on a quest the client would have accepted.
  function sealedFor(quest) {
    return (quest && quest.trafficMetadataSealed) || null;
  }
  function enrollBody(quest) {
    return { platform: 0, location: 11, is_targeted: false, metadata_sealed: null, traffic_metadata_sealed: sealedFor(quest) };
  }
  async function enroll(quest) {
    if (quest.userStatus && quest.userStatus.enrolledAt) return true;
    if (enrollClosed) return false;
    if (!isSupported(taskOf(quest), quest)) return true;
    try {
      await enqueue('/quests/' + quest.id + '/enroll', enrollBody(quest));
      log('joined ' + (taskOf(quest) ? taskOf(quest).name : quest.id), 'ok');
      return true;
    } catch (err) {
      // 404 here means the account cannot join it at all: expired, region-locked, or already claimed elsewhere. Retrying would only burn the queue.
      if (err && err.status === 404) {
        blocked.add(quest.id);
        journalMark(quest.id, 'skipped');
        log('cannot join: ' + (taskOf(quest) ? taskOf(quest).name : quest.id), 'err');
        return true;
      }
      log('enroll failed: ' + errorText(err), 'err');
      return false;
    }
  }
  // A quest is marked seen before the request settles, so a timeout or an exhausted 5xx must undo that mark; otherwise every later pulse skips it and the quest stays NOT JOINED until a reload.
  function joinOrRetry(quest, task) {
    log('not joined: ' + task.name + ' · asking to join', 'err');
    enroll(quest).then((joinedNow) => {
      if (joinedNow) { state.retryUntil.delete(quest.id); state.retries.delete(quest.id); state.sig = ''; render(); return; }
      if (!state.running) return;
      const tries = (state.retries.get(quest.id) || 0) + 1;
      if (tries > 2) { state.seen.delete(quest.id); state.selected.delete(quest.id); state.retryUntil.delete(quest.id); state.sig = ''; render(); log('join gave up after 2 retries: ' + task.name, 'err'); return; }
      state.seen.delete(quest.id); state.retries.set(quest.id, tries); state.retryUntil.set(quest.id, Date.now() + 15000); state.retryLog.unshift({ name: task.name, tries: tries, at: Date.now() }); state.retryLog = state.retryLog.slice(0, 5);
      state.sig = ''; render();
      log('join will be retried in 15s: ' + task.name, 'err');
      ownedTimeout(() => { state.retryUntil.delete(quest.id); if (!state.running || paused.has(quest.id) || !state.selected.has(quest.id)) { state.sig = ''; render(); return; } joinOrRetry(quest, task); }, 15000);
    }).catch(() => { state.seen.delete(quest.id); state.selected.delete(quest.id); state.retryUntil.delete(quest.id); });
  }
  async function videoTick(quest, task) {
    if (coolDownLeft() || blocked.has(quest.id)) return; // a window left is a parked lane
    const current = Math.max(questValue(quest, task.key), sent.get(quest.id) || 0);
    if (current >= task.target) {
      log('done ' + task.name, 'ok');
      stopVideo(quest.id);
      return;
    }
    const step = (VIDEO_MIN_MS + Math.random() * (VIDEO_MAX_MS - VIDEO_MIN_MS)) / 1000;
    const clock = videoClock.get(quest.id) || { base: current, at: Date.now() };
    videoClock.set(quest.id, clock);
    const ceiling = clock.base + (Date.now() - clock.at) / 1000 + VIDEO_SLACK_S;
    const next = Math.min(task.target, ceiling, Number((current + step).toFixed(6)));
    // A store that already sits at the ceiling means the player is ahead of us; posting a lower timestamp than the one stored is rejected, so the tick waits instead.
    if (next <= current) return;
    try {
      await enqueue('/quests/' + quest.id + '/video-progress', { timestamp: next });
      sent.set(quest.id, next);
      // Four posts in a row with the store unchanged means Discord is not taking the progress, whatever the request returns.
      const observed = questValue(quest, task.key);
      const last = stalls.get(quest.id);
      const idle = last && observed <= last.value ? last.count + 1 : 0;
      stalls.set(quest.id, { value: observed, count: idle });
      if (idle === 4) {
        log(task.name + ': Discord is not accepting progress', 'err');
        blocked.add(quest.id);
      }
      log(task.name + ' · ' + Math.round(next) + '/' + Math.round(task.target) + ' s');
    } catch (err) {
      if (err && err.status === 404) {
        blocked.add(quest.id);
        journalMark(quest.id, 'skipped');
        stopVideo(quest.id);
        log(task.name + ': not available on this account', 'err');
      } else {
        log('video error: ' + errorText(err), 'err');
      }
    }
  }
  const claimBusy = new Set();
  // One journal owns the outcome (done, failed, skipped): these two read it, so no second list can disagree with the saved state.
  function journalState(id) { const entry = state.journal.get(id); return entry ? entry.state : ''; }
  function journalSettled(id) { const stateName = journalState(id); return stateName === 'done' || stateName === 'failed'; }
  function hydrateSaved() {
    const saved = accountKey('dqc-opted-out');
    if (saved) state.optedOut = new Set([...state.optedOut, ...loadIds(saved)]);
    journalLoad();
    blocked.clear();
    state.journal.forEach((entry, id) => {
      if (entry.state === 'skipped' && journalFresh(entry)) blocked.add(id);
    });
  }
  function rememberClaimed(id) { journalMark(id, 'done'); }
  function rememberClaimFailed(id) { journalMark(id, 'failed'); }
  // Print what the client holds for these quests.
  function diagnose() {
    const mods = state.mods || modules();
    if (!mods.questStore) { log('diagnose: no quest store', 'err'); return; }
    const store = mods.questStore;
    log('diagnose: ' + Object.keys(store).filter((k) => k.indexOf('quest') >= 0).join(', '));
    log('diagnose: blocked until ' + (store.questEnrollmentBlockedUntil || 'never'));
    const suspended = suspendedUntil(store);
    log('diagnose: access ' + (suspended ? (suspended.getTime() === 0 ? 'SUSPENDED' : 'suspended until ' + suspended.toLocaleString()) : 'clear'));
    const list = allQuests(mods);
    const counts = { video: 0, game: 0, other: 0, joined: 0, done: 0 };
    for (const quest of list) {
      const task = taskOf(quest);
      if (!task) continue;
      if (task.type === 'VIDEO') counts.video += 1; else if (task.type === 'GAME') counts.game += 1; else counts.other += 1;
      if (quest.userStatus && quest.userStatus.enrolledAt) counts.joined += 1;
      if (quest.userStatus && quest.userStatus.completedAt) counts.done += 1;
    }
    log('diagnose: ' + list.length + ' quests · ' + counts.video + ' video · ' + counts.game + ' game · ' + counts.other + ' other · ' + counts.joined + ' joined · ' + counts.done + ' done');
    const soon = list.filter((q) => startsAt(q)).length;
    if (soon) log('diagnose: ' + soon + ' quest(s) have not started yet');
    const sample = list.find((q) => { const t = taskOf(q); return t && t.type === 'VIDEO'; });
    if (sample) {
      const task = taskOf(sample);
      log('diagnose: ' + task.name + ' · keys ' + taskKeysOf(configOf(sample).tasks).join('|') + ' · app ' + (task.appId || 'none') + ' · ' + orbsOf(sample) + ' orbs');
    }
  }
  const stalls = new Map();
  async function claim(quest, manual) {
    if (!quest || claimBusy.has(quest.id)) return;
    claimBusy.add(quest.id);
    const name = taskOf(quest) ? taskOf(quest).name : quest.id;
    try {
      await enqueue('/quests/' + quest.id + '/claim-reward', enrollBody(quest));
      rememberClaimed(quest.id);
      log('claimed ' + name, 'ok');
    } catch (err) {
      // One retry: a claim that lost a race with the completion heartbeat is worth another try, a 404 is not.
      let done = false;
      if (err && err.status !== 404) {
        try {
          if (await sleep(3000)) {
            await enqueue('/quests/' + quest.id + '/claim-reward', enrollBody(quest));
            done = true;
          }
        } catch (again) { /* the second refusal is the answer */ }
      }
      if (done) {
        rememberClaimed(quest.id);
        log('claimed ' + name + ' (second try)', 'ok');
      } else {
        rememberClaimFailed(quest.id);
        log('claim failed' + (manual ? ' again' : '') + ' for ' + name + ': ' + errorText(err) + ' · press CLAIM on the card', 'err');
      }
    } finally {
      claimBusy.delete(quest.id);
      state.sig = '';
      render();
    }
  }
  function stopVideo(id) {
    const timer = state.timers.get(id);
    if (timer) clearInterval(timer);
    state.timers.delete(id);
  }
  // One cadence for the whole account, not one per quest: five parallel loops are five times the request rate against the same bucket, which is exactly what earns a 34-minute 429.
  const sent = new Map();
  // Per quest: the stored value and the moment this run started driving it. The ceiling for every timestamp is that base plus the wall clock.
  const videoClock = new Map();
  function nextVideoQuest() {
    const waiting = state.quests.filter((quest) => {
      if (quest.userStatus && quest.userStatus.completedAt) return false;
      if (blocked.has(quest.id)) return false;
      // Unchecking a card mid-run used to leave its video loop alive until the next paste.
      if (!state.selected.has(quest.id)) return false;
      if (paused.has(quest.id)) return false;
      if (!quest.userStatus || !quest.userStatus.enrolledAt) return false;
      const task = taskOf(quest);
      return task && task.type === 'VIDEO' && questValue(quest, task.key) < task.target;
    });
    if (!waiting.length) return null;
    return waiting[state.cursor++ % waiting.length];
  }
  function startVideos() {
    if (state.video) return;
    const loop = async () => {
      if (!state.running) return;
      if (!coolDownLeft()) {
        state.quests = allQuests(state.mods);
        const quest = nextVideoQuest();
        render(); if (quest) await videoTick(quest, taskOf(quest));
      } else { render(); }
      if (state.running) state.video = ownedTimeout(loop, VIDEO_MIN_MS + Math.random() * (VIDEO_MAX_MS - VIDEO_MIN_MS));
    };
    state.video = ownedTimeout(loop, 500);
  }
  // The client believes a game is running when the store says so and the running games event fired; both are needed, the event alone gets ignored by some quests. One stand-in per app, kept alive: Discord's own heartbeat reports progress every 60 s once the process is in RunningGameStore, so churning the pid only breaks it.
  const standIns = new Map();
  // Canary derives quest eligibility from the visible and candidate views, not only from getRunningGames: a game missing from those never gets a heartbeat scheduled, which is why patching two methods parked every play quest at 0 %.
  const PATCHED = ['getRunningGames', 'getGameForPID', 'getVisibleGame', 'getVisibleRunningGames', 'getRunningDiscordApplicationIds', 'getCandidateGames'];
  function fakeGame(appId) {
    const id = appId || '000000000000000000';
    if (standIns.has(id)) return standIns.get(id);
    const now = Date.now();
    const safe = String(id).replace(/[^0-9]/g, '') || '0';
    const exe = 'quest-' + safe + '.exe';
    const game = {
      pid: 1000 + Math.floor(Math.random() * 8000),
      id,
      name: 'Quest Activity',
      start: now,
      createdAt: now,
      pidPath: [],
      processName: exe,
      exeName: exe,
      exePath: 'c:/program files/quest activity/' + exe,
      cmdLine: '"C:\\\\Program Files\\\\Quest Activity\\\\' + exe + '"',
      executables: [{ os: 'win32', name: exe, is_launcher: false }],
      windowHandle: 0,
      fullscreenType: 0,
      overlay: false,
      sandboxed: false,
      hidden: false,
      isLauncher: false,
      distributor: '',
      sku: '',
      shortcutName: '',
      version: ''
    };
    // Discord's RUNNING_GAMES_CHANGE handler lowercases fields of its own game objects. A field we never set came back undefined and threw "reading 'toLowerCase'" inside the client, four times a second, on every completed game quest. Own properties are real; any other string field answers '' so the handler reads a name, not a crash.
    const stand = new Proxy(game, {
      get(target, prop, receiver) {
        if (prop in target) return Reflect.get(target, prop, receiver);
        if (typeof prop !== 'string' || prop === 'then' || prop === 'toJSON') return undefined;
        return '';
      }
    });
    standIns.set(id, stand);
    return stand;
  }
  function dispatchGames(mods, added, removed) {
    const dispatcher = mods && mods.dispatcher;
    const store = mods && mods.runStore;
    if (!dispatcher || typeof dispatcher.dispatch !== 'function' || !store) return;
    try {
      // `games` is not optional: the client's own handler reads it and threw "reading 'some'" when the field was missing.
      dispatcher.dispatch({ type: 'RUNNING_GAMES_CHANGE', added, removed, games: store.getRunningGames() });
    } catch (err) {
      log('the client refused the game event: ' + errorText(err), 'err');
    }
  }
  function unpatchRunStore(mods) {
    const store = mods && mods.runStore;
    if (!store || !store.__dqcPatched) return;
    if (store.__dqcReal) {
      for (const name of PATCHED) if (typeof store.__dqcReal[name] === 'function') store[name] = store.__dqcReal[name];
    }
    delete store.__dqcPatched;
    delete store.__dqcReal;
    standIns.clear();
  }
  function patchRunStore(mods) {
    const store = mods.runStore;
    if (!store || store.__dqcPatched || typeof store.getRunningGames !== 'function') return;
    const real = {};
    for (const name of PATCHED) if (typeof store[name] === 'function') real[name] = store[name];
    const all = () => Array.from(standIns.values());
    store.getRunningGames = function () { return real.getRunningGames.call(store).concat(all()); };
    if (real.getGameForPID) store.getGameForPID = function (pid) { return all().find((g) => g.pid === pid) || real.getGameForPID.call(store, pid); };
    if (real.getVisibleGame) store.getVisibleGame = function () { return all()[0] || real.getVisibleGame.call(store); };
    if (real.getVisibleRunningGames) store.getVisibleRunningGames = function () { return real.getVisibleRunningGames.call(store).concat(all()); };
    if (real.getCandidateGames) store.getCandidateGames = function () { return real.getCandidateGames.call(store).concat(all()); };
    if (real.getRunningDiscordApplicationIds) store.getRunningDiscordApplicationIds = function () {
      const ids = real.getRunningDiscordApplicationIds.call(store);
      const ours = all().map((game) => String(game.id));
      return ids instanceof Set ? new Set(Array.from(ids).concat(ours)) : (ids || []).concat(ours);
    };
    store.__dqcReal = real;
    store.__dqcPatched = true;
  }
  // PLAY_ACTIVITY is credited by heartbeat, not by a store: the request needs the call stream key the client itself builds (`call:` for a DM, `guild:` for a channel).
  function streamKey(mods) {
    try {
      const user = mods.userStore && mods.userStore.getCurrentUser && mods.userStore.getCurrentUser();
      const ownerId = user && user.id;
      if (!ownerId) return null;
      const dm = mods.chanStore && mods.chanStore.getSortedPrivateChannels && mods.chanStore.getSortedPrivateChannels()[0];
      if (dm && dm.id) return 'call:' + dm.id + ':' + ownerId;
      const guilds = (mods.guildChanStore && mods.guildChanStore.getAllGuilds && mods.guildChanStore.getAllGuilds()) || {};
      for (const id of Object.keys(guilds)) {
        const vocal = guilds[id] && guilds[id].VOCAL && guilds[id].VOCAL[0];
        const chan = vocal && vocal.channel;
        if (chan && chan.id) return 'guild:' + (chan.guild_id || id) + ':' + chan.id + ':' + ownerId;
      }
    } catch (err) { /* a build without the voice stores */ }
    return null;
  }
  const beating = new Set();
  const activityDriven = (quest, task) => task && state.running && state.selected.has(quest.id) && !paused.has(quest.id) && !blocked.has(quest.id) && questValue(quest, task.key) < task.target;
  function beatIfDriven(mods, quest) {
    const task = taskOf(quest);
    if (task && task.type === 'ACTIVITY' && activityDriven(quest, task)) beat(mods, quest, task).catch(() => {});
  }
  async function beat(mods, quest, task) {
    if (beating.has(quest.id) || !state.running) return;
    const key = streamKey(mods);
    if (!key) { log(task.name + ': needs a voice channel to heartbeat', 'err'); return; }
    beating.add(quest.id);
    let idle = 0;
    let last = questValue(quest, task.key);
    try {
      // Unticking or pausing a card stops its heartbeat too, not only the next tick.
      while (activityDriven(quest, task)) {
        const res = await enqueue('/quests/' + quest.id + '/heartbeat', { stream_key: key, application_id: String(task.appId || ''), terminal: false });
        const progress = (res && res.body && res.body.progress) || {};
        const reported = progress[task.key] || progress.PLAY_ACTIVITY;
        const value = Number(reported && reported.value);
        if (Number.isFinite(value)) {
          quest.userStatus = quest.userStatus || {};
          quest.userStatus.progress = quest.userStatus.progress || {};
          quest.userStatus.progress[task.key] = { value };
        }
        if (Number.isFinite(value) && value > last) { last = value; idle = 0; } else idle++;
        if (idle >= 4) { log(task.name + ': Discord is not accepting activity beats', 'err'); break; }
        if (Number.isFinite(value) && value >= task.target) break;
        if (!(await sleep(15000))) break;
        state.quests = allQuests(mods);
        quest = state.quests.find((q) => q.id === quest.id) || quest;
      }
      if (state.running) await enqueue('/quests/' + quest.id + '/heartbeat', { stream_key: key, application_id: String(task.appId || ''), terminal: true });
    } catch (err) {
      log('activity heartbeat failed: ' + errorText(err), 'err');
    } finally {
      beating.delete(quest.id);
    }
  }
  // ---- lanes -----------------------------------------------------------
  // Two lanes, the way the client itself splits these tasks. Video is a single cadence for the whole account and stays at one: five parallel loops are five times the request rate against the same bucket, which is what earns a 34-minute 429. Game is bounded by how many stand-ins are alive at once, because the client schedules a heartbeat per process.
  const activeGames = new Set();
  const gameApp = new Map();
  const paused = new Set();
  const GAME_LIMIT_KEY = 'dqc-game-limit';

  // One rule for the stored limit: a value outside 1..3 is replaced by the
  // nearest one the lanes can run, and the repaired value goes back to storage
  // so the panel and the lanes cannot read different numbers.
  function clampLimit(value) { return Math.min(3, Math.max(1, Math.round(Number(value)) || 1)); }
  function gameLimit() {
    try {
      const raw = localStorage.getItem(GAME_LIMIT_KEY);
      if (raw === null) return 1;
      const limit = clampLimit(raw);
      if (raw !== String(limit)) localStorage.setItem(GAME_LIMIT_KEY, String(limit));
      return limit;
    } catch (err) { return 1; }
  }
  function setGameLimit(next) {
    try { localStorage.setItem(GAME_LIMIT_KEY, String(clampLimit(next))); } catch (err) { /* private mode */ }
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
  // Pausing one quest is not stopping the run: the other lane keeps its cadence and the game lane backfills the freed slot with the next quest in the queue.
  function togglePause(id) {
    const quest = state.quests.find((q) => q.id === id);
    if (!quest) return;
    if (!paused.has(id) && (!state.selected.has(id) || !isSupported(taskOf(quest), quest) || startsAt(quest) || (quest.userStatus && quest.userStatus.completedAt))) { log('not a quest this script drives', 'warn'); return; }
    const name = taskOf(quest) ? taskOf(quest).name : id;
    if (paused.has(id)) {
      paused.delete(id); log('resumed ' + name, 'ok');
      if (state.mods) beatIfDriven(state.mods, quest);
      const task = taskOf(quest);
      if (state.running && task && !(quest.userStatus && quest.userStatus.enrolledAt)) joinOrRetry(quest, task);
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
    // Two quests can name the same application; the process stays while another quest on this lane still wants it.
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
    coolDownRead(); const left = coolDownLeft(); if (left) log('cooldown from a previous paste: ' + coolDownLabel(left), 'err');
    // A saved window parks the whole start until it expires.
    if (left) {
      state.running = true;
      const parked = modules();
      if (parked && parked.questStore) state.quests = allQuests(parked);
      if (parked && parked.api) traffic.post = parked.api.post.bind(parked.api);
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
    if (!mods.questStore || !mods.api) {
      log('modules not found: reload (Ctrl+R) and paste again', 'err');
      stop();
      return;
    }
    // A suspended account blocks every task lane: no heartbeat runs on it.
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
    if (resumedNote) log(resumedNote, 'ok');
    // While the block is live every enrolment answers the same: ask once.
    const blockedUntil = mods.questStore && mods.questStore.questEnrollmentBlockedUntil;
    enrollClosed = Boolean(blockedUntil && new Date(blockedUntil).getTime() > Date.now());
    if (enrollClosed) log('Discord blocked enrolment until ' + new Date(blockedUntil).toLocaleString() + ' · driving joined quests only', 'err');
    chooseDefaults();
    for (const quest of state.quests) {
      if (quest.userStatus && quest.userStatus.completedAt) {
        if (!quest.userStatus.claimedAt && !journalSettled(quest.id)) claim(quest).catch(() => {});
        continue;
      }
      const task = taskOf(quest);
      if (!task) continue;
      if (!state.selected.has(quest.id)) continue;
      // A fresh skip from the journal is not retried; the card still says why.
      if (blocked.has(quest.id)) continue;
      // No task or no support means no enrolment: it only returns 404 and blocks.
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
      // "Join a voice channel first" is the card's remedy: re-read the key
      // every pulse so joining after Start unlocks activity quests.
      state.key = streamKey(mods);
      // The block may lift: read it again on every heartbeat.
      const blockedUntil = mods.questStore && mods.questStore.questEnrollmentBlockedUntil;
      enrollClosed = Boolean(blockedUntil && new Date(blockedUntil).getTime() > Date.now());
      // Adopt every new quest, not only the ones missing from the previous list.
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
        // Blocked: it stays unseen so the first heartbeat after the block picks it up.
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
      // A quest that finishes live is claimed here: `pending` excludes it.
      for (const quest of state.quests) {
        if (!quest.userStatus || !quest.userStatus.completedAt || quest.userStatus.claimedAt) continue;
        if (journalSettled(quest.id)) continue;
        claim(quest).catch(() => {});
      }
      render();
      if (!pending.length) stop();
    }
    state.pulseFn = pulse;
    state.pulse = ownedRepeat(pulse, 60000);
    log('running: leave the app open', 'ok');
  }
  function stop() {
    state.running = false;
    state.key = null;
    if (state.park) cancelOwned(state.park);
    state.park = null;
    // An in-flight request must unwind even when its reply never arrives.
    if (traffic.abort) { const abort = traffic.abort; traffic.abort = null; abort({ status: 0, message: 'stopped' }); }
    traffic.queue.splice(0).forEach((queued) => queued.reject({ status: 0, message: 'stopped' }));
    // Stand-ins are removed before restoring the store: nobody beats for a dead process.
    if (state.mods && standIns.size) dispatchGames(state.mods, [], Array.from(standIns.values()));
    activeGames.clear();
    gameApp.clear();
    unpatchRunStore(state.mods);
    if (state.video) cancelOwned(state.video);
    state.video = null;
    for (const id of Array.from(state.timers.keys())) stopVideo(id);
    if (state.pulse) cancelOwned(state.pulse);
    state.pulse = null;
    state.pulseFn = null;
    // Waits inside the lanes (heartbeat, retry, queue gap) are timers too.
    clearOwnedTimers();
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
  window.__dqcStop = closePanel;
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
  // The timer test drives the real heartbeat, not a copy of it.
  if (window.__dqcHarness) window.__dqcTest = { mount, cardFor, render, togglePause, state, setQuests(quests) { state.quests = quests; render(); }, beat: (quest) => beat(state.mods, quest, taskOf(quest)), setPost: (post) => { traffic.post = post; } };
  window.addEventListener('beforeunload', stop);
})();