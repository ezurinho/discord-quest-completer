// ==UserScript==
// @name         quest completer
// @namespace    https://github.com/ezurinho/discord-quest-completer
// @version      4.33.0
// @description  run discord quests from the discord web app with your own session
// @author       ezurinho
// @homepageURL  https://github.com/ezurinho/discord-quest-completer
// @updateURL    https://github.com/ezurinho/discord-quest-completer/releases/latest/download/discord-quest-completer.user.js
// @downloadURL  https://github.com/ezurinho/discord-quest-completer/releases/latest/download/discord-quest-completer.user.js
// @match        https://discord.com/app
// @match        https://discord.com/app/*
// @match        https://discord.com/channels/*
// @match        https://discord.com/quest-home*
// @run-at       document-idle
// @grant        none
// @noframes
// ==/UserScript==

/* Discord Quest Completer 4.33.0 — Tampermonkey userscript for discord.com/app.
 * Uses the session already open in the browser; it never asks for a token.
 * Automating your account against Discord's Terms of Service is your risk. */
(() => {
  'use strict';
  const NAME = 'Quest Completer';
  const VERSION = '4.33.0';
  const VIDEO_MIN_MS = 7000, VIDEO_MAX_MS = 9500;
  const VIDEO_SLACK_S = 3;
  const PACE_KEY = 'dqc-pace', PACE_MODES = { normal: [VIDEO_MIN_MS, VIDEO_MAX_MS], slow: [11000, 15000], quick: [5000, 7000] };
  function paceMode() { const saved = prefRead(PACE_KEY); return PACE_MODES[saved] ? saved : 'normal'; } function videoDelay() { const range = PACE_MODES[paceMode()]; return range[0] + Math.random() * (range[1] - range[0]); }
  function cyclePace() { prefWrite(PACE_KEY, { normal: 'slow', slow: 'quick', quick: 'normal' }[paceMode()]); state.sig = ''; render(); }
  const previous = document.getElementById('dqc-panel'); if (previous) previous.remove();
  for (const old of ['dqc-style', 'dqc-bubble']) { const node = document.getElementById(old); if (node) node.remove(); }
  if (typeof window.__dqcStop === 'function') {
    try { window.__dqcStop(); } catch (err) { /* the old copy is already gone */ }
  }
  const state = { key: null, account: null, running: false, quests: [], lines: [], pulse: null, ui: null, video: null, cursor: 0, selected: new Set(), seen: new Set(), optedOut: new Set(), journal: new Map(), retries: new Map(), retryUntil: new Map(), retryLog: [], chosen: false, park: null, loadError: false, focusSig: '', focusTimer: null, nameFilter: '', hidden: new Set(), pinned: new Set(), expanded: new Set(), risen: new Set([-1]), lastReady: null, titleBase: null, armAt: 0, audio: null, runAt: 0, lastSession: '', balance: null, balanceFor: null, balanceBusy: false, historyArm: 0 };
  function resetRetryState() { state.retries.clear(); state.retryUntil.clear(); state.retryLog = []; } function isHidden(id) { return Boolean(state.hidden && state.hidden.has(id)); } function isPinned(id) { return Boolean(state.pinned && state.pinned.has(id)); }
  function clampPanelPos(left, top, width, height, panelWidth, panelHeight) { const x = Number(left) || 0, y = Number(top) || 0; if (!(Number(width) > 0) || !(Number(height) > 0)) return { left: x, top: y }; return { left: Math.min(Math.max(0, x), Math.max(0, width - (Number(panelWidth) || 0))), top: Math.min(Math.max(0, y), Math.max(0, height - (Number(panelHeight) || 0))) }; }
  const SAVED_LIMIT = 200; function loadIds(key) { if (!key) return new Set(); try { const raw = JSON.parse(localStorage.getItem(key) || '[]'); return new Set(Array.isArray(raw) ? raw.slice(-SAVED_LIMIT).map(String) : []); } catch (err) { return new Set(); } } function saveIds(key, ids) { if (!key) return; try { localStorage.setItem(key, JSON.stringify(Array.from(ids).slice(-SAVED_LIMIT))); } catch (err) { /* private mode */ } }
  const JOURNAL_KEY = 'dqc-journal';
  const JOURNAL_STATES = ['done', 'skipped', 'failed'];
  const JOURNAL_TTL_MS = 12 * 60 * 60 * 1000;
  const journalRecent = (list) => list.sort((a, b) => b[1].at - a[1].at).slice(0, SAVED_LIMIT);
  function journalLoad() { state.journal = new Map(); const key = accountKey(JOURNAL_KEY); if (!key) return; let raw = {}; try { raw = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (err) { raw = {}; }
    journalRecent(Object.keys(raw).map((id) => [id, raw[id]]).filter(([, entry]) => entry && JOURNAL_STATES.indexOf(entry.state) >= 0 && Number(entry.at) > 0 && Number(entry.at) <= 8.64e15)).forEach(([id, entry]) => state.journal.set(id, { state: entry.state, at: Number(entry.at) }));
    let imported = false; for (const [base, stateName] of [['dqc-claimed', 'done'], ['dqc-claim-failed', 'failed']]) { const legacy = accountKey(base), ids = loadIds(legacy); if (!ids.size) continue; imported = true; ids.forEach((id) => { if (!state.journal.has(id)) state.journal.set(id, { state: stateName, at: Date.now() }); }); saveIds(legacy, new Set()); }
    if (imported) journalSave(); }
  function journalSave() { const key = accountKey(JOURNAL_KEY); if (!key) return; const out = {}; journalRecent(Array.from(state.journal.entries())).forEach(([id, entry]) => { out[id] = { state: entry.state, at: entry.at }; }); try { localStorage.setItem(key, JSON.stringify(out)); } catch (err) { /* private mode */ } }
  function journalMark(id, stateName) {
    if (!id || JOURNAL_STATES.indexOf(stateName) < 0) return; state.journal.set(id, { state: stateName, at: Date.now() });
    if (stateName === 'failed') state.retries.set(id, (state.retries.get(id) || 0) + 1);
    else if (stateName === 'done') state.retries.delete(id);
    journalSave();
  }
  function journalFresh(entry) { return Boolean(entry) && entry.at <= Date.now() && Date.now() - entry.at < JOURNAL_TTL_MS; } const HIST_KEY = 'dqc-history', EXPIRING_KEY = 'dqc-expiring'; function histLoad() { try { const raw = JSON.parse(localStorage.getItem(accountKey(HIST_KEY)) || '[]'); return Array.isArray(raw) ? raw.filter((entry) => entry && entry.id && entry.name) : []; } catch (err) { return []; } } function histSave(list) { const key = accountKey(HIST_KEY); if (!key) return; try { localStorage.setItem(key, JSON.stringify(list.slice(-200))); } catch (err) { /* private mode */ } } function histAdd(id, name, orbs) { const list = histLoad(); if (!id || list.some((entry) => entry.id === String(id))) return list; list.push({ id: String(id), name: String(name || 'quest').slice(0, 60), orbs: Number(orbs) || 0, at: Date.now() }); histSave(list); return list; } function expiringLoad() { try { const raw = JSON.parse(localStorage.getItem(accountKey(EXPIRING_KEY)) || '[]'); return new Set(Array.isArray(raw) ? raw.map(String) : []); } catch (err) { return new Set(); } } function expiringSave(set) { const key = accountKey(EXPIRING_KEY); if (!key) return; try { localStorage.setItem(key, JSON.stringify(Array.from(set).slice(-200))); } catch (err) { /* private mode */ } }
  function journalNote() {
    const live = new Set(state.quests.map((quest) => quest.id));
    const counts = { done: 0, skipped: 0, failed: 0 };
    for (const [id, entry] of state.journal) {
      if (live.has(id) && (entry.state !== 'skipped' || journalFresh(entry))) counts[entry.state] += 1;
    }
    const parts = JOURNAL_STATES.filter((name) => counts[name]).map((name) => counts[name] + ' ' + name); return parts.length ? 'saved journal: ' + parts.join(', ') : '';
  }
  function resolveAccount() { try {
      const mods = state.mods || modules();
      const user = mods.userStore && mods.userStore.getCurrentUser && mods.userStore.getCurrentUser();
      if (user && user.id) return String(user.id);
    } catch (err) { /* no user store */ }
    return state.account;
  }
  function accountKey(base) { const account = resolveAccount(); return account ? `${base}:${account}` : null; }
  function prefRead(base) { try { const scoped = accountKey(base); if (!scoped) return localStorage.getItem(base); const saved = localStorage.getItem(scoped); if (saved !== null) return saved; const legacy = localStorage.getItem(base); if (legacy !== null) localStorage.setItem(scoped, legacy); return legacy; } catch (err) { return null; } } function prefWrite(base, value) { try { localStorage.setItem(accountKey(base) || base, String(value)); } catch (err) { /* private mode */ } }
  function syncAccount() {
    const next = resolveAccount(); if (next === state.account) return;
    state.selected.clear(); state.seen.clear(); state.chosen = false;
    if (state.account) state.optedOut.clear(); state.account = next;
    blocked.clear();
    hydrateSaved(); coolDownRead(); pausedLoad();
  }
  function chooseDefaults() {
    if (state.chosen) return;
    state.chosen = true;
    for (const quest of state.quests) {
      const task = taskOf(quest);
      if (isSupported(task, quest) && !state.optedOut.has(quest.id) && !isHidden(quest.id)) {
        state.selected.add(quest.id);
        state.seen.add(quest.id);
      }
    }
    render();
  }
  const blocked = new Set();
  let pauseUntil = 0, limits = 0, enrollClosed = false, storageOff = false; const COOLDOWN_CAP_MS = 8 * 3600000;
  function storageProbe() { try { localStorage.setItem('dqc-probe', '1'); localStorage.removeItem('dqc-probe'); storageOff = false; } catch (err) { storageOff = true; } return storageOff; }
  function coolDownLeft() { return Math.max(0, pauseUntil - Date.now()); } function coolDownStrike() { return limits; } function coolDownLabel(ms) { const left = Math.max(0, Number(ms) || 0); return left ? Math.max(1, Math.ceil(left / 60000)) + ' min left' : ''; }
  function coolDownClock(until, now = Date.now()) { const d = new Date(until), n = new Date(now), hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); if (d.toDateString() === n.toDateString()) return hm; const t = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1); return hm + (t.toDateString() === d.toDateString() ? ' tomorrow' : ' on ' + d.toLocaleDateString([], { weekday: 'short' })); }
  function coolDownRead() {
    let raw = null; try { const key = accountKey('dqc-pause'); raw = key ? localStorage.getItem(key) : null; } catch (err) { storageOff = true; }
    let saved = null; try { saved = raw ? JSON.parse(raw) : null; } catch (err) { saved = raw ? Number(raw) : null; }
    const until = Number(saved && saved.until !== undefined ? saved.until : saved) || 0;
    const left = until - Date.now(); pauseUntil = left > 0 && left <= COOLDOWN_CAP_MS ? until : 0; limits = pauseUntil ? Math.min(8, Math.max(0, Math.floor(Number(saved && saved.strikes) || 0))) : 0; if (left > COOLDOWN_CAP_MS) log('saved cooldown was outside the supported range: cleared', 'warn'); if (!pauseUntil) coolDownClear(); // the same owner drops a stale key
  }
  function coolDownSave() { try { const key = accountKey('dqc-pause'); if (key) localStorage.setItem(key, JSON.stringify({ until: pauseUntil, strikes: limits })); } catch (err) { /* private */ } } function coolDownClear() { pauseUntil = 0; limits = 0; try { const key = accountKey('dqc-pause'); if (key) localStorage.removeItem(key); } catch (err) { /* private */ } }
  function coolDown(waitMs) { limits += 1; pauseUntil = Math.max(pauseUntil, Date.now() + waitMs * (limits > 1 ? Math.min(8, Math.pow(2, limits - 1)) : 1)); coolDownSave(); return limits; }
  function retryAfterMs(err) {
    const body = (err && err.body) || {}, headers = (err && err.headers) || {}, raw = Number(body.retry_after !== undefined ? body.retry_after : body.retryAfter);
    const headerRaw = headers['retry-after'] !== undefined ? headers['retry-after'] : headers['Retry-After'] !== undefined ? headers['Retry-After'] : headers['x-ratelimit-reset-after'];
    const numeric = Number(headerRaw), dated = typeof headerRaw === 'string' && !/^\s*\d+(\.\d+)?\s*$/.test(headerRaw) ? Date.parse(headerRaw) : NaN;
    const header = Number.isFinite(numeric) ? numeric : Number.isFinite(dated) ? Math.max(0, dated - Date.now()) / 1000 : 0, bodyMs = Number.isFinite(raw) && raw > 0 ? raw * 1000 : 0, headerMs = header > 0 ? header * 1000 : 0;
    return Math.min(Math.max(bodyMs, headerMs) || 5000, 3600000);
  }
  async function waitCooldown() { while (Date.now() < pauseUntil) { if (!(await sleep(Math.max(16, Math.min(1000, pauseUntil - Date.now()))))) return false; } return true; }
  function errorText(err) { if (!err) return 'unknown error'; if (err.body && err.body.message) return err.body.message; if (err.message) return err.message; return String(err); }
  const ownedTimers = new Map();
  function own(id, cancel) { ownedTimers.set(id, cancel); return id; } function ownedTimeout(fn, ms) { let id; id = setTimeout(() => { ownedTimers.delete(id); fn(); }, ms); return own(id, () => clearTimeout(id)); }
  function ownedRepeat(fn, ms) { const id = setInterval(fn, ms); return own(id, () => clearInterval(id)); } function cancelOwned(id) { if (!id) return; const cancel = ownedTimers.get(id); if (!cancel) { clearTimeout(id); clearInterval(id); return; } ownedTimers.delete(id); cancel(); }
  function sleep(ms) { return new Promise((resolve) => { const id = setTimeout(() => { ownedTimers.delete(id); resolve(true); }, ms); ownedTimers.set(id, () => { clearTimeout(id); resolve(false); }); }); } function clearOwnedTimers() { const list = Array.from(ownedTimers.values()); ownedTimers.clear(); for (const cancel of list) cancel(); }
  function allModules() {
    const chunk = window.webpackChunkdiscord_app; if (!chunk) return [];
    const req = chunk.push([[Symbol()], {}, (r) => r]); chunk.pop();
    return Object.values(req.c || {}).map((mod) => mod && mod.exports);
  }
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
      if (value && typeof value[protoMethod] === 'function') return value;
    }
    return null;
  }
  function looksLikeStore(v) { if (!v || typeof v !== 'object') return false; try { return typeof v.getQuest === 'function' || typeof v.getQuests === 'function' || 'questEnrollmentBlockedUntil' in v || 'questAccessSuspendedUntil' in v; } catch (err) { return false; } }
  function storeIn(e) { if (!e) return null; const d = pick(e, ['A', 'Z'], 'getQuest') || byDisplayName(e, 'QuestStore'); if (d) return d; if (looksLikeStore(e)) return e; for (const k of Object.keys(e)) { try { if (looksLikeStore(e[k])) return e[k]; } catch (err) { /* a getter threw */ } } return null; }
  function apiIn(e) { if (!e) return null; const d = (e.Bo && typeof e.Bo.get === 'function') ? e.Bo : (e.tn && typeof e.tn.get === 'function') ? e.tn : null; if (d) return d; for (const k of Object.keys(e)) { try { if (e[k] && typeof e[k].get === 'function' && typeof e[k].post === 'function') return e[k]; } catch (err) { /* a getter threw */ } } return null; }
  function modules() {
    const all = allModules();
    const find = (predicate) => all.find((e) => { try { return predicate(e); } catch (err) { return false; } }) || null;
    const stream = find((e) => pick(e, ['A', 'Z'], 'getStreamerActiveStreamMetadata'));
    const quests = find((e) => storeIn(e));
    const dispatcher = find((e) => pick(e, ['h', 'Z'], 'flushWaitQueue'));
    const games = find((e) => (e && e.Ay && typeof e.Ay.getRunningGames === 'function') || (e && e.ZP && typeof e.ZP.getRunningGames === 'function'));
    const api = find((e) => apiIn(e));
    const users = find((e) => pick(e, ['A', 'Z'], 'getCurrentUser'));
    const chans = find((e) => pick(e, ['A', 'Z'], 'getSortedPrivateChannels'));
    const guilds = find((e) => pick(e, ['A', 'Z'], 'getAllGuilds'));
    const currency = find((e) => pick(e, ['A', 'Z'], 'getCurrentBalance') || (e && typeof e.getCurrentBalance === 'function') || byDisplayName(e, 'VirtualCurrencyStore'));
    return { questStore: storeIn(quests), runStore: (games && games.Ay) || (games && games.ZP), dispatcher: pick(dispatcher, ['h', 'Z'], 'flushWaitQueue'), api: apiIn(api), streamStore: pick(stream, ['A', 'Z'], 'getStreamerActiveStreamMetadata'), userStore: pick(users, ['A', 'Z'], 'getCurrentUser'), chanStore: pick(chans, ['A', 'Z'], 'getSortedPrivateChannels'), guildChanStore: pick(guilds, ['A', 'Z'], 'getAllGuilds'), currencyStore: pick(currency, ['A', 'Z'], 'getCurrentBalance') || (currency && typeof currency.getCurrentBalance === 'function' ? currency : null) };
  }
  function isExpired(quest) {
    if (quest && quest.userStatus && quest.userStatus.completedAt) return false;
    const config = (quest && quest.config) || {};
    const raw = config.expiresAt || config.expires_at || (quest && (quest.expiresAt || quest.expires_at)) || null;
    const at = raw ? new Date(raw).getTime() : 0;
    return Number.isFinite(at) && at > 0 && at < Date.now();
  }
  function startsAt(quest) {
    const config = (quest && quest.config) || {};
    const raw = config.startsAt || config.starts_at || (quest && (quest.startsAt || quest.starts_at)) || null;
    const at = raw ? new Date(raw).getTime() : 0;
    return Number.isFinite(at) && at > Date.now() ? at : 0;
  }
  function orbsOf(quest) { const config = (quest && quest.config) || {}, lists = [config.rewards, config.rewards_config, config.rewards_config && config.rewards_config.rewards].map((r) => Array.isArray(r) ? r : (r && Array.isArray(r.rewards) ? r.rewards : [])), list = lists.find((r) => r.length) || []; return list.reduce((sum, reward) => { const tiers = reward && (reward.tiers || reward.orbTiers); if (Array.isArray(tiers) && tiers.length) return sum + tiers.reduce((top, tier) => Math.max(top, Number(tier && (tier.orbQuantity || tier.orb_quantity)) || 0), 0); return sum + (Number(reward && (reward.orbQuantity || reward.orb_quantity || reward.premiumOrbQuantity || reward.premium_orb_quantity)) || 0); }, 0); } /* 4.30.0 orbs open */ function openOrbs(quests, orbs) { return (quests || []).reduce((sum, quest) => { const s = (quest && quest.userStatus) || {}; if (s.claimedAt) return sum; return sum + (Number(orbs(quest)) || 0); }, 0); }
  function orbBalanceValue(value) { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null; } function orbBalanceOf(mods) { try { const store = mods && mods.currencyStore; if (!store) return null; return orbBalanceValue(typeof store.getCurrentBalance === 'function' ? store.getCurrentBalance() : store.balance); } catch (err) { return null; } } function orbsText(value) { return String(Math.max(0, Math.round(Number(value) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function normStatus(raw) { const s = raw && typeof raw === 'object' ? raw : {}, out = Object.assign({}, s), pairs = { claimedAt: 'claimed_at', completedAt: 'completed_at', enrolledAt: 'enrolled_at', claimedTier: 'claimed_tier', orbQuantityClaimed: 'orb_quantity_claimed', assignmentMethod: 'assignment_method' }; Object.keys(pairs).forEach((key) => { if (out[key] === undefined && s[pairs[key]] !== undefined) out[key] = s[pairs[key]]; }); return out; }
  function expiryRows(quests, now = Date.now()) { return (quests || []).map((quest) => { const config = (quest && quest.config) || {}; const at = new Date(config.expiresAt || config.expires_at || (quest && (quest.expiresAt || quest.expires_at)) || 0).getTime(); return { quest, at, hours: (at - now) / 36e5 }; }).filter((row) => row.at > now && !(row.quest.userStatus && row.quest.userStatus.completedAt)).sort((a, b) => a.at - b.at); }
  function deadlineText(rows, now = Date.now()) { if (!rows || !rows.length) return null; const left = Math.max(0, rows[0].at - now), mins = Math.ceil(left / 6e4); const due = rows.filter((row) => row && row.at - rows[0].at <= 600000).length; return { text: left >= 36e5 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : mins + 'm', soon: left < 36e5, due }; }
  function nextDeadlineText(quests, now = Date.now()) { const rows = expiryRows(quests, now); if (!rows.length) return 'next: none'; const row = rows[0], quest = row.quest || {}, config = quest.config || {}, messages = config.messages || {}, raw = String(messages.questName || messages.quest_name || quest.name || 'quest'), name = raw.length > 34 ? raw.slice(0, 34).replace(/\s+\S*$/, '') + '…' : raw, left = Math.max(0, row.at - now), mins = Math.ceil(left / 6e4); return 'next: ' + name + ' in ' + (left >= 36e5 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : mins + 'm'); } function helperLine(quests) { const rows = (quests || []).filter((q) => q && !(q.userStatus && (q.userStatus.claimedAt || q.userStatus.completedAt)) && taskOf(q) && isSupported(taskOf(q), q)); const by = {}; rows.forEach((q) => { const k = taskOf(q).key || 'other'; by[k] = (by[k] || 0) + 1; }); const keys = Object.keys(by).sort((a, b) => by[b] - by[a] || a.localeCompare(b)); if (!keys.length) return { count: 0, text: 'queue empty', parts: [] }; const label = (k) => k === 'WATCH_VIDEO' ? 'video' : k === 'PLAY_ON_DESKTOP' ? 'play' : k === 'PLAY_ACTIVITY' ? 'voice' : 'game'; return { count: rows.length, text: 'queue ' + rows.length + ' \u00b7 ' + keys.slice(0, 3).map((k) => label(k) + ' ' + by[k]).join(' \u00b7 '), parts: keys.map((k) => ({ key: k, count: by[k] })) }; } function closingSoon(quests, now = Date.now()) { const rows = expiryRows(quests, now).filter((row) => row.at - now <= 864e5); if (!rows.length) return { count: 0, text: 'closing soon: none', soon: false }; const left = Math.max(0, rows[0].at - now), mins = Math.ceil(left / 6e4), span = left >= 36e5 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : mins + 'm'; return { count: rows.length, text: 'closing soon: ' + rows.length + (rows.length === 1 ? ' ends in ' : ' end in ') + span, soon: left < 36e5 }; } function questSplit(quests) { const list = (Array.isArray(quests) ? quests : []).filter(Boolean); const claimed = list.filter((quest) => quest.userStatus && quest.userStatus.claimedAt).length; const pending = list.length - claimed; return { pending, claimed, text: pending + ' pending · ' + claimed + ' claimed' }; } function questTimeTotal(quests, now = Date.now()) { const rows = (Array.isArray(quests) ? quests : []).map((quest) => { const config = (quest && quest.config) || {}; const at = new Date(config.expiresAt || config.expires_at || (quest && (quest.expiresAt || quest.expires_at)) || 0).getTime(); return { at, quest }; }).filter((row) => row.at > now && !(row.quest && row.quest.userStatus && row.quest.userStatus.completedAt)).sort((a, b) => a.at - b.at); if (!rows.length) return { count: 0, ms: 0, text: 'time left —' }; const ms = rows.reduce((sum, row) => sum + Math.max(0, row.at - now), 0); const mins = Math.ceil(ms / 6e4), hours = Math.floor(mins / 60), days = Math.floor(hours / 24); const span = days >= 1 ? days + 'd ' + (hours % 24) + 'h' : hours >= 1 ? hours + 'h ' + (mins % 60) + 'm' : mins + 'm'; return { count: rows.length, ms, text: 'time left ' + span + ' · ' + rows.length + (rows.length === 1 ? ' quest' : ' quests') }; } function expiringAlert(quests, seen, now = Date.now()) { const rows = expiryRows(quests, now).filter((row) => row.at - now <= 864e5 && !(row.quest && row.quest.userStatus && row.quest.userStatus.completedAt)); const fresh = rows.filter((row) => !(seen && typeof seen.has === 'function' && seen.has(row.quest.id))); if (!fresh.length) return null; const row = fresh[0], task = taskOf(row.quest), raw = String((task && task.name) || row.quest.id), name = raw.length > 32 ? raw.slice(0, 32).replace(/\s+\S*$/, '') + '…' : raw, left = Math.max(0, row.at - now), mins = Math.ceil(left / 6e4), span = left >= 36e5 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : mins + 'm'; return { id: row.quest.id, ids: fresh.map((item) => item.quest.id), count: fresh.length, text: name + ' ends in ' + span, soon: left < 36e5 }; } function historyLine(list) { const items = Array.isArray(list) ? list.filter((entry) => entry && entry.name) : []; const orbs = items.reduce((sum, entry) => sum + (Number(entry.orbs) || 0), 0); return items.length ? 'history ' + items.length + (items.length === 1 ? ' quest' : ' quests') + ' · ' + String(orbs).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' orbs' : 'history empty'; } function todayOrbs(list, now = Date.now()) { const day = new Date(now), y = day.getFullYear(), m = day.getMonth(), d = day.getDate(); const items = Array.isArray(list) ? list.filter((entry) => { if (!entry || !entry.name) return false; const at = new Date(Number(entry.at) || 0); return at.getFullYear() === y && at.getMonth() === m && at.getDate() === d; }) : []; const orbs = items.reduce((sum, entry) => sum + (Number(entry.orbs) || 0), 0); return { count: items.length, orbs, text: items.length ? 'today ' + items.length + (items.length === 1 ? ' quest' : ' quests') + ' · ' + String(orbs).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' orbs' : 'today: 0 orbs' }; } function claimStreak(list, now = Date.now()) { const items = Array.isArray(list) ? list.filter((entry) => { if (!entry || !entry.name) return false; const at = Number(entry.at); return Number.isFinite(at) && at <= now; }) : []; const keyOf = (d) => d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate(); const days = new Set(items.map((entry) => { const at = new Date(Number(entry.at)); return keyOf(at); })); const cursor = new Date(now); if (!days.has(keyOf(cursor))) cursor.setDate(cursor.getDate() - 1); let count = 0; while (days.has(keyOf(cursor))) { count += 1; cursor.setDate(cursor.getDate() - 1); } return { days: count, text: count ? 'streak ' + count + (count === 1 ? ' day' : ' days') : 'no claim streak' }; } function expiringAlertCheck(quests, seen, now = Date.now()) { return expiringAlert(quests, seen, now); } const UPDATE_API = 'https://api.github.com/repos/ezurinho/discord-quest-completer/releases/latest', UPDATE_RAW = 'https://raw.githubusercontent.com/ezurinho/discord-quest-completer/', UPDATE_USER = 'discord-quest-completer.user.js'; async function sha256Hex(buffer) { const digest = await globalThis.crypto.subtle.digest('SHA-256', buffer); return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join(''); } async function fetchUserScript(url, tries = 3) { let last = null, have = null; for (let attempt = 0; attempt < tries; attempt += 1) { try { const headers = have && have.length ? { Range: 'bytes=' + have.length + '-' } : {}; const res = await fetch(url, { cache: 'no-store', headers }); if (res && res.ok) { const chunk = new Uint8Array(await res.arrayBuffer()); if (res.status === 206 && have && have.length) { const joined = new Uint8Array(have.length + chunk.length); joined.set(have); joined.set(chunk, have.length); have = joined; } else have = chunk; const total = Number((res.headers && res.headers.get && res.headers.get('content-length')) || 0); if (!total || have.length >= total) return have; last = new Error('short read'); } else { last = new Error('HTTP ' + (res && res.status)); if (res && res.status === 416) have = null; } } catch (err) { last = err; } if (attempt + 1 < tries) await sleep(600 * (attempt + 1)); } throw last || new Error('download failed'); } function readyLine(quests) { const list = (Array.isArray(quests) ? quests : []).filter((q) => q && q.userStatus && q.userStatus.completedAt && !q.userStatus.claimedAt); if (!list.length) return { count: 0, orbs: 0, text: 'ready to claim: none' }; const orbs = list.reduce((sum, q) => sum + (Number(orbsOf(q)) || 0), 0); return { count: list.length, orbs, text: 'ready to claim: ' + list.length + ' · ' + String(orbs).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (orbs === 1 ? ' orb' : ' orbs') }; } function sessionSummary(startedAt, now, claims, journal) { const start = Number(startedAt), end = Number(now); if (!Number.isFinite(start) || !Number.isFinite(end) || start <= 0 || end < start) return ''; const list = Array.isArray(claims) ? claims : [], rows = journal instanceof Map ? Array.from(journal.values()) : Object.values(journal || {}); let done = 0, orbs = 0, failed = 0; for (const entry of list) { const at = Number(entry && entry.at); if (!Number.isFinite(at) || at < start || at > end) continue; done += 1; orbs += Math.max(0, Math.round(Number(entry.orbs) || 0)); } for (const entry of rows) { const at = Number(entry && entry.at); if (Number.isFinite(at) && at >= start && at <= end && entry && entry.state === 'failed') failed += 1; } if (!done && !failed) return ''; const parts = [done ? done + ' claimed' + (orbs ? ' · ' + String(orbs).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' Orbs' : '') : 'nothing claimed']; if (failed) parts.push(failed + ' failed'); if (startedAt && end > start) parts.push(budgetDur(Math.max(1, Math.round((end - start) / 1000)))); return 'session · ' + parts.join(' · '); }
  function planRows(quests, now = Date.now()) { let queue = 0; return expiryRows(quests, now).slice(0, 4).map((row) => { const task = taskOf(row.quest); const supported = Boolean(task && isSupported(task, row.quest)); const effort = supported ? Math.max(0, task.target - questValue(row.quest, task.key)) : 0; if (supported) queue += effort; return { ...row, task, effort, queue, state: !supported ? 'manual' : queue <= row.hours * 3600 ? 'fits' : 'late' }; }); }
  function suspendedUntil(store) {
    if (!store) return null;
    const raw = store.questAccessSuspendedUntil;
    const at = raw ? new Date(raw).getTime() : 0;
    if (Number.isFinite(at) && at > Date.now()) return new Date(at);
    return store.isQuestAccessSuspended === true ? new Date(0) : null;
  }
  function questList(raw) { if (!raw || typeof raw !== 'object') return []; const list = raw instanceof Map ? Array.from(raw.values()) : Array.isArray(raw) ? raw : Object.values(raw); return list.map((q) => (q && q.quest && q.quest.id ? q.quest : q)).filter((q) => q && typeof q.id === 'string' && q.config && taskKeysOf(configOf(q).tasks).length).map((q) => Object.assign({}, q, { userStatus: normStatus(q.userStatus || q.user_status || q.quest_user_status) })); }
  function allQuests(mods) { const store = mods && mods.questStore; let raw = null; try { raw = store && (store.quests || (typeof store.getQuests === 'function' ? store.getQuests() : null)); } catch (err) { raw = null; } return questList(raw).filter((quest) => !isExpired(quest)); }
  function domQuests() { const out = [], seen = {};
    if (typeof document === 'undefined' || !document.querySelectorAll) return out;
    document.querySelectorAll('a[href*="/quests/"], [data-quest-id], [data-list-item-id^="quests_"], [class*="questCard"], [class*="quest-card"], [class*="questHomeCard"], [class*="quest-home-card"]').forEach((node) => {
      const attr = (name) => (node.getAttribute && node.getAttribute(name)) || '', href = attr('href'), m = /\/quests\/([^/?#]+)/.exec(href), listItem = /^quests?[_:-](\d{10,})$/.exec(attr('data-list-item-id')), id = attr('data-quest-id') || (m && m[1]) || (listItem && listItem[1]);
      if (!id || seen[id]) return; seen[id] = 1;
      const titleNode = node.querySelector && node.querySelector('[class*="title"], h2, h3, strong');
      const title = ((titleNode && titleNode.textContent) || node.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 90);
      out.push({ id, config: { messages: { questName: title || id } }, userStatus: {}, fromDom: true });
    });
    return out;
  }
  let questRead = { ok: false, done: false, source: '', error: '' }; function questReadInfo() { return Object.assign({}, questRead); } function parseQuestsEnvelope(body) { if (!body || typeof body !== 'object') return null; if (Array.isArray(body)) return questList(body); if (Array.isArray(body.quests) || Array.isArray(body.blocked_quests)) return questList((Array.isArray(body.quests) ? body.quests : []).concat(Array.isArray(body.blocked_quests) ? body.blocked_quests : [])); if (!body.quests && !body.blocked_quests && !body.error && !body.message) { const vals = Object.values(body); if (vals.length && vals.every((v) => v && typeof v === 'object')) return questList(vals); } return null; }
  async function apiQuestsState(mods) { const api = mods && mods.api; let error = ''; const out = (ok, quests, source) => ({ ok, quests, source, error: ok ? '' : (error || 'no session') });
    if (api && typeof api.get === 'function') { try { const res = await api.get({ url: '/quests/@me' }); if (res && (res.ok === false || (res.status && res.status >= 400))) error = 'HTTP ' + (res.status || 'error'); else { const body = res && (res.body !== undefined ? res.body : res); const list = parseQuestsEnvelope(body); if (list) return out(true, list, 'api'); error = 'unexpected response'; } } catch (err) { error = String((err && err.message) || err); } }
    if (typeof fetch === 'function') { for (const ver of ['v9', 'v10']) { for (let attempt = 0; attempt < 2; attempt += 1) { try { const res = await fetch('/api/' + ver + '/quests/@me', { credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' } }); if (res && res.ok) { const body = await res.json(); const list = parseQuestsEnvelope(body); if (list) return out(true, list, ver); error = 'unexpected response'; } else { error = 'HTTP ' + ((res && res.status) || 'error'); if (res && res.status >= 400 && res.status < 500) break; } } catch (err) { error = String((err && err.message) || err); } if (attempt === 0 && typeof setTimeout === 'function') await new Promise((r) => setTimeout(r, 250)); } } }
    return out(false, [], ''); } async function apiQuests(mods) { return (await apiQuestsState(mods)).quests; }
  function mergeQuests(base, extra) { const seen = {}, out = []; (base || []).concat(extra || []).forEach((q) => { if (q && q.id && !seen[q.id]) { seen[q.id] = 1; out.push(q); } }); return out; }
  function refreshQuests(mods) { return mergeQuests(allQuests(mods), domQuests()); }
  async function loadQuests(mods) { const local = refreshQuests(mods), read = await apiQuestsState(mods), api = read.quests; questRead = { ok: read.ok, done: true, source: read.source, error: read.error }; if (!api.length) return local; return mergeQuests(api, local).map((quest) => { const hit = local.find((row) => row.id === quest.id); return hit ? Object.assign({}, hit, quest, { userStatus: normStatus(Object.assign({}, hit.userStatus, quest.userStatus)) }) : quest; }); }
  function taskKeysOf(tasks) { return tasks instanceof Map ? Array.from(tasks.keys()) : Object.keys(tasks || {}); }
  function taskAt(tasks, key) { return tasks instanceof Map ? tasks.get(key) : tasks && tasks[key]; }
  function configOf(quest) {
    const config = (quest && quest.config) || {};
    const current = config.taskConfigV2 || config.task_config_v2 || config.taskConfig || config.task_config;
    if (current && taskKeysOf(current.tasks).length) return current;
    const legacy = config.taskConfig || config.task_config || config.taskConfigV2 || config.task_config_v2;
    return legacy || {};
  }
  const taskCache = new WeakMap();
  function taskOf(quest) {
    const config = configOf(quest); const hit = config && taskCache.get(config); if (hit) return hit;
    const tasks = (config && config.tasks) || {};
    const keys = taskKeysOf(tasks);
    if (!keys.length) return null;
    const has = (needle) => keys.find((key) => key.indexOf(needle) >= 0);
    const video = has('VIDEO') || has('WATCH');
    const activity = keys.find((key) => key.indexOf('ACTIVITY') >= 0 && key.indexOf('ACHIEVEMENT') < 0);
    const achievement = has('ACHIEVEMENT');
    const consoleKey = keys.find((key) => /^PLAY_ON_(XBOX|PLAYSTATION)$/.test(key));
    const play = keys.find((key) => key.startsWith('PLAY') && key !== consoleKey);
    const key = video || activity || play || consoleKey || achievement || has('STREAM') || keys[0];
    const type = video ? 'VIDEO' : activity ? 'ACTIVITY' : play ? 'GAME' : consoleKey ? 'CONSOLE' : achievement ? 'ACHIEVEMENT' : has('STREAM') ? 'STREAM' : 'GAME';
    const messages = (quest.config && quest.config.messages) || {};
    const app = (quest.config && quest.config.application) || {};
    const task = taskAt(tasks, key) || {};
    const firstApp = (task.applications && task.applications[0]) || {};
    const appId = firstApp.id || app.id || null;
    const name = messages.questName || messages.quest_name || app.name || task.name || quest.id;
    const out = { key, name, type, appId, target: Number(task.target) || 0 }; if (config) taskCache.set(config, out); return out;
  }
  function questValue(quest, key) {
    const progress = quest.userStatus && quest.userStatus.progress;
    return Number(progress && progress[key] && progress[key].value) || 0;
  }
  const traffic = { queue: [], busy: false, post: null, abort: null };
  async function enqueue(url, body) {
    return new Promise((resolve, reject) => {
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
      let timer;
      const deadline = new Promise((_, reject) => {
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
      if (!state.running) break;
      await sleep(250 + Math.random() * 250);
    }
    traffic.busy = false;
  }
  const CSS = [
    "#dqc-panel{position:fixed;right:20px;top:64px;width:344px;z-index:2147483000;color:#e6e8ee;font:13px/1.5 \"Inter\",system-ui,sans-serif;border-radius:12px;border:1px solid #2e333d;background:#17191f;overflow:hidden;display:flex;flex-direction:column;max-height:calc(100vh - 84px)}#dqc-panel header{display:flex;align-items:center;gap:10px;padding:12px 14px;background:#1e222a;border-bottom:1px solid #2e333d;cursor:grab;user-select:none;min-width:0;flex-wrap:wrap}#dqc-panel header>div:nth-child(2){min-width:0;flex:1 1 auto}#dqc-panel header:active{cursor:grabbing}#dqc-logo{width:28px;height:28px;border-radius:8px;background:#262b35;border:1px solid #343a46;color:#94a7ff;display:grid;place-items:center;flex:0 0 28px}#dqc-title{font-weight:650;font-size:14px;letter-spacing:0;line-height:1.2;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#dqc-ver{font-size:11px;color:#8e96a6;letter-spacing:0;margin-top:2px}#dqc-actions{flex:1 1 100%;margin-left:0;display:flex;justify-content:flex-end;gap:6px}.dqc-btn{border:1px solid #343a46;border-radius:7px;padding:7px 10px;font:600 11px/1 system-ui,sans-serif;letter-spacing:0;cursor:pointer;background:#22262e;color:#d9dde6;transition:background .12s,border-color .12s}.dqc-btn:hover{background:#2a2f39;border-color:#414858}.dqc-btn:active{background:#1c2027}.dqc-btn:disabled{opacity:.45;cursor:default}#dqc-start{background:#5b74ff;border-color:#5b74ff;color:#fff}#dqc-start:hover{background:#6c83ff;border-color:#6c83ff}#dqc-stop{background:#22262e;color:#d9dde6}#dqc-hide,#dqc-copy,#dqc-diag,#dqc-doctor-open{background:transparent;border-color:transparent;color:#a7aebe;padding:7px 8px}#dqc-hide:hover,#dqc-copy:hover,#dqc-diag:hover,#dqc-doctor-open:hover{background:#262b35;border-color:#343a46;color:#e6e8ee}#dqc-doctor{position:absolute;inset:0;z-index:2;background:#17191f;padding:14px;overflow:auto}#dqc-doctor h2{font-size:14px;margin:0 0 10px}.dqc-doctor-row{display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-top:1px solid #2b303a;font-size:11px}.dqc-doctor-row b{text-align:right;color:#d9dde6;font-weight:600}#dqc-doctor-close{margin-top:12px}.dqc-mix{margin-top:9px;padding-top:8px;border-top:1px solid #2b303a}#dqc-chart{padding:12px 14px 10px;background:#191c23;border-bottom:1px solid #2e333d}",
    ".dqc-chart-head{display:flex;justify-content:space-between;align-items:baseline;font-size:11px;color:#8e96a6;margin-bottom:7px}.dqc-chart-head b{color:#d9dde6;font-weight:600}.dqc-chart-bar{display:flex;height:8px;background:#262b35;border-radius:4px;overflow:hidden}.dqc-chart-bar span{display:block;height:100%;width:0}.dqc-chart-bar [data-seg=\"done\"]{background:#3fbf83}.dqc-chart-bar [data-seg=\"ready\"]{background:#e0a54a}.dqc-chart-bar [data-seg=\"running\"]{background:#6b82ff}.dqc-chart-bar [data-seg=\"waiting\"]{background:#4a515f}.dqc-chart-bar [data-mixseg=\"video\"]{background:#3fbf83}.dqc-chart-bar [data-mixseg=\"game\"]{background:#e0a54a}.dqc-chart-bar [data-mixseg=\"other\"]{background:#6b82ff}.dqc-chart-key{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:7px;font-size:11px;color:#8e96a6}",
    ".dqc-chart-key span:before{content:\"\";display:inline-block;width:7px;height:7px;border-radius:2px;margin-right:5px;vertical-align:1px}.dqc-chart-key [data-key=\"done\"]:before{background:#3fbf83}.dqc-chart-key [data-key=\"ready\"]:before{background:#e0a54a}.dqc-chart-key [data-key=\"running\"]:before{background:#6b82ff}.dqc-chart-key [data-key=\"waiting\"]:before{background:#4a515f}.dqc-goal{display:block;width:100%;border:0;background:transparent;color:#8e96a6;font:10px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;text-align:left;padding:3px 0 2px;cursor:pointer}.dqc-goal:hover{color:#d9dde6}#dqc-body{padding:10px 10px 4px;min-height:0;overflow:auto;flex:1 1 auto}.dqc-pick{accent-color:#5b74ff;margin:2px 0 0;cursor:pointer}.dqc-pick:disabled{cursor:not-allowed;opacity:.35}.dqc-card{display:flex;gap:10px;align-items:center;padding:10px;border-radius:8px;background:#1d2027;border:1px solid #2b303a;margin-bottom:8px}",
    ".dqc-card.done{background:#1b2420;border-color:#2c4237}.dqc-card.live{background:#1c2130;border-color:#34406a}.dqc-icon{width:30px;height:30px;flex:0 0 30px;border-radius:7px;display:grid;place-items:center;background:#252a34;color:#98a0b0}.dqc-card.live .dqc-icon{color:#aab6ff;background:#272f45}.dqc-card.done .dqc-icon{color:#66d49c;background:#203029}.dqc-main{flex:1;min-width:0}.dqc-name{font-weight:600;font-size:12px;line-height:1.35;white-space:normal;overflow-wrap:anywhere}.dqc-pill{float:right;margin-left:8px;font-size:9px;font-weight:700;letter-spacing:.3px;padding:3px 6px;border-radius:4px;background:#282d37;color:#a3aab9}.dqc-card.live .dqc-pill{background:#2a3350;color:#c3ccff}",
    ".dqc-card.done .dqc-pill{background:#22352c;color:#7fe4b3}.dqc-track{height:5px;border-radius:3px;background:#2a2f39;margin-top:7px;overflow:hidden}.dqc-fill{height:100%;width:0;background:#5b74ff;transition:transform 160ms ease-out,opacity 160ms ease-out}.dqc-card.done .dqc-fill{background:#3fbf83}.dqc-pill[data-id]{cursor:pointer}.dqc-pill[data-id]:hover{background:#343a46}.dqc-btn:focus-visible,.dqc-pill[data-id]:focus-visible,.dqc-claim:focus-visible,#dqc-bubble:focus-visible,#dqc-foot [data-lanes]:focus-visible,#dqc-foot [data-pause-all]:focus-visible,#dqc-foot [data-copy-plan]:focus-visible,#dqc-foot [data-copy-csv]:focus-visible,#dqc-foot [data-prefs]:focus-visible,#dqc-foot [data-balance]:focus-visible,#dqc-foot [data-notify-toggle]:focus-visible,#dqc-foot [data-history-open]:focus-visible,.dqc-pick:focus-visible,.dqc-goal:focus-visible{outline:2px solid #8fa2ff;outline-offset:2px}.dqc-pause{background:#333944!important;color:#c9d0dd!important}#dqc-foot [data-lanes],#dqc-foot [data-pause-all],#dqc-foot [data-save],#dqc-foot [data-copy-summary],#dqc-foot [data-copy-plan],#dqc-foot [data-copy-csv],#dqc-foot [data-prefs],#dqc-foot [data-alert-toggle],#dqc-foot [data-pace],#dqc-foot [data-balance],#dqc-foot [data-notify-toggle],#dqc-foot [data-history-open]{cursor:pointer;color:#98a1b0;transition:opacity 160ms ease-out}",
    ".dqc-month{margin-top:9px;padding-top:8px;border-top:1px solid #2b303a}.dqc-month .dqc-chart-head{margin-bottom:5px}.dqc-month-bars{display:flex;align-items:flex-end;gap:8px;height:48px}.dqc-month-col{display:flex;flex:1;min-width:0;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px}.dqc-month-col b{font:600 10px/1 ui-monospace,SFMono-Regular,Consolas,monospace;color:#d9dde6}.dqc-month-col i{display:block;width:100%;max-width:42px;background:#5b74ff;border-radius:2px}.dqc-month-col span{font:10px/1 ui-monospace,SFMono-Regular,Consolas,monospace;color:#8e96a6}",
    "#dqc-foot [data-split][data-read=error]{color:#ffb86b;cursor:pointer;text-decoration:underline;text-underline-offset:2px}#dqc-foot [data-split][data-read=error]:hover{color:#ffd7a3}#dqc-foot [data-split][data-read=empty]{color:#8e96a6}","#dqc-foot [data-lanes]:hover,#dqc-foot [data-pause-all]:hover{color:#c3ccff}.dqc-week{display:flex;align-items:center;gap:8px;margin-top:7px;font-size:11px;color:#8e96a6}.dqc-week-bars{display:flex;align-items:flex-end;gap:3px;height:16px}.dqc-week-bars i{display:block;width:7px;background:#5b74ff;border-radius:2px}.dqc-claim{cursor:pointer;background:#3a3020!important;color:#f0c27a!important}.dqc-claim:hover{background:#4a3c27!important}.dqc-queue{padding:9px 14px;border-bottom:1px solid #2e333d;background:#171a20;font-size:11px;color:#8e96a6}.dqc-queue-head{display:flex;justify-content:space-between;margin-bottom:6px}.dqc-queue-head b{color:#d9dde6;font-weight:600}.dqc-queue-row{display:flex;gap:8px;overflow:hidden}.dqc-queue-item{min-width:0;flex:1;padding:6px 7px;border:1px solid #2b303a;border-radius:6px;background:#1d2027}.dqc-queue-item strong{display:block;color:#d9dde6;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dqc-queue-item em{display:block;color:#98a0b0;font-style:normal;margin-top:2px}.dqc-queue-item[data-state=RUNNING] em{color:#aab6ff}.dqc-queue-item[data-state=CLAIM] em{color:#f0c27a}.dqc-queue-item[data-state=DONE] em{color:#7fe4b3}.dqc-meta{font-size:11px;color:#8e96a6;margin-top:5px;letter-spacing:0}#dqc-log{margin:8px 10px 0;padding:9px 10px;max-height:124px;flex:0 0 auto;overflow:auto;border-radius:7px;background:#111319;border:1px solid #262b35;font:11px/1.6 ui-monospace,SFMono-Regular,Consolas,monospace;color:#98a0b0;white-space:pre-wrap}#dqc-log .ok{color:#7fe4b3}#dqc-log .err{color:#ff9aa4}#dqc-log .time{color:#737c8d}#dqc-bubble{position:fixed;right:20px;bottom:20px;z-index:2147483000;width:44px;height:44px;border:1px solid #343a46;border-radius:8px;background:#1e222a;color:#d9dde6;font:700 12px/1 system-ui,sans-serif;cursor:pointer;letter-spacing:.3px}.dqc-inline{background:none;border:0;padding:0;margin:0;font:inherit;color:#c9e88b;text-decoration:underline;text-underline-offset:2px;cursor:pointer}.dqc-inline:hover{color:#e6f7b0}.dqc-inline:focus-visible{outline:2px solid #c9e88b;outline-offset:2px;border-radius:3px}",
    "#dqc-bubble:hover{background:#2a2f39}#dqc-foot{padding:10px 14px 12px;font-size:10px;color:#8e96a6;letter-spacing:0;display:flex;flex-wrap:wrap;gap:4px 10px;justify-content:space-between}#dqc-foot b{color:#a7aebe;font-weight:600;text-transform:lowercase}#dqc-queue .dqc-queue-head,#dqc-queue .dqc-queue-item em{text-transform:lowercase}.dqc-made{color:#737c8d;letter-spacing:.02em}.dqc-due{margin-top:9px;padding-top:8px;border-top:1px solid #2b303a}.dqc-due-rows{display:grid;gap:4px;margin-top:6px}.dqc-due-row{display:grid;grid-template-columns:104px 1fr 54px;gap:6px;align-items:center;font-size:10px;color:#8e96a6}.dqc-due-row span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dqc-due-track{height:5px;background:#2a2f39;border-radius:2px;overflow:hidden}.dqc-due-work{display:block;height:100%;background:#5b74ff;border-radius:2px}.dqc-due-row[data-plan=fits] .dqc-due-work{background:#3fbf83}.dqc-due-row[data-plan=late] .dqc-due-work{background:#e0a54a}.dqc-due-row[data-plan=manual] .dqc-due-work{background:#4a515f}.dqc-due-num{text-align:right;line-height:1.15}.dqc-due-num b{display:block;color:#d9dde6;font:600 10px ui-monospace,SFMono-Regular,Consolas,monospace}.dqc-due-num em{display:block;color:#8e96a6;font:9px ui-monospace,SFMono-Regular,Consolas,monospace;font-style:normal}.dqc-due-row[data-plan=late] .dqc-due-num em{color:#f0c27a}@media (prefers-reduced-motion:reduce){.dqc-btn,.dqc-fill{transition:none}}@media (max-width:359px){.dqc-pill{float:none;display:block;width:max-content;margin:0 0 4px}.dqc-name{font-size:11.5px}}"
  ].join('');
  const THEME = "#dqc-panel{--ink:#e9e7dc;--mut:#a6aa98;--dim:#8a8f7c;--line:#343a2c;--bg:#141610;--raise:#1a1d16;--acc:#c9e88b;color:var(--ink);font:13px/1.5 ui-sans-serif,system-ui,sans-serif;font-variant-numeric:tabular-nums;background:var(--bg);border:1px solid var(--line);border-radius:6px;right:16px;top:64px;width:min(360px,calc(100vw - 32px))}#dqc-panel header{padding:11px 14px 9px;background:var(--raise);border-bottom:1px solid var(--line);gap:8px}#dqc-logo{width:24px;height:24px;border-radius:3px;background:transparent;border:1px solid var(--line);color:var(--acc);flex:0 0 24px}#dqc-title{font-family:Georgia,'Times New Roman',serif;font-size:16px;font-weight:600;letter-spacing:-.2px}#dqc-ver{font:9px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.8px;text-transform:lowercase;color:var(--dim)}#dqc-actions{gap:4px;flex-wrap:wrap}.dqc-btn{border-radius:3px;padding:8px 5px;font:600 10px/1 ui-sans-serif,system-ui,sans-serif;letter-spacing:.4px;text-transform:lowercase;background:transparent;border:1px solid var(--line);color:var(--ink);min-height:32px}.dqc-btn:hover{background:#252a1f;border-color:#4a5240}#dqc-start{background:var(--acc);border-color:var(--acc);color:#141610}#dqc-start:hover{background:#d7f0a4;border-color:#d7f0a4}#dqc-stop{background:transparent}#dqc-hide,#dqc-copy,#dqc-diag,#dqc-doctor-open{border-color:transparent;color:var(--mut);text-transform:lowercase;letter-spacing:0}#dqc-hide:hover,#dqc-copy:hover,#dqc-diag:hover,#dqc-doctor-open:hover{background:#252a1f;border-color:var(--line);color:var(--ink)}#dqc-ver{display:inline-block;font:9px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.8px;text-transform:lowercase;color:var(--dim);text-decoration:none}#dqc-upd{display:inline-block;margin-left:6px;color:var(--acc);font:700 8px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.8px;text-transform:lowercase;text-decoration:underline;text-underline-offset:2px}#dqc-upd[hidden]{display:none}#dqc-upd-note{flex:1 1 100%;margin-top:2px;font:10px/1.35 ui-sans-serif,system-ui,sans-serif;letter-spacing:0;text-transform:none;color:var(--mut)}#dqc-upd-note[hidden]{display:none}#dqc-deadline{display:inline-block;margin-left:6px;font:700 8px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.6px;text-transform:lowercase;color:var(--mut)}#dqc-deadline[data-soon=\"1\"]{color:#e0a54a}#dqc-deadline[hidden]{display:none}.dqc-next[data-soon=\"1\"]{color:#e0a54a}" +
    "#dqc-chart{padding:12px 14px 12px;background:var(--bg);border-bottom:1px solid var(--line)}#dqc-focus{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;align-items:start;padding:0 0 11px;border-bottom:1px solid var(--line);margin-bottom:10px}.dqc-focus-kicker{grid-column:1/-1;font:700 9px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:1.2px;text-transform:lowercase;color:var(--acc)}.dqc-focus-name{font:600 13px/1.35 ui-sans-serif,system-ui,sans-serif;color:var(--ink);min-width:0;overflow-wrap:anywhere}.dqc-focus-meta{grid-column:1;font:10px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut);overflow-wrap:anywhere}.dqc-focus-go{grid-column:2;grid-row:2 / span 2;align-self:center;white-space:nowrap}#dqc-focus[data-state=clear] .dqc-focus-name{color:var(--mut)}.dqc-chart-head{font:700 9px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:1px;text-transform:lowercase;color:var(--dim);margin-bottom:8px;align-items:center}.dqc-chart-head b{color:var(--ink);font:600 10px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:0;text-transform:none}#dqc-doctor-open{font:600 9px/1 ui-sans-serif,system-ui,sans-serif;padding:5px 7px;border:1px solid var(--line);border-radius:3px;min-height:0}.dqc-chart-bar{height:6px;border-radius:0;background:#2a2f22;gap:1px}.dqc-chart-key{font:9px/1.3 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dim);letter-spacing:.2px;text-transform:lowercase}#dqc-chart > .dqc-chart-key{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:8px}#dqc-chart > .dqc-chart-key span{display:block;border-top:1px solid var(--line);padding-top:5px}#dqc-chart > .dqc-chart-key span:before{display:none}#dqc-chart > .dqc-chart-key b{display:block;font:600 15px/1.1 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--ink);letter-spacing:-.3px;margin-bottom:2px}#dqc-chart>.dqc-chart-key .dqc-filter b{font-size:22px}.dqc-filter{display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-height:44px;min-width:0;padding:6px 7px;border:1px solid transparent;border-radius:6px;background:transparent;color:var(--dim);font:inherit;text-align:left;cursor:pointer;text-transform:lowercase}.dqc-filter[aria-pressed=\"true\"]{background:var(--acc);border-color:var(--acc);color:#141610}.dqc-filter:focus-visible,.dqc-filter-reset:focus-visible{outline:2px solid #5b74ff;outline-offset:2px}.dqc-filter-state{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 8px;margin-top:5px;font:10px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dim);text-transform:lowercase}.dqc-hidden-filter[hidden],.dqc-hidden-reset[hidden],.dqc-claim-all[hidden]{display:none}.dqc-claim-all{color:#e3b567;border-color:#6d5930}.dqc-claim-all[data-armed=\"1\"]{background:#3a3020;color:#f0c27a}.dqc-sort,.dqc-ready-orbs,.dqc-filter-reset,.dqc-claim-all,.dqc-hidden-filter,.dqc-hidden-reset{min-height:24px;padding:2px 4px;border:1px solid var(--line);border-radius:4px;background:transparent;color:var(--dim);font:inherit;cursor:pointer;text-transform:lowercase}.dqc-sort[aria-pressed=\"true\"]{color:var(--ink);border-color:var(--dim)}.dqc-filter-reset{min-height:24px;padding:2px 6px;border:1px solid var(--line);border-radius:4px;background:transparent;color:var(--dim);font:inherit;cursor:pointer}.dqc-filter-reset[aria-pressed=\"true\"]{color:var(--ink);border-color:var(--dim)}@media(max-width:380px){#dqc-chart>.dqc-chart-key{grid-template-columns:repeat(2,minmax(0,1fr))}}.dqc-week{font:10px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut)}.dqc-week-bars i{background:var(--acc)}.dqc-mix{margin-top:10px;padding-top:9px;border-top:1px solid var(--line)}.dqc-mix .dqc-chart-key{display:flex;gap:4px 12px;margin-top:7px}.dqc-goal{border-top:1px solid var(--line);margin-top:8px;padding-top:6px;color:var(--mut);font:10px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace}.dqc-due{margin-top:10px;padding-top:9px;border-top:1px solid var(--line)}.dqc-due-row{grid-template-columns:64px 1fr 46px;gap:6px;font:9.5px/1.3 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut)}.dqc-due-track{height:3px;border-radius:0;background:#2a2f22}.dqc-due-work{border-radius:0;background:var(--acc)}.dqc-due-num b{font-size:10px}.dqc-month{margin-top:10px;padding-top:9px;border-top:1px solid var(--line)}.dqc-month-col b,.dqc-month-col span{color:var(--mut)}.dqc-month-col i{background:var(--acc);border-radius:0}" +
    "#dqc-body{padding:0 12px 2px}.dqc-card{border:0;border-bottom:1px solid var(--line);border-left:2px solid transparent;border-radius:0;background:transparent;padding:11px 2px 11px 10px;margin:0;gap:10px}.dqc-card.live{border-left-color:var(--acc);background:#191c14}.dqc-card.pinned{border-left-color:var(--acc)}.dqc-card.done{border-left-color:#6ea97a;background:transparent}.dqc-focus-hit{border-left-color:var(--acc)!important;background:#20251a!important}.dqc-icon{width:26px;height:26px;flex:0 0 26px;border-radius:0;background:transparent;border:1px solid var(--line);color:var(--mut)}.dqc-card.live .dqc-icon{background:transparent;color:var(--acc);border-color:var(--acc)}.dqc-card.done .dqc-icon{background:transparent;color:#8fd3a0;border-color:#3f5a45}.dqc-name{font:600 12px/1.4 ui-sans-serif,system-ui,sans-serif}.dqc-pill{float:right;border-radius:2px;border:1px solid var(--line);background:transparent;color:var(--mut);font:700 8.5px/1 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.7px;padding:3px 5px}.dqc-card.live .dqc-pill{background:transparent;color:var(--ink);border-color:var(--acc)}.dqc-card.done .dqc-pill{background:transparent;color:#8fd3a0;border-color:#3f5a45}.dqc-claim{background:transparent!important;color:#e3b567!important;border-color:#6d5930!important}.dqc-pause{background:transparent!important;color:var(--ink)!important;border-color:#5a5f50!important}.dqc-track{height:3px;border-radius:0;background:#2a2f22;margin-top:6px}.dqc-fill{border-radius:0;background:var(--acc);transition:transform 160ms ease-out,opacity 160ms ease-out}.dqc-card.done .dqc-fill{background:#6ea97a}.dqc-meta{font:9.5px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut);letter-spacing:0}.dqc-queue{padding:10px 14px;background:transparent;border-bottom:1px solid var(--line);font:10px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut)}.dqc-queue-head b{color:var(--ink);font-weight:600}.dqc-queue-item{border-radius:0;background:transparent;border:1px solid var(--line);padding:6px}.dqc-queue-item strong{font:600 10px/1.35 ui-sans-serif,system-ui,sans-serif;color:var(--ink)}.dqc-queue-item em{font:9px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut)}#dqc-log{border-radius:0;background:#0f110c;border:1px solid var(--line);font:10px/1.6 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut)}#dqc-foot{font:9px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dim)}#dqc-foot b{color:var(--mut)}.dqc-made{color:var(--dim)}.dqc-empty{padding:18px 6px;text-align:left}.dqc-empty b{display:block;font:600 12px/1.3 ui-sans-serif,system-ui,sans-serif;color:var(--ink)}.dqc-empty span{display:block;margin-top:4px;font:10px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut)}#dqc-bubble{border-radius:3px;border-color:var(--line);background:var(--raise);color:var(--ink);font:700 11px/1 ui-monospace,SFMono-Regular,Consolas,monospace}#dqc-bubble:hover{background:#252a1f}#dqc-doctor{background:var(--bg);padding:14px;text-transform:lowercase}#dqc-doctor h2{font:600 15px/1.3 Georgia,'Times New Roman',serif;color:var(--ink)}.dqc-doctor-row{border-top:1px solid var(--line);font:10px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut)}.dqc-doctor-row b{color:var(--ink)}#dqc-doctor-close{margin-top:12px}#dqc-stats{border-top:1px solid var(--line);margin-top:8px;padding-top:2px}#dqc-stats summary{cursor:pointer;min-height:32px;display:flex;align-items:center;gap:8px;font:700 9px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:1px;text-transform:lowercase;color:var(--mut);list-style:none}#dqc-stats summary::-webkit-details-marker{display:none}#dqc-stats summary:before{content:'+';color:var(--acc);font-size:14px;line-height:1}#dqc-stats[open] summary:before{content:'−'}#dqc-log{max-height:96px}#dqc-panel :focus-visible{outline:2px solid var(--acc);outline-offset:2px}#dqc-panel[data-theme=light]{--ink:#1f2219;--mut:#52574a;--dim:#6a7060;--line:#cdd2c1;--bg:#f7f6ef;--raise:#fcfbf5;--acc:#4b6b12}#dqc-panel[data-theme=light] .dqc-card.live{background:#eef1e4}#dqc-panel[data-theme=light] .dqc-focus-hit{background:#e9eedc!important}#dqc-panel[data-theme=light] .dqc-track,#dqc-panel[data-theme=light] .dqc-due-track{background:#dfe3d4}#dqc-panel[data-theme=light] #dqc-log{background:#eeeee6}#dqc-panel[data-theme=light] .dqc-btn:hover,#dqc-panel[data-theme=light] #dqc-bubble:hover{background:#e8ecdd}#dqc-panel[data-theme=light] #dqc-start{color:#f7f6ef}#dqc-panel[data-theme=light] .dqc-claim{color:#7a5410!important;border-color:#c9a86a!important}#dqc-panel[data-theme=light] .dqc-card.done .dqc-fill{background:#3f7a4e}#dqc-bubble[data-theme=light]{--line:#cdd2c1;--raise:#fcfbf5;--ink:#1f2219}#dqc-panel,#dqc-bubble{transition:opacity 160ms ease-out}#dqc-card,.dqc-pill{transition:opacity 160ms ease-out,transform 160ms ease-out}@media(prefers-reduced-motion:reduce){#dqc-panel,#dqc-bubble,#dqc-card,.dqc-pill,.dqc-fill,.dqc-card-hide,.dqc-btn{transition:none}}@media(max-width:359px){.dqc-pill{float:none;display:block;width:max-content;margin:0 0 4px}.dqc-name{font-size:11.5px}.dqc-due-row{grid-template-columns:54px 1fr 42px}#dqc-theme{display:none}}" +
    "#dqc-panel{font-size:13.5px;line-height:1.55}#dqc-panel header{padding:8px 14px}#dqc-panel header .dqc-btn{padding:6px 5px}#dqc-body{padding:2px 14px 4px}#dqc-card{padding:12px 4px 12px 12px;gap:11px}.dqc-name{font:600 13px/1.4 ui-sans-serif,system-ui,sans-serif}.dqc-pill{font:700 9.5px/1 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:0;text-transform:lowercase;padding:4px 6px}.dqc-meta{font:10.5px/1.55 ui-monospace,SFMono-Regular,Consolas,monospace}#dqc-log{font:10.5px/1.65 ui-monospace,SFMono-Regular,Consolas,monospace}#dqc-foot{font:10px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;padding:11px 14px 13px}.dqc-chart-head{font-size:11.5px}.dqc-btn{transition:transform 160ms ease-out,opacity 160ms ease-out,background-color 160ms ease-out}.dqc-btn:hover{transform:translateY(-1px)}.dqc-btn:active{transform:translateY(0) scale(.985)}.dqc-card{transition:transform 160ms ease-out,opacity 160ms ease-out}.dqc-card:hover{transform:translateY(-1px)}@media(prefers-reduced-motion:reduce){.dqc-btn,.dqc-card,.dqc-card-hide,.dqc-claim-all,.dqc-hidden-filter,.dqc-hidden-reset,.dqc-alert-toggle{transition:none}.dqc-btn:hover,.dqc-btn:active,.dqc-card:hover,.dqc-card-hide:hover,.dqc-card-pin:hover{transform:none}}.dqc-card-hide,.dqc-card-pin{margin-top:5px;padding:2px 6px;border:1px solid var(--line);border-radius:3px;background:transparent;color:var(--dim);font:9px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:0;text-transform:lowercase;cursor:pointer;transition:transform 160ms ease-out,opacity 160ms ease-out}.dqc-card-hide:hover,.dqc-card-pin:hover{color:var(--ink);border-color:var(--dim);transform:translateY(-1px)}.dqc-claim-all,.dqc-hidden-filter,.dqc-hidden-reset,.dqc-alert-toggle{transition:transform 160ms ease-out,opacity 160ms ease-out}@property --dqc-hue{syntax:'<number>';inherits:true;initial-value:95}@keyframes dqc-hue{from{--dqc-hue:0}to{--dqc-hue:360}}#dqc-panel[data-theme=rgb]{--dqc-hue:0;--ink:#e9e7dc;--mut:#a6aa98;--dim:#8a8f7c;--line:hsl(var(--dqc-hue) 34% 30%);--bg:#141610;--raise:#1a1d16;--acc:hsl(var(--dqc-hue) 78% 62%);animation:dqc-hue 9s linear infinite}#dqc-panel[data-theme=rgb] #dqc-title,#dqc-panel[data-theme=rgb] .dqc-focus-kicker{color:var(--acc)}#dqc-panel[data-theme=rgb] #dqc-start{background:var(--acc);border-color:var(--acc);color:#141610}#dqc-bubble[data-theme=rgb]{--dqc-hue:0;border-color:hsl(var(--dqc-hue) 78% 62%);color:hsl(var(--dqc-hue) 78% 62%);animation:dqc-hue 9s linear infinite}#dqc-upd-note{position:absolute;right:12px;top:60px;z-index:4;width:min(296px,calc(100% - 24px));background:var(--raise);border:1px solid var(--line);border-radius:4px;padding:9px 10px;font:10px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:0;text-transform:none;color:var(--mut)}#dqc-upd-note b{display:block;color:var(--ink);font-weight:600;margin-bottom:4px}#dqc-upd-note ul{margin:0 0 6px;padding-left:14px}#dqc-upd-note li{margin:0 0 2px}#dqc-upd-open{color:var(--acc);text-decoration:underline;text-underline-offset:2px}#dqc-foot [data-save],#dqc-foot [data-pace],#dqc-foot [data-copy-csv],#dqc-foot [data-prefs]{cursor:pointer;color:var(--mut)}#dqc-foot [data-save]:hover,#dqc-foot [data-pace]:hover,#dqc-foot [data-copy-csv]:hover,#dqc-foot [data-prefs]:hover{color:var(--acc)}#dqc-prefs{position:absolute;inset:0;z-index:3;background:var(--bg,#17191f);padding:14px;overflow:auto;display:flex;flex-direction:column;gap:8px}#dqc-prefs[hidden]{display:none}#dqc-prefs h2{font:600 14px/1.3 Georgia,'Times New Roman',serif;color:var(--ink,#e6e8ee);margin:0;text-transform:lowercase}#dqc-prefs-text{width:100%;box-sizing:border-box;min-height:180px;flex:1 1 auto;resize:vertical;border:1px solid var(--line,#2e333d);border-radius:4px;background:#111319;color:#d9dde6;font:10px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;padding:7px;text-transform:none}#dqc-prefs-actions{display:flex;gap:6px;justify-content:flex-end}#dqc-prefs-text:focus-visible,#dqc-prefs .dqc-btn:focus-visible{outline:2px solid #8fa2ff;outline-offset:2px}#dqc-history{position:absolute;inset:0;z-index:3;background:var(--bg,#17191f);padding:14px;overflow:auto;display:flex;flex-direction:column;gap:8px}#dqc-history[hidden]{display:none}#dqc-history h2{font:600 14px/1.3 Georgia,'Times New Roman',serif;color:var(--ink,#e6e8ee);margin:0;text-transform:lowercase}#dqc-history-actions{display:flex;gap:6px;justify-content:flex-end}#dqc-history-list{flex:1 1 auto;display:flex;flex-direction:column;gap:6px;min-height:0}#dqc-history .dqc-meta{font:11px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--mut,#8e96a6)}.dqc-history-row{display:flex;flex-direction:column;gap:2px;padding:7px 9px;border:1px solid var(--line,#2e333d);border-radius:5px;background:var(--card,#1d2027)}.dqc-history-name{font:600 11px/1.35 ui-sans-serif,system-ui,sans-serif;color:var(--ink,#e6e8ee);overflow-wrap:anywhere}.dqc-history-meta{font:10px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut,#8e96a6)}#dqc-history .dqc-btn:focus-visible{outline:2px solid #8fa2ff;outline-offset:2px}@media(prefers-reduced-motion:reduce){#dqc-panel[data-theme=rgb],#dqc-bubble[data-theme=rgb]{animation:none;--dqc-hue:95}}.dqc-name-row{margin-top:6px}.dqc-name-input{display:block;width:100%;box-sizing:border-box;min-height:26px;padding:4px 7px;border:1px solid var(--line);border-radius:4px;background:transparent;color:var(--ink);font:10px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:0;text-transform:none}.dqc-name-input::placeholder{color:var(--dim);text-transform:lowercase}.dqc-name-input:focus-visible{outline:2px solid #5b74ff;outline-offset:2px}.dqc-name-row{display:flex;flex-wrap:wrap;gap:4px;align-items:center}.dqc-name-input{flex:1 1 140px;width:auto;min-width:0}.dqc-type-filter,.dqc-select-all,.dqc-reward-filter,.dqc-min-orbs,.dqc-auto-filter,.dqc-fit-filter,.dqc-hide-done{min-height:26px;padding:2px 6px;border:1px solid var(--line);border-radius:4px;background:transparent;color:var(--dim);font:10px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:0;text-transform:lowercase;cursor:pointer}.dqc-type-filter:hover,.dqc-select-all:hover,.dqc-reward-filter:hover,.dqc-min-orbs:hover,.dqc-auto-filter:hover,.dqc-fit-filter:hover,.dqc-hide-done:hover{color:var(--ink)}.dqc-type-filter[aria-pressed=\"true\"],.dqc-select-all[aria-pressed=\"true\"],.dqc-reward-filter[aria-pressed=\"true\"],.dqc-min-orbs[aria-pressed=\"true\"],.dqc-auto-filter[aria-pressed=\"true\"],.dqc-fit-filter[aria-pressed=\"true\"],.dqc-hide-done[aria-pressed=\"true\"]{color:var(--ink);border-color:var(--dim)}.dqc-select-all[hidden]{display:none}#dqc-panel[data-density=compact] #dqc-log,#dqc-panel[data-density=compact] #dqc-stats{display:none}#dqc-panel[data-density=compact] .dqc-card{padding-top:7px;padding-bottom:7px}#dqc-panel[data-density=compact] #dqc-body{padding-top:0}.dqc-card-detail{background:none;border:0;padding:0 2px;margin-left:4px;color:var(--mut);font:9px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:0;text-transform:lowercase;cursor:pointer;text-decoration:underline;text-underline-offset:2px}.dqc-card-detail:hover{color:var(--ink)}.dqc-detail{margin-top:6px;padding:6px 7px;border-left:2px solid var(--line);background:var(--bg);color:var(--mut);font:10px/1.55 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:0;text-transform:none;overflow-wrap:anywhere}#dqc-keys{flex:1 1 100%;border-top:1px dashed var(--line);padding-top:6px;margin-top:2px;display:grid;gap:2px;color:var(--mut);text-transform:none;letter-spacing:0}#dqc-keys[hidden]{display:none}#dqc-keys b{color:var(--ink);font-weight:600}#dqc-foot [data-keys]{cursor:pointer;color:var(--mut)}#dqc-foot [data-keys]:hover{color:var(--ink)}#dqc-foot [data-budget]{cursor:pointer;color:var(--mut)}#dqc-foot [data-budget]:hover{color:var(--acc)}.dqc-budget{margin-top:10px;padding-top:9px;border-top:1px solid var(--line)}.dqc-budget[hidden]{display:none}.dqc-budget-bar{display:flex;height:4px;background:#2a2f22;overflow:hidden;margin-top:6px}.dqc-budget-bar span{display:block;height:100%;width:0}.dqc-budget-bar span{transition:transform 180ms ease-out,opacity 180ms ease-out}#dqc-panel[data-apply=1] .dqc-budget-bar{box-shadow:inset 2px 0 0 var(--acc)}@keyframes dqc-rise{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}.dqc-card.dqc-rise{animation:dqc-rise 180ms ease-out both}.dqc-next{display:block;flex:1 1 100%;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;animation:dqc-rise 180ms ease-out both;color:#8e96a6}@media(prefers-reduced-motion:reduce){.dqc-budget-bar span{transition:none}.dqc-card.dqc-rise,.dqc-next{animation:none}}.dqc-budget-bar [data-budget-seg=fit]{background:var(--acc)}.dqc-budget-bar [data-budget-seg=over]{background:#e0a54a}.dqc-budget[data-late=\"1\"] [data-budget-count]{color:#f0c27a}.dqc-budget-line{margin-top:5px;font:10px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut)}#dqc-panel[data-mode=simple] #dqc-chart,#dqc-panel[data-mode=simple] #dqc-log,#dqc-panel[data-mode=simple] #dqc-queue{display:none}#dqc-panel[data-mode=simple] #dqc-foot>:not([data-count]):not([data-next-deadline]):not([data-closing]):not([data-split]):not([data-timeleft]):not([data-history]):not([data-orbtoday]):not([data-streak]):not([data-orbsleft]):not([data-helpline]):not([data-ready]):not([data-balance]){display:none}#dqc-deadline[data-alert=\"1\"]{color:#f59e0b}#dqc-panel[data-mode=advanced] #dqc-chart{animation:dqc-rise 160ms ease-out both}@media(prefers-reduced-motion:reduce){#dqc-panel[data-mode=advanced] #dqc-chart{animation:none}}@media(max-width:380px){#dqc-actions{gap:2px}.dqc-btn{padding:6px 3px;font-size:9px}}";
  const SKIN = `#dqc-panel{--ink:#edf2f8;--mut:#a7b4c6;--dim:#7e8da2;--line:#2a3647;--line-soft:#1f2a38;--bg:#0f141b;--raise:#151c26;--card:#18212d;--hover:#1e2938;--card-hover:#1b2634;--acc:#5ad1c0;--acc-hi:#72e2d2;--acc-ink:#04211d;--acc-bg:rgba(90,209,192,.12);--gold:#f0bd63;--gold-ink:#1d1404;--gold-bg:rgba(240,189,99,.12);--green:#7fe0a6;--green-bg:rgba(127,224,166,.12);--blue:#82b8ff;--blue-bg:rgba(130,184,255,.12);--red:#ff9d9d;--red-bg:rgba(255,157,157,.12);color-scheme:dark;color:var(--ink);font:13px/1.5 ui-sans-serif,system-ui,"Segoe UI Variable Text","Segoe UI",sans-serif;background:var(--bg);border:1px solid var(--line);border-radius:12px;box-shadow:0 18px 44px rgba(0,0,0,.42),0 2px 8px rgba(0,0,0,.3)}#dqc-panel[data-theme=light]{--ink:#17212d;--mut:#4b5a6d;--dim:#5c6c80;--line:#d3dbe5;--line-soft:#e4eaf1;--bg:#f3f5f8;--raise:#ffffff;--card:#ffffff;--hover:#eef2f6;--card-hover:#f8fafc;--acc:#0f766e;--acc-hi:#0b5f59;--acc-ink:#ffffff;--acc-bg:rgba(15,118,110,.10);--gold:#946200;--gold-ink:#ffffff;--gold-bg:rgba(148,98,0,.10);--green:#1c7a4c;--green-bg:rgba(28,122,76,.10);--blue:#1d5fa8;--blue-bg:rgba(29,95,168,.10);--red:#b42318;--red-bg:rgba(180,35,24,.08);color-scheme:light;box-shadow:0 18px 44px rgba(15,23,42,.16),0 2px 8px rgba(15,23,42,.08)}#dqc-panel[data-theme=rgb]{--ink:#edf2f8;--mut:#a7b4c6;--dim:#7e8da2;--line:hsl(var(--dqc-hue) 38% 32%);--line-soft:#1f2a38;--bg:#0f141b;--raise:#151c26;--card:#18212d;--hover:#1e2938;--card-hover:#1b2634;--acc:hsl(var(--dqc-hue) 78% 64%);--acc-hi:hsl(var(--dqc-hue) 78% 70%);--acc-ink:#06141a;--acc-bg:hsl(var(--dqc-hue) 78% 64% / .12);--gold:#f0bd63;--gold-ink:#1d1404;--gold-bg:rgba(240,189,99,.12);--green:#7fe0a6;--green-bg:rgba(127,224,166,.12);--blue:#82b8ff;--blue-bg:rgba(130,184,255,.12);--red:#ff9d9d;--red-bg:rgba(255,157,157,.12)}#dqc-panel header{position:relative;padding:10px 12px 9px;background:var(--raise);border-bottom:1px solid var(--line);gap:8px}#dqc-logo{width:30px;height:30px;flex:0 0 30px;border-radius:9px;background:var(--acc);border:1px solid var(--acc);color:var(--acc-ink)}#dqc-title{font-family:Georgia,'Iowan Old Style','Palatino Linotype','Times New Roman',serif;font-size:16.5px;font-weight:600;letter-spacing:-.1px;line-height:1.15;color:var(--ink)}#dqc-panel header>div:nth-child(2)>div{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:2px}#dqc-ver{display:inline-block;font:600 9.5px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.2px;color:var(--dim);text-decoration:none;padding:0 5px;border:1px solid var(--line);border-radius:4px;background:var(--bg)}#dqc-ver:hover{color:var(--ink);border-color:var(--dim)}#dqc-deadline{display:inline-block;margin-left:0;font:600 10px/1.4 ui-sans-serif,system-ui,sans-serif;letter-spacing:0;color:var(--gold)}#dqc-deadline:before{content:'';display:inline-block;width:5px;height:5px;border-radius:50%;background:currentColor;margin-right:5px;vertical-align:1px}#dqc-deadline[data-soon="1"]:before,#dqc-deadline[data-alert="1"]:before{animation:dqc-pulse 1.4s ease-in-out infinite}#dqc-actions{gap:4px;flex-wrap:wrap;align-items:center}.dqc-btn{border-radius:7px;padding:0 6px;min-height:28px;font:600 10px/1 ui-sans-serif,system-ui,"Segoe UI",sans-serif;letter-spacing:0;text-transform:lowercase;background:var(--card);border:1px solid var(--line);color:var(--ink);transition:background-color 140ms ease-out,border-color 140ms ease-out,color 140ms ease-out,transform 140ms ease-out}.dqc-btn:hover{background:var(--hover);border-color:var(--dim);transform:translateY(-1px)}.dqc-btn:active{transform:translateY(0) scale(.98)}.dqc-btn:disabled{opacity:.42;cursor:default;transform:none}#dqc-start{background:var(--acc);border-color:var(--acc);color:var(--acc-ink);font-weight:700;padding:0 10px}#dqc-start:hover{background:var(--acc-hi);border-color:var(--acc-hi)}#dqc-start:disabled{opacity:1;background:var(--acc-bg);border-color:var(--acc);color:var(--acc);cursor:default}#dqc-start:disabled:before{content:'';display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--acc);margin-right:5px;vertical-align:1px;animation:dqc-pulse 1.4s ease-in-out infinite}#dqc-stop{background:transparent;border-color:var(--line);color:var(--ink)}#dqc-stop:not(:disabled){background:var(--red-bg);border-color:var(--red);color:var(--red)}#dqc-stop:not(:disabled):hover{background:var(--red-bg);border-color:var(--red);color:var(--red)}#dqc-copy,#dqc-diag,#dqc-hide{background:transparent;border-color:transparent;color:var(--mut);padding:0 6px}#dqc-copy:hover,#dqc-diag:hover,#dqc-hide:hover{background:var(--card);border-color:var(--line);color:var(--ink)}#dqc-theme,#dqc-mode{background:transparent;border-color:var(--line);color:var(--mut);padding:0 6px}#dqc-theme:hover,#dqc-mode:hover{background:var(--card);border-color:var(--dim);color:var(--ink)}#dqc-theme[aria-pressed="true"],#dqc-mode[aria-pressed="true"]{background:var(--acc-bg);border-color:var(--acc);color:var(--acc)}#dqc-hide{margin-left:auto}#dqc-upd{display:inline-block;margin-left:0;color:var(--acc);font:700 9.5px/1.2 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.2px;text-transform:lowercase;text-decoration:underline;text-underline-offset:2px}#dqc-upd-note{position:absolute;right:12px;top:100%;margin-top:6px;z-index:4;width:min(300px,calc(100% - 24px));background:var(--raise);border:1px solid var(--line);border-radius:10px;padding:12px;font:11px/1.55 ui-sans-serif,system-ui,sans-serif;letter-spacing:0;text-transform:none;color:var(--mut);box-shadow:0 12px 32px rgba(0,0,0,.35)}#dqc-upd-note b{display:block;color:var(--ink);font-weight:600;margin-bottom:6px}#dqc-upd-note ul{margin:0 0 8px;padding-left:16px}#dqc-upd-note li{margin:0 0 3px}#dqc-upd-open,#dqc-upd-get{color:var(--acc);font-weight:600;text-decoration:underline;text-underline-offset:2px}#dqc-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;display:flex;flex-direction:column;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--line) transparent}#dqc-chart,#dqc-queue,#dqc-log{flex:0 0 auto}#dqc-chart{padding:12px 14px 14px;background:var(--bg);border-bottom:1px solid var(--line)}#dqc-focus{background:var(--card);border:1px solid var(--line);border-left:3px solid var(--acc);border-radius:8px;padding:10px 12px;margin-bottom:12px;gap:2px 10px}#dqc-focus[data-state=clear]{border-left-color:var(--line)}.dqc-focus-kicker{font:700 10px/1.2 ui-sans-serif,system-ui,sans-serif;letter-spacing:.6px;text-transform:lowercase;color:var(--acc)}#dqc-focus[data-state=clear] .dqc-focus-kicker{color:var(--dim)}.dqc-focus-name{font:600 14px/1.35 ui-sans-serif,system-ui,sans-serif;color:var(--ink)}#dqc-focus[data-state=clear] .dqc-focus-name{color:var(--mut)}.dqc-focus-meta{font:11px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--mut)}.dqc-focus-go{background:var(--acc);border-color:var(--acc);color:var(--acc-ink);font-weight:700;min-height:30px;padding:0 12px}.dqc-focus-go:hover{background:var(--acc-hi);border-color:var(--acc-hi)}.dqc-chart-head{font:600 10.5px/1.2 ui-sans-serif,system-ui,sans-serif;letter-spacing:.3px;text-transform:lowercase;color:var(--dim);margin-bottom:8px;align-items:center}.dqc-chart-head b{color:var(--ink);font:600 11px/1.2 ui-sans-serif,system-ui,sans-serif;letter-spacing:0;text-transform:none}#dqc-doctor-open{font:600 10.5px/1 ui-sans-serif,system-ui,sans-serif;padding:0 8px;min-height:26px;border:1px solid var(--line);border-radius:6px;background:transparent;color:var(--mut)}#dqc-doctor-open:hover{color:var(--ink);border-color:var(--dim);background:var(--card)}#dqc-chart .dqc-meta{font:11px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--mut)}.dqc-chart-bar{height:8px;border-radius:999px;background:var(--line-soft);gap:2px;margin-top:8px}.dqc-chart-bar [data-seg="done"]{background:var(--green)}.dqc-chart-bar [data-seg="ready"]{background:var(--gold)}.dqc-chart-bar [data-seg="running"]{background:var(--acc)}.dqc-chart-bar [data-seg="waiting"]{background:#4a5a70}.dqc-chart-bar [data-mixseg="video"]{background:var(--acc)}.dqc-chart-bar [data-mixseg="game"]{background:var(--gold)}.dqc-chart-bar [data-mixseg="other"]{background:var(--blue)}#dqc-chart>.dqc-chart-key{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:8px;font:600 10px/1.2 ui-sans-serif,system-ui,sans-serif;color:var(--mut);letter-spacing:0;text-transform:lowercase}#dqc-chart>.dqc-chart-key span{display:block;border:1px solid var(--line);border-radius:8px;padding:8px 8px 7px;background:var(--card)}#dqc-chart>.dqc-chart-key span:before{display:none}#dqc-chart>.dqc-chart-key b{display:block;font:600 20px/1 ui-sans-serif,system-ui,sans-serif;color:var(--ink);letter-spacing:-.3px;margin-bottom:3px}#dqc-chart>.dqc-chart-key .dqc-filter{display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-height:56px;min-width:0;padding:8px 8px 7px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--mut);font:600 10px/1.2 ui-sans-serif,system-ui,sans-serif;text-align:left;cursor:pointer;text-transform:lowercase;transition:background-color 140ms ease-out,border-color 140ms ease-out,color 140ms ease-out}#dqc-chart>.dqc-chart-key .dqc-filter:hover{border-color:var(--dim);color:var(--ink)}#dqc-chart>.dqc-chart-key .dqc-filter[aria-pressed="true"]{background:var(--acc);border-color:var(--acc);color:var(--acc-ink)}#dqc-chart>.dqc-chart-key .dqc-filter[aria-pressed="true"] b{color:var(--acc-ink)}.dqc-filter-state{display:flex;align-items:center;justify-content:flex-start;flex-wrap:wrap;gap:5px;margin-top:8px;font:10.5px/1.4 ui-sans-serif,system-ui,sans-serif;color:var(--dim);text-transform:lowercase}.dqc-filter-state [data-filter-state]{flex:1 1 100%;color:var(--mut)}.dqc-sort,.dqc-ready-orbs,.dqc-filter-reset,.dqc-claim-all,.dqc-hidden-filter,.dqc-hidden-reset{min-height:26px;padding:0 8px;border:1px solid var(--line);border-radius:6px;background:var(--card);color:var(--mut);font:600 10.5px/1 ui-sans-serif,system-ui,sans-serif;cursor:pointer;text-transform:lowercase;transition:background-color 140ms ease-out,border-color 140ms ease-out,color 140ms ease-out}.dqc-sort:hover,.dqc-ready-orbs:hover,.dqc-filter-reset:hover,.dqc-claim-all:hover,.dqc-hidden-filter:hover,.dqc-hidden-reset:hover{color:var(--ink);border-color:var(--dim)}.dqc-sort[aria-pressed="true"],.dqc-filter-reset[aria-pressed="true"],.dqc-hidden-filter[aria-pressed="true"]{color:var(--acc);border-color:var(--acc);background:var(--acc-bg)}.dqc-ready-orbs[data-state="ready"]{color:var(--gold);border-color:var(--gold);background:var(--gold-bg)}.dqc-claim-all{color:var(--gold);border-color:var(--gold);background:var(--gold-bg)}.dqc-claim-all[data-armed="1"]{background:var(--gold);border-color:var(--gold);color:var(--gold-ink);font-weight:700}.dqc-claim-all:disabled{opacity:.55;cursor:default}.dqc-name-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px}.dqc-name-input{flex:1 1 140px;width:auto;min-width:0;min-height:30px;padding:0 9px;border:1px solid var(--line);border-radius:7px;background:var(--card);color:var(--ink);font:11.5px/1.4 ui-sans-serif,system-ui,sans-serif;letter-spacing:0;text-transform:none}.dqc-name-input::placeholder{color:var(--dim);text-transform:lowercase}.dqc-name-input:focus-visible{outline:2px solid var(--acc);outline-offset:1px;border-color:var(--acc)}.dqc-type-filter,.dqc-select-all,.dqc-reward-filter,.dqc-min-orbs,.dqc-auto-filter,.dqc-fit-filter,.dqc-hide-done{min-height:28px;padding:0 8px;border:1px solid var(--line);border-radius:6px;background:transparent;color:var(--mut);font:600 10.5px/1 ui-sans-serif,system-ui,sans-serif;letter-spacing:0;text-transform:lowercase;cursor:pointer;transition:background-color 140ms ease-out,border-color 140ms ease-out,color 140ms ease-out}.dqc-type-filter:hover,.dqc-select-all:hover,.dqc-reward-filter:hover,.dqc-min-orbs:hover,.dqc-auto-filter:hover,.dqc-fit-filter:hover,.dqc-hide-done:hover{color:var(--ink);border-color:var(--dim);background:var(--card)}.dqc-type-filter[aria-pressed="true"],.dqc-select-all[aria-pressed="true"],.dqc-reward-filter[aria-pressed="true"],.dqc-min-orbs[aria-pressed="true"],.dqc-auto-filter[aria-pressed="true"],.dqc-fit-filter[aria-pressed="true"],.dqc-hide-done[aria-pressed="true"]{color:var(--acc);border-color:var(--acc);background:var(--acc-bg)}#dqc-stats{border-top:1px solid var(--line);margin-top:10px;padding-top:2px}#dqc-stats summary{min-height:34px;display:flex;align-items:center;gap:8px;font:600 10.5px/1.2 ui-sans-serif,system-ui,sans-serif;letter-spacing:.3px;text-transform:lowercase;color:var(--mut);cursor:pointer;list-style:none}#dqc-stats summary:hover{color:var(--ink)}#dqc-stats summary:before{content:'+';color:var(--acc);font-size:14px;line-height:1}#dqc-stats[open] summary:before{content:'−'}.dqc-week{display:flex;align-items:center;gap:8px;margin-top:7px;font:11px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--mut)}.dqc-week-bars{display:flex;align-items:flex-end;gap:3px;height:16px}.dqc-week-bars i{display:block;width:6px;background:var(--acc);border-radius:2px 2px 0 0}.dqc-mix{margin-top:12px;padding-top:10px;border-top:1px solid var(--line-soft)}.dqc-mix .dqc-chart-key{display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:8px;font:10.5px/1.4 ui-sans-serif,system-ui,sans-serif;color:var(--mut)}.dqc-mix .dqc-chart-key span:before{content:'';display:inline-block;width:7px;height:7px;border-radius:2px;margin-right:5px;vertical-align:1px}.dqc-mix .dqc-chart-key [data-mixkey="video"]:before{background:var(--acc)}.dqc-mix .dqc-chart-key [data-mixkey="game"]:before{background:var(--gold)}.dqc-mix .dqc-chart-key [data-mixkey="other"]:before{background:var(--blue)}.dqc-goal{display:block;width:100%;border:0;border-top:1px solid var(--line-soft);background:transparent;color:var(--mut);font:11px/1.5 ui-sans-serif,system-ui,sans-serif;text-align:left;padding:8px 0 2px;margin-top:8px;cursor:pointer}.dqc-goal:hover{color:var(--acc)}.dqc-due{margin-top:12px;padding-top:10px;border-top:1px solid var(--line-soft)}.dqc-due-rows{display:grid;gap:5px;margin-top:7px}.dqc-due-row{display:grid;grid-template-columns:84px 1fr 48px;gap:8px;align-items:center;font:10.5px/1.3 ui-sans-serif,system-ui,sans-serif;color:var(--mut)}.dqc-due-track{height:4px;background:var(--line-soft);border-radius:999px;overflow:hidden}.dqc-due-work{display:block;height:100%;background:var(--acc);border-radius:999px}.dqc-due-row[data-plan=fits] .dqc-due-work{background:var(--green)}.dqc-due-row[data-plan=late] .dqc-due-work{background:var(--gold)}.dqc-due-row[data-plan=manual] .dqc-due-work{background:var(--dim)}.dqc-due-num b{display:block;color:var(--ink);font:600 11px/1.2 ui-sans-serif,system-ui,sans-serif}.dqc-due-num em{display:block;color:var(--dim);font:10px/1.2 ui-sans-serif,system-ui,sans-serif;font-style:normal}.dqc-due-row[data-plan=late] .dqc-due-num em{color:var(--gold)}.dqc-month{margin-top:12px;padding-top:10px;border-top:1px solid var(--line-soft)}.dqc-month-bars{display:flex;align-items:flex-end;gap:10px;height:56px}.dqc-month-col b{font:600 11px/1 ui-sans-serif,system-ui,sans-serif;color:var(--ink)}.dqc-month-col i{display:block;width:100%;max-width:42px;background:var(--acc);border-radius:3px 3px 0 0}.dqc-month-col span{font:10px/1 ui-sans-serif,system-ui,sans-serif;color:var(--dim)}.dqc-budget{margin-top:12px;padding-top:10px;border-top:1px solid var(--line)}.dqc-budget-bar{display:flex;height:6px;background:var(--line-soft);border-radius:999px;overflow:hidden;gap:2px;margin-top:7px}.dqc-budget-bar [data-budget-seg=fit]{background:var(--acc)}.dqc-budget-bar [data-budget-seg=over]{background:var(--gold)}.dqc-budget-line{margin-top:6px;font:11px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--mut)}.dqc-inline{background:none;border:0;padding:0;margin-top:6px;font:600 10.5px/1.4 ui-sans-serif,system-ui,sans-serif;color:var(--acc);text-decoration:underline;text-underline-offset:2px;cursor:pointer}.dqc-inline:hover{color:var(--acc-hi)}#dqc-body{display:contents}#dqc-body>[data-list]{display:block;padding:2px 12px 4px}.dqc-card{align-items:flex-start;border:0;border-bottom:1px solid var(--line-soft);border-left:3px solid transparent;border-radius:0;background:transparent;padding:11px 4px 11px 9px;margin:0;gap:9px;transition:background-color 140ms ease-out}.dqc-card:hover{background:var(--card-hover)}.dqc-card.live{border-left-color:var(--acc);background:var(--acc-bg)}.dqc-card.live:hover{background:var(--acc-bg)}.dqc-card.ready{border-left-color:var(--gold);background:var(--gold-bg)}.dqc-card.ready:hover{background:var(--gold-bg)}.dqc-card.done{border-left-color:var(--green);background:transparent}.dqc-card.pinned{border-left-color:var(--gold)}.dqc-card.live.pinned{border-left-color:var(--acc)}.dqc-focus-hit{border-left-color:var(--acc)!important;background:var(--acc-bg)!important}.dqc-pick{width:16px;height:16px;margin:2px 0 0;accent-color:var(--acc);cursor:pointer}.dqc-icon{width:28px;height:28px;flex:0 0 28px;border-radius:8px;background:var(--card);border:1px solid var(--line);color:var(--mut)}.dqc-card.live .dqc-icon{background:var(--acc-bg);border-color:var(--acc);color:var(--acc)}.dqc-card.ready .dqc-icon{background:var(--gold-bg);border-color:var(--gold);color:var(--gold)}.dqc-card.done .dqc-icon{background:var(--green-bg);border-color:var(--green);color:var(--green)}.dqc-main{flex:1;min-width:0;padding-right:2px}.dqc-name{font:600 13px/1.4 ui-sans-serif,system-ui,sans-serif;color:var(--ink);white-space:normal;overflow-wrap:anywhere}.dqc-pill{float:right;margin-left:8px;border-radius:4px;border:1px solid var(--line);background:var(--card);color:var(--mut);font:700 9.5px/1 ui-sans-serif,system-ui,sans-serif;letter-spacing:.2px;text-transform:lowercase;padding:3px 6px}.dqc-pill:before{content:'';display:inline-block;width:5px;height:5px;border-radius:50%;background:currentColor;margin-right:5px;vertical-align:1px}.dqc-card.live .dqc-pill{background:var(--acc-bg);color:var(--acc);border-color:var(--acc)}.dqc-card.live .dqc-pill:before{animation:dqc-pulse 1.4s ease-in-out infinite}.dqc-card.ready .dqc-pill{background:var(--gold-bg);color:var(--gold);border-color:var(--gold)}.dqc-card.done .dqc-pill{background:var(--green-bg);color:var(--green);border-color:var(--green)}.dqc-claim{background:var(--gold-bg)!important;color:var(--gold)!important;border-color:var(--gold)!important}.dqc-pause{background:var(--card)!important;color:var(--ink)!important;border-color:var(--dim)!important}.dqc-pill[data-id]{cursor:pointer}.dqc-pill[data-id]:hover{border-color:var(--ink)}.dqc-track{height:4px;border-radius:999px;background:var(--line-soft);margin-top:7px;overflow:hidden}.dqc-fill{border-radius:999px;background:var(--acc);transition:width 240ms ease-out,background-color 160ms ease-out}.dqc-card.ready .dqc-fill{background:var(--gold)}.dqc-card.done .dqc-fill{background:var(--green)}.dqc-meta{font:11px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--mut);letter-spacing:0;margin-top:5px}.dqc-card-pin,.dqc-card-hide,.dqc-card-detail{display:inline-flex;align-items:center;min-height:22px;margin:6px 4px 0 0;padding:0 6px;border:1px solid transparent;border-radius:5px;background:transparent;color:var(--dim);font:600 10px/1 ui-sans-serif,system-ui,sans-serif;letter-spacing:0;text-transform:lowercase;cursor:pointer;text-decoration:none;transition:background-color 140ms ease-out,border-color 140ms ease-out,color 140ms ease-out}.dqc-card-pin:hover,.dqc-card-hide:hover,.dqc-card-detail:hover{color:var(--ink);border-color:var(--line);background:var(--card)}.dqc-detail{margin-top:8px;padding:8px 10px;border-left:2px solid var(--acc);border-radius:0 6px 6px 0;background:var(--bg);color:var(--mut);font:11px/1.55 ui-sans-serif,system-ui,sans-serif;letter-spacing:0;text-transform:none;overflow-wrap:anywhere}.dqc-empty{padding:28px 12px;text-align:center}.dqc-empty b{display:block;font:600 13px/1.35 ui-sans-serif,system-ui,sans-serif;color:var(--ink)}.dqc-empty span{display:block;margin-top:5px;font:11.5px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--mut)}.dqc-empty .dqc-filter-reset{margin-top:10px}.dqc-queue{padding:12px 14px;background:var(--bg);border-bottom:1px solid var(--line);font:11px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--mut)}.dqc-queue-head{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;font:600 10.5px/1.2 ui-sans-serif,system-ui,sans-serif;letter-spacing:.3px;color:var(--dim)}.dqc-queue-head b{color:var(--ink);font-weight:600}.dqc-queue-row{display:grid;gap:6px;overflow:visible}.dqc-queue-item{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0;padding:7px 9px;border:1px solid var(--line);border-radius:7px;background:var(--card)}.dqc-queue-item strong{display:block;flex:1 1 auto;min-width:0;color:var(--ink);font:600 11.5px/1.35 ui-sans-serif,system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dqc-queue-item em{display:block;flex:0 0 auto;margin-top:0;padding:3px 6px;border:1px solid var(--line);border-radius:4px;background:var(--bg);color:var(--mut);font:700 9.5px/1 ui-sans-serif,system-ui,sans-serif;font-style:normal;white-space:nowrap}.dqc-queue-item[data-state=RUNNING] em{color:var(--acc);border-color:var(--acc);background:var(--acc-bg)}.dqc-queue-item[data-state=CLAIM] em{color:var(--gold);border-color:var(--gold);background:var(--gold-bg)}.dqc-queue-item[data-state=DONE] em{color:var(--green);border-color:var(--green);background:var(--green-bg)}.dqc-queue-item[data-state=PAUSED] em{color:var(--ink);border-color:var(--dim)}#dqc-log{margin:10px 14px 12px;padding:10px 12px;max-height:120px;border-radius:8px;background:#0a0f15;border:1px solid var(--line);font:11px/1.65 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--mut);overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--line) transparent}#dqc-log .ok{color:var(--green)}#dqc-log .err{color:var(--red)}#dqc-log .warn{color:var(--gold)}#dqc-log .time{color:var(--dim)}#dqc-foot{padding:10px 14px 12px;background:var(--raise);border-top:1px solid var(--line);font:11px/1.4 ui-sans-serif,system-ui,sans-serif;color:var(--mut);letter-spacing:0;display:flex;flex-wrap:wrap;gap:3px 10px;align-items:center;justify-content:flex-start}#dqc-foot [data-count]{order:1;flex:1 1 100%;min-width:0;font:600 11.5px/1.4 ui-sans-serif,system-ui,sans-serif;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#dqc-foot .dqc-next,#dqc-foot [data-orbsleft]{order:2;flex:1 1 calc(50% - 5px);min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--mut);font:11px/1.4 ui-sans-serif,system-ui,sans-serif}#dqc-foot [data-next-deadline],#dqc-foot [data-closing]{flex-basis:100%;white-space:normal;overflow:visible;text-overflow:clip}#dqc-foot [data-closing][data-soon="1"]{color:var(--gold)}#dqc-foot [data-ready][data-ready-count]:not([data-ready-count="0"]){color:var(--gold);font-weight:600}#dqc-foot [data-orbtoday]:not([data-orbs="0"]){color:var(--green)}#dqc-foot [data-streak]:not([data-days="0"]){color:var(--ink)}#dqc-foot [data-split][data-read=error]{color:var(--red);cursor:pointer;text-decoration:underline;text-underline-offset:2px}#dqc-foot [data-split][data-read=empty]{color:var(--dim)}#dqc-tools{order:3;flex:1 1 100%;display:flex;flex-wrap:nowrap;gap:4px;overflow-x:auto;overflow-y:hidden;padding:1px 0 4px}#dqc-tools::-webkit-scrollbar{height:4px}#dqc-tools::-webkit-scrollbar-thumb{background:var(--line);border-radius:2px}#dqc-tools::-webkit-scrollbar-track{background:transparent}#dqc-tools [role="button"],#dqc-tools [data-density-toggle],#dqc-tools [data-alert-toggle],#dqc-tools [data-pace],#dqc-tools [data-budget],#dqc-tools [data-prefs],#dqc-tools [data-history-open],#dqc-foot [data-keys]{order:3;flex:0 0 auto;display:inline-flex;align-items:center;min-height:24px;padding:0 7px;border:1px solid var(--line);border-radius:5px;background:var(--card);color:var(--mut);font:600 10px/1 ui-sans-serif,system-ui,sans-serif;cursor:pointer;white-space:nowrap;transition:background-color 140ms ease-out,border-color 140ms ease-out,color 140ms ease-out}#dqc-tools [role="button"]:hover,#dqc-tools [data-density-toggle]:hover,#dqc-tools [data-alert-toggle]:hover,#dqc-tools [data-pace]:hover,#dqc-tools [data-budget]:hover,#dqc-tools [data-prefs]:hover,#dqc-tools [data-history-open]:hover,#dqc-foot [data-keys]:hover{color:var(--ink);border-color:var(--dim)}#dqc-tools [data-lanes]{color:var(--acc);border-color:var(--acc);background:var(--acc-bg)}#dqc-tools [data-pause-all]{color:var(--ink)}#dqc-tools [data-alert-toggle][aria-pressed="true"],#dqc-tools [data-notify-toggle][aria-pressed="true"]{color:var(--gold);border-color:var(--gold);background:var(--gold-bg)}#dqc-tools [data-budget][aria-pressed="true"],#dqc-tools [data-density-toggle][aria-pressed="true"]{color:var(--acc);border-color:var(--acc);background:var(--acc-bg)}#dqc-keys{order:4;flex:1 1 100%;border-top:1px dashed var(--line);padding-top:8px;margin-top:4px;display:grid;gap:2px;color:var(--mut);font:10.5px/1.6 ui-sans-serif,system-ui,sans-serif;text-transform:none;letter-spacing:0}#dqc-keys[hidden]{display:none}#dqc-keys b{color:var(--ink);font-weight:600}.dqc-made{order:5;flex:0 0 auto;margin-left:auto;color:var(--dim);font-size:10px;letter-spacing:0}#dqc-foot>span:last-child{order:6;flex:0 0 auto;color:var(--dim);font-size:10px}#dqc-foot b{color:var(--mut);font-weight:600;text-transform:lowercase}#dqc-bubble{--line:#2a3647;--raise:#151c26;--ink:#edf2f8;--acc:#5ad1c0;--card:#18212d;--bg:#0f141b;width:42px;height:42px;border-radius:12px;border:1px solid var(--line);background:var(--raise);color:var(--ink);font:700 11px/1 ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.3px;box-shadow:0 8px 24px rgba(0,0,0,.35);transition:background-color 140ms ease-out,border-color 140ms ease-out,color 140ms ease-out}#dqc-bubble:hover{background:var(--card);border-color:var(--acc);color:var(--acc)}#dqc-bubble[data-theme=light]{--line:#d3dbe5;--raise:#ffffff;--ink:#17212d;--acc:#0f766e;--card:#ffffff;--bg:#f3f5f8;box-shadow:0 8px 24px rgba(15,23,42,.16)}#dqc-bubble[data-theme=rgb]{--line:hsl(var(--dqc-hue) 38% 32%);--raise:#151c26;--ink:#edf2f8;--acc:hsl(var(--dqc-hue) 78% 64%);background:var(--raise);border-color:var(--acc);color:var(--acc)}#dqc-doctor{background:var(--bg);padding:16px;border-radius:12px;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--line) transparent}#dqc-doctor h2{font:600 16px/1.25 Georgia,'Iowan Old Style','Palatino Linotype','Times New Roman',serif;color:var(--ink);margin:0 0 12px;text-transform:lowercase}.dqc-doctor-row{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-top:1px solid var(--line-soft);font:11px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--mut)}.dqc-doctor-row span{flex:1 1 auto;min-width:0}.dqc-doctor-row b{color:var(--ink);font-weight:600;text-align:right;overflow-wrap:anywhere}#dqc-doctor-close{margin-top:14px;width:100%;min-height:32px}#dqc-prefs{background:var(--bg);padding:16px;border-radius:12px;gap:10px;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--line) transparent}#dqc-prefs h2{font:600 16px/1.25 Georgia,'Iowan Old Style','Palatino Linotype','Times New Roman',serif;color:var(--ink);margin:0;text-transform:lowercase}#dqc-prefs .dqc-meta{font:11px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--mut)}#dqc-prefs-text{background:#0a0f15;color:var(--ink);border:1px solid var(--line);border-radius:8px;font:11px/1.55 ui-monospace,SFMono-Regular,Consolas,monospace;padding:10px}#dqc-prefs-actions{gap:8px}#dqc-prefs-actions .dqc-btn{min-height:30px;padding:0 10px}#dqc-history{background:var(--bg);padding:16px;border-radius:12px;gap:10px;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--line) transparent}#dqc-history h2{font:600 16px/1.25 Georgia,'Iowan Old Style','Palatino Linotype','Times New Roman',serif;color:var(--ink);margin:0;text-transform:lowercase}#dqc-history .dqc-meta{font:11px/1.5 ui-sans-serif,system-ui,sans-serif;color:var(--mut)}#dqc-history-actions{gap:8px}#dqc-history-actions .dqc-btn{min-height:30px;padding:0 10px}#dqc-history-clear[data-armed="1"]{color:var(--red);border-color:var(--red)}#dqc-history .dqc-history-row{background:var(--card);border-color:var(--line)}#dqc-history .dqc-history-name{color:var(--ink)}#dqc-history .dqc-history-meta{color:var(--mut)}#dqc-foot [data-balance]{cursor:pointer}#dqc-foot [data-balance]:hover{color:var(--acc)}#dqc-panel :focus-visible,#dqc-bubble:focus-visible{outline:2px solid var(--acc);outline-offset:2px}#dqc-panel ::selection{background:var(--acc);color:var(--acc-ink)}#dqc-panel[data-theme=light] .dqc-card.live{background:var(--acc-bg)}#dqc-panel[data-theme=light] .dqc-card.ready{background:var(--gold-bg)}#dqc-panel[data-theme=light] .dqc-focus-hit{background:var(--acc-bg)!important}#dqc-panel[data-theme=light] .dqc-track,#dqc-panel[data-theme=light] .dqc-due-track,#dqc-panel[data-theme=light] .dqc-chart-bar,#dqc-panel[data-theme=light] .dqc-budget-bar{background:var(--line-soft)}#dqc-panel[data-theme=light] #dqc-log,#dqc-panel[data-theme=light] #dqc-prefs-text{background:#edf1f6}#dqc-panel[data-theme=light] .dqc-btn:hover{background:var(--hover);border-color:var(--dim)}#dqc-panel[data-theme=light] #dqc-start{color:var(--acc-ink)}#dqc-panel[data-theme=light] #dqc-start:hover{background:var(--acc-hi);border-color:var(--acc-hi)}#dqc-panel[data-theme=light] #dqc-start:disabled{background:var(--acc-bg);border-color:var(--acc);color:var(--acc)}#dqc-panel[data-theme=light] .dqc-claim{color:var(--gold)!important;border-color:var(--gold)!important}#dqc-panel[data-theme=light] .dqc-card.done .dqc-fill{background:var(--green)}#dqc-panel[data-theme=rgb] #dqc-start{background:var(--acc);border-color:var(--acc);color:var(--acc-ink)}#dqc-panel[data-theme=rgb] #dqc-start:hover{background:var(--acc-hi);border-color:var(--acc-hi)}#dqc-panel[data-theme=rgb] #dqc-start:disabled{background:var(--acc-bg);border-color:var(--acc);color:var(--acc)}@keyframes dqc-pulse{0%,100%{opacity:1}50%{opacity:.35}}@media(min-width:420px){.dqc-btn{padding:0 7px;font-size:10.5px;min-height:29px}#dqc-start{padding:0 12px}#dqc-copy,#dqc-diag,#dqc-hide,#dqc-theme,#dqc-mode{padding:0 7px}}@media(max-width:380px){#dqc-chart>.dqc-chart-key{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:359px){#dqc-panel header{padding:9px 10px 8px}.dqc-btn{padding:0 5px;min-height:27px}#dqc-start{padding:0 8px}.dqc-pill{float:none;display:block;width:max-content;margin:0 0 4px}.dqc-name{font-size:12px}#dqc-body{padding:2px 8px 4px}#dqc-chart{padding:10px 10px 12px}#dqc-queue{padding:10px}#dqc-log{margin:8px 10px 10px}#dqc-foot{padding:9px 10px 10px}.dqc-card{padding:10px 4px 10px 8px;gap:8px}}@media(prefers-reduced-motion:reduce){#dqc-panel,#dqc-panel *,#dqc-bubble{animation:none!important;transition:none!important}}@media(max-width:380px){#dqc-panel header #dqc-actions{gap:3px}#dqc-panel header #dqc-actions .dqc-btn{padding:6px 4px;font-size:9.5px}}`;
  const ICON = {
    bolt: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4.5 13.5H11l-1 8.5 9-12h-6l1-8z"/></svg>',
    video: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M4 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm15.5 3.4 3.1-2a.7.7 0 0 1 1.1.6v10a.7.7 0 0 1-1.1.6l-3.1-2z"/></svg>',
    game: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M7 8h10a5 5 0 0 1 0 10H7A5 5 0 0 1 7 8zm1 3v1.5H6.5V14H8v1.5h1.5V14H11v-1.5H9.5V11zm6.5.8a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm2 2.2a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/></svg>',
    clock: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 5v5.6l4 2.3-1 1.7-5-2.9V7z"/></svg>'
  };
  function esc(text) { return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function log(text, kind) {
    state.lines.push({ text, kind: kind || '' }); if (state.lines.length > 140) state.lines.shift();
    const box = state.ui && state.ui.querySelector('[data-log]'); if (!box) return;
    const row = document.createElement('div'), time = document.createElement('span'); row.className = kind || ''; time.className = 'time';
    time.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + '  '; row.appendChild(time); row.appendChild(document.createTextNode(text)); box.appendChild(row);
    while (box.childElementCount > 140) box.removeChild(box.firstChild);
    box.scrollTop = box.scrollHeight;
  }
  function journalRows() {
    return Array.from(state.journal.entries())
      .sort((a, b) => b[1].at - a[1].at)
      .slice(0, SAVED_LIMIT);
  }
  function journalText() {
    const rows = journalRows().map(([id, entry]) => new Date(entry.at).toISOString() + ' ' + entry.state + ' ' + id);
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
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch (err) { copied = false; }
    log(copied
      ? 'Journal copied to the clipboard: ' + rows + ' entries'
      : 'Clipboard unavailable; the journal has ' + rows + ' entries');
  }
  function alertOn() { try { return localStorage.getItem('dqc-alert') === '1'; } catch (err) { return false; } }
  function armAudio() { if (!alertOn() || state.audio) return state.audio; try { const Ctor = window.AudioContext || window.webkitAudioContext; if (Ctor) state.audio = new Ctor(); } catch (err) { state.audio = null; } return state.audio; }
  function paintAlert() { const button = state.ui && state.ui.querySelector('[data-alert-toggle]'); if (!button) return; const on = alertOn(); button.textContent = on ? 'alert on' : 'alert off'; button.setAttribute('aria-pressed', on ? 'true' : 'false'); button.setAttribute('aria-label', 'Ready alert is ' + (on ? 'on' : 'off') + '. Activate to turn it ' + (on ? 'off' : 'on') + '.'); }
  function beepReady() { const ctx = alertOn() ? armAudio() : null; if (!ctx) return; try { if (ctx.state === 'suspended' && ctx.resume) ctx.resume(); const osc = ctx.createOscillator(), gain = ctx.createGain(); osc.type = 'sine'; osc.frequency.value = 880; gain.gain.value = 0.06; osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.18); } catch (err) { /* audio is optional */ } }
  function notifyOn() { try { return localStorage.getItem('dqc-notify') === '1'; } catch (err) { return false; } }
  function paintNotify() { const button = state.ui && state.ui.querySelector('[data-notify-toggle]'); if (!button) return; const on = notifyOn(); button.textContent = on ? 'notify on' : 'notify off'; button.setAttribute('aria-pressed', on ? 'true' : 'false'); button.setAttribute('aria-label', 'Desktop notifications are ' + (on ? 'on' : 'off') + '. Activate to turn them ' + (on ? 'off' : 'on') + '.'); }
  function notifyReady(title, body, tag) { if (!notifyOn()) return false; try { const Ctor = window.Notification || (typeof Notification !== 'undefined' ? Notification : null); if (!Ctor || Ctor.permission !== 'granted') return false; const note = new Ctor(title, { body, tag, silent: true }); if (note) note.onclick = () => { try { window.focus(); } catch (err) { /* no window focus */ } }; return true; } catch (err) { return false; } }
  function toggleNotify() { if (notifyOn()) { try { localStorage.removeItem('dqc-notify'); } catch (err) { /* private mode */ } paintNotify(); log('notifications off'); return; } const Ctor = window.Notification || (typeof Notification !== 'undefined' ? Notification : null); if (!Ctor) { log('notifications are not available here', 'warn'); return; } const enable = () => { try { localStorage.setItem('dqc-notify', '1'); } catch (err) { /* private mode */ } paintNotify(); log('notifications on', 'ok'); }; if (Ctor.permission === 'granted') { enable(); return; } if (Ctor.permission === 'denied') { log('notifications are blocked in this app', 'warn'); return; } try { const answer = Ctor.requestPermission(); if (answer && typeof answer.then === 'function') answer.then((result) => { if (result === 'granted') enable(); else log('notifications were not allowed', 'warn'); }).catch(() => log('notifications were not allowed', 'warn')); else if (answer === 'granted') enable(); else log('notifications were not allowed', 'warn'); } catch (err) { log('notifications are not available here', 'warn'); } }
  function paintBalance() { const box = state.ui && state.ui.querySelector('[data-balance]'); if (!box) return; const account = resolveAccount(), live = orbBalanceOf(state.mods), value = live !== null ? live : (state.balanceFor === account ? state.balance : null); box.textContent = value === null ? 'balance —' : 'balance ' + orbsText(value) + ' orbs'; box.setAttribute('aria-label', value === null ? 'Orb balance not read. Activate to read it.' : 'Orb balance ' + value + ' Orbs. Activate to refresh.'); box.setAttribute('title', 'Orb balance on this account · click to refresh'); }
  async function refreshBalance(manual) { if (state.balanceBusy) return state.balanceFor === resolveAccount() ? state.balance : null; const mods = state.mods || modules(); if (mods.currencyStore || mods.questStore || mods.api) state.mods = mods; const account = resolveAccount(); if (!account) { if (manual) log('balance unavailable: no account signed in', 'warn'); return null; } const stored = orbBalanceOf(mods); if (stored !== null) { state.balance = stored; state.balanceFor = account; paintBalance(); if (manual) log('balance ' + orbsText(stored) + ' orbs', 'ok'); return stored; } state.balanceBusy = true; try { let body = null; if (mods.api && typeof mods.api.get === 'function') { const res = await mods.api.get({ url: '/users/@me/virtual-currency/balance' }); body = res && (res.body !== undefined ? res.body : res); } else if (typeof fetch === 'function') { const res = await fetch('/api/v10/users/@me/virtual-currency/balance', { credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' } }); if (res && res.ok) body = await res.json(); } if (resolveAccount() !== account) return null; const value = orbBalanceValue(body && body.balance); if (value === null) { if (manual) log('balance unavailable', 'warn'); return null; } state.balance = value; state.balanceFor = account; paintBalance(); if (manual) log('balance ' + orbsText(value) + ' orbs', 'ok'); return value; } catch (err) { if (manual) log('balance unavailable: ' + errorText(err), 'warn'); return null; } finally { state.balanceBusy = false; } }
  function updateTitle(readyCount) { if (state.titleBase === null) state.titleBase = String(document.title || ''); document.title = (readyCount ? '(' + readyCount + ' ready) ' : '') + state.titleBase; }
  function summaryText() { const rows = expiryRows(state.quests), next = deadlineText(rows), counts = { done: 0, ready: 0, running: 0, waiting: 0 }; state.quests.forEach((quest) => { counts[laneOf(quest)] += 1; }); const readyOrbs = state.quests.filter((quest) => laneOf(quest) === 'ready').reduce((sum, quest) => sum + orbsOf(quest), 0); const top = state.quests.reduce((best, quest) => orbsOf(quest) > (best ? orbsOf(best) : 0) ? quest : best, null); const due = next ? next.text + (next.due > 1 ? ' (' + next.due + ' due)' : '') + ' · ends ' + coolDownClock(rows[0].at, Date.now()) : 'none'; return ['quest completer v' + VERSION + ' · summary', 'ready: ' + readyOrbs + ' Orbs · ' + counts.ready + ' quest' + (counts.ready === 1 ? '' : 's'), 'next deadline: ' + due, 'status: ' + counts.done + ' claimed · ' + counts.ready + ' ready · ' + counts.running + ' running · ' + counts.waiting + ' waiting' + (state.hidden.size ? ' · ' + state.hidden.size + ' hidden' : ''), 'top: ' + (top ? orbsOf(top) + ' Orbs · ' + taskOf(top).name : 'none')].concat(state.lastSession ? ['last ' + state.lastSession] : []).join('\n'); }
  async function copySummary() { const text = summaryText(); let copied = false; try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); copied = true; } } catch (err) { copied = false; } log(copied ? 'Summary copied to the clipboard: ' + state.quests.length + ' quests' : 'Clipboard unavailable; the summary has ' + state.quests.length + ' quests'); } function dayText(now = Date.now()) { const NL = String.fromCharCode(10), got = budgetPlan(now), rows = got.rows; if (!got.minutes && !rows.length) return 'quest completer v' + VERSION + ' · today' + NL + 'no budget set and no timed quest in view · pick a budget in the footer'; const fit = rows.filter((row) => row.fits), over = rows.length - fit.length, late = rows.filter((row) => row.late).length; if (!got.minutes) return 'quest completer v' + VERSION + ' · today' + NL + 'no budget set · pick a budget in the footer to get the order for today' + NL + 'timed quests in view: ' + rows.map((row) => row.name + ' · ' + budgetDur(row.work)).join('; '); const lines = ['quest completer v' + VERSION + ' · today', 'budget ' + budgetLabel(got.minutes) + ' · ' + (rows.length ? fit.length + ' fit · ' + over + ' over · ' + late + ' late · ' + budgetDur(got.fitWork) + ' of ' + budgetDur(got.totalWork) + (got.untimed ? ' · ' + got.untimed + ' untimed' : '') : 'no timed quest in view')]; if (rows.length) { lines.push('order: nearest deadline first'); rows.forEach((row, index) => { lines.push((index + 1) + '. ' + (row.fits ? '[fit] ' : '[over] ') + row.name + ' · ' + budgetDur(row.work) + (row.late ? ' · misses deadline' : '')); }); } return lines.join(NL); }   async function copyDay() { const text = dayText(), plan = budgetPlan(); let copied = false; try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); copied = true; } } catch (err) { copied = false; } const count = plan.rows.length; log(copied ? 'Today plan copied to the clipboard: ' + count + ' quest' + (count === 1 ? '' : 's') : 'Clipboard unavailable; the today plan has ' + count + ' quest' + (count === 1 ? '' : 's')); return copied; }
  function planText() { const rows = visibleQuests(); return ['quest plan v' + VERSION + ' · ' + rows.length + ' visible' + (state.hidden.size ? ' · ' + state.hidden.size + ' hidden' : '')].concat(rows.map((quest) => { const lane = laneOf(quest), task = taskOf(quest), target = task ? Number(task.target) || 0 : 0, value = task ? questValue(quest, task.key) : 0, pct = target ? (lane === 'done' || lane === 'ready' ? 100 : Math.min(99, Math.round(value / target * 100))) : 0; return (lane === 'done' ? '[x] ' : lane === 'ready' ? '[*] ' : '[ ] ') + questNameOf(quest) + ' · ' + (lane === 'done' ? 'claimed' : lane) + (target ? ' · ' + pct + '%' : '') + (orbsOf(quest) ? ' · ' + orbsOf(quest) + ' Orbs' : '') + endsIn(quest); })).join('\n'); }
  async function copyPlan() { const text = planText(), count = visibleQuests().length; let copied = false; try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); copied = true; } } catch (err) { copied = false; } log(copied ? 'Plan copied to the clipboard: ' + count + ' visible quest' + (count === 1 ? '' : 's') : 'Clipboard unavailable; the visible plan has ' + count + ' quest' + (count === 1 ? '' : 's')); return copied; }
  function csvText() { const cell = (value) => { const text = String(value == null ? '' : value); return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text; }; return ['name,state,percent,orbs,task,target,expires'].concat(visibleQuests().map((quest) => { const lane = laneOf(quest), task = taskOf(quest), target = task ? Number(task.target) || 0 : 0, value = task ? questValue(quest, task.key) : 0, pct = target ? (lane === 'done' || lane === 'ready' ? 100 : Math.min(99, Math.round(value / target * 100))) : '', expires = (quest.config && (quest.config.expiresAt || quest.config.expires_at)) || (quest && (quest.expiresAt || quest.expires_at)) || ''; return [questNameOf(quest), lane === 'done' ? 'claimed' : lane, pct, orbsOf(quest), task ? task.type : '', target || '', expires].map(cell).join(','); })).join('\n'); }
  async function copyCsv() { const text = csvText(), count = visibleQuests().length; let copied = false; try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); copied = true; } } catch (err) { copied = false; } log(copied ? 'CSV copied to the clipboard: ' + count + ' visible quest' + (count === 1 ? '' : 's') : 'Clipboard unavailable; the visible CSV has ' + count + ' quest' + (count === 1 ? '' : 's')); return copied; }
  function debugText() { const counts = { done: 0, ready: 0, running: 0, waiting: 0 }; state.quests.forEach((quest) => { const lane = laneOf(quest); if (counts[lane] !== undefined) counts[lane] += 1; }); const j = { done: 0, skipped: 0, failed: 0 }; state.journal.forEach((entry) => { if (entry && j[entry.state] !== undefined) j[entry.state] += 1; }); const page = (window.location && window.location.pathname) || ''; const lines = ['quest completer v' + VERSION + ' · debug', 'page: ' + page + ' · mode: ' + modeName() + ' · theme: ' + panelTheme() + ' · density: ' + densityMode() + ' · pace: ' + paceMode(), 'run: ' + (state.running ? 'on' : 'off') + ' · quests: ' + state.quests.length + ' · done ' + counts.done + ' · ready ' + counts.ready + ' · running ' + counts.running + ' · waiting ' + counts.waiting, 'lanes: video ' + (state.video ? 1 : 0) + '/1 · game ' + activeGames.size + '/' + gameLimit() + ' · paused ' + paused.size, 'read: ' + (state.loadError ? 'error' : 'ok') + ' · journal: done ' + j.done + ' · skipped ' + j.skipped + ' · failed ' + j.failed, 'log (' + state.lines.length + '):']; state.lines.slice(-20).forEach((row) => lines.push('  ' + (row.kind ? '[' + row.kind + '] ' : '') + row.text)); return lines.join('\n'); }
  async function copyDebug() { const text = debugText(), count = state.lines.length; let copied = false; try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); copied = true; } } catch (err) { copied = false; } log((copied ? 'Debug info copied to the clipboard: v' + VERSION : 'Clipboard unavailable; the debug block is v' + VERSION) + ' · ' + count + ' log line' + (count === 1 ? '' : 's')); return copied; }
  function prefBases() { return { scoped: ['dqc-sort', 'dqc-orb-goal', 'dqc-filter', 'dqc-type', 'dqc-reward', 'dqc-min-orbs', 'dqc-auto', 'dqc-fit', 'dqc-hide-done', 'dqc-budget', 'dqc-density', 'dqc-pace', 'dqc-game-limit'], global: ['dqc-theme', 'dqc-alert', 'dqc-notify'], lists: ['dqc-hidden', 'dqc-pinned', 'dqc-expanded', 'dqc-opted-out'] }; }
  function prefsData() { const bases = prefBases(), scoped = {}, lists = {}, global = {}, fallback = { 'dqc-sort': sortMode(), 'dqc-orb-goal': orbGoal(), 'dqc-filter': questFilter(), 'dqc-type': questType(), 'dqc-reward': questReward(), 'dqc-min-orbs': minOrbs(), 'dqc-auto': autoOnly() ? '1' : '0', 'dqc-fit': fitOnly() ? '1' : '0', 'dqc-hide-done': hideDone() ? '1' : '0', 'dqc-budget': budgetMinutes(), 'dqc-density': densityMode(), 'dqc-pace': paceMode(), 'dqc-game-limit': gameLimit() }; bases.scoped.forEach((base) => { const value = prefRead(base); scoped[base] = value !== null ? value : String(fallback[base]); }); bases.lists.forEach((base) => { const ids = loadIds(accountKey(base)); if (ids.size) lists[base] = Array.from(ids); }); bases.global.forEach((key) => { try { const value = localStorage.getItem(key); global[key] = value !== null ? value : key === 'dqc-theme' ? panelTheme() : key === 'dqc-notify' ? (notifyOn() ? '1' : '0') : (alertOn() ? '1' : '0'); } catch (err) { global[key] = key === 'dqc-theme' ? panelTheme() : key === 'dqc-notify' ? (notifyOn() ? '1' : '0') : (alertOn() ? '1' : '0'); } }); return { schema: 'dqc-prefs', version: 1, account: resolveAccount() || null, prefs: scoped, lists, global }; }
  function prefsJson() { const data = prefsData(), count = Object.keys(data.prefs).length + Object.keys(data.lists).length + Object.keys(data.global).length; return { data, count, text: JSON.stringify(data, null, 2) }; }
  function prefsFill() { const box = state.ui && state.ui.querySelector('#dqc-prefs-text'), json = prefsJson(); if (box) { box.value = json.text; if (box.select) box.select(); } return json; }
  async function exportPrefs() { const json = prefsFill(); let copied = false; try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(json.text); copied = true; } } catch (err) { copied = false; } log((copied ? 'Prefs copied to the clipboard: ' : 'Prefs ready in the box: ') + json.count + ' field' + (json.count === 1 ? '' : 's')); return copied; }
  function importPrefsText(text) { let data; try { data = JSON.parse(String(text || '')); } catch (err) { throw new Error('not valid json'); } if (!data || data.schema !== 'dqc-prefs' || data.version !== 1 || typeof data.prefs !== 'object' || !data.prefs || typeof data.global !== 'object' || !data.global || typeof data.lists !== 'object' || !data.lists) throw new Error('not a panel prefs file'); const bases = prefBases(), safe = (value) => (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') && String(value).length <= 80; let count = 0; Object.keys(data.prefs).forEach((key) => { if (bases.scoped.indexOf(key) >= 0 && safe(data.prefs[key])) { prefWrite(key, data.prefs[key]); count += 1; } }); Object.keys(data.global).forEach((key) => { if (bases.global.indexOf(key) >= 0 && safe(data.global[key])) { try { localStorage.setItem(key, String(data.global[key])); count += 1; } catch (err) { /* private mode */ } } }); Object.keys(data.lists).forEach((key) => { const ids = data.lists[key]; if (bases.lists.indexOf(key) >= 0 && Array.isArray(ids) && ids.every((id) => typeof id === 'string')) { saveIds(accountKey(key), new Set(ids.slice(-SAVED_LIMIT))); count += 1; } }); hydrateSaved(); panelTheme(); applyDensity(); paintAlert(); paintNotify(); state.sig = ''; render(); return count; }
  function importPrefs() { const box = state.ui && state.ui.querySelector('#dqc-prefs-text'); try { const count = importPrefsText(box ? box.value : ''); log('Prefs imported: ' + count + ' field' + (count === 1 ? '' : 's'), 'ok'); } catch (err) { log('Could not import prefs: ' + errorText(err), 'err'); } }
  function togglePrefs(show) { const panel = state.ui, box = panel && panel.querySelector('#dqc-prefs'); if (!box) return; const next = typeof show === 'boolean' ? show : box.hidden; box.hidden = !next; const button = panel.querySelector('[data-prefs]'); if (button) button.setAttribute('aria-expanded', next ? 'true' : 'false'); if (next) { prefsFill(); const close = box.querySelector('#dqc-prefs-close'); if (close && close.focus) close.focus(); } }
  function historyWhen(at) { const raw = Number(at); if (!Number.isFinite(raw) || raw <= 0) return 'unknown date'; const d = new Date(raw); if (!Number.isFinite(d.getTime())) return 'unknown date'; const pad = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function historyRows(list) { return (Array.isArray(list) ? list : []).filter((entry) => entry && entry.name).slice().sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0)); }
  function historyText(list) { const rows = historyRows(list), orbs = rows.reduce((sum, entry) => sum + (Number(entry.orbs) || 0), 0); return ['quest history v' + VERSION + ' · ' + rows.length + (rows.length === 1 ? ' quest' : ' quests') + ' · ' + orbsText(orbs) + ' Orbs'].concat(rows.map((entry) => historyWhen(entry.at) + ' · ' + String(entry.name) + ' · ' + (Number(entry.orbs) || 0) + ' Orbs')).join('\n'); }
  function paintHistory() { const box = state.ui && state.ui.querySelector('[data-history-list]'); if (!box) return; const rows = historyRows(histLoad()); box.textContent = ''; if (!rows.length) { const empty = document.createElement('p'); empty.className = 'dqc-meta'; empty.textContent = 'No claimed quests saved yet. Claims show here after the run claims a reward.'; box.appendChild(empty); return; } for (const entry of rows) { const row = document.createElement('div'); row.className = 'dqc-history-row'; const name = document.createElement('span'); name.className = 'dqc-history-name'; name.textContent = String(entry.name); const meta = document.createElement('span'); meta.className = 'dqc-history-meta'; meta.textContent = historyWhen(entry.at) + ' · ' + (Number(entry.orbs) || 0) + ' Orbs'; row.appendChild(name); row.appendChild(meta); box.appendChild(row); } }
  function toggleHistory(show) { const panel = state.ui, box = panel && panel.querySelector('#dqc-history'); if (!box) return; const next = typeof show === 'boolean' ? show : box.hidden; box.hidden = !next; const button = panel.querySelector('[data-history-open]'); if (button) button.setAttribute('aria-expanded', next ? 'true' : 'false'); const clear = box.querySelector('#dqc-history-clear'); if (clear) { clear.textContent = 'clear history'; clear.setAttribute('data-armed', '0'); } state.historyArm = 0; if (next) { paintHistory(); const close = box.querySelector('#dqc-history-close'); if (close && close.focus) close.focus(); } }
  async function copyHistory() { const rows = historyRows(histLoad()), text = historyText(histLoad()); let copied = false; try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); copied = true; } } catch (err) { copied = false; } log(copied ? 'History copied to the clipboard: ' + rows.length + (rows.length === 1 ? ' quest' : ' quests') : 'Clipboard unavailable; the history has ' + rows.length + (rows.length === 1 ? ' quest' : ' quests'), copied ? 'ok' : 'warn'); return copied; }
  function clearHistory() { syncAccount(); const key = accountKey(HIST_KEY); if (key) { try { localStorage.removeItem(key); } catch (err) { /* private mode */ } } state.historyArm = 0; const button = state.ui && state.ui.querySelector('#dqc-history-clear'); if (button) { button.textContent = 'clear history'; button.setAttribute('data-armed', '0'); } paintHistory(); state.sig = ''; render(); log('history cleared', 'ok'); }
  function armClearHistory() { const button = state.ui && state.ui.querySelector('#dqc-history-clear'); if (!button) return; if (state.historyArm && Date.now() - state.historyArm < 5000) { clearHistory(); return; } state.historyArm = Date.now(); button.setAttribute('data-armed', '1'); button.textContent = 'press again to clear'; }
  function panelTheme(pick) { let theme = pick; if (theme) { try { localStorage.setItem('dqc-theme', theme); } catch (err) { /* private mode */ } } else { try { const saved = localStorage.getItem('dqc-theme'); theme = saved === 'light' || saved === 'rgb' ? saved : 'dark'; } catch (err) { theme = 'dark'; } } const panel = state.ui; if (panel) panel.setAttribute('data-theme', theme); const chip = document.getElementById('dqc-bubble'); if (chip) chip.setAttribute('data-theme', theme); const button = panel && panel.querySelector('#dqc-theme'); if (button) { const next = theme === 'dark' ? 'light' : theme === 'light' ? 'rgb' : 'dark'; button.textContent = next; button.setAttribute('aria-pressed', theme === 'light' || theme === 'rgb' ? 'true' : 'false'); button.title = 'Switch to the ' + next + ' theme'; button.setAttribute('aria-label', button.title); } return theme; }
  function completedReport() { const rows = state.quests.filter((q) => q.userStatus && q.userStatus.claimedAt).map((q) => { const task = taskOf(q); return new Date(q.userStatus.claimedAt).toISOString().slice(0, 10) + '\t' + orbsOf(q) + ' orbs\t' + (task ? task.name : q.id); }).sort(); const total = state.quests.filter((q) => q.userStatus && q.userStatus.claimedAt).reduce((sum, q) => sum + orbsOf(q), 0); return ['quest completer v' + VERSION + ' · completed quests', rows.length + ' claimed · ' + total + ' Orbs'].concat(rows).join('\n') + '\n'; }
  function saveReport() { const claimed = state.quests.filter((q) => q.userStatus && q.userStatus.claimedAt).length; try { if (typeof Blob !== 'function' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') { log('Report ready but downloads are unavailable here; use Copy', 'warn'); return; } const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([completedReport()], { type: 'text/plain' })); link.download = 'quest-completer-' + new Date().toISOString().slice(0, 10) + '.txt'; document.body.appendChild(link); link.click(); link.remove(); log('Report saved: ' + link.download + ' · ' + claimed + ' completed', 'ok'); } catch (err) { log('Could not save the report: ' + errorText(err), 'err'); } }
  function modeName() { try { return localStorage.getItem('dqc-mode') === 'advanced' ? 'advanced' : 'simple'; } catch (err) { return 'simple'; } }
  function applyMode(mode) { const panel = state.ui; if (!panel) return; const next = mode === 'advanced' ? 'advanced' : 'simple'; panel.setAttribute('data-mode', next); const button = panel.querySelector('#dqc-mode'); if (button) { button.textContent = next === 'simple' ? 'advanced' : 'simple'; button.setAttribute('aria-pressed', next === 'advanced' ? 'true' : 'false'); button.title = next === 'simple' ? 'Switch to Advanced: every control and stat' : 'Switch to Simple: the essentials only'; button.setAttribute('aria-label', button.title); } }
  function cycleMode() { const next = modeName() === 'simple' ? 'advanced' : 'simple'; try { localStorage.setItem('dqc-mode', next); } catch (err) { /* private mode */ } applyMode(next); }
  function mount() {
    if (state.ui) return state.ui; state.focusSig = ''; if (state.titleBase === null) state.titleBase = String(document.title || ''); try { if (window.CSS && typeof window.CSS.registerProperty === 'function' && !window.__dqcHue) { window.CSS.registerProperty({ name: '--dqc-hue', syntax: '<number>', inherits: true, initialValue: '95' }); window.__dqcHue = true; } } catch (err) { /* the stylesheet @property registered it already */ }
    const style = document.createElement('style'); style.id = 'dqc-style';
    style.textContent = CSS + THEME + SKIN;
    document.head.appendChild(style);
    const panel = document.createElement('section');
    panel.id = 'dqc-panel'; panel.setAttribute('aria-label', NAME);
    panel.innerHTML = [
      '<header data-drag><div id="dqc-logo">' + ICON.bolt + '</div>',
      '<div><h1 id="dqc-title">' + NAME + '</h1><div><a id="dqc-ver" href="https://github.com/ezurinho/discord-quest-completer/releases/latest" target="_blank" rel="noopener noreferrer" title="Open the latest release">v' + VERSION + '</a><a id="dqc-upd" href="https://github.com/ezurinho/discord-quest-completer/releases/latest" target="_blank" rel="noopener noreferrer" hidden>update</a><span id="dqc-deadline" data-deadline hidden></span></div></div>' + '<div id="dqc-upd-note" hidden role="dialog" aria-label="What changed"><b data-upd-ver></b><ul data-upd-list></ul><a id="dqc-upd-open" href="https://github.com/ezurinho/discord-quest-completer/releases/latest" target="_blank" rel="noopener noreferrer">open release</a> <a id="dqc-upd-get" href="#" hidden>download &amp; verify</a></div>',
      '<div id="dqc-actions">',
      '<button class="dqc-btn" id="dqc-start" aria-label="Start the run">Start</button>',
      '<button class="dqc-btn" id="dqc-stop" disabled aria-label="Stop the run">Stop</button>',
      '<button class="dqc-btn" id="dqc-copy" title="Copy the quest journal to the clipboard" aria-label="Copy the quest journal to the clipboard">Copy</button>',
      '<button class="dqc-btn" id="dqc-diag" title="Show what the client sees in the log" aria-label="Show client details in the log">Info</button>',
      '<button class="dqc-btn" id="dqc-theme" aria-pressed="false" title="Switch to the light theme" aria-label="Switch to the light theme">light</button>','<button class="dqc-btn" id="dqc-mode" aria-pressed="false" title="Switch to Advanced: every control and stat" aria-label="Switch to Advanced: every control and stat">advanced</button>','<button class="dqc-btn" id="dqc-hide" title="Hide the panel" aria-label="Hide the panel">Hide</button>',
      '</div></header>',
      '<div id="dqc-scroll"><div id="dqc-chart" data-chart aria-label="Quest status summary"><section id="dqc-focus" data-focus data-state="clear" aria-labelledby="dqc-focus-kicker"><div class="dqc-focus-kicker" id="dqc-focus-kicker">Next up</div><div class="dqc-focus-name" data-focus-name>No quest selected</div><div class="dqc-focus-meta" data-focus-meta>Open the Quests page once, then press Info.</div><button type="button" class="dqc-btn dqc-focus-go" data-focus-go hidden>Focus</button></section><div class="dqc-chart-head"><span>Quest status</span><button class="dqc-btn" id="dqc-doctor-open" title="Check this setup without an account">Check my setup</button><b data-chart-total>0 / 0</b><button type="button" class="dqc-hidden-reset" data-show-hidden hidden></button></div><div class="dqc-meta" data-daily title="Estimated cap: three quests per day (assumed rolling 24 h limit)">Daily 0 completed · cap 3 (est.)</div><div class="dqc-chart-bar" data-chart-bar role="img" aria-label="No quests"><span data-seg="done"></span><span data-seg="ready"></span><span data-seg="running"></span><span data-seg="waiting"></span></div><div class="dqc-chart-key" role="group" aria-label="Filter quests by state"><button type="button" class="dqc-filter" data-filter="done" data-key="done" aria-pressed="false"><b>0</b>Claimed</button><button type="button" class="dqc-filter" data-filter="ready" data-key="ready" aria-pressed="false"><b>0</b>Ready</button><button type="button" class="dqc-filter" data-filter="running" data-key="running" aria-pressed="false"><b>0</b>Running</button><button type="button" class="dqc-filter" data-filter="waiting" data-key="waiting" aria-pressed="false"><b>0</b>Waiting</button></div><div class="dqc-filter-state"><span data-filter-state aria-live="polite">Showing all 0</span><button type="button" class="dqc-sort" data-sort title="Order the list: progress, value, deadline, orbs, shortest or name">By progress</button><button type="button" class="dqc-ready-orbs" data-ready-orbs title="Show quests with Orbs ready to claim" aria-label="No Orbs ready to claim">0 Orbs ready</button><button type="button" class="dqc-claim-all" data-claim-all hidden>claim all</button><button type="button" class="dqc-filter-reset" data-filter="all" aria-pressed="true">All</button><button type="button" class="dqc-hidden-filter" data-filter="hidden" aria-pressed="false" hidden>hidden (0)</button><button type="button" class="dqc-hidden-filter" data-filter="pinned" aria-pressed="false" hidden>pinned (0)</button></div><div class="dqc-name-row"><input type="search" class="dqc-name-input" data-name-filter placeholder="filter quests" aria-label="Filter quests by name" autocomplete="off" spellcheck="false"><button type="button" class="dqc-type-filter" data-type-filter aria-pressed="false" title="Filter quests by type">type all</button><button type="button" class="dqc-reward-filter" data-reward-filter aria-pressed="false" title="Filter quests by reward">reward all</button><button type="button" class="dqc-auto-filter" data-auto-filter aria-pressed="false" title="Hide quests the script cannot drive">auto off</button><button type="button" class="dqc-fit-filter" data-fit-filter aria-pressed="false" title="Hide quests that miss their deadline">fit off</button><button type="button" class="dqc-min-orbs" data-min-orbs aria-pressed="false" title="Hide quests under 50 Orbs">min 0</button><button type="button" class="dqc-hide-done" data-hide-done aria-pressed="false" title="Hide claimed quests from the list">hide done</button><button type="button" class="dqc-select-all" data-select-all title="Tick every visible quest the script can drive">select all</button></div><details id="dqc-stats"><summary>More stats</summary><div class="dqc-week"><span class="dqc-week-bars" data-week-bars role="img" aria-label="Last 7 days: no completed quests"></span><span data-week>Last 7 days: 0 completed · best 0 in a day · streak 0 days · avg 0/day</span></div><div class="dqc-mix"><div class="dqc-chart-head"><span>Quest mix by type</span><b data-mix-total>0 quests</b></div><div class="dqc-chart-bar" data-mix-bar role="img" aria-label="No quests"><span data-mixseg="video"></span><span data-mixseg="game"></span><span data-mixseg="other"></span></div><div class="dqc-chart-key"><span data-mixkey="video">Video 0</span><span data-mixkey="game">Game 0</span><span data-mixkey="other">Other 0</span></div></div><div data-orbs style="margin-top:8px"><div class="dqc-chart-bar" data-orb-bar role="img" aria-label="No Orbs" style="height:6px"><span data-seg="done" data-orbseg="claimed"></span><span data-seg="ready" data-orbseg="ready"></span><span data-seg="running" data-orbseg="running"></span><span data-seg="waiting" data-orbseg="waiting"></span></div><div class="dqc-meta" data-orb-keyline style="margin-top:4px;font-size:11px">Orbs 0</div><button type="button" class="dqc-goal" data-orb-goal title="Click to change the Orb goal">Orb goal 1000 · 0 / 1000</button></div><div class="dqc-due" data-expiry aria-label="Deadline runway"><div class="dqc-chart-head"><span>Deadline runway</span><b data-expiry-count>none</b></div><div class="dqc-due-rows" data-expiry-rows></div></div><div class="dqc-month"><div class="dqc-chart-head"><span>Quests per week</span><b data-month-total>0 in 4 weeks</b></div><div class="dqc-month-bars" data-month-bars role="img" aria-label="Last 4 weeks: no completed quests"></div></div></details><div class="dqc-budget" data-budget-plan hidden aria-label="Time budget off"><div class="dqc-chart-head"><span>Time budget</span><b data-budget-count>off</b></div><div class="dqc-budget-bar" data-budget-bar role="img" aria-label="No time budget"><span data-budget-seg="fit"></span><span data-budget-seg="over"></span></div><div class="dqc-budget-line" data-budget-line>Set a time budget in the footer.</div><button type="button" class="dqc-inline" data-budget-copy hidden>copy this plan</button></div></div>',
      '<div id="dqc-queue" data-queue aria-label="Quest queue"><div class="dqc-queue-head"><span>Quest queue</span><b data-queue-count>0 active</b></div><div class="dqc-queue-row" data-queue-row></div><div class="dqc-meta" data-retry-note></div></div>',
      '<div id="dqc-body"><div data-list aria-label="Quests"></div></div>',
      '<div id="dqc-log" data-log role="log" aria-live="polite" aria-label="Activity log" tabindex="0"></div></div>',
      '<div id="dqc-doctor" hidden role="dialog" aria-modal="true" aria-labelledby="dqc-doctor-title"><h2 id="dqc-doctor-title">Check my setup</h2><div data-doctor></div><button class="dqc-btn" id="dqc-doctor-close">Close</button></div>',
      '<div id="dqc-prefs" hidden role="dialog" aria-modal="true" aria-labelledby="dqc-prefs-title"><h2 id="dqc-prefs-title">panel prefs</h2><p class="dqc-meta">Copy this JSON to back up your panel settings, or paste one here and press import.</p><textarea id="dqc-prefs-text" spellcheck="false" aria-label="Panel preferences JSON"></textarea><div id="dqc-prefs-actions"><button type="button" class="dqc-btn" id="dqc-prefs-export">export</button><button type="button" class="dqc-btn" id="dqc-prefs-import">import</button><button type="button" class="dqc-btn" id="dqc-prefs-close">close</button></div></div>',
      '<div id="dqc-history" hidden role="dialog" aria-modal="true" aria-labelledby="dqc-history-title"><h2 id="dqc-history-title">claim history</h2><p class="dqc-meta">Quests claimed on this account, saved on this device.</p><div id="dqc-history-list" data-history-list></div><div id="dqc-history-actions"><button type="button" class="dqc-btn" id="dqc-history-copy">copy history</button><button type="button" class="dqc-btn" id="dqc-history-clear">clear history</button><button type="button" class="dqc-btn" id="dqc-history-close">close</button></div></div>',
      '<div id="dqc-foot"><span data-count>—</span><span class="dqc-next" data-next-deadline role="status" aria-live="polite" title="Soonest quest deadline among active quests">next: none</span><span class="dqc-next" data-closing role="status" aria-live="polite" data-soon="0" title="Active quests that end in the next 24 hours">closing soon: none</span><span class="dqc-next" data-split role="status" aria-live="polite" data-pending="0" data-claimed="0" title="Quests still to claim and quests already claimed">0 pending · 0 claimed</span><span class="dqc-next" data-timeleft role="status" aria-live="polite" title="Total time left on active quests">time left —</span><span class="dqc-next" data-history role="status" aria-live="polite" title="Quests claimed and kept in the local history">history empty</span><span class="dqc-next" data-orbtoday role="status" aria-live="polite" title="Quests claimed today and the orbs they paid (local time)">today: 0 orbs</span><span class="dqc-next" data-streak role="status" aria-live="polite" title="Days in a row with at least one claimed quest (local time)">no claim streak</span><span data-orbsleft role="status" aria-live="polite" title="Orbs still on the board: rewards of quests you have not claimed yet">orbs open: 0</span><span class="dqc-next" data-helpline role="status" aria-live="polite" title="Active quests still to finish, by task type">queue empty</span><span class="dqc-next" data-ready role="status" aria-live="polite" data-ready-count="0" data-ready-orbs="0" title="Finished quests waiting to be claimed and their orbs">ready to claim: none</span><span class="dqc-next" data-balance role="button" tabindex="0" aria-label="Orb balance not read. Activate to read it." title="Orb balance on this account · click to refresh">balance —</span><div id="dqc-tools"><span data-lanes role="button" tabindex="0" aria-label="Change the game lane limit" title="Click to change the game lane limit"></span><span data-pause-all role="button" tabindex="0" aria-label="Pause or resume every quest" title="Pause or resume every quest">pause all</span><span data-save role="button" tabindex="0" aria-label="Save a report of completed quests" title="Save a text report of completed quests">save report</span><span data-copy-summary role="button" tabindex="0" aria-label="Copy a short quest summary" title="Copy a short quest summary">copy summary</span><span data-copy-plan role="button" tabindex="0" aria-label="Copy only the visible quests as a plain plan" title="Copy only the visible quests as a plain plan">copy plan</span><span data-copy-day role="button" tabindex="0" aria-label="Copy today&#39;s session plan: the budget order with fit or over on each quest" title="Copy today&#39;s session plan: the budget order with fit or over on each quest">copy today</span><span data-copy-csv role="button" tabindex="0" aria-label="Copy only the visible quests as CSV" title="Copy only the visible quests as CSV">copy csv</span><span data-copy-debug role="button" tabindex="0" aria-label="Copy a debug block for bug reports" title="Copy a debug block: version, page, theme, run state, lanes, counts and the last 20 log lines">copy debug</span><button type="button" data-history-open aria-haspopup="dialog" aria-expanded="false" aria-label="Open claim history" title="See, copy or clear the local claim history">history</button><span data-density-toggle role="button" tabindex="0" aria-pressed="false" aria-label="Density roomy. Activate to switch density." title="Roomy density: click for compact (hides the log and stats)">density roomy</span><span data-alert-toggle role="button" tabindex="0" aria-pressed="false" aria-label="Ready alert is off. Activate to turn it on." title="Beep and count ready quests in the tab title">alert off</span><span data-notify-toggle role="button" tabindex="0" aria-pressed="false" aria-label="Desktop notifications are off. Activate to turn them on." title="Show a desktop notification when a quest is ready, ends soon or all are done">notify off</span><span data-pace role="button" tabindex="0" aria-label="Video pace normal" title="Video tick gap">pace normal</span><span data-budget role="button" tabindex="0" aria-pressed="false" aria-label="Time budget off" title="Session time budget: click to cycle off, 15m, 30m, 1h, 2h, 4h">budget off</span><button type="button" data-prefs aria-haspopup="dialog" aria-expanded="false" aria-label="Export or import panel preferences" title="Export or import panel preferences">prefs</button></div><span data-keys role="button" tabindex="0" aria-haspopup="true" aria-expanded="false" aria-label="Show keyboard shortcuts" title="Show keyboard shortcuts">keys</span><div id="dqc-keys" role="note" hidden><b>keyboard shortcuts</b> / search · a select all · p pause all · r clear filters · d density · t theme · ? keys</div><span class="dqc-made">made by ezur</span><span><b>Ctrl+Shift+I</b> to reopen</span></div>'
    ].join('');
    document.body.appendChild(panel);
    state.ui = panel; panelTheme(); applyDensity(); applyMode(modeName()); paintNotify(); paintBalance();
    panel.querySelector('#dqc-start').addEventListener('click', () => { armAudio(); run(); });
    panel.querySelector('#dqc-stop').addEventListener('click', () => stop());
    panel.querySelector('#dqc-copy').addEventListener('click', () => copyJournal());
    panel.querySelector('#dqc-doctor-open').addEventListener('click', () => openDoctor()); panel.querySelector('[data-orb-goal]').addEventListener('click', () => setOrbGoal()); panel.querySelector('[data-focus-go]').addEventListener('click', () => { const go = panel.querySelector('[data-focus-go]'), id = go.getAttribute('data-quest'); if (id) focusCard(id); }); for (const button of panel.querySelectorAll('[data-filter]')) button.addEventListener('click', () => setQuestFilter(button.dataset.filter)); panel.querySelector('[data-ready-orbs]').addEventListener('click', () => setQuestFilter('ready')); panel.querySelector('[data-sort]').addEventListener('click', () => setSort()); panel.querySelector('[data-name-filter]').addEventListener('input', (event) => setNameFilter(event.target.value)); panel.querySelector('[data-type-filter]').addEventListener('click', () => cycleType()); panel.querySelector('[data-reward-filter]').addEventListener('click', () => cycleReward()); panel.querySelector('[data-min-orbs]').addEventListener('click', () => cycleMinOrbs()); panel.querySelector('[data-auto-filter]').addEventListener('click', () => toggleAuto()); panel.querySelector('[data-fit-filter]').addEventListener('click', () => toggleFit()); panel.querySelector('[data-hide-done]').addEventListener('click', () => toggleHideDone()); panel.querySelector('[data-select-all]').addEventListener('click', () => toggleSelectVisible()); const budgetBtn = panel.querySelector('[data-budget]'); budgetBtn.addEventListener('click', () => cycleBudget()); budgetBtn.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); cycleBudget(); } });
    panel.querySelector('#dqc-doctor-close').addEventListener('click', () => closeDoctor(true)); panel.querySelector('#dqc-doctor').addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.preventDefault(); closeDoctor(true); } if (event.key === 'Tab') { event.preventDefault(); panel.querySelector('#dqc-doctor-close').focus(); } });
    panel.querySelector('#dqc-diag').addEventListener('click', () => diagnose()); const saveBox = panel.querySelector('[data-save]'); if (saveBox) { saveBox.addEventListener('click', () => saveReport()); saveBox.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); saveReport(); } }); } const updLink = panel.querySelector('#dqc-upd'), updNote = panel.querySelector('#dqc-upd-note'); if (updLink && updNote) updLink.addEventListener('click', (event) => { if (event && event.preventDefault) event.preventDefault(); updNote.hidden = !updNote.hidden; updLink.setAttribute('aria-expanded', updNote.hidden ? 'false' : 'true'); }); const updGet = panel.querySelector('#dqc-upd-get'); if (updGet) updGet.addEventListener('click', (event) => { if (event && event.preventDefault) event.preventDefault(); applyUpdate(); }); panel.addEventListener('keydown', (event) => { if (event.key === 'Escape' && updNote && !updNote.hidden) { event.preventDefault(); updNote.hidden = true; updLink.setAttribute('aria-expanded', 'false'); } });
    panel.querySelector('#dqc-hide').addEventListener('click', () => hide()); panel.querySelector('#dqc-theme').addEventListener('click', () => panelTheme({ dark: 'light', light: 'rgb', rgb: 'dark' }[panelTheme()] || 'light')); panel.querySelector('#dqc-mode').addEventListener('click', cycleMode);
    const pauseAll = panel.querySelector('[data-pause-all]'); if (pauseAll) { pauseAll.addEventListener('click', pauseAllToggle); pauseAll.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pauseAllToggle(); } }); }
    const claimAllBtn = panel.querySelector('[data-claim-all]'); if (claimAllBtn) claimAllBtn.addEventListener('click', () => { const n = readyClaimable().length; if (claimAllBusy.on || !n) return; if (!state.running) { log('press Start first · claims run while the panel is started', 'warn'); return; } if (state.armAt && Date.now() - state.armAt < 6000) { state.armAt = 0; claimAllReady().catch(() => {}); } else { state.armAt = Date.now(); render(); } });
    const summaryBtn = panel.querySelector('[data-copy-summary]'); if (summaryBtn) { summaryBtn.addEventListener('click', () => copySummary()); summaryBtn.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); copySummary(); } }); }
    const densityBtn = panel.querySelector('[data-density-toggle]'); if (densityBtn) { densityBtn.addEventListener('click', cycleDensity); densityBtn.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); cycleDensity(); } }); }
    const retryBtn = panel.querySelector('[data-split]'); if (retryBtn) { const retry = () => { if (retryBtn.getAttribute('data-read') === 'error') retryRead(); }; retryBtn.addEventListener('click', retry); retryBtn.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); retry(); } }); }
    const planBtn = panel.querySelector('[data-copy-plan]'); if (planBtn) { planBtn.addEventListener('click', () => copyPlan()); planBtn.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); copyPlan(); } }); }    const dayBtn = panel.querySelector('[data-copy-day]'); if (dayBtn) { dayBtn.addEventListener('click', () => copyDay()); dayBtn.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); copyDay(); } }); }
    const csvBtn = panel.querySelector('[data-copy-csv]'); if (csvBtn) { csvBtn.addEventListener('click', () => copyCsv()); csvBtn.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); copyCsv(); } }); }
    const dbgBtn = panel.querySelector('[data-copy-debug]'); if (dbgBtn) { dbgBtn.addEventListener('click', () => copyDebug()); dbgBtn.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); copyDebug(); } }); }
    const prefsBtn = panel.querySelector('[data-prefs]'); if (prefsBtn) { prefsBtn.addEventListener('click', () => togglePrefs()); prefsBtn.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); togglePrefs(); } }); }
    const prefsBox = panel.querySelector('#dqc-prefs'); if (prefsBox) { prefsBox.querySelector('#dqc-prefs-export').addEventListener('click', () => exportPrefs()); prefsBox.querySelector('#dqc-prefs-import').addEventListener('click', importPrefs); prefsBox.querySelector('#dqc-prefs-close').addEventListener('click', () => togglePrefs(false)); prefsBox.querySelector('#dqc-prefs-close').addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); togglePrefs(false); } }); }
    const alertBtn = panel.querySelector('[data-alert-toggle]'); if (alertBtn) { alertBtn.addEventListener('click', () => { try { if (alertOn()) localStorage.removeItem('dqc-alert'); else localStorage.setItem('dqc-alert', '1'); } catch (err) { /* private mode */ } paintAlert(); if (alertOn()) armAudio(); state.lastReady = null; render(); }); alertBtn.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); alertBtn.click(); } }); }
    const showHidden = panel.querySelector('[data-show-hidden]'); if (showHidden) showHidden.addEventListener('click', clearHidden); paintAlert();
    const paceBtn = panel.querySelector('[data-pace]'); if (paceBtn) { paceBtn.addEventListener('click', cyclePace); paceBtn.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); cyclePace(); } }); } const notifyBtn = panel.querySelector('[data-notify-toggle]'); if (notifyBtn) { notifyBtn.addEventListener('click', toggleNotify); notifyBtn.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleNotify(); } }); } const historyBtn = panel.querySelector('[data-history-open]'); if (historyBtn) { historyBtn.addEventListener('click', () => toggleHistory()); historyBtn.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleHistory(); } }); } const historyBox = panel.querySelector('#dqc-history'); if (historyBox) { historyBox.querySelector('#dqc-history-copy').addEventListener('click', () => copyHistory()); historyBox.querySelector('#dqc-history-clear').addEventListener('click', armClearHistory); historyBox.querySelector('#dqc-history-close').addEventListener('click', () => toggleHistory(false)); } const balanceBtn = panel.querySelector('[data-balance]'); if (balanceBtn) { balanceBtn.addEventListener('click', () => refreshBalance(true)); balanceBtn.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); refreshBalance(true); } }); }
    try { const saved = JSON.parse(localStorage.getItem('dqc-pos') || 'null'); if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) { const pos = clampPanelPos(saved.left, saved.top, window.innerWidth, window.innerHeight, panel.offsetWidth || 344, panel.offsetHeight || 180); panel.style.left = pos.left + 'px'; panel.style.top = pos.top + 'px'; panel.style.right = 'auto'; } } catch (err) { try { localStorage.removeItem('dqc-pos'); } catch (e) { /* private mode */ } }
    panel.querySelector('[data-list]').addEventListener('click', (event) => {
      const closest = event.target && event.target.closest ? event.target.closest.bind(event.target) : null;
      const hideHit = closest && closest('.dqc-card-hide[data-id]');
      if (hideHit) { toggleHidden(hideHit.dataset.id); return; }
      const pinHit = closest && closest('.dqc-card-pin[data-id]');
      if (pinHit) { togglePinned(pinHit.dataset.id); return; }
      const detailHit = closest && closest('.dqc-card-detail[data-id]'); if (detailHit) { toggleDetails(detailHit.dataset.id); return; }
      const claimHit = closest && closest('.dqc-claim');
      if (claimHit) {
        const quest = state.quests.find((q) => q.id === claimHit.dataset.id);
        if (quest) claim(quest, true);
        return;
      }
      const pill = closest && closest('.dqc-pill[data-id]');
      if (pill) togglePause(pill.dataset.id);
    });
    const laneBox = panel.querySelector('[data-lanes]'); if (laneBox) { const nextLimit = () => setGameLimit(gameLimit() % 3 + 1); laneBox.addEventListener('click', nextLimit); laneBox.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); nextLimit(); } }); }
    panel.querySelector('[data-list]').addEventListener('keydown', (event) => {
      const target = (event.key === 'Enter' || event.key === ' ') && event.target.closest ? event.target.closest('.dqc-pill[data-id], .dqc-claim[data-id], .dqc-card-hide[data-id], .dqc-card-pin[data-id], .dqc-card-detail[data-id]') : null; if (target) { event.preventDefault(); target.click(); }
    });
    const keysBtn = panel.querySelector('[data-keys]'); if (keysBtn) { keysBtn.addEventListener('click', () => toggleKeys()); keysBtn.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleKeys(); } }); }
    panel.addEventListener('keydown', (event) => { const target = event.target, tag = target && target.tagName ? String(target.tagName).toLowerCase() : ''; if (event.ctrlKey || event.metaKey || event.altKey || tag === 'input' || tag === 'textarea' || tag === 'select' || (target && target.isContentEditable)) return; const key = event.key, keysBox = panel.querySelector('#dqc-keys'), prefsOpen = panel.querySelector('#dqc-prefs'), historyOpen = panel.querySelector('#dqc-history'); if (key === 'Escape' && historyOpen && !historyOpen.hidden) { event.preventDefault(); toggleHistory(false); return; } if (key === 'Escape' && prefsOpen && !prefsOpen.hidden) { event.preventDefault(); togglePrefs(false); return; } if (key === '/') { event.preventDefault(); const input = panel.querySelector('[data-name-filter]'); if (input) input.focus(); } else if (key === '?' || (key === 'Escape' && keysBox && !keysBox.hidden)) { event.preventDefault(); toggleKeys(key === '?' ? undefined : false); } else if (key === 'Escape') { return; } else if (key === 'a' || key === 'A') { event.preventDefault(); toggleSelectVisible(); } else if (key === 'p' || key === 'P') { event.preventDefault(); pauseAllToggle(); } else if (key === 'r' || key === 'R') { event.preventDefault(); resetFilters(); } else if (key === 'd' || key === 'D') { event.preventDefault(); cycleDensity(); } else if (key === 't' || key === 'T') { event.preventDefault(); const themeBtn = panel.querySelector('#dqc-theme'); if (themeBtn) themeBtn.click(); } });
    panel.querySelector('[data-list]').addEventListener('change', (event) => {
      const box = event.target;
      if (!box || !box.classList || !box.classList.contains('dqc-pick')) return;
      syncAccount();
      if (box.checked) { state.selected.add(box.dataset.id); state.optedOut.delete(box.dataset.id); }
      else { state.selected.delete(box.dataset.id); state.optedOut.add(box.dataset.id); }
      saveIds(accountKey('dqc-opted-out'), state.optedOut);
      if (box.checked && state.mods) { const quest = state.quests.find((q) => q.id === box.dataset.id); if (quest) beatIfDriven(state.mods, quest); }
      state.sig = ''; render();
    });
    try {
      const mods = modules();
      if (mods.questStore || mods.api) state.mods = mods;
      const list = refreshQuests(mods);
      if (list.length) { state.quests = list; syncAccount(); render(); chooseDefaults(); }
    } catch (err) { state.loadError = true; render(); }
    drag(panel, panel.querySelector('[data-drag]'));
    route.path = window.location.pathname;
    for (const name of ['pushState', 'replaceState']) { const real = name === 'pushState' ? route.push : route.replace; window.history[name] = function () { const out = real.apply(this, arguments); onRoute(); return out; }; }
    window.addEventListener('popstate', onRoute);
    return panel;
  }
  function bubble() {
    if (document.getElementById('dqc-bubble')) return;
    const chip = document.createElement('button');
    chip.id = 'dqc-bubble';
    chip.textContent = 'QC';
    chip.title = 'Quest Completer'; const theme = state.ui && state.ui.getAttribute('data-theme'); if (theme) chip.setAttribute('data-theme', theme);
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
  const route = { path: window.location.pathname, push: window.history.pushState, replace: window.history.replaceState };
  function closePanel() {
    if (!state.ui && !state.running) return;
    stop();
    window.history.pushState = route.push; window.history.replaceState = route.replace; window.removeEventListener('popstate', onRoute);
    for (const id of ['dqc-panel', 'dqc-style', 'dqc-bubble']) { const node = document.getElementById(id); if (node) node.remove(); }
    state.ui = null; state.sig = '';
  }
  function onRoute() { if (state.ui && window.location.pathname !== route.path) closePanel(); questPageAuto(); }
  function drag(panel, handle) {
    let ox = 0, oy = 0, moving = false, moved = false, frame = 0, nx = 0, ny = 0;
    handle.addEventListener('pointerdown', (event) => {
      if (event.target.closest('button')) return;
      moving = true; moved = false;
      ox = event.clientX - panel.offsetLeft;
      oy = event.clientY - panel.offsetTop;
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener('pointermove', (event) => {
      if (!moving) return;
      moved = true;
      const pos = clampPanelPos(event.clientX - ox, event.clientY - oy, window.innerWidth, window.innerHeight, panel.offsetWidth || 344, panel.offsetHeight || 180);
      nx = pos.left; ny = pos.top;
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; panel.style.left = nx + 'px'; panel.style.top = ny + 'px'; panel.style.right = 'auto'; });
    });
    handle.addEventListener('pointerup', () => {
      if (!moving) return;
      moving = false; if (frame) { cancelAnimationFrame(frame); frame = 0; }
      if (!moved) return;
      panel.style.left = nx + 'px'; panel.style.top = ny + 'px'; panel.style.right = 'auto';
      try { localStorage.setItem('dqc-pos', JSON.stringify({ left: panel.offsetLeft, top: panel.offsetTop })); } catch (err) { /* private mode */ }
    });
    handle.addEventListener('pointercancel', () => { moving = false; if (frame) { cancelAnimationFrame(frame); frame = 0; } });
  }
  const SPEED = 1;
  const SORT_KEY = 'dqc-sort', SORT_MODES = ['progress', 'value', 'deadline', 'orbs', 'shortest', 'name'], LANE_RANK = { ready: 3, running: 2, waiting: 1, done: 0 }; function sortMode() { const saved = prefRead(SORT_KEY); return SORT_MODES.indexOf(saved) >= 0 ? saved : 'progress'; } function sortNext(mode) { return SORT_MODES[(SORT_MODES.indexOf(mode) + 1) % SORT_MODES.length]; } function sortLabel(mode) { return mode === 'value' ? 'Orbs per minute' : mode === 'deadline' ? 'deadline' : mode === 'orbs' ? 'Orbs reward' : mode === 'shortest' ? 'shortest time' : mode === 'name' ? 'name' : 'progress'; } function setSort() { prefWrite(SORT_KEY, sortNext(sortMode())); state.sig = ''; render(); } function deadlineKey(quest) { const raw = (quest && quest.config && (quest.config.expiresAt || quest.config.expires_at)) || (quest && (quest.expiresAt || quest.expires_at)) || null; const at = raw ? new Date(raw).getTime() : 0; return Number.isFinite(at) && at > Date.now() ? at : Infinity; } function compareQuests(a, b) { const mode = sortMode(), pinnedDiff = (isPinned(b.id) ? 1 : 0) - (isPinned(a.id) ? 1 : 0); if (pinnedDiff) return pinnedDiff; if (mode === 'value') return (LANE_RANK[laneOf(b)] - LANE_RANK[laneOf(a)]) || (valueRate(b) - valueRate(a)) || (pctOf(b) - pctOf(a)); if (mode === 'deadline') { const ea = deadlineKey(a), eb = deadlineKey(b); return (LANE_RANK[laneOf(b)] - LANE_RANK[laneOf(a)]) || (ea === eb ? 0 : ea < eb ? -1 : 1) || (orderKey(a) - orderKey(b)) || (pctOf(b) - pctOf(a)); } if (mode === 'orbs') return (LANE_RANK[laneOf(b)] - LANE_RANK[laneOf(a)]) || (orbsOf(b) - orbsOf(a)) || (pctOf(b) - pctOf(a)) || (orderKey(a) - orderKey(b)); if (mode === 'shortest') { const sa = workLeft(a), sb = workLeft(b); return (LANE_RANK[laneOf(b)] - LANE_RANK[laneOf(a)]) || (sa === sb ? 0 : sa < sb ? -1 : 1) || (pctOf(b) - pctOf(a)) || (orderKey(a) - orderKey(b)); } if (mode === 'name') { const na = questNameOf(a).toLowerCase(), nb = questNameOf(b).toLowerCase(); return (LANE_RANK[laneOf(b)] - LANE_RANK[laneOf(a)]) || (na < nb ? -1 : na > nb ? 1 : 0) || (orderKey(a) - orderKey(b)); } return (orderKey(a) - orderKey(b)) || (pctOf(b) - pctOf(a)); } function workLeft(quest) { const task = taskOf(quest), target = Number(task && task.target); if (!task || !isSupported(task, quest) || task.type === 'ACTIVITY' || task.type === 'ACHIEVEMENT' || !Number.isFinite(target) || target <= 0) return Infinity; return Math.max(0, target - questValue(quest, task.key)); } function valueRate(quest) { const task = taskOf(quest), target = Number(task && task.target); if (!task || task.type === 'ACTIVITY' || task.type === 'ACHIEVEMENT' || !Number.isFinite(target) || !isSupported(task, quest) || (quest.userStatus && (quest.userStatus.completedAt || quest.userStatus.claimedAt))) return 0; const left = Math.max(0, target - questValue(quest, task.key)); return left ? orbsOf(quest) / (left / 60) : 0; } function rateText(rate) { return (rate >= 10 ? String(Math.round(rate)) : rate.toFixed(1)) + ' Orbs/min'; }
  function videoLaneSize() { return state.quests.filter((q) => { const t = taskOf(q); return t && t.type === 'VIDEO' && isSupported(t, q) && state.selected.has(q.id) && !paused.has(q.id) && !blocked.has(q.id) && !(q.userStatus && q.userStatus.completedAt) && questValue(q, t.key) < t.target; }).length; } function expiresIn(quest) { const config = (quest && quest.config) || {}; const raw = config.expiresAt || config.expires_at || (quest && (quest.expiresAt || quest.expires_at)) || null; const at = raw ? new Date(raw).getTime() : 0; return Number.isFinite(at) && at > Date.now() ? at - Date.now() : 0; }
  function endsIn(quest) { const left = expiresIn(quest); return left ? ' · ends in ' + (left >= 1728e5 ? Math.round(left / 864e5) + 'd' : left >= 36e5 ? Math.round(left / 36e5) + 'h' : Math.max(1, Math.round(left / 6e4)) + 'm') : ''; } function etaText(value, target, lanes = 1) { const left = Math.max(0, target - value) * lanes; if (!left) return ''; const seconds = Math.ceil(left / SPEED); if (seconds < 60) return '· ~' + seconds + 's left'; return '· ~' + Math.ceil(seconds / 60) + ' min left'; }
  function totalLeftSeconds() { return state.quests.reduce((sum, quest) => { const task = taskOf(quest), target = Number(task && task.target); return sum + (task && task.type !== 'ACTIVITY' && task.type !== 'ACHIEVEMENT' && Number.isFinite(target) && state.selected.has(quest.id) && !isHidden(quest.id) && !(quest.userStatus && quest.userStatus.completedAt) && !paused.has(quest.id) && !blocked.has(quest.id) && isSupported(task, quest) ? Math.max(0, target - questValue(quest, task.key)) : 0); }, 0); } function totalEtaText() { const left = totalLeftSeconds(); return left ? etaText(0, left).replace(' left', ' total') : ''; } function finishClockText(now = Date.now()) { const left = totalLeftSeconds(); if (!left) return ''; return ' · done by ' + coolDownClock(now + Math.ceil(left / SPEED) * 1000, now); }
  function dailyDoneTimes(quests, journal = []) { const done = new Map(); for (const quest of quests || []) { const at = Date.parse(quest && quest.userStatus && quest.userStatus.completedAt); if (quest && quest.id && Number.isFinite(at) && !done.has(quest.id)) done.set(quest.id, at); } for (const row of journal || []) { const at = Number(row && row.at); if (row && row.id && Number.isFinite(at) && !done.has(row.id)) done.set(row.id, at); } return done; } function dailyQuestCount(quests, now = Date.now(), journal = []) { const start = new Date(now); start.setHours(0, 0, 0, 0); const end = new Date(start); end.setDate(end.getDate() + 1); let count = 0; for (const at of dailyDoneTimes(quests, journal).values()) if (at >= start.getTime() && at < end.getTime()) count += 1; return count; }
  function dailyCapWindow(quests, now = Date.now(), journal = []) { const times = [...dailyDoneTimes(quests, journal).values()].filter((at) => at <= now).sort((a, b) => a - b); let three = 0, until = 0, first = 0; for (const at of times) { if (at < until) continue; if (!three) first = at; three += 1; if (three === 3) { three = 0; until = at + 864e5; } } return until > now ? { until, first } : null; } function dailyCapResetAt(quests, now = Date.now(), journal = []) { const window = dailyCapWindow(quests, now, journal); return window ? window.until : 0; }
  function dailyCapText(quests, now = Date.now(), journal = []) { const window = dailyCapWindow(quests, now, journal); const done = window ? [...dailyDoneTimes(quests, journal).values()].filter((at) => at >= window.first && at <= now).length : dailyQuestCount(quests, now, journal); let text = 'Daily ' + done + ' completed · cap 3 (est.)'; if (window) { const left = window.until - now; const total = Math.max(1, Math.ceil(left / 6e4)); const at = new Date(window.until); const hh = String(at.getHours()).padStart(2, '0') + ':' + String(at.getMinutes()).padStart(2, '0'); const tomorrow = new Date(now).toDateString() !== at.toDateString(); text += ' · cap reached · resets in ' + Math.floor(total / 60) + 'h ' + (total % 60) + 'm · at ' + hh + (tomorrow ? ' tomorrow' : ''); } else if (done < 3) text += ' · ' + (3 - done) + ' left'; return text; } function weeklyQuestCounts(quests, now = Date.now(), journal = []) { const today = new Date(now); today.setHours(0, 0, 0, 0); const counts = [0, 0, 0, 0, 0, 0, 0]; const ids = new Set(); const add = (id, at) => { if (!Number.isFinite(at) || at >= today.getTime() + 864e5) return; const day = new Date(at); day.setHours(0, 0, 0, 0); const back = Math.round((today.getTime() - day.getTime()) / 864e5); if (back < 0 || back > 6) return; const key = String(id || '') + ':' + back; if (ids.has(key)) return; ids.add(key); counts[6 - back] += 1; }; for (const quest of quests || []) add(quest.id, Date.parse(quest && quest.userStatus && quest.userStatus.completedAt)); for (const row of journal || []) add(row.id, row.at); return counts; }   function weeklyStreak(counts) { let index = 6; if (!counts[index]) index -= 1; let streak = 0; while (index >= 0 && counts[index] > 0) { streak += 1; index -= 1; } return streak; }   function weeklyQuestText(quests, now = Date.now(), journal = []) { const counts = weeklyQuestCounts(quests, now, journal); const total = counts.reduce((sum, value) => sum + value, 0); const best = Math.max.apply(null, counts); const streak = weeklyStreak(counts); const active = counts.filter((value) => value > 0).length; const average = active ? Math.round(total / active) : 0; const day = total ? ' · top ' + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(new Date(now).setHours(0, 0, 0, 0) - (6 - counts.indexOf(best)) * 864e5).getDay()] : ''; return 'Last 7 days: ' + total + ' completed · best ' + best + ' in a day · streak ' + streak + (streak === 1 ? ' day' : ' days') + ' · avg ' + average + '/day' + day; } function journalDoneRows() { const rows = []; state.journal.forEach((entry, id) => { if (entry.state === 'done') rows.push({ id, at: entry.at }); }); return rows; }
  function monthlyQuestCounts(quests, journal, now = Date.now()) { const today = new Date(now); today.setHours(0, 0, 0, 0); const first = today.getTime() - 27 * 864e5; const counts = [0, 0, 0, 0]; const seen = new Set(); const add = (id, at) => { if (!Number.isFinite(at) || at < first || at >= today.getTime() + 864e5) return; const day = new Date(at); day.setHours(0, 0, 0, 0); const back = Math.round((today.getTime() - day.getTime()) / 864e5); if (back < 0 || back > 27) return; const key = String(id || '') + ':' + back; if (seen.has(key)) return; seen.add(key); counts[3 - Math.floor(back / 7)] += 1; }; for (const quest of quests || []) add(quest.id, Date.parse(quest && quest.userStatus && quest.userStatus.completedAt)); for (const row of journal || []) add(row.id, row.at); return counts; }
  function orbBuckets(rows) { const out = { claimed: 0, ready: 0, running: 0, waiting: 0 }; for (const row of rows || []) { const orbs = Math.max(0, Math.round(Number(row && row.orbs) || 0)); const key = row && row.state; if (Object.prototype.hasOwnProperty.call(out, key)) out[key] += orbs; } return out; }
  const ORB_GOALS = [0, 500, 1000, 2000, 5000, 10000], ORB_GOAL_KEY = 'dqc-orb-goal';
  function orbGoal() { const raw = prefRead(ORB_GOAL_KEY); if (raw === null) return 1000; const n = Number(raw); return ORB_GOALS.indexOf(n) >= 0 ? n : 1000; }
  function setOrbGoal() { const at = ORB_GOALS.indexOf(orbGoal()); prefWrite(ORB_GOAL_KEY, ORB_GOALS[(at + 1) % ORB_GOALS.length]); render(); }
  function isSupported(task, quest) {
    if (!task) return false;
    if (quest && startsAt(quest)) return false;
    if (task.type === 'GAME') return Boolean(task.appId);
    if (task.type === 'VIDEO') return true;
    return task.type === 'ACTIVITY' && Boolean(state.key);
  }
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
  function pillState(quest, task = taskOf(quest)) {
    const done = Boolean(quest.userStatus && quest.userStatus.completedAt), ok = isSupported(task, quest), later = startsAt(quest) > 0;
    const off = paused.has(quest.id), claim = journalState(quest.id) === 'failed', no = blocked.has(quest.id), pick = state.selected.has(quest.id), enrolled = Boolean(quest.userStatus && quest.userStatus.enrolledAt);
    const live = state.running && !done && task && task.type === 'VIDEO' && pick;
    const label = off ? 'PAUSED' : claim ? 'CLAIM' : no ? 'UNAVAILABLE' : later ? 'SOON' : task && task.type === 'ACTIVITY' && !state.key ? 'NEEDS VOICE' : !ok && !done ? 'MANUAL' : done ? 'DONE' : live ? 'RUNNING' : enrolled ? 'QUEUE' : 'NOT JOINED';
    return { label, title: off ? 'Resume this quest' : claim ? 'Claim the reward again' : done ? 'Done' : later ? 'Not started yet' : label === 'NEEDS VOICE' ? 'Join a voice channel first' : !ok ? (task && task.type === 'CONSOLE' ? 'Needs a linked console' : task && task.type === 'ACHIEVEMENT' ? 'Credited by the game' : 'Finish this quest by hand') : !pick ? 'Not selected' : 'Pause this quest', usable: off || claim || (pick && !done && !later && ok && !no), done, supported: ok, later, showEta: !off && (label === 'RUNNING' || (state.running && !done && !no && enrolled)) && pctOf(quest) < 100, kind: off ? ' dqc-pause' : claim ? ' dqc-claim' : '' };
  }
  function cardFor(quest) {
    const task = taskOf(quest);
    const value = task ? questValue(quest, task.key) : 0;
    const target = task ? task.target : 0;
    const pill = pillState(quest, task);
    const rawPct = target ? Math.min(100, (value / target) * 100) : pill.done ? 100 : 0; const pct = target && rawPct < 100 ? Math.min(99, Math.round(rawPct)) : Math.round(rawPct);
    const showEta = pill.showEta, lanes = task && task.type === 'VIDEO' ? Math.max(1, videoLaneSize()) : 1;
    const icon = task && task.type === 'VIDEO' ? ICON.video : task && (task.type === 'GAME' || task.type === 'ACTIVITY') ? ICON.game : ICON.clock;
    const orbs = orbsOf(quest); const detailOpen = isExpanded(quest.id);
    const card = document.createElement('div');
    card.className = 'dqc-card' + (state.risen && state.risen.size < 99 && !state.risen.has(quest.id) ? ' dqc-rise' : '') + (pill.done ? ' done' : pill.label === 'RUNNING' ? ' live' : '') + (pill.label === 'CLAIM' ? ' ready' : '') + (isPinned(quest.id) ? ' pinned' : ''); card.setAttribute('data-quest', quest.id); card.setAttribute('tabindex', '-1'); card.setAttribute('data-rise', state.risen && !state.risen.has(quest.id) ? '1' : '0');
    const questName = task ? task.name : quest.id;
    const pillAction = pill.usable ? ' data-id="' + esc(quest.id) + '" role="button" tabindex="0" aria-label="' + esc(pill.title + ': ' + questName) + '"' : '';
    const pillHtml = '<span class="dqc-pill' + pill.kind + '"' + pillAction + ' title="' + pill.title + '">' + pill.label + '</span>';
    const pinButton = '<button type="button" class="dqc-card-pin" data-id="' + esc(quest.id) + '" aria-label="' + esc((isPinned(quest.id) ? 'Unpin ' : 'Pin ') + questName) + '" title="' + (isPinned(quest.id) ? 'Unpin this quest' : 'Pin this quest to the top of the list') + '">' + (isPinned(quest.id) ? 'unpin' : 'pin') + '</button>';
    const hideButton = '<button type="button" class="dqc-card-hide" data-id="' + esc(quest.id) + '" aria-label="' + esc((isHidden(quest.id) ? 'Show ' : 'Hide ') + questName) + '" title="' + (isHidden(quest.id) ? 'Show this quest' : 'Hide this quest and keep it out of the run') + '">' + (isHidden(quest.id) ? 'show' : 'hide') + '</button>';
    const detailButton = '<button type="button" class="dqc-card-detail" data-id="' + esc(quest.id) + '" aria-expanded="' + (detailOpen ? 'true' : 'false') + '" aria-label="' + esc((detailOpen ? 'Hide' : 'Show') + ' details for ' + questName) + '" title="' + (detailOpen ? 'Hide quest details' : 'Show requirement, app, reward and dates') + '">' + (detailOpen ? 'less' : 'details') + '</button>';
    card.innerHTML = '<input type="checkbox" class="dqc-pick" data-id="' + esc(quest.id) + '" aria-label="' + esc('Select ' + questName) + '"' +
      (pill.supported ? '' : ' disabled') + (state.selected.has(quest.id) ? ' checked' : '') + '>' +
      '<div class="dqc-icon">' + icon + '</div>' +
      '<div class="dqc-main"><div class="dqc-name">' + pillHtml +
      esc(task ? task.name : quest.id) + '</div>' +
      '<div class="dqc-track"><div class="dqc-fill" style="width:' + pct + '%"></div></div>' +
      '<div class="dqc-meta">' + (target ? Math.round(value) + ' / ' + Math.round(target) + (task && task.type !== 'ACTIVITY' && task.type !== 'ACHIEVEMENT' ? ' s' : '') + (pct ? ' · ' + pct + '%' : '') + (showEta && task && task.type !== 'ACTIVITY' && task.type !== 'ACHIEVEMENT' ? ' ' + etaText(value, target, lanes) : '') : 'waiting for a task config') + (orbs ? ' · ' + orbs + ' Orbs' : '') + (sortMode() === 'value' && valueRate(quest) ? ' · ' + rateText(valueRate(quest)) : '') + endsIn(quest) + '</div>' + pinButton + hideButton + detailButton + (detailOpen ? '<div class="dqc-detail" role="note">' + esc(questDetails(quest)) + '</div>' : '') + '</div>';
    return card;
  }
  function signature() {
    return (state.loadError ? 'error|' : '') + (hideDone() ? 'hide-done|' : '') + state.quests.map((quest) => {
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
        isHidden(quest.id) ? 1 : 0, isPinned(quest.id) ? 1 : 0, isExpanded(quest.id) ? 1 : 0,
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
    const pauseAll = state.ui.querySelector('[data-pause-all]'); if (pauseAll) { const live = state.quests.filter((quest) => state.selected.has(quest.id) && !(quest.userStatus && quest.userStatus.completedAt) && isSupported(taskOf(quest), quest)); const label = live.some((quest) => !paused.has(quest.id)) ? 'pause all' : 'resume all'; pauseAll.textContent = label; pauseAll.setAttribute('aria-label', label + ' · ' + live.length + ' quest' + (live.length === 1 ? '' : 's')); }
    const done = state.quests.filter((q) => q.userStatus && q.userStatus.claimedAt).length;
    const orbs = state.quests.reduce((sum, quest) => sum + orbsOf(quest), 0);
    const wait = Math.round(coolDownLeft() / 1000), mmss = Math.floor(wait / 60) + ':' + String(wait % 60).padStart(2, '0');
    const suspended = suspendedUntil(state.mods && state.mods.questStore);
    count.textContent = done + ' / ' + state.quests.length + ' claimed'
      + (orbs ? ' · ' + orbs + ' Orbs' : '')
      + (wait ? ' · rate limited, ' + mmss + ' left · until ' + coolDownClock(Date.now() + coolDownLeft()) + (coolDownStrike() ? ' · strike ' + coolDownStrike() : '') : '')
      + (suspended ? ' · QUEST ACCESS SUSPENDED' : '')
      + (state.waitingNext ? ' · waiting for quests' + (() => { const left = Math.max(0, Math.ceil(((state.pulseAt || 0) - Date.now()) / 1000)); return state.pulseAt ? ' · next check ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') : ''; })() : '')
      + (journalNote() ? ' · ' + journalNote() : ''); const nextBox = state.ui.querySelector('[data-next-deadline]'); if (nextBox) nextBox.textContent = nextDeadlineText(state.quests);
    const laneBox = state.ui.querySelector('[data-lanes]');
    if (laneBox) {
      laneBox.textContent = 'Video ' + (state.video ? 1 : 0) + '/1 · Game ' + activeGames.size + '/' + gameLimit() + (paused.size ? ' · ' + paused.size + ' paused' : '');
      laneBox.setAttribute('aria-label', 'Video ' + (state.video ? 1 : 0) + ' of 1, game lane limit ' + activeGames.size + ' of ' + gameLimit() + (paused.size ? ', ' + paused.size + ' paused' : '') + '. Activate to change the game lane limit.');
    }
    const queue = state.ui.querySelector('[data-queue]');
    if (queue) {
      const all = state.quests.filter((quest) => !isHidden(quest.id) && !(quest.userStatus && quest.userStatus.claimedAt) && (state.selected.has(quest.id) || Boolean(quest.userStatus && quest.userStatus.completedAt))), rows = all.slice(0, 3);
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
      count.textContent = rows.length + (all.length > rows.length ? ' of ' + all.length : '') + ' active ' + totalEtaText() + finishClockText();
      queue.setAttribute('aria-label', 'Next ' + rows.length + ' quest' + (rows.length === 1 ? '' : 's') + ': ' + rows.map((quest) => {
        const task = taskOf(quest); return (task ? task.name : quest.id) + ' ' + pillState(quest, task).label;
      }).join(', '));
    }
    const retryNote = queue && queue.querySelector('[data-retry-note]'); if (retryNote) retryNote.textContent = state.retryLog.length ? 'Retry history: ' + state.retryLog.slice(0, 3).map((entry) => entry.name + ' x' + entry.tries + ' at ' + coolDownClock(entry.at)).join(' · ') : '';
    const chart = state.ui.querySelector('[data-chart]');
    if (chart) {
      const total = state.quests.length;
      const counts = { done: 0, ready: 0, running: 0, waiting: 0 };
      state.quests.forEach((quest) => { counts[laneOf(quest)] += 1; });
      const claimed = counts.done, ready = counts.ready, running = counts.running, waiting = counts.waiting;
      const readyIds = state.quests.filter((quest) => laneOf(quest) === 'ready').map((quest) => quest.id), allDone = total > 0 && claimed === total, readySig = readyIds.join(',') + (allDone ? '|done' : '');
      if (state.lastReady === null) state.lastReady = readySig;
      else if (readySig !== state.lastReady) { const prev = new Set(String(state.lastReady).replace('|done', '').split(',').filter(Boolean)), freshQuest = state.quests.find((quest) => readyIds.indexOf(quest.id) >= 0 && !prev.has(quest.id)), fresh = Boolean(freshQuest) || (allDone && String(state.lastReady).indexOf('|done') < 0); state.lastReady = readySig; if (fresh) { beepReady(); notifyReady(freshQuest ? 'Quest ready to claim' : 'All quests ready to claim', freshQuest ? questNameOf(freshQuest) + (orbsOf(freshQuest) ? ' · ' + orbsOf(freshQuest) + ' Orbs' : '') : 'Claim the rewards in the panel.', 'dqc-ready-' + (freshQuest ? freshQuest.id : 'all')); } }
      updateTitle(alertOn() ? readyIds.length : 0);
      const names = { done: 'Claimed', ready: 'Ready', running: 'Running', waiting: 'Waiting' };
      for (const key of Object.keys(counts)) {
        const seg = chart.querySelector('[data-seg="' + key + '"]');
        const label = chart.querySelector('[data-key="' + key + '"]');
        const pct = total ? Math.round(counts[key] / total * 100) : 0;
        if (seg) {
          seg.setAttribute('style', 'width:' + pct + '%;display:' + (counts[key] ? 'block' : 'none'));
          seg.setAttribute('aria-label', names[key] + ' ' + counts[key]);
        }
        if (label) label.innerHTML = '<b>' + counts[key] + '</b>' + names[key];
      }
      const active = questFilter(), hiddenCount = state.hidden.size, activeCount = active === 'hidden' ? hiddenCount : active === 'pinned' ? state.quests.filter((quest) => !isHidden(quest.id) && isPinned(quest.id)).length : active === 'all' ? total : counts[active], query = nameQuery(), filterBox = chart.querySelector('[data-filter-state]'); const kind = questType(), reward = questReward(), floor = minOrbs(), auto = autoOnly(), fit = fitOnly(), hideDoneOn = hideDone(); if (filterBox) filterBox.textContent = 'Showing ' + FILTER_LABELS[active] + (kind === 'all' ? '' : ' · ' + kind) + (reward === 'all' ? '' : ' · ' + REWARD_LABELS[reward]) + (floor ? ' · min ' + floor : '') + (auto ? ' · auto' : '') + (fit ? ' · fit' : '') + (hideDoneOn ? ' · hide done' : '') + ' · ' + (query || kind !== 'all' || reward !== 'all' || floor || auto || fit || hideDoneOn ? visibleQuests().length + ' of ' + activeCount : activeCount); for (const button of chart.querySelectorAll('[data-filter]')) button.setAttribute('aria-pressed', button.dataset.filter === active ? 'true' : 'false'); const hiddenChip = chart.querySelector('[data-filter="hidden"]'); if (hiddenChip) { hiddenChip.hidden = !hiddenCount; hiddenChip.textContent = 'hidden (' + hiddenCount + ')'; } const pinnedChip = chart.querySelector('[data-filter="pinned"]'); if (pinnedChip) { pinnedChip.hidden = !state.pinned.size; pinnedChip.textContent = 'pinned (' + state.pinned.size + ')'; } const hiddenReset = chart.querySelector('[data-show-hidden]'); if (hiddenReset) { hiddenReset.hidden = !hiddenCount; hiddenReset.textContent = hiddenCount + ' hidden · show'; hiddenReset.setAttribute('aria-label', 'Show ' + hiddenCount + ' hidden quest' + (hiddenCount === 1 ? '' : 's')); } const claimAllBox = chart.querySelector('[data-claim-all]'); if (claimAllBox) { const n = readyClaimable().length, armed = !claimAllBusy.on && Boolean(state.armAt) && Date.now() - state.armAt < 6000; claimAllBox.hidden = !claimAllBusy.on && !n; claimAllBox.disabled = claimAllBusy.on; claimAllBox.textContent = claimAllBusy.on ? 'claiming…' : armed ? 'confirm claim all (' + n + ')' : 'claim all (' + n + ')'; claimAllBox.setAttribute('data-armed', armed ? '1' : '0'); claimAllBox.setAttribute('aria-label', claimAllBusy.on ? 'Claiming ready rewards' : armed ? 'Confirm: claim all ' + n + ' ready quests' : 'Claim all ' + n + ' ready quests'); } const sortBox = chart.querySelector('[data-sort]'); if (sortBox) { const mode = sortMode(); sortBox.textContent = 'By ' + mode; sortBox.setAttribute('aria-pressed', mode === 'progress' ? 'false' : 'true'); sortBox.setAttribute('aria-label', 'Ordered by ' + sortLabel(mode) + '. Activate to order by ' + sortLabel(sortNext(mode)) + '.'); } const typeBox = chart.querySelector('[data-type-filter]'); if (typeBox) { const mode = questType(), nextKind = questTypeNext(); typeBox.textContent = 'type ' + mode; typeBox.setAttribute('aria-pressed', mode === 'all' ? 'false' : 'true'); typeBox.setAttribute('aria-label', 'Type filter ' + (mode === 'all' ? 'off' : mode) + '. Activate to show ' + (nextKind === 'all' ? 'every quest type' : nextKind + ' quests only') + '.'); typeBox.title = 'Show ' + (nextKind === 'all' ? 'every quest type' : nextKind + ' quests only'); } const rewardBox = chart.querySelector('[data-reward-filter]'); if (rewardBox) { const rmode = questReward(), nextReward = questRewardNext(), rewardText = nextReward === 'all' ? 'every quest reward' : nextReward === 'orbs' ? 'Orbs reward quests only' : 'quests without Orbs only'; rewardBox.textContent = 'reward ' + rmode; rewardBox.setAttribute('aria-pressed', rmode === 'all' ? 'false' : 'true'); rewardBox.setAttribute('aria-label', 'Reward filter ' + (rmode === 'all' ? 'off' : rmode === 'orbs' ? 'Orbs only' : 'no Orbs') + '. Activate to show ' + rewardText + '.'); rewardBox.title = 'Show ' + rewardText; } const minBox = chart.querySelector('[data-min-orbs]'); if (minBox) { const floor = minOrbs(), nextFloor = minOrbsNext(); minBox.textContent = 'min ' + floor; minBox.setAttribute('aria-pressed', floor ? 'true' : 'false'); minBox.setAttribute('aria-label', floor ? 'Orbs floor ' + floor + ': quests under ' + floor + ' Orbs are hidden. Activate to show ' + (nextFloor ? 'quests paying ' + nextFloor + ' Orbs or more' : 'every reward') + '.' : 'Orbs floor off. Activate to hide quests under ' + nextFloor + ' Orbs.'); minBox.title = floor ? 'Hide quests under ' + floor + ' Orbs' : 'Hide quests under ' + nextFloor + ' Orbs'; } const autoBox = chart.querySelector('[data-auto-filter]'); if (autoBox) { autoBox.textContent = 'auto ' + (auto ? 'on' : 'off'); autoBox.setAttribute('aria-pressed', auto ? 'true' : 'false'); autoBox.setAttribute('aria-label', auto ? 'Auto filter on: manual, console and not-yet-started quests are hidden. Activate to show every quest.' : 'Auto filter off. Activate to hide the quests this script cannot drive.'); autoBox.title = auto ? 'Hiding quests the script cannot drive' : 'Hide quests the script cannot drive'; } const fitBox = chart.querySelector('[data-fit-filter]'); if (fitBox) { fitBox.textContent = 'fit ' + (fit ? 'on' : 'off'); fitBox.setAttribute('aria-pressed', fit ? 'true' : 'false'); fitBox.setAttribute('aria-label', fit ? 'Fit filter on: quests whose work outruns their deadline are hidden. Activate to show every quest.' : 'Fit filter off. Activate to hide dated quests that cannot finish before they expire.'); fitBox.title = fit ? 'Hiding quests that miss their deadline' : 'Hide quests that miss their deadline'; } const hideDoneBox = chart.querySelector('[data-hide-done]'); if (hideDoneBox) { hideDoneBox.textContent = hideDoneOn ? 'show done' : 'hide done'; hideDoneBox.setAttribute('aria-pressed', hideDoneOn ? 'true' : 'false'); hideDoneBox.setAttribute('aria-label', hideDoneOn ? 'Claimed quests are hidden. Activate to show them again.' : 'Claimed quests are shown. Activate to hide them from the list.'); hideDoneBox.title = hideDoneOn ? 'Show claimed quests again' : 'Hide claimed quests from the list'; } const selAll = chart.querySelector('[data-select-all]'); if (selAll) { const rows = selectableQuests(), all = rows.length > 0 && rows.every((quest) => state.selected.has(quest.id)); selAll.hidden = !rows.length; selAll.textContent = (all ? 'clear' : 'select all') + (rows.length ? ' (' + rows.length + ')' : ''); selAll.setAttribute('aria-pressed', all ? 'true' : 'false'); selAll.setAttribute('aria-label', !rows.length ? 'No quest to select here' : all ? 'Clear the ' + rows.length + ' visible quest' + (rows.length === 1 ? '' : 's') : 'Select the ' + rows.length + ' visible quest' + (rows.length === 1 ? '' : 's')); selAll.title = all ? 'Untick every visible quest' : 'Tick every visible quest the script can drive'; }
      const totalBox = chart.querySelector('[data-chart-total]');
      if (totalBox) totalBox.textContent = claimed + ' / ' + total + ' claimed'; const dailyBox = chart.querySelector('[data-daily]'), doneRows = journalDoneRows(); if (dailyBox) { const daily = dailyQuestCount(state.quests, Date.now(), doneRows); dailyBox.textContent = dailyCapText(state.quests, Date.now(), doneRows); dailyBox.setAttribute('aria-label', daily + ' quest' + (daily === 1 ? '' : 's') + ' completed today. Estimated cap: three quests per day.'); } const closingBox = state.ui && state.ui.querySelector('[data-closing]'); if (closingBox) { const closing = closingSoon(state.quests, Date.now()); closingBox.textContent = closing.text; closingBox.setAttribute('data-soon', closing.soon ? '1' : '0'); closingBox.setAttribute('data-closing-count', String(closing.count)); } const splitBox = state.ui && state.ui.querySelector('[data-split]'); if (splitBox) { const empty = !state.questsLoading && state.questsRead && state.questsRead.ok === true && !(state.quests || []).length; const readFailed = !state.questsLoading && state.questsRead && state.questsRead.ok === false && !(state.quests || []).length; const split = state.questsLoading && !(state.quests || []).length ? { text: 'loading quests…', pending: 0, claimed: 0 } : readFailed ? { text: 'could not read quests · retry', pending: 0, claimed: 0 } : empty ? { text: 'no quests on this account', pending: 0, claimed: 0 } : questSplit(state.quests); splitBox.textContent = split.text; splitBox.setAttribute('data-pending', String(split.pending)); splitBox.setAttribute('data-read', state.questsLoading ? 'loading' : readFailed ? 'error' : empty ? 'empty' : 'ok'); splitBox.setAttribute('data-claimed', String(split.claimed)); if (readFailed) { splitBox.setAttribute('role', 'button'); splitBox.setAttribute('tabindex', '0'); splitBox.setAttribute('title', 'Click to read quests again'); } else { splitBox.setAttribute('role', 'status'); if (splitBox.removeAttribute) splitBox.removeAttribute('tabindex'); splitBox.setAttribute('title', 'Quests still to claim and quests already claimed'); } } const leftBox = state.ui && state.ui.querySelector('[data-timeleft]'); if (leftBox) { const left = questTimeTotal(state.quests, Date.now()); leftBox.textContent = left.text; leftBox.setAttribute('data-timeleft-count', String(left.count)); leftBox.setAttribute('data-timeleft-ms', String(left.ms)); } const helpBox = state.ui && state.ui.querySelector('[data-helpline]'); if (helpBox) { const help = helperLine(state.quests); helpBox.textContent = help.text; helpBox.setAttribute('data-helpline-count', String(help.count)); helpBox.setAttribute('data-video-count', String((help.parts.find((p) => p.key === 'WATCH_VIDEO') || {}).count || 0)); helpBox.setAttribute('data-play-count', String((help.parts.find((p) => p.key === 'PLAY_ON_DESKTOP') || {}).count || 0)); } const readyBox = state.ui && state.ui.querySelector('[data-ready]'); if (readyBox) { const ready = readyLine(state.quests); readyBox.textContent = ready.text; readyBox.setAttribute('data-ready-count', String(ready.count)); readyBox.setAttribute('data-ready-orbs', String(ready.orbs)); } const weekBox = chart.querySelector('[data-week]'); const weekBars = chart.querySelector('[data-week-bars]'); if (weekBox) { const counts = weeklyQuestCounts(state.quests, Date.now(), doneRows); const label = weeklyQuestText(state.quests, Date.now(), doneRows); weekBox.textContent = label;         weekBox.setAttribute('aria-label', label + '. A streak counts consecutive days with at least one completed quest. The seven bars are the last seven local days, oldest first.'); if (weekBars) { if (weekBars.children.length !== 7) { weekBars.textContent = ''; for (let i = 0; i < 7; i += 1) weekBars.appendChild(document.createElement('i')); } const peak = Math.max(1, Math.max.apply(null, counts)); for (let i = 0; i < 7; i += 1) { const bar = weekBars.children[i]; bar.setAttribute('style', 'height:' + (4 + Math.round(counts[i] / peak * 12)) + 'px'); bar.setAttribute('title', (i === 6 ? 'Today' : (6 - i) + ' days ago') + ': ' + counts[i] + ' completed'); bar.setAttribute('aria-label', (i === 6 ? 'Today' : (6 - i) + ' days ago') + ': ' + counts[i] + ' completed'); } } }
      const monthBox = chart.querySelector('[data-month-total]'), monthBars = chart.querySelector('[data-month-bars]'); if (monthBox) { const monthCounts = monthlyQuestCounts(state.quests, doneRows); const monthTotal = monthCounts.reduce((sum, value) => sum + value, 0); const monthLabels = ['4w', '3w', '2w', '7d']; monthBox.textContent = monthTotal + ' in 4 weeks'; if (monthBars) { if (monthBars.children.length !== 4) { monthBars.textContent = ''; for (let i = 0; i < 4; i += 1) { const col = document.createElement('div'); col.className = 'dqc-month-col'; col.appendChild(document.createElement('b')); col.appendChild(document.createElement('i')); col.appendChild(document.createElement('span')); monthBars.appendChild(col); } } const monthPeak = Math.max(1, Math.max.apply(null, monthCounts)); for (let i = 0; i < 4; i += 1) { const col = monthBars.children[i]; col.children[0].textContent = String(monthCounts[i]); col.children[1].setAttribute('style', 'height:' + (monthCounts[i] ? 6 + Math.round(monthCounts[i] / monthPeak * 20) : 0) + 'px'); col.children[2].textContent = monthLabels[i]; col.setAttribute('title', monthLabels[i] + ': ' + monthCounts[i] + ' completed'); col.setAttribute('aria-label', monthLabels[i] + ': ' + monthCounts[i] + ' completed'); } monthBars.setAttribute('aria-label', 'Completed quests per week, oldest first: ' + monthCounts.join(', ')); } }
      const mix = chart.querySelector('[data-mix-bar]');
      if (mix) { const counts = { video: [0, 0], game: [0, 0], other: [0, 0] }; state.quests.forEach((q) => { const task = taskOf(q); const key = task && task.type === 'VIDEO' ? 'video' : task && task.type === 'GAME' ? 'game' : 'other'; counts[key][1] += 1; if (q.userStatus && q.userStatus.claimedAt) counts[key][0] += 1; }); for (const key of Object.keys(counts)) { const seg = mix.querySelector('[data-mixseg="' + key + '"]'); const label = chart.querySelector('[data-mixkey="' + key + '"]'); const pct = total ? Math.round(counts[key][1] / total * 100) : 0; if (seg) { seg.setAttribute('style', 'width:' + pct + '%;display:' + (counts[key][1] ? 'block' : 'none')); seg.setAttribute('aria-label', key + ' ' + counts[key][0] + ' of ' + counts[key][1]); } if (label) label.textContent = key[0].toUpperCase() + key.slice(1) + ' ' + counts[key][0] + '/' + counts[key][1]; } const mixTotal = chart.querySelector('[data-mix-total]'); if (mixTotal) mixTotal.textContent = total + ' quest' + (total === 1 ? '' : 's'); mix.setAttribute('aria-label', 'Video ' + counts.video[0] + ' of ' + counts.video[1] + ', game ' + counts.game[0] + ' of ' + counts.game[1] + ', other ' + counts.other[0] + ' of ' + counts.other[1] + ' quests'); }
      const due = chart.querySelector('[data-expiry]'); if (due) { const rows = planRows(state.quests); const label = (row) => row.task ? row.task.name : row.quest.id; const work = (row) => row.state === 'manual' ? 'manual' : !row.effort ? 'ready' : row.effort < 60 ? Math.ceil(row.effort) + 's' : row.effort < 3600 ? Math.ceil(row.effort / 60) + 'm' : Math.round(row.effort / 360) / 10 + 'h'; const count = (name) => rows.filter((row) => row.state === name).length; const parts = [count('fits') + ' fit', count('late') + ' late', count('manual') + ' manual'].filter((text) => text[0] !== '0'); const rtf = new Intl.RelativeTimeFormat(undefined, { style: 'long' }); due.querySelector('[data-expiry-count]').textContent = rows.length ? parts.join(' · ') : 'none'; due.querySelector('[data-expiry-rows]').innerHTML = rows.length ? rows.map((row) => '<div class="dqc-due-row" data-plan="' + row.state + '" title="' + esc(label(row) + ': ' + work(row) + ' work, ' + (row.hours < 24 ? Math.ceil(row.hours) + 'h' : Math.ceil(row.hours / 24) + 'd') + ' left') + '"><span>' + esc(label(row)) + '</span><span class="dqc-due-track" aria-hidden="true"><span class="dqc-due-work" style="width:' + Math.min(100, Math.round(row.effort / (row.hours * 3600) * 100)) + '%"></span></span><span class="dqc-due-num"><b>' + (row.hours < 24 ? Math.ceil(row.hours) + 'h' : Math.ceil(row.hours / 24) + 'd') + '</b><em>' + esc(work(row)) + '</em></span></div>').join('') : '<div class="dqc-meta">No dated quest.</div>'; due.setAttribute('aria-label', 'Deadline runway. ' + (rows.length ? rows.map((row) => label(row) + ': ' + work(row) + ' work, ' + (row.hours < 24 ? rtf.format(Math.ceil(row.hours), 'hour') : rtf.format(Math.ceil(row.hours / 24), 'day')) + ', ' + row.state).join('; ') : 'No quest has a deadline.') + '.'); }
      const dl = state.ui && state.ui.querySelector('[data-deadline]'); if (dl) { const rows = expiryRows(state.quests), next = deadlineText(rows); if (next) { const many = next.due > 1 ? ' · ' + next.due + ' due' : ''; const endsAt = new Date(rows[0].at).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' }); dl.textContent = 'next deadline ' + next.text + many; dl.setAttribute('data-soon', next.soon ? '1' : '0'); dl.hidden = false; dl.setAttribute('title', 'ends ' + endsAt); dl.setAttribute('aria-label', 'Next deadline in ' + next.text + (next.due > 1 ? ', ' + next.due + ' quests due' : '') + ', ends ' + endsAt); } else { dl.hidden = true; dl.setAttribute('data-soon', '0'); dl.textContent = ''; dl.setAttribute('title', ''); } }
      const orbBox = chart.querySelector('[data-orb-bar]'); if (orbBox) { const orbCounts = orbBuckets(state.quests.map((q) => { const claimed = Boolean(q.userStatus && q.userStatus.claimedAt), ready = !claimed && Boolean((q.userStatus && q.userStatus.completedAt) || journalState(q.id) === 'failed'); return { orbs: orbsOf(q), state: claimed ? 'claimed' : ready ? 'ready' : pillState(q).label === 'RUNNING' ? 'running' : 'waiting' }; })); const orbSum = orbCounts.claimed + orbCounts.ready + orbCounts.running + orbCounts.waiting; for (const key of Object.keys(orbCounts)) { const seg = orbBox.querySelector('[data-orbseg="' + key + '"]'); if (seg) { seg.setAttribute('style', 'width:' + (orbSum ? Math.round(orbCounts[key] / orbSum * 100) : 0) + '%;display:' + (orbCounts[key] ? 'block' : 'none')); seg.setAttribute('aria-label', key + ' ' + orbCounts[key] + ' Orbs'); } } const topQuest = state.quests.reduce((best, q) => orbsOf(q) > (best ? orbsOf(best) : 0) ? q : best, null), topOrbs = topQuest ? orbsOf(topQuest) : 0; const orbText = 'Orbs ' + orbSum + ' · ' + orbCounts.claimed + ' claimed · ' + orbCounts.ready + ' ready · ' + orbCounts.running + ' running · ' + orbCounts.waiting + ' waiting' + (topOrbs ? ' · top ' + topOrbs + ' Orbs' : ''); const orbKey = chart.querySelector('[data-orb-keyline]'); if (orbKey) orbKey.textContent = orbText; orbBox.setAttribute('aria-label', orbText.replace(' · ', ': ')); if (topOrbs && orbKey) orbKey.setAttribute('title', 'Top reward: ' + taskOf(topQuest).name + ' · ' + topOrbs + ' Orbs'); const readyBox = chart.querySelector('[data-ready-orbs]'); if (readyBox) { const readyOrbs = orbCounts.ready; readyBox.textContent = readyOrbs + ' Orb' + (readyOrbs === 1 ? '' : 's') + ' ready'; readyBox.setAttribute('data-state', readyOrbs ? 'ready' : 'none'); readyBox.setAttribute('aria-label', readyOrbs ? readyOrbs + ' Orbs ready to claim. Activate to show the ready quests.' : 'No Orbs ready to claim.'); } const goal = orbGoal(), goalBox = chart.querySelector('[data-orb-goal]'); if (goalBox) { const goalPct = goal ? Math.min(100, Math.round(orbCounts.claimed / goal * 100)) : 0; goalBox.textContent = goal ? 'Orb goal ' + goal + ' · ' + orbCounts.claimed + ' / ' + goal + ' · ' + goalPct + '%' : 'Orb goal off · ' + orbCounts.claimed + ' claimed · click to set'; goalBox.setAttribute('aria-label', goal ? 'Orb goal ' + goal + '. ' + orbCounts.claimed + ' Orbs claimed, ' + goalPct + ' percent. Activate to change the goal.' : 'No Orb goal. ' + orbCounts.claimed + ' Orbs claimed. Activate to set a goal.'); } }
const paceBox = state.ui.querySelector('[data-pace]'); if (paceBox) { const mode = paceMode(), range = PACE_MODES[mode], gap = range[0] / 1000 + ' to ' + range[1] / 1000, nextMode = { normal: 'slow', slow: 'quick', quick: 'normal' }[mode]; paceBox.textContent = 'pace ' + mode; paceBox.setAttribute('aria-pressed', mode === 'normal' ? 'false' : 'true'); paceBox.setAttribute('aria-label', 'Video pace ' + mode + ': one tick every ' + gap + ' seconds. Activate to switch to ' + nextMode + '.'); paceBox.title = 'Video tick gap: ' + gap + ' seconds'; } renderBudgetPlan(chart);
const bar = chart.querySelector('[data-chart-bar]');
      if (bar) bar.setAttribute('aria-label', 'Claimed ' + claimed + ', ready ' + ready + ', running ' + running + ', waiting ' + waiting + ' of ' + total + ' quests');
      chart.setAttribute('aria-label', 'Quest status: ' + claimed + ' claimed, ' + ready + ' ready, ' + running + ' running, ' + waiting + ' waiting');
    }
  }
  function focusQuest() { const rows = state.quests.filter((quest) => { const task = taskOf(quest), pill = task ? pillState(quest, task) : null; return pill && pill.supported && !pill.done && !blocked.has(quest.id) && !paused.has(quest.id) && !isHidden(quest.id) && state.selected.has(quest.id); }); if (!rows.length) return null; const order = new Map(planRows(rows).map((row, at) => [row.quest.id, at])); return rows.sort((a, b) => ((order.get(a.id) ?? 99) - (order.get(b.id) ?? 99)) || (pctOf(b) - pctOf(a)))[0]; }
  function scheduleTick() { if (state.tick) return; const retrying = state.running && Array.from(state.retryUntil.values()).some((at) => at > Date.now()); if (coolDownLeft() > 0 || retrying || state.waitingNext) state.tick = setTimeout(() => { state.tick = null; render(); }, 1000); else if (expiryRows(state.quests).some((row) => row.at - Date.now() < 36e5)) state.tick = setTimeout(() => { state.tick = null; render(); }, 30000); }
  function renderFocus() { const box = state.ui && state.ui.querySelector('[data-focus]'); if (!box) return; const quest = focusQuest(), task = quest && taskOf(quest), value = task ? questValue(quest, task.key) : 0, target = task ? Number(task.target) || 0 : 0, sig = quest ? quest.id + '|' + value + '|' + target + '|' + orbsOf(quest) + '|' + state.running : 'clear'; if (sig === state.focusSig) return; state.focusSig = sig; const name = box.querySelector('[data-focus-name]'), meta = box.querySelector('[data-focus-meta]'), go = box.querySelector('[data-focus-go]'), text = task ? (target ? Math.round(value) + ' / ' + Math.round(target) + ' s · ' + Math.round(pctOf(quest)) + '%' : 'Waiting for a task config') + (target > value ? ' · ' + etaText(value, target).replace('· ', '') : '') + (orbsOf(quest) ? ' · ' + orbsOf(quest) + ' Orbs' : '') : (state.quests.length ? 'No selected quest needs work.' : 'No quests loaded. Open the Quests page once.'); box.setAttribute('data-state', quest ? 'ready' : 'clear'); name.textContent = quest ? task.name : 'All clear'; meta.textContent = text; go.hidden = !quest; if (quest) { go.setAttribute('data-quest', quest.id); go.textContent = pillState(quest, task).label === 'RUNNING' ? 'Show' : 'Focus'; go.setAttribute('aria-label', (go.textContent === 'Show' ? 'Show ' : 'Focus ') + task.name + ' in the quest list'); } box.setAttribute('aria-label', quest ? 'Next up: ' + task.name + '. ' + text : 'Next up. ' + text); }
  function focusCard(id) { const panel = state.ui, list = panel && (panel.querySelector('#dqc-scroll') || panel.querySelector('#dqc-body')), findCard = () => panel && Array.from(panel.querySelectorAll('.dqc-card')).find((node) => node.getAttribute('data-quest') === id); let card = findCard(); if (!card && questFilter() !== 'all') { prefWrite(FILTER_KEY, 'all'); state.sig = ''; render(); card = findCard(); } if (!card) return; card.classList.add('dqc-focus-hit'); if (card.focus) card.focus({ preventScroll: true }); if (list && card.offsetTop) list.scrollTop = Math.max(0, card.offsetTop - list.offsetTop - 6); if (state.focusTimer) clearTimeout(state.focusTimer); state.focusTimer = setTimeout(() => card.classList.remove('dqc-focus-hit'), 1600); }
  function render() {
    const list = state.ui && state.ui.querySelector('[data-list]');
    if (!list) return;
    state.quests = state.quests.slice().sort(compareQuests);
    const sig = signature();
    if (sig !== state.sig) {
      state.sig = sig;
              const scroller = state.ui.querySelector('#dqc-scroll') || list, keep = scroller.scrollTop || 0, visible = visibleQuests();
        list.textContent = '';
        if (!state.quests.length) {
          const empty = document.createElement('div');
          empty.className = 'dqc-empty';
          empty.innerHTML = state.loadError ? '<b>Could not read quests</b><span>Press Info for the client report.</span>' : '<b>No quests yet</b><span>Open the Quests page once, then press Info.</span>';
          list.appendChild(empty);
        } else if (!visible.length) { const empty = document.createElement('div'); empty.className = 'dqc-empty'; if (nameQuery()) { empty.innerHTML = '<b>No ' + (questFilter() === 'all' ? 'quests' : FILTER_LABELS[questFilter()] + ' quests') + ' match</b><span>Nothing matches "' + esc(state.nameFilter.trim()) + '".</span><button type="button" class="dqc-filter-reset" data-empty-clear>Clear filter</button>'; empty.querySelector('[data-empty-clear]').addEventListener('click', () => setNameFilter('')); } else if (questType() !== 'all') { empty.innerHTML = '<b>No ' + questType() + ' quests</b><span>The type filter hides the rest.</span><button type="button" class="dqc-filter-reset" data-empty-type>Show all types</button>'; empty.querySelector('[data-empty-type]').addEventListener('click', () => setQuestType('all')); } else if (questReward() !== 'all') { empty.innerHTML = '<b>No ' + (questReward() === 'orbs' ? 'Orb reward' : 'no-Orb') + ' quests</b><span>The reward filter hides the rest.</span><button type="button" class="dqc-filter-reset" data-empty-reward>Show all rewards</button>'; empty.querySelector('[data-empty-reward]').addEventListener('click', () => setQuestReward('all')); } else if (minOrbs()) { empty.innerHTML = '<b>No quest pays ' + minOrbs() + ' Orbs or more</b><span>The Orbs floor hides the rest.</span><button type="button" class="dqc-filter-reset" data-empty-min>Show all Orbs</button>'; empty.querySelector('[data-empty-min]').addEventListener('click', () => setMinOrbs(0)); } else if (hideDone()) { empty.innerHTML = '<b>Claimed quests are hidden</b><span>The hide done filter hides the rest.</span><button type="button" class="dqc-filter-reset" data-empty-done>Show done</button>'; empty.querySelector('[data-empty-done]').addEventListener('click', () => { prefWrite(HIDE_DONE_KEY, '0'); state.sig = ''; render(); }); } else if (autoOnly() || fitOnly()) { empty.innerHTML = '<b>No quest passes the ' + (autoOnly() ? 'auto' : 'fit') + ' filter</b><span>The ' + (autoOnly() ? 'auto' : 'fit') + ' filter hides the rest.</span><button type="button" class="dqc-filter-reset" data-empty-only>Show every quest</button>'; empty.querySelector('[data-empty-only]').addEventListener('click', () => { prefWrite(AUTO_KEY, '0'); prefWrite(FIT_KEY, '0'); state.sig = ''; render(); }); } else if (questFilter() === 'all' && state.hidden.size) { empty.innerHTML = '<b>' + state.hidden.size + ' hidden quest' + (state.hidden.size === 1 ? '' : 's') + '</b><span>Show hidden to bring them back.</span><button type="button" class="dqc-filter-reset" data-empty-show>Show hidden</button>'; empty.querySelector('[data-empty-show]').addEventListener('click', clearHidden); } else { empty.innerHTML = '<b>No ' + FILTER_LABELS[questFilter()] + ' quests</b><span>Choose All to see every quest.</span><button type="button" class="dqc-filter-reset" data-empty-all>Show all</button>'; empty.querySelector('[data-empty-all]').addEventListener('click', () => setQuestFilter('all')); } list.appendChild(empty); } else {
          for (const quest of visible) list.appendChild(cardFor(quest)); for (const node of list.querySelectorAll('.dqc-card')) { if (node.dataset && node.dataset.quest && state.risen) state.risen.add(node.dataset.quest); }
        }
      scroller.scrollTop = keep;
    }
    tally(); scheduleTick(); renderFocus(); state.quests.forEach((quest) => { if (quest.userStatus && quest.userStatus.claimedAt) histAdd(quest.id, taskOf(quest) ? taskOf(quest).name : quest.id, orbsOf(quest)); }); const histBox = state.ui.querySelector('[data-history]'); if (histBox) { const line = historyLine(histLoad()); if (histBox.textContent !== line) histBox.textContent = line; } const histDialog = state.ui.querySelector('#dqc-history'); if (histDialog && !histDialog.hidden) paintHistory(); paintBalance(); const orbTodayBox = state.ui.querySelector('[data-orbtoday]'); if (orbTodayBox) { const today = todayOrbs(histLoad(), Date.now()); if (orbTodayBox.textContent !== today.text) orbTodayBox.textContent = today.text; orbTodayBox.setAttribute('data-orbs', String(today.orbs)); } const streakBox = state.ui.querySelector('[data-streak]'); if (streakBox) { const streak = claimStreak(histLoad(), Date.now()); if (streakBox.textContent !== streak.text) streakBox.textContent = streak.text; streakBox.setAttribute('data-days', String(streak.days)); } const orbsLeftBox = state.ui.querySelector('[data-orbsleft]'); if (orbsLeftBox) { const open = 'orbs open: ' + openOrbs(state.quests, orbsOf); if (orbsLeftBox.textContent !== open) orbsLeftBox.textContent = open; } if (!state.expiringSeen) state.expiringSeen = expiringLoad(); const alert = expiringAlert(state.quests, state.expiringSeen, Date.now()); if (alert) { alert.ids.forEach((id) => state.expiringSeen.add(id)); expiringSave(state.expiringSeen); log('expires soon: ' + alert.text, 'warn'); notifyReady('Quest ends soon', alert.text, 'dqc-expire-' + alert.id); const dl = state.ui.querySelector('#dqc-deadline'); if (dl) dl.setAttribute('data-alert', '1'); } if (state.running && !claimAllBusy.on) { const readyNow = readyClaimable(); if (!state.autoClaimSeen) state.autoClaimSeen = new Set(); if (!state.autoClaimPrimed) { readyNow.forEach((quest) => state.autoClaimSeen.add(quest.id)); state.autoClaimPrimed = true; } else { const due = readyNow.filter((quest) => !state.autoClaimSeen.has(quest.id) && !autoClaimTried.has(quest.id)); if (due.length) { autoClaimTried.add(due[0].id); state.autoClaimSeen.add(due[0].id); claim(due[0], false); } } } else if (!state.running) { state.autoClaimPrimed = false; state.autoClaimSeen = new Set(); }
  }
  const FILTER_LABELS = { all: 'all', done: 'claimed', ready: 'ready', running: 'running', waiting: 'waiting', hidden: 'hidden', pinned: 'pinned' }, FILTER_KEY = 'dqc-filter'; function questFilter() { const value = prefRead(FILTER_KEY); return Object.prototype.hasOwnProperty.call(FILTER_LABELS, value) ? value : 'all'; } function laneOf(quest) { if (quest.userStatus && quest.userStatus.claimedAt) return 'done'; if ((quest.userStatus && quest.userStatus.completedAt) || journalState(quest.id) === 'failed') return 'ready'; return pillState(quest).label === 'RUNNING' ? 'running' : 'waiting'; } function setQuestFilter(next) { if (!Object.prototype.hasOwnProperty.call(FILTER_LABELS, next)) return; prefWrite(FILTER_KEY, next); state.sig = ''; render(); } function nameQuery() { return String(state.nameFilter || '').trim().toLowerCase(); } function questNameOf(quest) { const task = taskOf(quest); return String((task && task.name) || quest.id || ''); } function visibleQuests() { const active = questFilter(), query = nameQuery(), type = questType(), reward = questReward(), floor = minOrbs(), auto = autoOnly(), fit = fitOnly(), hide = hideDone(); return state.quests.filter((quest) => { const hidden = isHidden(quest.id); return (active === 'hidden' ? hidden : active === 'pinned' ? !hidden && isPinned(quest.id) : !hidden && (active === 'all' || laneOf(quest) === active)) && (!hide || !(quest.userStatus && quest.userStatus.claimedAt)) && (type === 'all' || questKind(quest) === type) && (reward === 'all' || rewardKind(quest) === reward) && (!floor || orbsOf(quest) >= floor) && (!auto || drivableQuest(quest)) && (!fit || fitsDeadline(quest)) && (!query || (questNameOf(quest) + ' ' + (((quest.config || {}).application || {}).name || '')).toLowerCase().includes(query)); }); }   function setNameFilter(value) { state.nameFilter = String(value || ''); const input = state.ui && state.ui.querySelector('[data-name-filter]'); if (input && input.value !== state.nameFilter) input.value = state.nameFilter; state.sig = ''; render(); }
  const TYPE_LABELS = { all: 'all', video: 'video', game: 'game', other: 'other' }, TYPE_KEYS = ['all', 'video', 'game', 'other'], TYPE_KEY = 'dqc-type'; function questType() { const value = prefRead(TYPE_KEY); return Object.prototype.hasOwnProperty.call(TYPE_LABELS, value) ? value : 'all'; } function questKind(quest) { const task = taskOf(quest); return task && task.type === 'VIDEO' ? 'video' : task && task.type === 'GAME' ? 'game' : 'other'; } function questTypeNext() { return TYPE_KEYS[(TYPE_KEYS.indexOf(questType()) + 1) % TYPE_KEYS.length]; } function setQuestType(next) { if (!Object.prototype.hasOwnProperty.call(TYPE_LABELS, next)) return; prefWrite(TYPE_KEY, next); state.sig = ''; render(); } function cycleType() { setQuestType(questTypeNext()); } function selectableQuests() { return visibleQuests().filter((quest) => isSupported(taskOf(quest), quest) && !(quest.userStatus && quest.userStatus.completedAt)); } function toggleSelectVisible() { syncAccount(); const rows = selectableQuests(); if (!rows.length) { log('no quest to select here', 'warn'); return; } const all = rows.every((quest) => state.selected.has(quest.id)); rows.forEach((quest) => { if (all) { state.selected.delete(quest.id); state.optedOut.add(quest.id); } else { state.selected.add(quest.id); state.optedOut.delete(quest.id); state.seen.add(quest.id); if (state.mods) beatIfDriven(state.mods, quest); } }); saveIds(accountKey('dqc-opted-out'), state.optedOut); log((all ? 'cleared ' : 'selected ') + rows.length + ' quest' + (rows.length === 1 ? '' : 's'), all ? '' : 'ok'); state.sig = ''; render(); }
  const REWARD_LABELS = { all: 'all', orbs: 'orbs', other: 'no orbs' }, REWARD_KEYS = ['all', 'orbs', 'other'], REWARD_KEY = 'dqc-reward'; function questReward() { const value = prefRead(REWARD_KEY); return Object.prototype.hasOwnProperty.call(REWARD_LABELS, value) ? value : 'all'; } function rewardKind(quest) { return orbsOf(quest) > 0 ? 'orbs' : 'other'; } function questRewardNext() { return REWARD_KEYS[(REWARD_KEYS.indexOf(questReward()) + 1) % REWARD_KEYS.length]; } function setQuestReward(next) { if (!Object.prototype.hasOwnProperty.call(REWARD_LABELS, next)) return; prefWrite(REWARD_KEY, next); state.sig = ''; render(); } function cycleReward() { setQuestReward(questRewardNext()); }
  const MIN_ORBS = [0, 50, 100, 250, 500, 1000], MIN_ORBS_KEY = 'dqc-min-orbs'; function minOrbs() { const raw = prefRead(MIN_ORBS_KEY); if (raw === null) return 0; const n = Number(raw); return MIN_ORBS.indexOf(n) >= 0 ? n : 0; } function minOrbsNext() { return MIN_ORBS[(MIN_ORBS.indexOf(minOrbs()) + 1) % MIN_ORBS.length]; } function setMinOrbs(next) { if (MIN_ORBS.indexOf(Number(next)) < 0) return; prefWrite(MIN_ORBS_KEY, Number(next)); state.sig = ''; render(); } function cycleMinOrbs() { setMinOrbs(minOrbsNext()); }
  const AUTO_KEY = 'dqc-auto', FIT_KEY = 'dqc-fit'; function autoOnly() { return prefRead(AUTO_KEY) === '1'; } function fitOnly() { return prefRead(FIT_KEY) === '1'; } function drivableQuest(quest) { return Boolean(quest && quest.userStatus && quest.userStatus.claimedAt) || isSupported(taskOf(quest), quest); } function fitsDeadline(quest) { const task = taskOf(quest), left = expiresIn(quest); if (!left || !task || !isSupported(task, quest)) return true; return Math.max(0, Number(task.target) - questValue(quest, task.key)) * 1000 <= left; } function toggleAuto() { prefWrite(AUTO_KEY, autoOnly() ? '0' : '1'); state.sig = ''; render(); } function toggleFit() { prefWrite(FIT_KEY, fitOnly() ? '0' : '1'); state.sig = ''; render(); } const HIDE_DONE_KEY = 'dqc-hide-done'; function hideDone() { return prefRead(HIDE_DONE_KEY) === '1'; } function toggleHideDone() { prefWrite(HIDE_DONE_KEY, hideDone() ? '0' : '1'); state.sig = ''; render(); }
  const DENSITY_KEY = 'dqc-density'; function densityMode() { return prefRead(DENSITY_KEY) === 'compact' ? 'compact' : 'roomy'; } function applyDensity() { const panel = state.ui, compact = densityMode() === 'compact'; if (panel) panel.setAttribute('data-density', compact ? 'compact' : 'roomy'); const button = panel && panel.querySelector('[data-density-toggle]'); if (button) { button.textContent = 'density ' + (compact ? 'compact' : 'roomy'); button.setAttribute('aria-pressed', compact ? 'true' : 'false'); button.setAttribute('aria-label', 'Density ' + (compact ? 'compact' : 'roomy') + '. Activate to switch density.'); button.title = compact ? 'Compact density: click for roomy' : 'Roomy density: click for compact (hides the log and stats)'; } } function cycleDensity() { prefWrite(DENSITY_KEY, densityMode() === 'compact' ? 'roomy' : 'compact'); applyDensity(); state.sig = ''; render(); }
  function isExpanded(id) { return Boolean(state.expanded && state.expanded.has(id)); } function questDetails(quest) { const task = taskOf(quest), app = quest.config && quest.config.application, at = (value) => { const time = Date.parse(value || ''); return Number.isFinite(time) ? new Date(time).toLocaleString() : ''; }, requirement = task ? String(task.type || 'task').toLowerCase() + ' · target ' + Math.round(Number(task.target) || 0) + (task.type === 'ACTIVITY' || task.type === 'ACHIEVEMENT' ? '' : ' s') : 'no task config', reward = orbsOf(quest) ? orbsOf(quest) + ' Orbs' : 'no Orbs', expiry = at((quest.config && (quest.config.expiresAt || quest.config.expires_at)) || (quest && (quest.expiresAt || quest.expires_at))), enrolled = at(quest.userStatus && quest.userStatus.enrolledAt), claimed = at(quest.userStatus && quest.userStatus.claimedAt); return [requirement, 'app ' + ((app && (app.name || app.id)) || 'unknown'), reward, expiry ? 'ends ' + expiry : 'no end date', enrolled ? 'enrolled ' + enrolled : 'not started', claimed ? 'claimed ' + claimed : ''].filter(Boolean).join(' · '); }
  function toggleDetails(id) { const quest = state.quests.find((item) => item.id === id); if (!quest) return; syncAccount(); if (state.expanded.has(id)) state.expanded.delete(id); else state.expanded.add(id); saveIds(accountKey('dqc-expanded'), state.expanded); log((isExpanded(id) ? 'details shown for ' : 'details hidden for ') + questNameOf(quest)); state.sig = ''; render(); }
  function resetFilters() { const had = questFilter() !== 'all' || Boolean(nameQuery()) || questType() !== 'all' || questReward() !== 'all' || minOrbs() > 0 || autoOnly() || fitOnly() || hideDone(); state.nameFilter = ''; const input = state.ui && state.ui.querySelector('[data-name-filter]'); if (input) input.value = ''; prefWrite(FILTER_KEY, 'all'); prefWrite(TYPE_KEY, 'all'); prefWrite(REWARD_KEY, 'all'); prefWrite(MIN_ORBS_KEY, 0); prefWrite(AUTO_KEY, '0'); prefWrite(FIT_KEY, '0'); prefWrite(HIDE_DONE_KEY, '0'); if (had) log('filters cleared · showing all quests', 'ok'); state.sig = ''; render(); return had; }
  function toggleKeys(show) { const box = state.ui && state.ui.querySelector('#dqc-keys'); if (!box) return; const next = typeof show === 'boolean' ? show : box.hidden; box.hidden = !next; const button = state.ui.querySelector('[data-keys]'); if (button) button.setAttribute('aria-expanded', next ? 'true' : 'false'); }
  function toggleHidden(id) { const quest = state.quests.find((item) => item.id === id); if (!quest) return; syncAccount(); const name = questNameOf(quest); if (isHidden(id)) { state.hidden.delete(id); log('shown ' + name, 'ok'); } else { state.hidden.add(id); log('hidden ' + name + ' · out of the run'); } saveIds(accountKey('dqc-hidden'), state.hidden); state.sig = ''; render(); }
  function togglePinned(id) { const quest = state.quests.find((item) => item.id === id); if (!quest) return; syncAccount(); const name = questNameOf(quest); if (isPinned(id)) { state.pinned.delete(id); log('unpinned ' + name, 'ok'); } else { state.pinned.add(id); log('pinned ' + name + ' · kept at the top'); } saveIds(accountKey('dqc-pinned'), state.pinned); state.sig = ''; render(); }
  function clearHidden() { syncAccount(); const count = state.hidden.size; if (!count) return; state.hidden.clear(); saveIds(accountKey('dqc-hidden'), state.hidden); if (questFilter() === 'hidden') prefWrite(FILTER_KEY, 'all'); log('showed ' + count + ' hidden quest' + (count === 1 ? '' : 's'), 'ok'); state.sig = ''; render(); }
  const BUDGET_KEY = 'dqc-budget', BUDGETS = [0, 15, 30, 60, 120, 240]; function budgetMinutes() { const raw = prefRead(BUDGET_KEY); if (raw === null) return 0; const n = Number(raw); return BUDGETS.indexOf(n) >= 0 ? n : 0; } function budgetNext() { return BUDGETS[(BUDGETS.indexOf(budgetMinutes()) + 1) % BUDGETS.length]; } function budgetLabel(minutes = budgetMinutes()) { return !minutes ? 'off' : minutes >= 60 ? (minutes / 60) + 'h' : minutes + 'm'; } function budgetDur(seconds) { const s = Math.max(0, Math.round(seconds)); return s < 60 ? s + 's' : s < 3600 ? Math.ceil(s / 60) + 'm' : Math.round(s / 360) / 10 + 'h'; } function cycleBudget() { prefWrite(BUDGET_KEY, budgetNext()); state.sig = ''; render(); } function budgetPlan(now = Date.now()) { const minutes = budgetMinutes(), limit = minutes * 60; const rows = visibleQuests().filter((quest) => { const task = taskOf(quest); return Boolean(task) && isSupported(task, quest) && !(quest.userStatus && (quest.userStatus.completedAt || quest.userStatus.claimedAt)) && !isHidden(quest.id); }).map((quest) => ({ quest, name: questNameOf(quest), work: workLeft(quest), at: deadlineKey(quest) })).filter((row) => row.work > 0); const timed = rows.filter((row) => Number.isFinite(row.work)).sort((a, b) => (a.at === b.at ? 0 : a.at < b.at ? -1 : 1) || (a.work - b.work)); const untimed = rows.length - timed.length; let used = 0, fit = 0, late = 0, fitWork = 0; const planned = timed.map((row) => { used += row.work; const fits = used <= limit; const isLate = Number.isFinite(row.at) && row.at < now + used * 1000; if (fits) { fit += 1; fitWork += row.work; } if (isLate) late += 1; return { ...row, fits, late: isLate, projected: used }; }); return { minutes, limit, rows: planned, fit, over: timed.length - fit, late, untimed, totalWork: used, fitWork }; }
function budgetApply(){return prefRead('dqc-budget-apply')==='1'}function applyBudget(){syncAccount();const plan=budgetPlan();if(!plan.fit){log('no quest fits the '+budgetLabel(plan.minutes)+' budget','warn');return}const names=plan.rows.filter((row)=>row.fits).map((row)=>row.quest.id);let added=0;for(const id of names){if(!state.selected.has(id)){state.selected.add(id);added+=1}}for(const quest of state.quests){const task=taskOf(quest);if(task&&isSupported(task,quest)&&!names.includes(quest.id)&&!state.optedOut.has(quest.id))state.selected.delete(quest.id)}prefWrite('dqc-budget-apply','1');log('applied the '+budgetLabel(plan.minutes)+' budget: '+names.length+' quest'+(names.length===1?'':'s')+' selected'+(added?' ('+added+' new)':''),'ok');state.sig='';render()} function renderBudgetPlan(chart) { const plan = budgetPlan(), box = chart.querySelector('[data-budget-plan]'), button = state.ui && state.ui.querySelector('[data-budget]'); if (button) { const next = budgetNext(); button.textContent = 'budget ' + budgetLabel(plan.minutes); button.setAttribute('aria-pressed', plan.minutes ? 'true' : 'false'); button.setAttribute('aria-label', plan.minutes ? 'Time budget ' + budgetLabel(plan.minutes) + '. Activate to switch to ' + budgetLabel(next) + '.' : 'Time budget off. Activate to plan a ' + budgetLabel(next) + ' session.'); button.title = 'Session time budget: click to cycle off, 15m, 30m, 1h, 2h, 4h'; } if (!box) return; if (!plan.minutes) { box.hidden = true; box.setAttribute('aria-label', 'Time budget off'); return; } box.hidden = false; box.setAttribute('data-late', plan.late ? '1' : '0'); box.setAttribute('data-apply', budgetApply() ? '1' : '0'); const count = box.querySelector('[data-budget-count]'), line = box.querySelector('[data-budget-line]'), bar = box.querySelector('[data-budget-bar]'), has = plan.rows.length > 0, pct = has && plan.totalWork ? Math.round(plan.fitWork / plan.totalWork * 100) : 0; if (count) count.textContent = budgetLabel(plan.minutes); const fitSeg = bar && bar.querySelector('[data-budget-seg="fit"]'), overSeg = bar && bar.querySelector('[data-budget-seg="over"]'); if (fitSeg) fitSeg.setAttribute('style', 'width:' + pct + '%'); if (overSeg) overSeg.setAttribute('style', 'width:' + (has ? 100 - pct : 0) + '%'); const text = has ? plan.fit + ' fit · ' + plan.over + ' over · ' + plan.late + ' late · ' + budgetDur(plan.fitWork) + ' of ' + budgetDur(plan.totalWork) + (plan.untimed ? ' · ' + plan.untimed + ' untimed' : '') : 'no timed work in view' + (plan.untimed ? ' · ' + plan.untimed + ' untimed' : ''); if (line) { line.textContent = text + (plan.fit ? ' · enter applies the ' + plan.fit + ' that fit' : ''); line.title = has ? 'Visible supported quests, nearest deadline first; the planned finish must land before expiry. Enter selects the quests that fit.' : 'Show a supported timed quest to plan this budget.'; } const copyBtn = box.querySelector('[data-budget-copy]'); if (copyBtn) { copyBtn.hidden = !has; if (!copyBtn.dataset.wired) { copyBtn.dataset.wired = '1'; copyBtn.addEventListener('click', () => copyDay()); copyBtn.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); copyDay(); } }); } } const aria = 'Time budget ' + plan.minutes + ' minutes: ' + (has ? plan.fit + ' fit, ' + plan.over + ' over, ' + plan.late + ' late. ' + budgetDur(plan.fitWork) + ' of ' + budgetDur(plan.totalWork) + ' of work fits' + (plan.untimed ? ', ' + plan.untimed + ' quests untimed' : '') : 'no timed work in view') + (plan.fit ? '. Press Enter to select the ' + plan.fit + ' that fit' : '') + '.'; box.setAttribute('aria-label', aria); if (bar) bar.setAttribute('aria-label', aria); }
  function sealedFor(quest) { return (quest && quest.trafficMetadataSealed) || null; }
  function enrollBody(quest) { return { platform: 0, location: 11, is_targeted: false, metadata_sealed: null, traffic_metadata_sealed: sealedFor(quest) }; }
  async function enroll(quest) {
    if (quest.userStatus && quest.userStatus.enrolledAt) return true;
    if (enrollClosed) return false;
    if (!isSupported(taskOf(quest), quest)) return true;
    try {
      await enqueue('/quests/' + quest.id + '/enroll', enrollBody(quest));
      log('joined ' + (taskOf(quest) ? taskOf(quest).name : quest.id), 'ok');
      return true;
    } catch (err) {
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
      return;
    }
    const step = videoDelay() / 1000;
    const clock = videoClock.get(quest.id) || { base: current, at: Date.now() };
    videoClock.set(quest.id, clock);
    const ceiling = clock.base + (Date.now() - clock.at) / 1000 + VIDEO_SLACK_S;
    const next = Math.min(task.target, ceiling, Number((current + step).toFixed(6)));
    if (next <= current) return;
    try {
      await enqueue('/quests/' + quest.id + '/video-progress', { timestamp: next });
      sent.set(quest.id, next);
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
        log(task.name + ': not available on this account', 'err');
      } else log('video error: ' + errorText(err), 'err');
    }
  }
  const claimBusy = new Set();
  function journalState(id) { const entry = state.journal.get(id); return entry ? entry.state : ''; }
  function journalSettled(id) { const stateName = journalState(id); return stateName === 'done' || stateName === 'failed'; }
  function hydrateSaved() {
    const saved = accountKey('dqc-opted-out');
    if (saved) state.optedOut = new Set([...state.optedOut, ...loadIds(saved)]);
    journalLoad();
    state.hidden = loadIds(accountKey('dqc-hidden'));
    state.pinned = loadIds(accountKey('dqc-pinned'));
    state.expanded = loadIds(accountKey('dqc-expanded'));
    blocked.clear();
    state.journal.forEach((entry, id) => {
      if (entry.state === 'skipped' && journalFresh(entry)) blocked.add(id);
    });
  }
  function rememberClaimed(id) { journalMark(id, 'done'); }
  function rememberClaimFailed(id) { journalMark(id, 'failed'); }
  function newerRelease(latest, current) { const a = String(latest).split('.').map(Number), b = String(current).split('.').map(Number); for (let i = 0; i < Math.max(a.length, b.length); i += 1) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0); return false; }
  function doctorRows(info) {
    const i = info || {};
    const newer = i.checking ? 'checking…' : !i.latest ? 'not checked' : newerRelease(i.latest, i.version) ? 'yes · ' + i.latest : 'no';
    return [['Installed version', i.version || 'unknown'], ['Newer release', newer], ['Discord account', i.account ? 'connected' : 'not found'], ['Quest data', i.loaded ? i.quests + ' quests loaded' : 'not loaded'], ['Panel storage', i.storage ? 'read and write' : 'blocked'], ['Ready Orbs', i.rewards ? i.rewards + ' ready to claim' + (i.topOrbs ? ' · top ' + i.topOrbs : '') : 'none'], ['Best value', i.bestValue || 'none'], ['What is missing', i.missing || 'nothing'], ['Last error', i.lastError || 'none']].map(([label, value]) => ({ label, value }));
  }
  function doctorInfo() {
    const last = state.lines.slice().reverse().find((line) => line.kind === 'err'), account = resolveAccount(), loaded = Boolean(state.mods && state.mods.questStore), best = state.quests.reduce((top, q) => valueRate(q) > (top ? valueRate(top) : 0) ? q : top, null);
    const missing = !account ? 'Open Discord while signed in.' : !loaded ? 'Open the Quests page once.' : '';
    let storage = true; try { localStorage.setItem('dqc-doctor-probe', '1'); storage = localStorage.getItem('dqc-doctor-probe') === '1'; localStorage.removeItem('dqc-doctor-probe'); } catch (err) { storage = false; }
    return { version: VERSION, latest: state.latestRelease || '', checking: Boolean(state.doctorChecking), account, quests: state.quests.length, loaded, storage, rewards: state.quests.filter((q) => laneOf(q) === 'ready').reduce((sum, q) => sum + orbsOf(q), 0), topOrbs: state.quests.reduce((max, q) => Math.max(max, orbsOf(q)), 0), bestValue: best ? rateText(valueRate(best)) + ' · ' + taskOf(best).name : 'none', missing, lastError: last ? last.text : '' };
  }
  function renderDoctor(rows) {
    const box = state.ui && state.ui.querySelector('[data-doctor]'); if (!box) return;
    box.textContent = ''; for (const row of rows) { const line = document.createElement('div'); line.className = 'dqc-doctor-row'; line.innerHTML = '<span>' + esc(row.label) + '</span><b>' + esc(row.value) + '</b>'; box.appendChild(line); }
  }
  function closeDoctor(restore) { const panel = state.ui, doctor = panel && panel.querySelector('#dqc-doctor'); if (!doctor || doctor.hidden) return; doctor.hidden = true; const opener = panel.querySelector('#dqc-doctor-open'); if (restore && opener && opener.focus) opener.focus(); }
  function openDoctor() {
    const doctor = state.ui && state.ui.querySelector('#dqc-doctor'), close = doctor && doctor.querySelector('#dqc-doctor-close'); if (!doctor) return;
    doctor.hidden = false; state.doctorChecking = true; doctor.setAttribute('aria-busy', 'true'); if (close && close.focus) close.focus(); renderDoctor(doctorRows(doctorInfo()));
    readLatestRelease().then((release) => { state.doctorChecking = false; doctor.setAttribute('aria-busy', 'false'); if (release && release.tag_name) state.latestRelease = String(release.tag_name).replace(/^v/, ''); if (state.ui && !state.ui.querySelector('[data-doctor]').hidden) renderDoctor(doctorRows(doctorInfo())); });
  }
  function updateNote(release, latest, link, note) { link.textContent = 'update v' + latest; link.title = 'v' + latest + ' is available. Click to see what changed.'; link.hidden = false; const open = note && note.querySelector('#dqc-upd-open'); if (open) open.setAttribute('href', 'https://github.com/ezurinho/discord-quest-completer/releases/tag/v' + latest); const get = note && note.querySelector('#dqc-upd-get'); if (get) get.hidden = false; if (!note) return; const raw = String((release && release.body) || '').split('\n').map((line) => line.trim()).filter((line) => line && !/^#/.test(line)); const bullets = raw.filter((line) => /^[-*]/.test(line)).map((line) => line.replace(/^[-*]\s*/, '').replace(/[#*_`>\[\]]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 3); const fallback = raw.filter((line) => !/^[-*]/.test(line))[0] || ''; const short = (bullets.length ? bullets : [fallback || 'open the release page']).map((line) => line.slice(0, 110)); const ver = note.querySelector('[data-upd-ver]'), list = note.querySelector('[data-upd-list]'); if (ver) ver.textContent = 'v' + latest + ' · what changed'; if (list) list.innerHTML = short.map((line) => '<li>' + esc(line) + '</li>').join(''); note.title = short.join(' · '); note.hidden = true; link.setAttribute('aria-expanded', 'false'); }
  async function readLatestRelease() { try { const res = await fetch(UPDATE_API, { cache: 'no-store', ...(typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? { signal: AbortSignal.timeout(8000) } : {}) }); if (res && res.ok) { const release = await res.json(); if (release && release.tag_name) return release; } } catch (err) { /* offline or rate limited */ } return null; }
  async function applyUpdate() { const release = state.updateRelease || {}; const latest = String(release.tag_name || '').replace(/^v/, ''); if (!latest) return; const assetInfo = (release.assets || []).find((item) => item && item.name === UPDATE_USER) || {}; const asset = assetInfo.browser_download_url || ''; const want = String(assetInfo.digest || '').replace(/^sha256:/i, '').toLowerCase(); if (!/^\d+\.\d+\.\d+$/.test(latest)) { log('update version mismatch · not applied · try the release page', 'err'); return; } if (!/^[0-9a-f]{64}$/.test(want)) { log('update checksum missing · not applied', 'err'); return; } const candidates = [UPDATE_RAW + 'v' + latest + '/' + UPDATE_USER, asset].filter(Boolean); let text = '', size = 0, bad = false; for (const url of candidates) { try { const bytes = await fetchUserScript(url); const hash = await sha256Hex(bytes); if (hash !== want) { bad = true; log('update checksum mismatch · trying next source', 'warn'); continue; } size = bytes.length; text = new TextDecoder('utf-8').decode(bytes); break; } catch (err) { log('update download failed: ' + errorText(err), 'err'); } } if (!text) { log(bad ? 'update checksum mismatch · not applied · try the release page' : 'update download failed · not applied · try the release page', 'err'); return; } const meta = /@version\s+([\d.]+)/.exec(text), ver = /const VERSION = '([\d.]+)'/.exec(text); if (!meta || meta[1] !== latest || !ver || ver[1] !== latest) { log('update version mismatch · not applied · try the release page', 'err'); return; } log('update v' + latest + ' downloaded · sha256 ok · ' + size + ' bytes', 'ok'); try { await navigator.clipboard.writeText(text); log('update copied to the clipboard · paste it in the console to apply', 'ok'); } catch (err) { log('update verified · clipboard unavailable · open the release page and copy it by hand', 'err'); } }
  function checkUpdate() { if (typeof fetch !== 'function') return Promise.resolve(false); const link = state.ui && state.ui.querySelector('#dqc-upd'), note = state.ui && state.ui.querySelector('#dqc-upd-note'); if (!link) return Promise.resolve(false); const hide = () => { link.hidden = true; link.setAttribute('aria-expanded', 'false'); if (note) note.hidden = true; state.updateRelease = null; }; return readLatestRelease().then((release) => { state.updateCheckedAt = Date.now(); const latest = release && String(release.tag_name || '').replace(/^v/, ''); if (!latest) { hide(); return false; } state.latestRelease = latest; if (!newerRelease(latest, VERSION)) { hide(); return false; } state.updateRelease = release; updateNote(release, latest, link, note); return true; }).catch(() => { hide(); return false; }); }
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
      histAdd(quest.id, name, orbsOf(quest));
      log('claimed ' + name, 'ok');
      if (state.balance !== null) refreshBalance(false);
    } catch (err) {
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
        histAdd(quest.id, name, orbsOf(quest));
        log('claimed ' + name + ' (second try)', 'ok');
        if (state.balance !== null) refreshBalance(false);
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
  const claimAllBusy = { on: false }; const autoClaimTried = new Set();
  function readyClaimable() { return state.quests.filter((quest) => !isHidden(quest.id) && quest.userStatus && quest.userStatus.completedAt && !quest.userStatus.claimedAt && journalState(quest.id) !== 'done' && !claimBusy.has(quest.id)); }
  async function claimAllReady() {
    if (claimAllBusy.on) return;
    const list = readyClaimable();
    if (!list.length) return;
    if (!state.running) { log('press Start first · claims run while the panel is started', 'warn'); return; }
    claimAllBusy.on = true; state.armAt = 0; render(); let ok = 0;
    try { for (const quest of list) { if (!state.running) break; await claim(quest, true); if (journalState(quest.id) === 'done') ok += 1; } } finally { claimAllBusy.on = false; state.sig = ''; render(); }
    log('claimed ' + ok + ' of ' + list.length + (ok < list.length ? ' · press CLAIM on what is left' : ''), ok === list.length ? 'ok' : 'err');
  }
  const sent = new Map();
  const videoClock = new Map();
  function nextVideoQuest() {
    const waiting = state.quests.filter((quest) => {
      if (quest.userStatus && quest.userStatus.completedAt) return false;
      if (blocked.has(quest.id)) return false;
      if (!state.selected.has(quest.id)) return false;
      if (paused.has(quest.id) || isHidden(quest.id)) return false;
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
        const fresh = refreshQuests(state.mods); if (fresh.length) state.quests = fresh;
        const quest = nextVideoQuest();
        render(); if (quest) await videoTick(quest, taskOf(quest));
      } else { render(); }
      if (state.running) state.video = ownedTimeout(loop, videoDelay());
    };
    state.video = ownedTimeout(loop, 500);
  }
  const standIns = new Map(); let nextPid = 2000000000;
  const PATCHED = ['getRunningGames', 'getGameForPID', 'getVisibleGame', 'getVisibleRunningGames', 'getRunningDiscordApplicationIds', 'getCandidateGames'];
  function fakeGame(appId) {
    const id = appId || '000000000000000000';
    if (standIns.has(id)) return standIns.get(id);
    const now = Date.now();
    const safe = String(id).replace(/[^0-9]/g, '') || '0';
    const exe = 'quest-' + safe + '.exe';
    const game = {
      pid: nextPid++,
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
      dispatcher.dispatch({ type: 'RUNNING_GAMES_CHANGE', added, removed, games: store.getRunningGames() });
    } catch (err) { log('the client refused the game event: ' + errorText(err), 'err'); }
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
  function streamKey(mods) {
    try {
      const user = mods.userStore && mods.userStore.getCurrentUser && mods.userStore.getCurrentUser();
      const ownerId = user && user.id;
      if (!ownerId) return null;
      try { const dms = mods.chanStore && mods.chanStore.getSortedPrivateChannels && mods.chanStore.getSortedPrivateChannels(); const dm = dms && dms[0]; if (dm && dm.id) return 'call:' + dm.id + ':' + ownerId; } catch (err) { /* no dm store */ }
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
  const activityDriven = (quest, task) => task && state.running && state.selected.has(quest.id) && !isHidden(quest.id) && !paused.has(quest.id) && !blocked.has(quest.id) && questValue(quest, task.key) < task.target;
  function beatIfDriven(mods, quest) {
    const task = taskOf(quest);
    if (task && task.type === 'ACTIVITY' && activityDriven(quest, task)) beat(mods, quest, task).catch(() => {});
  }
  async function beat(mods, quest, task) {
    if (beating.has(quest.id) || !state.running) return;
    const key = streamKey(mods);
    if (!key) { log(task.name + ': needs a voice channel to heartbeat', 'err'); return; }
    beating.add(quest.id);
    let idle = 0, stalled = false;
    let last = questValue(quest, task.key);
    try {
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
        if (idle >= 4) { log(task.name + ': Discord is not accepting activity beats', 'err'); stalled = true; break; }
        if (Number.isFinite(value) && value >= task.target) break;
        if (!(await sleep(15000))) break;
        const fresh = refreshQuests(mods); if (fresh.length) state.quests = fresh;
        quest = state.quests.find((q) => q.id === quest.id) || quest;
      }
      if (state.running && !stalled) await enqueue('/quests/' + quest.id + '/heartbeat', { stream_key: key, application_id: String(task.appId || ''), terminal: true });
    } catch (err) {
      log('activity heartbeat failed: ' + errorText(err), 'err');
    } finally { beating.delete(quest.id); }
  }
  const activeGames = new Set();
  const gameApp = new Map();
  const paused = new Set(), pauseAllKept = new Set();
  const GAME_LIMIT_KEY = 'dqc-game-limit';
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
  function togglePause(id) {
    const quest = state.quests.find((q) => q.id === id);
    if (!quest) return;
    if (!paused.has(id) && (!state.selected.has(id) || !isSupported(taskOf(quest), quest) || startsAt(quest) || (quest.userStatus && quest.userStatus.completedAt))) { log('not a quest this script drives', 'warn'); return; }
    const name = taskOf(quest) ? taskOf(quest).name : id;
    if (paused.has(id)) {
      paused.delete(id); pauseAllKept.delete(id); log('resumed ' + name, 'ok');
      if (state.mods) beatIfDriven(state.mods, quest);
      const task = taskOf(quest);
      if (state.running && task && !(quest.userStatus && quest.userStatus.enrolledAt)) joinOrRetry(quest, task);
    } else {
      paused.add(id); pauseAllKept.add(id);
      log('paused ' + name + ' · the rest keeps running');
    }
    pausedSave();
    if (state.mods) pumpGames(state.mods);
    state.sig = '';
    render();
  }
  function pauseAllToggle() {
    const live = state.quests.filter((quest) => state.selected.has(quest.id) && !(quest.userStatus && quest.userStatus.completedAt) && isSupported(taskOf(quest), quest));
    if (!live.length) { log('no quest to pause or resume', 'warn'); return; }
    const parking = live.some((quest) => !paused.has(quest.id)); let resumed = 0;
    if (parking) { for (const quest of live) { if (!paused.has(quest.id)) paused.add(quest.id); else pauseAllKept.add(quest.id); } }
    else { for (const quest of live) { if (pauseAllKept.has(quest.id) || !paused.has(quest.id)) continue; paused.delete(quest.id); resumed += 1; if (state.mods) beatIfDriven(state.mods, quest); if (state.running) { const task = taskOf(quest); if (task && !(quest.userStatus && quest.userStatus.enrolledAt)) joinOrRetry(quest, task); } } pauseAllKept.clear(); }
    pausedSave(); if (state.mods) pumpGames(state.mods); log((parking ? 'paused ' + live.length : 'resumed ' + resumed) + ' quest' + (live.length === 1 ? '' : 's') + ' · the run keeps its place'); state.sig = ''; render();
  }
  function releaseGame(mods, id) {
    const appId = gameApp.get(id);
    gameApp.delete(id);
    activeGames.delete(id);
    if (!appId || !mods) return;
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
  function pumpGames(mods) {
    if (!mods) return;
    for (const id of Array.from(activeGames)) {
      const quest = state.quests.find((q) => q.id === id);
      const task = quest && taskOf(quest);
      const alive = Boolean(quest) && !(quest.userStatus && quest.userStatus.completedAt)
        && !blocked.has(id) && !paused.has(id) && !isHidden(id) && state.selected.has(id)
        && task && isSupported(task, quest);
      if (!alive) releaseGame(mods, id);
    }
    if (!state.running) return;
    const limit = gameLimit();
    for (const quest of state.quests) {
      if (activeGames.size >= limit) break;
      if (activeGames.has(quest.id) || paused.has(quest.id) || blocked.has(quest.id) || isHidden(quest.id)) continue;
      if (!state.selected.has(quest.id)) continue;
      if (quest.userStatus && quest.userStatus.completedAt) continue;
      const task = taskOf(quest);
      if (!task || (task.type !== 'GAME' && task.type !== 'STREAM')) continue;
      if (!isSupported(task, quest)) continue;
      activateGame(mods, quest, task);
    }
  }
  async function retryRead() { if (!state.running || !state.mods) { run(); return; } state.questsLoading = true; state.questsRead = null; render(); state.quests = await loadQuests(state.mods); state.questsRead = questReadInfo(); state.questsLoading = false; render(); if (state.quests.length) { log(state.quests.length + ' quests read', 'ok'); chooseDefaults(); pumpGames(state.mods); } else log(state.questsRead.ok ? 'no quests on this account' : 'could not read quests · retry', state.questsRead.ok ? 'ok' : 'err'); }
  const autoStart = { timer: null, tries: 0, began: false }; function questPageAuto() { const isQ = () => /^\/quests?(-home)?(\/|$)/.test(window.location.pathname || ''); if (state.running || autoStart.timer || !isQ()) return; if (autoStart.began) return; autoStart.began = true; const tick = () => { autoStart.timer = null; if (state.running || !isQ()) { autoStart.began = false; return; } const mods = modules(); if (mods.questStore || mods.api || domQuests().length) { log('quest page open · starting automatically', 'ok'); run(); return; } autoStart.tries += 1; if (autoStart.tries > 20) { autoStart.began = false; autoStart.tries = 0; log('quest page open but the client is not ready · press Start', 'warn'); return; } autoStart.timer = setTimeout(tick, 1500); }; autoStart.timer = setTimeout(tick, 800); }
  async function run() {
    try { await runOnce(); } catch (err) { log('crash: ' + errorText(err), 'err'); console.error('[dqc]', err); stop(); }
  }
  async function runOnce() {
    if (state.running) return; state.runAt = Date.now(); state.lastSession = '';
    const panel = mount();
    panel.querySelector('#dqc-start').disabled = true;
    panel.querySelector('#dqc-stop').disabled = false;
    coolDownRead(); const left = coolDownLeft(); if (left) log('cooldown from a previous paste: ' + coolDownLabel(left), 'err');
    if (left) {
      state.running = true;
      const parked = modules();
      if (parked && parked.questStore) state.quests = refreshQuests(parked);
      if (parked && parked.api) traffic.post = parked.api.post.bind(parked.api);
      render();
      state.park = ownedTimeout(() => { state.park = null; if (state.running) { stop(); run(); } }, left + 100);
      return;
    }
    log('reading the client modules');
    const mods = modules();
    blocked.clear();
    for (const [id, entry] of state.journal) {
      if (entry.state === 'skipped' && journalFresh(entry)) blocked.add(id);
    }
    if (!mods.questStore && !mods.api && !domQuests().length) {
      log('modules not found: reload (Ctrl+R) and paste again', 'err');
      stop();
      return;
    }
    const suspended = suspendedUntil(mods.questStore);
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
    if (mods.api) traffic.post = mods.api.post.bind(mods.api);
    state.mods = mods;
    state.key = streamKey(mods); state.chosen = false; // re-evaluate once a call can be keyed
    syncAccount(); pausedLoad(); // a pause belongs to its account
    patchRunStore(mods);
    state.questsLoading = true; state.questsRead = null; state.quests = await loadQuests(mods); state.questsRead = questReadInfo(); state.questsLoading = false;
    render();
    log(state.quests.length + ' quests on this account' + (state.quests.some((q) => q.fromDom) ? ' · read from the page' : ''));
 if (state.questsRead && state.questsRead.ok === false && !state.quests.length) log('could not read quests · retry', 'err');
    const resumedNote = journalNote();
    if (resumedNote) log(resumedNote, 'ok');
    const blockedUntil = mods.questStore && mods.questStore.questEnrollmentBlockedUntil;
    enrollClosed = Boolean(blockedUntil && new Date(blockedUntil).getTime() > Date.now());
    if (enrollClosed) log('Discord blocked enrolment until ' + new Date(blockedUntil).toLocaleString() + ' · driving joined quests only', 'err');
    chooseDefaults();
    for (const quest of state.quests) {
      if (quest.userStatus && quest.userStatus.completedAt) {
        if (!quest.userStatus.claimedAt && !journalSettled(quest.id) && !isHidden(quest.id)) claim(quest).catch(() => {});
        continue;
      }
      const task = taskOf(quest);
      if (!task) continue;
      if (!state.selected.has(quest.id) || isHidden(quest.id)) continue;
      if (blocked.has(quest.id)) continue;
      if (!isSupported(task, quest)) continue;
      const value = questValue(quest, task.key);
      const joined = Boolean(quest.userStatus && quest.userStatus.enrolledAt);
      if (!joined) {
        joinOrRetry(quest, task);
      } else log(task.name + ' · ' + task.type + ' · ' + value + '/' + task.target);
      if (task.type === 'ACTIVITY') beat(mods, quest, task).catch(() => {});
    }
    pumpGames(mods);
    startVideos();
    function pulse() {
      if (!state.running) return; state.pulseAt = Date.now() + 60000;
      const fresh = refreshQuests(mods); if (fresh.length) state.quests = fresh;
      state.key = streamKey(mods);
      const blockedUntil = mods.questStore && mods.questStore.questEnrollmentBlockedUntil;
      enrollClosed = Boolean(blockedUntil && new Date(blockedUntil).getTime() > Date.now());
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
      for (const quest of state.quests) {
        if (!quest.userStatus || !quest.userStatus.completedAt || quest.userStatus.claimedAt) continue;
        if (isHidden(quest.id) || journalSettled(quest.id)) continue;
        claim(quest).catch(() => {});
      }
      render();
      if (!pending.length) {
        if (!state.waitingNext) { state.waitingNext = true; log('every quest is done · waiting for the next ones', 'ok'); notifyReady('All quests done', 'Waiting for new quests. Stop when you are done.', 'dqc-done'); render(); }
      } else if (state.waitingNext) { state.waitingNext = false; log('new quests arrived · driving again', 'ok'); render(); }
    }
    state.pulseFn = pulse;
    state.pulse = ownedRepeat(pulse, 60000);
    log('running: leave the app open', 'ok');
  }
  function stop() {
    state.running = false; state.waitingNext = false; state.pulseAt = 0; state.key = null;
    if (state.park) cancelOwned(state.park); state.park = null;
    if (traffic.abort) { const abort = traffic.abort; traffic.abort = null; abort({ status: 0, message: 'stopped' }); }
    traffic.queue.splice(0).forEach((queued) => queued.reject({ status: 0, message: 'stopped' }));
    if (state.mods && standIns.size) dispatchGames(state.mods, [], Array.from(standIns.values()));
    activeGames.clear(); gameApp.clear(); unpatchRunStore(state.mods);
    if (state.video) cancelOwned(state.video); state.video = null;
    if (state.pulse) cancelOwned(state.pulse); state.pulse = null; state.pulseFn = null;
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
  window.__dqc = {
    stop, pause: (id) => { if (!paused.has(id)) togglePause(id); }, resume: (id) => { if (paused.has(id)) togglePause(id); },
    lanes: () => ({ video: state.video ? 1 : 0, videoLimit: 1, game: activeGames.size, gameLimit: gameLimit(), active: Array.from(activeGames), paused: Array.from(paused) }),
    pulse: () => { if (state.pulseFn) state.pulseFn(); }, running: () => state.running, waitingNext: () => Boolean(state.waitingNext), selected: () => Array.from(state.selected)
  };
  pausedLoad();
  mount();
  if (storageProbe()) log('storage is off: pauses and cooldowns reset on reload', 'warn');
  checkUpdate(); refreshBalance(false); if (document.addEventListener) document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'hidden' && Date.now() - (state.updateCheckedAt || 0) >= 300000 && document.getElementById('dqc-panel') === state.ui) checkUpdate(); }); window.addEventListener('focus', () => { if (Date.now() - (state.updateCheckedAt || 0) >= 300000 && document.getElementById('dqc-panel') === state.ui) checkUpdate(); });
  log(NAME + ' ' + VERSION + ' ready · press Start', 'ok');
  state.ui.querySelector('#dqc-foot span:last-child').textContent = 'Ctrl+Shift+I to reopen'; questPageAuto();
  if (window.__dqcHarness) window.__dqcTest = {     debugText, copyDebug, mount, cardFor, render, modeName, applyMode, cycleMode, domQuests, apiQuests, refreshQuests, loadQuests, questReadInfo, streamKey, apiQuestsState, allQuests, modules, storeIn, apiIn, questList, togglePause, pauseAllToggle, clampPanelPos, journalText, totalLeftSeconds, coolDown, blocked, taskOf, orbGoal, setOrbGoal, focusQuest, focusCard, openDoctor, state, toggleHidden, clearHidden, togglePinned, readyClaimable, claimAllReady, summaryText, copySummary, dayText, copyDay, nextDeadlineText, planText, copyPlan, csvText, copyCsv, prefsData, prefsJson, prefsFill, exportPrefs, importPrefsText, importPrefs, togglePrefs, densityMode, cycleDensity, applyDensity, armAudio, beepReady, alertOn, videoDelay, paceMode, cyclePace, gameLimit, setGameLimit, setQuests(quests) { state.quests = quests; render(); }, beat: (quest) => beat(state.mods, quest, taskOf(quest)), setPost: (post) => { traffic.post = post; }, questType, setQuestType, cycleType, selectableQuests, toggleSelectVisible, questReward, setQuestReward, cycleReward, rewardKind, minOrbs, minOrbsNext, setMinOrbs, cycleMinOrbs, isExpanded, questDetails, toggleDetails, resetFilters, toggleKeys, autoOnly, fitOnly, drivableQuest, fitsDeadline, toggleAuto, toggleFit, hideDone, toggleHideDone, workLeft, sortMode, sortLabel, budgetMinutes, budgetNext, budgetLabel, cycleBudget, budgetPlan, applyBudget, budgetApply, checkUpdate, applyUpdate, notifyOn, notifyReady, toggleNotify, paintNotify, historyWhen, historyRows, historyText, paintHistory, toggleHistory, copyHistory, clearHistory, armClearHistory, orbBalanceValue, orbBalanceOf, orbsText, paintBalance, refreshBalance };
  window.addEventListener('beforeunload', stop);
})();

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
    '#dqc-panel button,#dqc-panel .dqc-chart-head,#dqc-panel .dqc-meta,#dqc-panel .dqc-week,#dqc-panel #dqc-foot,#dqc-panel .dqc-pill,#dqc-panel #dqc-queue,#dqc-panel #dqc-upd-note{text-transform:lowercase}',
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
