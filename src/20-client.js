  // ---- client internals -------------------------------------------------
  // The mangled export keys (A, Bo, h, Ay) change between Discord builds, so each module is found by a method that cannot be anything else, and the key is read from the object that actually has it.
  let moduleSource = 'none';
  function allModules() {
    const chunk = window.webpackChunkdiscord_app, vc = window.Vencord && window.Vencord.Webpack, cache = vc && (vc.cache || (vc.wreq && vc.wreq.c));
    let best = null, ret = null;
    if (chunk) { try { ret = chunk.push([[Symbol()], {}, (r) => { if (r && r.c && (!best || Object.keys(r.c).length > Object.keys(best.c).length)) best = r; }]); chunk.pop(); } catch (err) { /* fall through to Vencord */ } }
    if (!best && ret && ret.c) best = ret;
    if (best && best.c) { moduleSource = 'native'; return Object.values(best.c).map((mod) => mod && mod.exports); }
    if (cache) { moduleSource = 'vencord'; return Object.values(cache).map((mod) => mod && mod.exports); }
    moduleSource = 'none'; return [];
  }
  // Discord's i18n message modules export a Proxy that answers every property with a function, so a shape check alone matches it. A real store or REST client is a plain object.
  function plainObject(v) { if (!v || typeof v !== 'object') return false; try { return Object.prototype.toString.call(v) === '[object Object]'; } catch (err) { return false; } }
  // Minified keys change between builds; the class name survives.
  function byDisplayName(exports, name) { if (!exports) return null; return Object.keys(exports).map((key) => exports[key]).find((value) => { try { return plainObject(value) && value.constructor && value.constructor.displayName === name; } catch (err) { return false; } }) || null; }
  function pick(exports, keys, protoMethod) { if (!exports) return null; for (const key of keys) { const value = exports[key]; if (plainObject(value) && typeof value[protoMethod] === 'function') return value; } return null; }
  // The store and the api module are found by shape, not by one mangled key: a Discord build can rename the export or move the class.
  function looksLikeStore(v) { if (!plainObject(v)) return false; try { return typeof v.getQuest === 'function' || typeof v.getQuests === 'function' || 'questEnrollmentBlockedUntil' in v || 'questAccessSuspendedUntil' in v; } catch (err) { return false; } }
  function storeIn(e) { if (!e) return null; const d = pick(e, ['A', 'Z'], 'getQuest') || byDisplayName(e, 'QuestStore'); if (d) return d; if (looksLikeStore(e)) return e; for (const k of Object.keys(e)) { try { if (looksLikeStore(e[k])) return e[k]; } catch (err) { /* a getter threw */ } } return null; }
  function selectedIn(e) { if (!e) return null; const d = pick(e, ['A', 'Z'], 'getVoiceChannelId') || byDisplayName(e, 'SelectedChannelStore'); if (d) return d; if (plainObject(e) && typeof e.getVoiceChannelId === 'function') return e; for (const k of Object.keys(e)) { try { if (plainObject(e[k]) && typeof e[k].getVoiceChannelId === 'function') return e[k]; } catch (err) { /* a getter threw */ } } return null; }
  // The real REST client has get, post, put, patch and del. A module with only get and post can be an analytics wrapper whose promise never settles.
  function isApi(v) { return plainObject(v) && typeof v.get === 'function' && typeof v.post === 'function' && typeof v.put === 'function' && typeof v.patch === 'function' && typeof v.del === 'function'; }
  function apiIn(e) { if (!e) return null; const d = (e.Bo && plainObject(e.Bo) && typeof e.Bo.get === 'function') ? e.Bo : (e.tn && plainObject(e.tn) && typeof e.tn.get === 'function') ? e.tn : null; if (d) return d; if (isApi(e)) return e; for (const k of Object.keys(e)) { try { if (isApi(e[k])) return e[k]; } catch (err) { /* a getter threw */ } } return null; }
  function modules() {
    const all = allModules(), find = (predicate) => all.find((e) => { try { return predicate(e); } catch (err) { return false; } }) || null;
    const stream = find((e) => pick(e, ['A', 'Z'], 'getStreamerActiveStreamMetadata')), quests = find((e) => storeIn(e)), dispatcher = find((e) => pick(e, ['h', 'Z'], 'flushWaitQueue'));
    const games = find((e) => (e && plainObject(e.Ay) && typeof e.Ay.getRunningGames === 'function') || (e && plainObject(e.ZP) && typeof e.ZP.getRunningGames === 'function')), api = find((e) => apiIn(e));
    const users = find((e) => pick(e, ['A', 'Z'], 'getCurrentUser')), chans = find((e) => pick(e, ['A', 'Z'], 'getSortedPrivateChannels')), guilds = find((e) => pick(e, ['A', 'Z'], 'getAllGuilds'));
    const selected = find((e) => selectedIn(e)), currency = find((e) => pick(e, ['A', 'Z'], 'getCurrentBalance') || (e && plainObject(e) && typeof e.getCurrentBalance === 'function') || byDisplayName(e, 'VirtualCurrencyStore'));
    return { questStore: storeIn(quests), runStore: (games && games.Ay) || (games && games.ZP), dispatcher: pick(dispatcher, ['h', 'Z'], 'flushWaitQueue'), api: apiIn(api), streamStore: pick(stream, ['A', 'Z'], 'getStreamerActiveStreamMetadata'), userStore: pick(users, ['A', 'Z'], 'getCurrentUser'), chanStore: pick(chans, ['A', 'Z'], 'getSortedPrivateChannels'), guildChanStore: pick(guilds, ['A', 'Z'], 'getAllGuilds'), selectedChanStore: selectedIn(selected), currencyStore: pick(currency, ['A', 'Z'], 'getCurrentBalance') || (currency && plainObject(currency) && typeof currency.getCurrentBalance === 'function' ? currency : null) };
  }
  // An expired quest answers 404 on every endpoint, so it never enters the list; a completed quest keeps its place even past its expiry, because the reward is claimable.
  function isExpired(quest) {
    if (quest && quest.userStatus && quest.userStatus.completedAt) return false;
    const config = (quest && quest.config) || {}, raw = config.expiresAt || config.expires_at || (quest && (quest.expiresAt || quest.expires_at)) || null, at = raw ? new Date(raw).getTime() : 0;
    return Number.isFinite(at) && at > 0 && at < Date.now();
  }
  // A quest that has not started yet answers 404 on enrol and reads as "cannot join". The client itself refuses to start one, so it is listed as SOON and left alone.
  function startsAt(quest) {
    const config = (quest && quest.config) || {}, raw = config.startsAt || config.starts_at || (quest && (quest.startsAt || quest.starts_at)) || null, at = raw ? new Date(raw).getTime() : 0;
    return Number.isFinite(at) && at > Date.now() ? at : 0;
  }
  // Orbs are what most of these quests pay, and the sum is the only number worth putting on a card next to the progress.
  function orbsOf(quest) { const config = (quest && quest.config) || {}, rc = config.rewards_config || config.rewardsConfig, method = rc && typeof rc === 'object' && !Array.isArray(rc) ? rc : (config.rewards && typeof config.rewards === 'object' && !Array.isArray(config.rewards) ? config.rewards : {}), lists = [config.rewards, config.rewards_config, config.rewardsConfig && config.rewardsConfig.rewards, config.rewards_config && config.rewards_config.rewards].map((r) => Array.isArray(r) ? r : (r && Array.isArray(r.rewards) ? r.rewards : [])), list = lists.find((r) => r.length) || [], vals = list.map((reward) => { const tiers = reward && (reward.tiers || reward.orbTiers); if (Array.isArray(tiers) && tiers.length) return tiers.reduce((top, tier) => Math.max(top, Number(tier && (tier.orbQuantity || tier.orb_quantity || tier.premiumOrbQuantity || tier.premium_orb_quantity)) || 0), 0); return Number(reward && (reward.orbQuantity || reward.orb_quantity || reward.premiumOrbQuantity || reward.premium_orb_quantity)) || 0; }), tiered = method.assignment_method === 2 || method.assignment_method === 'TIERED' || method.assignmentMethod === 2 || method.assignmentMethod === 'TIERED'; return tiered ? Math.max(0, ...vals) : vals.reduce((sum, n) => sum + n, 0); } /* 4.30.0 orbs open */ function openOrbs(quests, orbs) { return (quests || []).reduce((sum, quest) => { const s = (quest && quest.userStatus) || {}; if (s.claimedAt) return sum; return sum + (Number(orbs(quest)) || 0); }, 0); }
  function rewardsConfigOf(quest) { const config = (quest && quest.config) || {}, rc = config.rewards_config || config.rewardsConfig; if (rc && typeof rc === 'object' && !Array.isArray(rc)) return rc; const legacy = config.rewards; return legacy && typeof legacy === 'object' && !Array.isArray(legacy) ? legacy : {}; }
  function rewardList(quest) { const config = (quest && quest.config) || {}, lists = [config.rewards, config.rewards_config, config.rewardsConfig && config.rewardsConfig.rewards, config.rewards_config && config.rewards_config.rewards].map((r) => Array.isArray(r) ? r : (r && Array.isArray(r.rewards) ? r.rewards : [])); return lists.find((r) => r.length) || []; }
  function orbPair(reward) { const tiers = reward && (reward.tiers || reward.orbTiers); if (Array.isArray(tiers) && tiers.length) { let base = 0, premium = 0; for (const tier of tiers) { const b = Number(tier && (tier.orbQuantity || tier.orb_quantity)) || 0, p = Number(tier && (tier.premiumOrbQuantity || tier.premium_orb_quantity)) || 0; if ((b || p) > (base || premium)) { base = b; premium = p; } } return { base, premium }; } return { base: Number(reward && (reward.orbQuantity || reward.orb_quantity)) || 0, premium: Number(reward && (reward.premiumOrbQuantity || reward.premium_orb_quantity)) || 0 }; }
  function nitroOrbsOf(quest) { const pairs = rewardList(quest).map(orbPair), method = rewardsConfigOf(quest).assignment_method || rewardsConfigOf(quest).assignmentMethod; if (method === 2 || method === 'TIERED') { const top = pairs.reduce((best, pair) => ((pair.base || pair.premium) > (best.base || best.premium) ? pair : best), { base: 0, premium: 0 }); return top.premium > (top.base || top.premium) ? top.premium : 0; } return pairs.reduce((sum, pair) => sum + (pair.premium > pair.base ? pair.premium : 0), 0); }
  const REWARD_TYPE_LABELS = { 1: 'reward code', 2: 'in-game item', 3: 'collectible', 4: 'Orbs', 5: 'Nitro trial' };
  function rewardInfo(quest) { const list = rewardList(quest), config = (quest && quest.config) || {}, messages = config.messages || {}, method = rewardsConfigOf(quest).assignment_method || rewardsConfigOf(quest).assignmentMethod, first = list[0] || {}, orbs = orbsOf(quest), nitro = nitroOrbsOf(quest); let type = Number(first.type) || 0; if (!type && first.rewardType) { const raw = String(first.rewardType).toUpperCase(); type = raw === 'REWARD_CODE' ? 1 : raw === 'IN_GAME' ? 2 : raw === 'COLLECTIBLE' ? 3 : raw === 'VIRTUAL_CURRENCY' ? 4 : raw === 'FRACTIONAL_PREMIUM' ? 5 : 0; } if (!type && orbs) type = 4; const name = String((first.messages && (first.messages.name || first.messages.name_with_article)) || first.name || first.name_with_article || messages.reward_name || messages.rewardName || '').trim(), label = type === 4 && !orbs ? '' : (REWARD_TYPE_LABELS[type] || ''); return { orbs, nitro, type, label, name, tiered: method === 2 || method === 'TIERED', count: list.length }; }
  function rewardMeta(quest) { const info = rewardInfo(quest); if (info.orbs) return ' · ' + info.orbs + ' Orbs' + (info.nitro ? ' · ' + info.nitro + ' with Nitro' : ''); if (info.label) return ' · ' + info.label + (info.name ? ': ' + info.name : ''); return ''; }
  function rewardText(quest) { const info = rewardInfo(quest); if (info.orbs) return info.orbs + ' Orbs' + (info.nitro ? ' · ' + info.nitro + ' with Nitro' : ''); if (info.label) return info.label + (info.name ? ' · ' + info.name : ''); return 'no Orbs'; }
  function claimByAt(quest) { const rc = rewardsConfigOf(quest), config = (quest && quest.config) || {}, raw = rc.rewards_expire_at || rc.rewardsExpireAt || config.rewards_expire_at || config.rewardsExpireAt || null, at = raw ? new Date(raw).getTime() : 0; return Number.isFinite(at) && at > 0 ? at : 0; }
  function claimedOrbsOf(quest) { const s = (quest && quest.userStatus) || {}, raw = s.orbQuantityClaimed !== undefined ? s.orbQuantityClaimed : s.orb_quantity_claimed, claimed = Number(raw); return Number.isFinite(claimed) && claimed > 0 ? claimed : orbsOf(quest); }
  // Orb balance: the client store holds the number Discord's own Orb pill shows; one read-only GET fills it when the store is empty. Nothing here spends Orbs.
  function orbBalanceValue(value) { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null; } function orbBalanceOf(mods) { try { const store = mods && mods.currencyStore; if (!store) return null; return orbBalanceValue(typeof store.getCurrentBalance === 'function' ? store.getCurrentBalance() : store.balance); } catch (err) { return null; } } function orbsText(value) { return String(Math.max(0, Math.round(Number(value) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  // The endpoint answers snake_case user status (claimed_at, claimed_tier, orb_quantity_claimed, assignment_method); the store answers camelCase. One shape after this.
  function normStatus(raw) { const s = raw && typeof raw === 'object' ? raw : {}, out = Object.assign({}, s), pairs = { claimedAt: 'claimed_at', completedAt: 'completed_at', enrolledAt: 'enrolled_at', claimedTier: 'claimed_tier', orbQuantityClaimed: 'orb_quantity_claimed', assignmentMethod: 'assignment_method' }; Object.keys(pairs).forEach((key) => { if (out[key] === undefined && s[pairs[key]] !== undefined) out[key] = s[pairs[key]]; }); return out; }
  function expiryRows(quests, now = Date.now()) { return (quests || []).map((quest) => { const config = (quest && quest.config) || {}; const at = new Date(config.expiresAt || config.expires_at || (quest && (quest.expiresAt || quest.expires_at)) || 0).getTime(); return { quest, at, hours: (at - now) / 36e5 }; }).filter((row) => row.at > now && !(row.quest.userStatus && row.quest.userStatus.completedAt)).sort((a, b) => a.at - b.at); }
  function deadlineText(rows, now = Date.now()) { if (!rows || !rows.length) return null; const left = Math.max(0, rows[0].at - now), mins = Math.ceil(left / 6e4); const due = rows.filter((row) => row && row.at - rows[0].at <= 600000).length; return { text: left >= 36e5 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : mins + 'm', soon: left < 36e5, due }; }
  // Soonest deadline among active quests, for the footer line.
  function nextDeadlineText(quests, now = Date.now()) { const rows = expiryRows(quests, now); if (!rows.length) return 'next: none'; const row = rows[0], quest = row.quest || {}, config = quest.config || {}, messages = config.messages || {}, raw = String(messages.questName || messages.quest_name || quest.name || 'quest'), name = raw.length > 34 ? raw.slice(0, 34).replace(/\s+\S*$/, '') + '…' : raw, left = Math.max(0, row.at - now), mins = Math.ceil(left / 6e4); return 'next: ' + name + ' in ' + (left >= 36e5 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : mins + 'm'); } function helperLine(quests) { const rows = (quests || []).filter((q) => q && !(q.userStatus && (q.userStatus.claimedAt || q.userStatus.completedAt)) && taskOf(q) && isSupported(taskOf(q), q)); const by = {}; rows.forEach((q) => { const k = taskOf(q).key || 'other'; by[k] = (by[k] || 0) + 1; }); const keys = Object.keys(by).sort((a, b) => by[b] - by[a] || a.localeCompare(b)); if (!keys.length) return { count: 0, text: 'queue empty', parts: [] }; const label = (k) => k === 'WATCH_VIDEO' ? 'video' : k === 'PLAY_ON_DESKTOP' ? 'play' : k === 'PLAY_ACTIVITY' ? 'voice' : 'game'; return { count: rows.length, text: 'queue ' + rows.length + ' \u00b7 ' + keys.slice(0, 3).map((k) => label(k) + ' ' + by[k]).join(' \u00b7 '), parts: keys.map((k) => ({ key: k, count: by[k] })) }; } function closingSoon(quests, now = Date.now()) { const rows = expiryRows(quests, now).filter((row) => row.at - now <= 864e5); if (!rows.length) return { count: 0, text: 'closing soon: none', soon: false }; const left = Math.max(0, rows[0].at - now), mins = Math.ceil(left / 6e4), span = left >= 36e5 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : mins + 'm'; return { count: rows.length, text: 'closing soon: ' + rows.length + (rows.length === 1 ? ' ends in ' : ' end in ') + span, soon: left < 36e5 }; } function questSplit(quests) { const list = (Array.isArray(quests) ? quests : []).filter(Boolean); const claimed = list.filter((quest) => quest.userStatus && quest.userStatus.claimedAt).length; const pending = list.length - claimed; return { pending, claimed, text: pending + ' pending · ' + claimed + ' claimed' }; } function questTimeTotal(quests, now = Date.now()) { const rows = (Array.isArray(quests) ? quests : []).map((quest) => { const config = (quest && quest.config) || {}; const at = new Date(config.expiresAt || config.expires_at || (quest && (quest.expiresAt || quest.expires_at)) || 0).getTime(); return { at, quest }; }).filter((row) => row.at > now && !(row.quest && row.quest.userStatus && row.quest.userStatus.completedAt)).sort((a, b) => a.at - b.at); if (!rows.length) return { count: 0, ms: 0, text: 'time left —' }; const ms = rows.reduce((sum, row) => sum + Math.max(0, row.at - now), 0); const mins = Math.ceil(ms / 6e4), hours = Math.floor(mins / 60), days = Math.floor(hours / 24); const span = days >= 1 ? days + 'd ' + (hours % 24) + 'h' : hours >= 1 ? hours + 'h ' + (mins % 60) + 'm' : mins + 'm'; return { count: rows.length, ms, text: 'time left ' + span + ' · ' + rows.length + (rows.length === 1 ? ' quest' : ' quests') }; } function expiringAlert(quests, seen, now = Date.now()) { const rows = expiryRows(quests, now).filter((row) => row.at - now <= 864e5 && !(row.quest && row.quest.userStatus && row.quest.userStatus.completedAt)); const fresh = rows.filter((row) => !(seen && typeof seen.has === 'function' && seen.has(row.quest.id))); if (!fresh.length) return null; const row = fresh[0], task = taskOf(row.quest), raw = String((task && task.name) || row.quest.id), name = raw.length > 32 ? raw.slice(0, 32).replace(/\s+\S*$/, '') + '…' : raw, left = Math.max(0, row.at - now), mins = Math.ceil(left / 6e4), span = left >= 36e5 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : mins + 'm'; return { id: row.quest.id, ids: fresh.map((item) => item.quest.id), count: fresh.length, text: name + ' ends in ' + span, soon: left < 36e5 }; } function historyLine(list) { const items = Array.isArray(list) ? list.filter((entry) => entry && entry.name) : []; const orbs = items.reduce((sum, entry) => sum + (Number(entry.orbs) || 0), 0); return items.length ? 'history ' + items.length + (items.length === 1 ? ' quest' : ' quests') + ' · ' + String(orbs).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' orbs' : 'history empty'; } function todayOrbs(list, now = Date.now()) { const day = new Date(now), y = day.getFullYear(), m = day.getMonth(), d = day.getDate(); const items = Array.isArray(list) ? list.filter((entry) => { if (!entry || !entry.name) return false; const at = new Date(Number(entry.at) || 0); return at.getFullYear() === y && at.getMonth() === m && at.getDate() === d; }) : []; const orbs = items.reduce((sum, entry) => sum + (Number(entry.orbs) || 0), 0); return { count: items.length, orbs, text: items.length ? 'today ' + items.length + (items.length === 1 ? ' quest' : ' quests') + ' · ' + String(orbs).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' orbs' : 'today: 0 orbs' }; } function claimStreak(list, now = Date.now()) { const items = Array.isArray(list) ? list.filter((entry) => { if (!entry || !entry.name) return false; const at = Number(entry.at); return Number.isFinite(at) && at <= now; }) : []; const keyOf = (d) => d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate(); const days = new Set(items.map((entry) => { const at = new Date(Number(entry.at)); return keyOf(at); })); const cursor = new Date(now); if (!days.has(keyOf(cursor))) cursor.setDate(cursor.getDate() - 1); let count = 0; while (days.has(keyOf(cursor))) { count += 1; cursor.setDate(cursor.getDate() - 1); } return { days: count, text: count ? 'streak ' + count + (count === 1 ? ' day' : ' days') : 'no claim streak' }; } function expiringAlertCheck(quests, seen, now = Date.now()) { return expiringAlert(quests, seen, now); } const UPDATE_API = 'https://api.github.com/repos/ezurinho/discord-quest-completer/releases/latest', UPDATE_RAW = 'https://raw.githubusercontent.com/ezurinho/discord-quest-completer/', UPDATE_USER = 'discord-quest-completer.user.js'; async function sha256Hex(buffer) { const digest = await globalThis.crypto.subtle.digest('SHA-256', buffer); return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join(''); } async function fetchUserScript(url, tries = 3) { let last = null, have = null; for (let attempt = 0; attempt < tries; attempt += 1) { try { const headers = have && have.length ? { Range: 'bytes=' + have.length + '-' } : {}; const res = await fetch(url, { cache: 'no-store', headers }); if (res && res.ok) { const chunk = new Uint8Array(await res.arrayBuffer()); if (res.status === 206 && have && have.length) { const joined = new Uint8Array(have.length + chunk.length); joined.set(have); joined.set(chunk, have.length); have = joined; } else have = chunk; const total = Number((res.headers && res.headers.get && res.headers.get('content-length')) || 0); if (!total || have.length >= total) return have; last = new Error('short read'); } else { last = new Error('HTTP ' + (res && res.status)); if (res && res.status === 416) have = null; } } catch (err) { last = err; } if (attempt + 1 < tries) await sleep(600 * (attempt + 1)); } throw last || new Error('download failed'); } function readyLine(quests) { const list = (Array.isArray(quests) ? quests : []).filter((q) => q && q.userStatus && q.userStatus.completedAt && !q.userStatus.claimedAt); if (!list.length) return { count: 0, orbs: 0, text: 'ready to claim: none' }; const orbs = list.reduce((sum, q) => sum + (Number(orbsOf(q)) || 0), 0); return { count: list.length, orbs, text: 'ready to claim: ' + list.length + ' · ' + String(orbs).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (orbs === 1 ? ' orb' : ' orbs') }; } function sessionSummary(startedAt, now, claims, journal) { const start = Number(startedAt), end = Number(now); if (!Number.isFinite(start) || !Number.isFinite(end) || start <= 0 || end < start) return ''; const list = Array.isArray(claims) ? claims : [], rows = journal instanceof Map ? Array.from(journal.values()) : Object.values(journal || {}); let done = 0, orbs = 0, failed = 0; for (const entry of list) { const at = Number(entry && entry.at); if (!Number.isFinite(at) || at < start || at > end) continue; done += 1; orbs += Math.max(0, Math.round(Number(entry.orbs) || 0)); } for (const entry of rows) { const at = Number(entry && entry.at); if (Number.isFinite(at) && at >= start && at <= end && entry && entry.state === 'failed') failed += 1; } if (!done && !failed) return ''; const parts = [done ? done + ' claimed' + (orbs ? ' · ' + String(orbs).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' Orbs' : '') : 'nothing claimed']; if (failed) parts.push(failed + ' failed'); if (startedAt && end > start) parts.push(budgetDur(Math.max(1, Math.round((end - start) / 1000)))); return 'session · ' + parts.join(' · '); }
  // Closing soon: how many active quests end inside the next 24 hours, and when the first one goes. One line, no list. It shares the nextDeadlineText line to stay inside the paste line wall.
  // A dated quest needs two numbers: time left and work left. The work adds up in deadline order because the video lane is serial.
  function planRows(quests, now = Date.now()) { let queue = 0; return expiryRows(quests, now).slice(0, 4).map((row) => { const task = taskOf(row.quest); const supported = Boolean(task && isSupported(task, row.quest)); const effort = supported ? Math.max(0, task.target - questValue(row.quest, task.key)) : 0; if (supported) queue += effort; return { ...row, task, effort, queue, state: !supported ? 'manual' : queue <= row.hours * 3600 ? 'fits' : 'late' }; }); }
  // Enrolment being blocked stops new quests; access being suspended stops every task type, video included. Reading only the first hammered a suspended account.
  function suspendedUntil(mods) {
    const store = mods && mods.questStore, times = [store && store.questAccessSuspendedUntil, apiSuspendedUntil].filter(Boolean).map((v) => new Date(v).getTime()).filter((t) => Number.isFinite(t) && t > Date.now());
    if (times.length) return new Date(Math.max(...times));
    return (store && store.isQuestAccessSuspended === true) || apiSuspended ? new Date(0) : null;
  }
  // A suspended account stops every lane at once, not only at Start: a flagged account that keeps sending heartbeats is the loudest thing this tool can do.
  function suspendedStop(mods) {
    const until = suspendedUntil(mods);
    if (!until) return false;
    log('Discord suspended quest access ' + (until.getTime() === 0 ? 'on this account' : 'until ' + until.toLocaleString()) + ' · stopping', 'err');
    stop();
    return true;
  }
  // Discord's own flag: true once the client accepts the stand-in process for this game quest. Missing on older builds.
  function desktopAccepted(mods, id) {
    const store = mods && mods.questStore;
    if (!store || typeof store.isProgressingOnDesktop !== 'function') return null;
    try { return Boolean(store.isProgressingOnDesktop(id)); } catch (err) { return null; }
  }
  // A quest id is a snowflake or a test id: letters, digits, dash and underscore only. A quote, slash or space never enters the list.
  // A quest that misses a field is skipped, not fatal: one odd entry must not hide the whole list.
  function questList(raw) { if (!raw || typeof raw !== 'object') return []; const list = raw instanceof Map ? Array.from(raw.values()) : Array.isArray(raw) ? raw : Object.values(raw); return list.map((q) => (q && q.quest && q.quest.id ? q.quest : q)).filter((q) => q && typeof q.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(q.id) && q.config && taskKeysOf(configOf(q).tasks).length).map((q) => Object.assign({}, q, { userStatus: normStatus(q.userStatus || q.user_status || q.quest_user_status), trafficMetadataSealed: q.trafficMetadataSealed || q.traffic_metadata_sealed || null })); }
  function allQuests(mods) { const store = mods && mods.questStore; let raw = null; try { raw = store && (store.quests || (typeof store.getQuests === 'function' ? store.getQuests() : null)); } catch (err) { raw = null; } return questList(raw).filter((quest) => !isExpired(quest)); }
  // The page itself lists the quests even when the client store is renamed: read the cards as a fallback.
  function domQuests() { const out = [], seen = {};
    if (typeof document === 'undefined' || !document.querySelectorAll) return out;
    document.querySelectorAll('a[href*="/quests/"], [data-quest-id], [data-list-item-id^="quests_"], [class*="questCard"], [class*="quest-card"], [class*="questHomeCard"], [class*="quest-home-card"]').forEach((node) => {
      const attr = (name) => (node.getAttribute && node.getAttribute(name)) || '', href = attr('href'), m = /\/quests\/([^/?#]+)/.exec(href), listItem = /^quests?[_:-](\d{10,})$/.exec(attr('data-list-item-id')), id = attr('data-quest-id') || (m && m[1]) || (listItem && listItem[1]);
      if (!id || !/^[A-Za-z0-9_-]{1,64}$/.test(id) || seen[id]) return; seen[id] = 1;
      const titleNode = node.querySelector && node.querySelector('[class*="title"], h2, h3, strong'), title = ((titleNode && titleNode.textContent) || node.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 90);
      out.push({ id, config: { messages: { questName: title || id } }, userStatus: {}, fromDom: true });
    });
    return out;
  }
  const questConfigCache = new Map(); function fetchQuestConfig(id) { const key = String(id || ''); if (!key || typeof fetch !== 'function') return Promise.resolve(null); if (questConfigCache.has(key)) return questConfigCache.get(key); const p = (async () => { for (const ver of ['v9', 'v10']) { try { const res = await fetch('/api/' + ver + '/quests/' + key, { credentials: 'omit', cache: 'no-store', headers: { Accept: 'application/json' } }); if (res && res.ok) { const body = await res.json(); if (body && typeof body === 'object' && body.id) return body; } } catch (err) { /* next */ } } return null; })(); questConfigCache.set(key, p); p.then((data) => { if (!data) questConfigCache.delete(key); }, () => { questConfigCache.delete(key); }); return p; }
  async function enrichQuests(list) { const rows = (Array.isArray(list) ? list : []).filter((q) => q && q.id && !taskOf(q)); if (!rows.length || typeof fetch !== 'function') return list; const configs = new Map(); for (let i = 0; i < rows.length && i < 20; i += 4) { const chunk = rows.slice(i, i + 4), got = await Promise.all(chunk.map((q) => fetchQuestConfig(q.id))); chunk.forEach((q, at) => { if (got[at]) configs.set(q.id, got[at]); }); } if (!configs.size) return list; return (list || []).map((q) => (q && configs.has(q.id) ? Object.assign({}, q, { config: configs.get(q.id) }) : q)); } async function enrichDomQuests() { const targets = state.quests.filter((q) => q && q.id && !taskOf(q)); if (!targets.length || typeof fetch !== 'function') return 0; let changed = 0; for (let i = 0; i < targets.length && i < 20; i += 4) { const chunk = targets.slice(i, i + 4), got = await Promise.all(chunk.map((q) => fetchQuestConfig(q.id))); chunk.forEach((q, at) => { const config = got[at]; if (!config) return; const live = state.quests.find((row) => row.id === q.id); if (!live) return; live.config = config; changed += 1; }); } if (changed) { state.sig = ''; render(); } return changed; }
  let questRead = { ok: false, done: false, source: '', error: '' }; function questReadInfo() { return Object.assign({}, questRead); } let apiBlockedUntil = '', apiSuspendedUntil = '', apiSuspended = false, apiExcluded = 0;
  function resetApiState() { apiBlockedUntil = ''; apiSuspendedUntil = ''; apiSuspended = false; apiExcluded = 0; }
  function noteBlock(body) { if (!body || typeof body !== 'object') return; apiBlockedUntil = String(body.quest_enrollment_blocked_until || body.questEnrollmentBlockedUntil || ''); apiSuspendedUntil = String(body.quest_access_suspended_until || body.questAccessSuspendedUntil || ''); apiSuspended = body.is_quest_access_suspended === true || body.isQuestAccessSuspended === true; apiExcluded = Array.isArray(body.excluded_quests) ? body.excluded_quests.length : 0; }
  function enrollBlockedUntil(mods) { const store = mods && mods.questStore, raw = store && store.questEnrollmentBlockedUntil, times = [raw, apiBlockedUntil].filter(Boolean).map((v) => new Date(v).getTime()).filter((t) => Number.isFinite(t) && t > Date.now()); return times.length ? new Date(Math.max(...times)).toISOString() : ''; }
  function claimedRows(body) { const raw = Array.isArray(body) ? body : (body && Array.isArray(body.quests) ? body.quests : []); return raw.map((row) => { const q = row && row.quest && row.quest.id ? row.quest : row; if (!q || typeof q.id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(q.id)) return null; const config = q.config || {}, messages = config.messages || {}, status = normStatus(q.user_status || q.userStatus || {}), at = Date.parse(status.claimedAt || '') || Date.parse(config.expires_at || config.expiresAt || '') || 0, orbs = claimedOrbsOf({ config, userStatus: status }); return { id: q.id, name: String(messages.quest_name || messages.questName || q.id).slice(0, 60), orbs, at: Number.isFinite(at) && at > 0 ? at : Date.now() }; }).filter(Boolean); }
  async function claimedQuests(mods) { const api = mods && mods.api; if (api && typeof api.get === 'function') { try { const res = await api.get({ url: '/quests/@me/claimed' }); if (!(res && (res.ok === false || (res.status && res.status >= 400)))) return claimedRows(res && (res.body !== undefined ? res.body : res)); } catch (err) { /* try the web endpoint */ } } if (typeof fetch === 'function') { for (const ver of ['v9', 'v10']) { try { const res = await fetch('/api/' + ver + '/quests/@me/claimed', { credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' } }); if (res && res.ok) return claimedRows(await res.json()); } catch (err) { /* next version */ } } } return []; }
  function parseQuestsEnvelope(body) { if (!body || typeof body !== 'object') return null; if (Array.isArray(body)) return questList(body); if (Array.isArray(body.quests) || Array.isArray(body.blocked_quests)) return questList((Array.isArray(body.quests) ? body.quests : []).concat(Array.isArray(body.blocked_quests) ? body.blocked_quests : [])); if (!body.quests && !body.blocked_quests && !body.error && !body.message) { const vals = Object.values(body); if (vals.length && vals.every((v) => v && typeof v === 'object')) return questList(vals); } return null; }
  async function apiQuestsState(mods) { const api = mods && mods.api; let error = ''; const out = (ok, quests, source) => ({ ok, quests, source, error: ok ? '' : (error || 'no session') });
    if (api && typeof api.get === 'function') { try { const res = await api.get({ url: '/quests/@me' }); if (res && (res.ok === false || (res.status && res.status >= 400))) error = 'HTTP ' + (res.status || 'error'); else { const body = res && (res.body !== undefined ? res.body : res); noteBlock(body); const list = parseQuestsEnvelope(body); if (list) return out(true, list, 'api'); error = 'unexpected response'; } } catch (err) { error = err && err.status ? 'HTTP ' + err.status : String((err && err.message) || err); } }
    if (typeof fetch === 'function') { for (const ver of ['v9', 'v10']) { for (let attempt = 0; attempt < 2; attempt += 1) { try { const res = await fetch('/api/' + ver + '/quests/@me', { credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' } }); if (res && res.ok) { const body = await res.json(); noteBlock(body); const list = parseQuestsEnvelope(body); if (list) return out(true, list, ver); error = 'unexpected response'; } else { error = 'HTTP ' + ((res && res.status) || 'error'); if (res && res.status >= 400 && res.status < 500) break; } } catch (err) { error = String((err && err.message) || err); } if (attempt === 0 && typeof setTimeout === 'function') await new Promise((r) => setTimeout(r, 250)); } } }
    return out(false, [], ''); } async function apiQuests(mods) { return (await apiQuestsState(mods)).quests; }
  function mergeQuests(base, extra) { const seen = {}, out = []; (base || []).concat(extra || []).forEach((q) => { if (q && q.id && !seen[q.id]) { seen[q.id] = 1; out.push(q); } }); return out; }
  function refreshQuests(mods) { return mergeQuests(allQuests(mods), domQuests()); }
  // Always ask the real GET /quests/@me before deciding: the store and the page cards often lack userStatus, which read as '0 pending' while quests waited.
  async function loadQuests(mods) { const local = refreshQuests(mods), read = await apiQuestsState(mods), api = read.quests; questRead = { ok: read.ok, done: true, source: read.source, error: read.error }; if (!api.length) return enrichQuests(local); return enrichQuests(mergeQuests(api, local).map((quest) => { const hit = local.find((row) => row.id === quest.id); return hit ? Object.assign({}, hit, quest, { userStatus: normStatus(Object.assign({}, hit.userStatus, quest.userStatus)) }) : quest; })); }
  function taskKeysOf(tasks) { return tasks instanceof Map ? Array.from(tasks.keys()) : Object.keys(tasks || {}); }
  function taskAt(tasks, key) { return tasks instanceof Map ? tasks.get(key) : tasks && tasks[key]; }
  // Discord hands the same payload back as a Map on some builds; Object.keys on a Map is empty, which read as "quest without tasks" and skipped every one of them.
  function configOf(quest) {
    const config = (quest && quest.config) || {}, current = config.taskConfigV2 || config.task_config_v2 || config.taskConfig || config.task_config;
    if (current && taskKeysOf(current.tasks).length) return current;
    return config.taskConfig || config.task_config || config.taskConfigV2 || config.task_config_v2 || {};
  }
  const taskCache = new WeakMap();
  function taskOf(quest) {
    const config = configOf(quest); const hit = config && taskCache.get(config); if (hit) return hit;
    const tasks = (config && config.tasks) || {};
    const keys = taskKeysOf(tasks);
    if (!keys.length) return null;
    const has = (needle) => keys.find((key) => key.indexOf(needle) >= 0);
    // Video works reliably, so a quest that offers it is driven as video. The desktop key wins when a quest offers desktop and mobile video.
    const video = keys.find((key) => key === 'WATCH_VIDEO') || has('VIDEO') || has('WATCH');
    // PLAY_ACTIVITY contains PLAY, and matching PLAY first classified every activity quest as a game: it was registered as a process and never sent a heartbeat.
    const activity = keys.find((key) => key.indexOf('ACTIVITY') >= 0 && key.indexOf('ACHIEVEMENT') < 0);
    // Credited by the game, not by this script; a drivable key still wins.
    const achievement = has('ACHIEVEMENT');
    // Console keys contain PLAY too, and only a linked console credits them. A quest can name both consoles.
    const consoles = keys.filter((key) => /^PLAY_ON_(XBOX|PLAYSTATION)$/.test(key)), consoleKey = consoles[0];
    // A mobile play quest needs the phone app: a desktop stand-in cannot move it.
    const mobileKey = keys.find((key) => /^PLAY_ON_MOBILE$/.test(key));
    const play = keys.find((key) => key.startsWith('PLAY') && !/^PLAY_ON_(XBOX|PLAYSTATION|MOBILE)$/.test(key));
    const stream = has('STREAM');
    const key = video || activity || play || consoleKey || mobileKey || achievement || stream || keys[0];
    const task = taskAt(tasks, key) || {};
    // An unknown key with an event or a title is credited by the app, not a desktop game: a fake process would sit at 0 %.
    const unknown = !video && !activity && !play && !consoleKey && !mobileKey && !achievement && !stream;
    const type = video ? 'VIDEO' : activity ? 'ACTIVITY' : play ? 'GAME' : consoleKey ? 'CONSOLE' : mobileKey ? 'MOBILE' : achievement ? 'ACHIEVEMENT' : stream ? 'STREAM' : (task.event_name || task.eventName || task.title || task.description) ? 'ACHIEVEMENT' : 'OTHER';
    const messages = (quest.config && quest.config.messages) || {};
    const app = (quest.config && quest.config.application) || {};
    // July 2026: the application id moved from config.application.id to taskConfigV2.tasks.<KEY>.applications[0].id. Reading only the old path returned undefined and every play quest silently did nothing.
    const firstApp = (task.applications && task.applications[0]) || {};
    const appId = firstApp.id || app.id || null;
    const name = messages.questName || messages.quest_name || app.name || task.name || quest.id;
    const taskMessages = task.messages || {};
    const qc = (quest && quest.config) || {}, videoMeta = qc.video_metadata || qc.videoMetadata || config.video_metadata || config.videoMetadata || {}, videoTitle = (videoMeta.messages && videoMeta.messages.video_title) || '';
    const title = String(task.title || taskMessages.task_title || taskMessages.title || taskMessages.video_title || videoTitle || '').trim(), description = String(task.description || taskMessages.task_description || taskMessages.description || '').trim(), link = String(task.account_link_instructions || task.accountLinkInstructions || '').trim();
    const out = { key, name, type, appId, appName: app.name || '', target: Number(task.target) || 0, title, description, link, eventName: task.event_name || task.eventName || '', unknown, consoles, keys, join: config.join_operator || config.joinOperator || '' }; if (config) taskCache.set(config, out); return out;
  }
  function progressEntry(progress, key) { return progress instanceof Map ? progress.get(key) : (progress && progress[key]); }
  function questValue(quest, key) {
    const progress = quest && quest.userStatus && quest.userStatus.progress, direct = Number((progressEntry(progress, key) || {}).value) || 0, task = taskOf(quest);
    if (!task || task.join === 'and' || !task.keys || task.keys.length < 2) return direct;
    let best = direct;
    for (const other of task.keys) { const value = Number((progressEntry(progress, other) || {}).value) || 0; if (value > best) best = value; }
    return best;
  }
  function setQuestValue(quest, key, value) { const status = quest.userStatus = quest.userStatus || {}; if (!status.progress) status.progress = {}; if (status.progress instanceof Map) status.progress.set(key, Object.assign({}, status.progress.get(key) || {}, { value })); else status.progress[key] = Object.assign({}, status.progress[key] || {}, { value }); }
  function mergeStatus(quest, raw) { const body = raw && (raw.body !== undefined ? raw.body : raw), status = body && (body.quest_user_status || body.user_status || body.questUserStatus || body.userStatus || (body.progress || body.completed_at || body.completedAt || body.claimed_at || body.claimedAt || body.enrolled_at || body.enrolledAt ? body : null)); if (!status || typeof status !== 'object') return false; const next = normStatus(status), old = quest.userStatus || {}, merged = Object.assign({}, old, next); if (old.progress && next.progress && typeof next.progress === 'object') { const out = old.progress instanceof Map ? new Map(old.progress) : Object.assign({}, old.progress), entries = next.progress instanceof Map ? Array.from(next.progress.entries()) : Object.entries(next.progress); entries.forEach(([key, value]) => { if (out instanceof Map) out.set(key, Object.assign({}, out.get(key) || {}, value || {})); else out[key] = Object.assign({}, out[key] || {}, value || {}); }); merged.progress = out; } quest.userStatus = merged; return true; }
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
  }