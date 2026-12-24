  const NAME = 'Quest Completer';
  const VERSION = '4.53.0';
  // A real player posts every 7-9.5 s; 5 s every 900 ms was five times too fast.
  const VIDEO_MIN_MS = 7000, VIDEO_MAX_MS = 9500;
  // Progress may never outrun the clock. A store that lags a climbing `sent` is how a timestamp ends up ahead of the player it claims to be, which is what the endpoint answers with "not accepting progress".
  const VIDEO_SLACK_S = 3;
  // The video tick gap is a saved choice: normal matches the real player, slow
  // backs off for a rate-limited account, quick shortens a last-minute quest.
  const PACE_KEY = 'dqc-pace', PACE_MODES = { normal: [VIDEO_MIN_MS, VIDEO_MAX_MS], slow: [11000, 15000], quick: [5000, 7000] };
  function paceMode() { const saved = prefRead(PACE_KEY); return PACE_MODES[saved] ? saved : 'normal'; } function videoDelay() { const range = PACE_MODES[paceMode()]; return range[0] + Math.random() * (range[1] - range[0]); }
  function cyclePace() { prefWrite(PACE_KEY, { normal: 'slow', slow: 'quick', quick: 'normal' }[paceMode()]); state.sig = ''; render(); }
  // Pasted twice? The old panel goes, not a second one: two copies would double every progress request and its timers (two video loops, two queues).
  const previous = document.getElementById('dqc-panel'); if (previous) previous.remove();
  // The old stylesheet and chip go with the old panel: a second paste must not leave two copies of either.
  for (const old of ['dqc-style', 'dqc-bubble']) { const node = document.getElementById(old); if (node) node.remove(); }
  if (typeof window.__dqcStop === 'function') { try { window.__dqcStop(); } catch (err) { /* the old copy is already gone */ } }
  const state = { key: null, account: null, running: false, quests: [], lines: [], pulse: null, ui: null, video: null, cursor: 0, selected: new Set(), seen: new Set(), optedOut: new Set(), journal: new Map(), retries: new Map(), retryUntil: new Map(), retryLog: [], chosen: false, park: null, loadError: false, focusSig: '', focusTimer: null, nameFilter: '', hidden: new Set(), pinned: new Set(), expanded: new Set(), risen: new Set([-1]), lastReady: null, titleBase: null, armAt: 0, audio: null, runAt: 0, lastSession: '', balance: null, balanceFor: null, balanceBusy: false, balanceStale: false, balanceSeenFor: null, historyArm: 0, codes: new Map(), codeMeta: new Map(), lastIds: null };
  // A new run gets a fresh retry budget; a saved position from a wider screen is clamped to this viewport.
  function resetRetryState() { state.retries.clear(); state.retryUntil.clear(); state.retryLog = []; } function isHidden(id) { return Boolean(state.hidden && state.hidden.has(id)); } function isPinned(id) { return Boolean(state.pinned && state.pinned.has(id)); }
  function clampPanelPos(left, top, width, height, panelWidth, panelHeight) { const x = Number(left) || 0, y = Number(top) || 0; if (!(Number(width) > 0) || !(Number(height) > 0)) return { left: x, top: y }; return { left: Math.min(Math.max(0, x), Math.max(0, width - (Number(panelWidth) || 0))), top: Math.min(Math.max(0, y), Math.max(0, height - (Number(panelHeight) || 0))) }; }
  // Saved ids are scoped to the account and capped; a new account inherits none.
  const SAVED_LIMIT = 200; function loadIds(key) { if (!key) return new Set(); try { const raw = JSON.parse(localStorage.getItem(key) || '[]'); return new Set(Array.isArray(raw) ? raw.slice(-SAVED_LIMIT).map(String) : []); } catch (err) { return new Set(); } } function saveIds(key, ids) { if (!key) return; try { localStorage.setItem(key, JSON.stringify(Array.from(ids).slice(-SAVED_LIMIT))); } catch (err) { /* private mode */ } }
  // One journal per account owns done/failed/skipped and keeps the 200 newest.
  const JOURNAL_KEY = 'dqc-journal';
  const JOURNAL_STATES = ['done', 'skipped', 'failed'];
  const JOURNAL_TTL_MS = 12 * 60 * 60 * 1000;
  const journalRecent = (list) => list.sort((a, b) => b[1].at - a[1].at).slice(0, SAVED_LIMIT);
  function journalLoad() { state.journal = new Map(); const key = accountKey(JOURNAL_KEY); if (!key) return; let raw = {}; try { raw = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (err) { raw = {}; }
    journalRecent(Object.keys(raw).map((id) => [id, raw[id]]).filter(([, entry]) => entry && JOURNAL_STATES.indexOf(entry.state) >= 0 && Number(entry.at) > 0 && Number(entry.at) <= 8.64e15)).forEach(([id, entry]) => state.journal.set(id, { state: entry.state, at: Number(entry.at) }));
    // The old done/failed lists are imported once and retired; an old list never overwrites a newer journal result.
    let imported = false; for (const [base, stateName] of [['dqc-claimed', 'done'], ['dqc-claim-failed', 'failed']]) { const legacy = accountKey(base), ids = loadIds(legacy); if (!ids.size) continue; imported = true; ids.forEach((id) => { if (!state.journal.has(id)) state.journal.set(id, { state: stateName, at: Date.now() }); }); saveIds(legacy, new Set()); }
    if (imported) journalSave(); }
  function journalSave() { const key = accountKey(JOURNAL_KEY); if (!key) return; const out = {}; journalRecent(Array.from(state.journal.entries())).forEach(([id, entry]) => { out[id] = { state: entry.state, at: entry.at }; }); try { localStorage.setItem(key, JSON.stringify(out)); } catch (err) { /* private mode */ } }
  function journalMark(id, stateName) {
    if (!id || JOURNAL_STATES.indexOf(stateName) < 0) return; state.journal.set(id, { state: stateName, at: Date.now() });
    if (stateName === 'failed') state.retries.set(id, (state.retries.get(id) || 0) + 1); else if (stateName === 'done') state.retries.delete(id); journalSave();
  }
  function journalFresh(entry) { return Boolean(entry) && entry.at <= Date.now() && Date.now() - entry.at < JOURNAL_TTL_MS; } const HIST_KEY = 'dqc-history', EXPIRING_KEY = 'dqc-expiring'; function histLoad() { try { const raw = JSON.parse(localStorage.getItem(accountKey(HIST_KEY)) || '[]'); return Array.isArray(raw) ? raw.filter((entry) => entry && entry.id && entry.name) : []; } catch (err) { return []; } } function histSave(list) { const key = accountKey(HIST_KEY); if (!key) return; try { localStorage.setItem(key, JSON.stringify(list.slice(-200))); } catch (err) { /* private mode */ } } function histAdd(id, name, orbs, at) { const list = histLoad(); if (!id || list.some((entry) => entry.id === String(id))) return list; list.push({ id: String(id), name: String(name || 'quest').slice(0, 60), orbs: Number(orbs) || 0, at: Number(at) || Date.now() }); histSave(list); return list; } function expiringLoad() { try { const raw = JSON.parse(localStorage.getItem(accountKey(EXPIRING_KEY)) || '[]'); return new Set(Array.isArray(raw) ? raw.map(String) : []); } catch (err) { return new Set(); } } function expiringSave(set) { const key = accountKey(EXPIRING_KEY); if (!key) return; try { localStorage.setItem(key, JSON.stringify(Array.from(set).slice(-200))); } catch (err) { /* private mode */ } }
  function journalNote() {
    const live = new Set(state.quests.map((quest) => quest.id)), counts = { done: 0, skipped: 0, failed: 0 };
    for (const [id, entry] of state.journal) if (live.has(id) && (entry.state !== 'skipped' || journalFresh(entry))) counts[entry.state] += 1;
    const parts = JOURNAL_STATES.filter((name) => counts[name]).map((name) => counts[name] + ' ' + name); return parts.length ? 'saved journal: ' + parts.join(', ') : '';
  }
  // Resolve the account before Start too: the checkbox can be used while the panel is only being configured, and that choice still needs an owner.
  function resolveAccount() {
    try { const mods = state.mods || modules(), user = mods.userStore && mods.userStore.getCurrentUser && mods.userStore.getCurrentUser(); if (user && user.id) return String(user.id); } catch (err) { /* no user store */ }
    return state.account;
  }
  // No stable account id means no key: sharing a bare key is worse than not persisting.
  function accountKey(base) { const account = resolveAccount(); return account ? `${base}:${account}` : null; }
  // Panel preferences belong to the account too, so two accounts on one client
  // keep their own filter, sort, goal and pace. Without an account the bare key
  // is the fallback, and an old bare value is adopted once into the scoped key.
  function prefRead(base) { try { const scoped = accountKey(base); if (!scoped) return localStorage.getItem(base); const saved = localStorage.getItem(scoped); if (saved !== null) return saved; const legacy = localStorage.getItem(base); if (legacy !== null) localStorage.setItem(scoped, legacy); return legacy; } catch (err) { return null; } } function prefWrite(base, value) { try { localStorage.setItem(accountKey(base) || base, String(value)); } catch (err) { /* private mode */ } }
  function syncAccount() {
    const next = resolveAccount(); if (next === state.account) return;
    const had = state.account; resetApiState();
    state.selected.clear(); state.seen.clear(); state.chosen = false; if (had) { state.optedOut.clear(); state.balance = null; state.balanceFor = null; state.balanceStale = true; state.codes.clear(); state.codeMeta.clear(); state.lastIds = null; state.lastReady = null; state.expiringSeen = null; state.lastSession = ''; state.focusSig = ''; state.sig = ''; resetRetryState(); state.key = state.mods ? streamKey(state.mods) : null; } state.account = next; state.balanceSeenFor = next;
    blocked.clear(); hydrateSaved(); coolDownRead(); pausedLoad();
  }
  // The boxes must mean something before Start: checked means "drive this one".
  function chooseDefaults() {
    if (state.chosen) return; state.chosen = true;
    for (const quest of state.quests) { const task = taskOf(quest);
      // A persisted opt-out is the user's choice, not a first-run default.
      if (isSupported(task, quest) && !state.optedOut.has(quest.id) && !isHidden(quest.id)) { state.selected.add(quest.id); state.seen.add(quest.id); } }
    render();
  }
  // 404 is permanent; a 429 pauses every video, and its cooldown and strikes are saved per account.
  const blocked = new Set();
  let pauseUntil = 0, limits = 0, enrollClosed = false, storageOff = false; const COOLDOWN_CAP_MS = 8 * 3600000;
  // A browser can block storage: every read throws. The panel still opens, but it has to say that pauses and cooldowns will not survive a reload.
  function storageProbe() { try { localStorage.setItem('dqc-probe', '1'); localStorage.removeItem('dqc-probe'); storageOff = false; } catch (err) { storageOff = true; } return storageOff; }
  // The deadline, its strikes and the key have one owner: callers only ask here.
  function coolDownLeft() { return Math.max(0, pauseUntil - Date.now()); } function coolDownStrike() { return limits; } function coolDownLabel(ms) { const left = Math.max(0, Number(ms) || 0); return left ? Math.max(1, Math.ceil(left / 60000)) + ' min left' : ''; }
  function coolDownClock(until, now = Date.now()) { const d = new Date(until), n = new Date(now), hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); if (d.toDateString() === n.toDateString()) return hm; const t = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1); return hm + (t.toDateString() === d.toDateString() ? ' tomorrow' : ' on ' + d.toLocaleDateString([], { weekday: 'short' })); }
  function coolDownRead() {
    let raw = null; try { const key = accountKey('dqc-pause'); raw = key ? localStorage.getItem(key) : null; } catch (err) { storageOff = true; }
    let saved = null; try { saved = raw ? JSON.parse(raw) : null; } catch (err) { saved = raw ? Number(raw) : null; }
    const until = Number(saved && saved.until !== undefined ? saved.until : saved) || 0, left = until - Date.now(); pauseUntil = left > 0 && left <= COOLDOWN_CAP_MS ? until : 0; limits = pauseUntil ? Math.min(8, Math.max(0, Math.floor(Number(saved && saved.strikes) || 0))) : 0; if (left > COOLDOWN_CAP_MS) log('saved cooldown was outside the supported range: cleared', 'warn'); if (!pauseUntil) coolDownClear(); // the same owner drops a stale key
  }
  function coolDownSave() { try { const key = accountKey('dqc-pause'); if (key) localStorage.setItem(key, JSON.stringify({ until: pauseUntil, strikes: limits })); } catch (err) { /* private */ } } function coolDownClear() { pauseUntil = 0; limits = 0; try { const key = accountKey('dqc-pause'); if (key) localStorage.removeItem(key); } catch (err) { /* private */ } }
  function coolDown(waitMs) { limits += 1; pauseUntil = Math.max(pauseUntil, Date.now() + waitMs * (limits > 1 ? Math.min(8, Math.pow(2, limits - 1)) : 1)); coolDownSave(); return limits; }
  // Discord sends seconds in both the body and the headers; clamp to one hour.
  function retryAfterMs(err) {
    const body = (err && err.body) || {}, headers = (err && err.headers) || {}, raw = Number(body.retry_after !== undefined ? body.retry_after : body.retryAfter);
    const headerRaw = headers['retry-after'] !== undefined ? headers['retry-after'] : headers['Retry-After'] !== undefined ? headers['Retry-After'] : headers['x-ratelimit-reset-after'];
    // RFC 9110 allows an HTTP-date, and a proxy may capitalize the header; Number() on a date was NaN.
    const numeric = Number(headerRaw), dated = typeof headerRaw === 'string' && !/^\s*\d+(\.\d+)?\s*$/.test(headerRaw) ? Date.parse(headerRaw) : NaN, header = Number.isFinite(numeric) ? numeric : Number.isFinite(dated) ? Math.max(0, dated - Date.now()) / 1000 : 0, bodyMs = Number.isFinite(raw) && raw > 0 ? raw * 1000 : 0, headerMs = header > 0 ? header * 1000 : 0;
    return Math.min(Math.max(bodyMs, headerMs) || 5000, 3600000);
  }
  // A scaled or coarse timer can fire early; the cooldown ends on the clock.
  async function waitCooldown() { while (Date.now() < pauseUntil) { if (!(await sleep(Math.max(16, Math.min(1000, pauseUntil - Date.now()))))) return false; } return true; }
  function errorText(err) { if (!err) return 'unknown error'; if (err.body && err.body.message) return err.body.message; if (err.message) return err.message; return String(err); }
  // Every timer this paste owns is in this table. Stop and a channel switch
  // cancel them all, so no callback wakes after the panel is gone.
  const ownedTimers = new Map();
  function own(id, cancel) { ownedTimers.set(id, cancel); return id; } function ownedTimeout(fn, ms) { let id; id = setTimeout(() => { ownedTimers.delete(id); fn(); }, ms); return own(id, () => clearTimeout(id)); }
  function ownedRepeat(fn, ms) { const id = setInterval(fn, ms); return own(id, () => clearInterval(id)); } function cancelOwned(id) { if (!id) return; const cancel = ownedTimers.get(id); if (!cancel) { clearTimeout(id); clearInterval(id); return; } ownedTimers.delete(id); cancel(); }
  // A cancelled sleep resolves false at once, so the caller unwinds and sees
  // `state.running` false. A plain clear would leave the promise waiting.
  function sleep(ms) { return new Promise((resolve) => { const id = setTimeout(() => { ownedTimers.delete(id); resolve(true); }, ms); ownedTimers.set(id, () => { clearTimeout(id); resolve(false); }); }); } function clearOwnedTimers() { const list = Array.from(ownedTimers.values()); ownedTimers.clear(); for (const cancel of list) cancel(); }
