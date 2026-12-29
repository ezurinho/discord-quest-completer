  function sealedFor(quest) { if (!quest) return null; const direct = quest.trafficMetadataSealed || quest.traffic_metadata_sealed; if (direct) return direct; try { const store = state.mods && state.mods.questStore, hit = store && typeof store.getQuest === 'function' ? store.getQuest(quest.id) : null; return (hit && (hit.trafficMetadataSealed || hit.traffic_metadata_sealed)) || null; } catch (err) { return null; } }
  function enrollBody(quest) { return { platform: 0, location: 11, is_targeted: false, metadata_sealed: null, traffic_metadata_sealed: sealedFor(quest) }; } function claimModalKind(quest) { const types = rewardList(quest).map((r) => Number(r && r.type) || (Number(r && r.tag) === 1 ? 1 : 0)); if (types.indexOf(5) >= 0) return 'fractionalPremium'; if (types.indexOf(3) >= 0) return 'collectible'; if (types.indexOf(2) >= 0) return 'inGame'; if (types.indexOf(4) >= 0) return 'virtualCurrency'; return 'rewardCode'; } function claimPlatform(quest, kind) { const rc = rewardsConfigOf(quest), config = (quest && quest.config) || {}, raw = Array.isArray(rc.platforms) ? rc.platforms : (Array.isArray(config.reward_code_platforms) ? config.reward_code_platforms : (Array.isArray(config.rewardCodePlatforms) ? config.rewardCodePlatforms : [])), list = raw.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 4); if (kind === 'rewardCode') return list.indexOf(0) >= 0 ? 0 : list.indexOf(4) >= 0 ? 4 : (list[0] || 0); if (kind === 'inGame') return list[0] || 0; return 0; } function claimBody(quest) { const kind = claimModalKind(quest), platform = claimPlatform(quest, kind), location = kind === 'rewardCode' ? 25 : 11; return { platform, location, is_targeted: false, metadata_sealed: null, traffic_metadata_sealed: sealedFor(quest) }; }
  // Joins and claims go out one at a time with a random gap: a person cannot accept or claim ten quests in five seconds, and a burst is the loudest pattern this tool can make.
  const actionQueue = []; let actionTimer = null, actionBusy = false, actionGen = 0;
  function actionGapMs(rand = Math.random) { const r = Math.min(1, Math.max(0, Number(rand()) || 0)); return 2500 + Math.round(r * 4000); }
  function queueAction(id, run) { if (id && actionQueue.some((row) => row.id === id)) return; actionQueue.push({ id, run }); pumpActions(); }
  async function pumpActions() { if (actionBusy || actionTimer || !actionQueue.length) return; if (!state.running) { actionQueue.length = 0; return; } actionBusy = true; const gen = actionGen, row = actionQueue.shift(); try { await row.run(); } catch (err) { /* the action logs its own error */ } if (gen !== actionGen) return; actionBusy = false; if (actionQueue.length && state.running) actionTimer = ownedTimeout(() => { actionTimer = null; pumpActions(); }, actionGapMs()); }
  function queueJoin(quest, task) { queueAction('join:' + quest.id, () => { if (state.running && !enrollClosed && state.selected.has(quest.id) && !paused.has(quest.id) && !isHidden(quest.id) && !blocked.has(quest.id) && !(quest.userStatus && quest.userStatus.enrolledAt)) return joinOrRetry(quest, task); }); }
  function queueClaim(quest) { queueAction('claim:' + quest.id, () => { if (state.running && !claimBusy.has(quest.id) && !(quest.userStatus && quest.userStatus.claimedAt) && journalState(quest.id) !== 'done') return claim(quest).catch(() => {}); }); }
  async function enroll(quest) {
    if (suspendedStop(state.mods)) return false;
    if (quest.userStatus && quest.userStatus.enrolledAt) return true;
    if (enrollClosed) return false;
    if (!isSupported(taskOf(quest), quest)) return true;
    try { const res = await enqueue('/quests/' + quest.id + '/enroll', enrollBody(quest)); mergeStatus(quest, res); quest.userStatus = Object.assign({}, quest.userStatus || {}, { enrolledAt: (quest.userStatus && quest.userStatus.enrolledAt) || new Date().toISOString() }); log('joined ' + questNameOf(quest), 'ok'); if (state.mods) pumpGames(state.mods); return true; }
    catch (err) {
      // 404 here means the account cannot join it at all: expired, region-locked, or already claimed elsewhere. A captcha means the user has to join in Discord once; retrying would only burn the queue.
      if (err && err.status === 404) { blocked.add(quest.id); journalMark(quest.id, 'skipped'); log('cannot join: ' + questNameOf(quest), 'err'); return true; }
      if (err && err.body && (err.body.captcha_key || err.body.captcha_sitekey)) { log('join needs the captcha for ' + questNameOf(quest) + ' · join it in the Discord Quests tab', 'err'); return true; }
      log('enroll failed: ' + errorText(err), 'err'); return false;
    }
  }
  // A quest is marked seen before the request settles, so a timeout or an exhausted 5xx must undo that mark; otherwise every later pulse skips it and the quest stays NOT JOINED until a reload.
  function joinOrRetry(quest, task) {
    log('not joined: ' + task.name + ' · asking to join', 'err');
    return enroll(quest).then((joinedNow) => {
      if (joinedNow) { state.retryUntil.delete(quest.id); state.retries.delete(quest.id); state.sig = ''; render(); return; }
      if (!state.running) return;
      const tries = (state.retries.get(quest.id) || 0) + 1;
      if (tries > 2) { state.selected.delete(quest.id); state.retryUntil.delete(quest.id); state.retries.delete(quest.id); state.sig = ''; render(); log('join gave up after 2 retries: ' + task.name + ' · tick it to try again', 'err'); return; }
      state.seen.delete(quest.id); state.retries.set(quest.id, tries); state.retryUntil.set(quest.id, Date.now() + 15000); state.retryLog.unshift({ name: task.name, tries: tries, at: Date.now() }); state.retryLog = state.retryLog.slice(0, 5);
      state.sig = ''; render();
      log('join will be retried in 15s: ' + task.name, 'err');
      ownedTimeout(() => { state.retryUntil.delete(quest.id); if (!state.running || paused.has(quest.id) || !state.selected.has(quest.id)) { state.sig = ''; render(); return; } joinOrRetry(quest, task); }, 15000);
    }).catch(() => { state.seen.delete(quest.id); state.selected.delete(quest.id); state.retryUntil.delete(quest.id); });
  }
  async function videoTick(quest, task) {
    if (coolDownLeft() || blocked.has(quest.id)) return; // a window left is a parked lane
    const current = Math.max(questValue(quest, task.key), sent.get(quest.id) || 0);
    if (current >= task.target) { log('done ' + task.name, 'ok'); return; }
    const step = videoDelay() / 1000;
    const clock = videoClock.get(quest.id) || { base: current, at: Date.now() };
    videoClock.set(quest.id, clock);
    const ceiling = clock.base + (Date.now() - clock.at) / 1000 + VIDEO_SLACK_S, next = Math.min(task.target, ceiling, Number((current + step).toFixed(6)));
    // A store that already sits at the ceiling means the player is ahead of us; posting a lower timestamp than the one stored is rejected, so the tick waits instead.
    if (next <= current) return;
    try {
      const res = await enqueue('/quests/' + quest.id + '/video-progress', { timestamp: next }); sent.set(quest.id, next);
      // The reply is the quest user status: merge it so progress, card, ETA and the stall check move at once.
      mergeStatus(quest, res);
      // Four posts in a row with the store unchanged means Discord is not taking the progress, whatever the request returns.
      const observed = questValue(quest, task.key), last = stalls.get(quest.id), idle = last && observed <= last.value ? last.count + 1 : 0;
      stalls.set(quest.id, { value: observed, count: idle });
      if (idle === 4) { log(task.name + ': Discord is not accepting progress', 'err'); blocked.add(quest.id); }
      log(task.name + ' · ' + Math.round(next) + '/' + Math.round(task.target) + ' s');
    } catch (err) {
      if (err && err.status === 404) { blocked.add(quest.id); journalMark(quest.id, 'skipped'); log(task.name + ': not available on this account', 'err'); } else log('video error: ' + errorText(err), 'err');
    }
  }
  const claimBusy = new Set();
  // One journal owns the outcome (done, failed, skipped): these two read it, so no second list can disagree with the saved state.
  function journalState(id) { const entry = state.journal.get(id); return entry ? entry.state : ''; }
  function journalSettled(id) { const stateName = journalState(id); return stateName === 'done' || stateName === 'failed'; }
  function hydrateSaved() {
    const saved = accountKey('dqc-opted-out');
    if (saved) state.optedOut = new Set([...state.optedOut, ...loadIds(saved)]);
    journalLoad(); blocked.clear();
    state.hidden = loadIds(accountKey('dqc-hidden')); state.pinned = loadIds(accountKey('dqc-pinned')); state.expanded = loadIds(accountKey('dqc-expanded'));
    state.journal.forEach((entry, id) => { if (entry.state === 'skipped' && journalFresh(entry)) blocked.add(id); });
  }
  function rememberClaimed(id) { journalMark(id, 'done'); }
  function rememberClaimFailed(id) { journalMark(id, 'failed'); }
  // A setup check is a pure list: same input, same screen, no account needed.
  function newerRelease(latest, current) { const a = String(latest).split('.').map(Number), b = String(current).split('.').map(Number); for (let i = 0; i < Math.max(a.length, b.length); i += 1) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0); return false; }
  function doctorRows(info) { const i = info || {}, newer = i.checking ? 'checking…' : !i.latest ? 'not checked' : newerRelease(i.latest, i.version) ? 'yes · ' + i.latest : 'no'; return [['Installed version', i.version || 'unknown'], ['Newer release', newer], ['Discord account', i.account ? 'connected' : 'not found'], ['Quest data', i.loaded ? i.quests + ' quests loaded' : 'not loaded'], ['Panel storage', i.storage ? 'read and write' : 'blocked'], ['Ready Orbs', i.rewards ? i.rewards + ' ready to claim' + (i.topOrbs ? ' · top ' + i.topOrbs : '') : 'none'], ['Best value', i.bestValue || 'none'], ['What is missing', i.missing || 'nothing'], ['Last error', i.lastError || 'none'], ['Enrolment block', i.enrollBlock || 'none'], ['Quest access', i.access || 'clear'], ['Excluded quests', i.excluded || 'none']].map(([label, value]) => ({ label, value })); }
  function doctorInfo() {
    const last = state.lines.slice().reverse().find((line) => line.kind === 'err'), account = resolveAccount(), loaded = Boolean(state.quests.length || (state.mods && (state.mods.questStore || state.mods.api))), best = state.quests.reduce((top, q) => valueRate(q) > (top ? valueRate(top) : 0) ? q : top, null), missing = !account ? 'Open Discord while signed in.' : !loaded ? 'Open the Quests page once.' : '';
    let storage = true; try { localStorage.setItem('dqc-doctor-probe', '1'); storage = localStorage.getItem('dqc-doctor-probe') === '1'; localStorage.removeItem('dqc-doctor-probe'); } catch (err) { storage = false; }
    const store = state.mods && state.mods.questStore, blockRaw = enrollBlockedUntil(state.mods), blockAt = blockRaw ? new Date(blockRaw).getTime() : 0, suspended = suspendedUntil(state.mods);
    return { version: VERSION, latest: state.latestRelease || '', checking: Boolean(state.doctorChecking), account, quests: state.quests.length, loaded, storage, rewards: state.quests.filter((q) => laneOf(q) === 'ready').reduce((sum, q) => sum + orbsOf(q), 0), topOrbs: state.quests.reduce((max, q) => Math.max(max, orbsOf(q)), 0), bestValue: best ? rateText(valueRate(best)) + ' · ' + taskOf(best).name : 'none', missing, lastError: last ? last.text : '', enrollBlock: Number.isFinite(blockAt) && blockAt > Date.now() ? 'blocked until ' + new Date(blockAt).toLocaleString() : 'none', access: suspended ? (suspended.getTime() === 0 ? 'suspended' : 'suspended until ' + suspended.toLocaleString()) : 'clear', excluded: apiExcluded ? String(apiExcluded) : 'none' };
  }
  function renderDoctor(rows) { const box = state.ui && state.ui.querySelector('[data-doctor]'); if (!box) return; box.textContent = ''; for (const row of rows) { const line = document.createElement('div'); line.className = 'dqc-doctor-row'; line.innerHTML = '<span>' + esc(row.label) + '</span><b>' + esc(row.value) + '</b>'; box.appendChild(line); } }
  function closeDoctor(restore) { const panel = state.ui, doctor = panel && panel.querySelector('#dqc-doctor'); if (!doctor || doctor.hidden) return; doctor.hidden = true; const opener = panel.querySelector('#dqc-doctor-open'); if (restore && opener && opener.focus) opener.focus(); }
  function openDoctor() {
    const doctor = state.ui && state.ui.querySelector('#dqc-doctor'), close = doctor && doctor.querySelector('#dqc-doctor-close'); if (!doctor) return;
    doctor.hidden = false; state.doctorChecking = true; doctor.setAttribute('aria-busy', 'true'); if (close && close.focus) close.focus(); renderDoctor(doctorRows(doctorInfo()));
    readLatestRelease().then((release) => { state.doctorChecking = false; doctor.setAttribute('aria-busy', 'false'); if (release && release.tag_name) state.latestRelease = String(release.tag_name).replace(/^v/, ''); if (state.ui && !state.ui.querySelector('[data-doctor]').hidden) renderDoctor(doctorRows(doctorInfo())); });
  }
  // The header version is a release link. One read per paste turns it into an update notice when the latest tag is newer.
  // The release API is the only update check source. The download uses the tag mirror or the release asset, both checked against the API digest.
  function updateNote(release, latest, link, note) { link.textContent = 'update v' + latest; link.title = 'v' + latest + ' is available. Click to see what changed.'; link.hidden = false; const open = note && note.querySelector('#dqc-upd-open'); if (open) open.setAttribute('href', 'https://github.com/ezurinho/discord-quest-completer/releases/tag/v' + latest); const get = note && note.querySelector('#dqc-upd-get'); if (get) get.hidden = false; if (!note) return; const raw = String((release && release.body) || '').split('\n').map((line) => line.trim()).filter((line) => line && !/^#/.test(line)); const bullets = raw.filter((line) => /^[-*]/.test(line)).map((line) => line.replace(/^[-*]\s*/, '').replace(/[#*_`>\[\]]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 3); const fallback = raw.filter((line) => !/^[-*]/.test(line))[0] || ''; const short = (bullets.length ? bullets : [fallback || 'open the release page']).map((line) => line.slice(0, 110)); const ver = note.querySelector('[data-upd-ver]'), list = note.querySelector('[data-upd-list]'); if (ver) ver.textContent = 'v' + latest + ' · what changed'; if (list) list.innerHTML = short.map((line) => '<li>' + esc(line) + '</li>').join(''); note.title = short.join(' · '); note.hidden = true; link.setAttribute('aria-expanded', 'false'); }
  async function readLatestRelease() { try { const res = await fetch(UPDATE_API, { cache: 'no-store', ...(typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? { signal: AbortSignal.timeout(8000) } : {}) }); if (res && res.ok) { const release = await res.json(); if (release && release.tag_name) return release; } } catch (err) { /* offline or rate limited */ } return null; }
  async function applyUpdate() { const release = state.updateRelease || {}; const latest = String(release.tag_name || '').replace(/^v/, ''); if (!latest) return; const assetInfo = (release.assets || []).find((item) => item && item.name === UPDATE_USER) || {}; const asset = assetInfo.browser_download_url || ''; const want = String(assetInfo.digest || '').replace(/^sha256:/i, '').toLowerCase(); if (!/^\d+\.\d+\.\d+$/.test(latest)) { log('update version mismatch · not applied · try the release page', 'err'); return; } if (!/^[0-9a-f]{64}$/.test(want)) { log('update checksum missing · not applied', 'err'); return; } const candidates = [UPDATE_RAW + 'v' + latest + '/' + UPDATE_USER, asset].filter(Boolean); let text = '', size = 0, bad = false; for (const url of candidates) { try { const bytes = await fetchUserScript(url); const hash = await sha256Hex(bytes); if (hash !== want) { bad = true; log('update checksum mismatch · trying next source', 'warn'); continue; } size = bytes.length; text = new TextDecoder('utf-8').decode(bytes); break; } catch (err) { log('update download failed: ' + errorText(err), 'err'); } } if (!text) { log(bad ? 'update checksum mismatch · not applied · try the release page' : 'update download failed · not applied · try the release page', 'err'); return; } const meta = /@version\s+([\d.]+)/.exec(text), ver = /const VERSION = '([\d.]+)'/.exec(text); if (!meta || meta[1] !== latest || !ver || ver[1] !== latest) { log('update version mismatch · not applied · try the release page', 'err'); return; } log('update v' + latest + ' downloaded · sha256 ok · ' + size + ' bytes', 'ok'); try { await navigator.clipboard.writeText(text); log('update copied to the clipboard · paste it in the console to apply', 'ok'); } catch (err) { log('update verified · clipboard unavailable · open the release page and copy it by hand', 'err'); } }
  function checkUpdate() { if (typeof fetch !== 'function') return Promise.resolve(false); const link = state.ui && state.ui.querySelector('#dqc-upd'), note = state.ui && state.ui.querySelector('#dqc-upd-note'); if (!link) return Promise.resolve(false); const hide = () => { link.hidden = true; link.setAttribute('aria-expanded', 'false'); if (note) note.hidden = true; state.updateRelease = null; }; return readLatestRelease().then((release) => { state.updateCheckedAt = Date.now(); const latest = release && String(release.tag_name || '').replace(/^v/, ''); if (!latest) { hide(); return false; } state.latestRelease = latest; if (!newerRelease(latest, VERSION)) { hide(); return false; } state.updateRelease = release; updateNote(release, latest, link, note); return true; }).catch(() => { hide(); return false; }); }
  // Print what the client holds for these quests.
  function diagnose() {
    const mods = state.mods || modules(); log('diagnose: modules ' + moduleSource);
    if (!mods.questStore) { log('diagnose: no quest store' + (moduleSource === 'none' ? ' · Discord Phoenix has no webpack · use the Electron client or the web userscript' : ''), 'err'); return; }
    const store = mods.questStore, suspended = suspendedUntil(mods), list = allQuests(mods), counts = { video: 0, game: 0, other: 0, joined: 0, done: 0 };
    log('diagnose: ' + Object.keys(store).filter((k) => k.indexOf('quest') >= 0).join(', '));
    log('diagnose: blocked until ' + (store.questEnrollmentBlockedUntil || 'never'));
    log('diagnose: access ' + (suspended ? (suspended.getTime() === 0 ? 'SUSPENDED' : 'suspended until ' + suspended.toLocaleString()) : 'clear'));
    if (apiExcluded) log('diagnose: ' + apiExcluded + ' quest(s) excluded on this account');
    for (const quest of list) { const task = taskOf(quest); if (!task) continue; if (task.type === 'VIDEO') counts.video += 1; else if (task.type === 'GAME') counts.game += 1; else counts.other += 1; if (quest.userStatus && quest.userStatus.enrolledAt) counts.joined += 1; if (quest.userStatus && quest.userStatus.completedAt) counts.done += 1; }
    log('diagnose: ' + list.length + ' quests · ' + counts.video + ' video · ' + counts.game + ' game · ' + counts.other + ' other · ' + counts.joined + ' joined · ' + counts.done + ' done');
    for (const id of activeGames) { const ok = desktopAccepted(mods, id); if (ok !== null) log('diagnose: game ' + id + ' accepted: ' + (ok ? 'yes' : 'no')); }
    const soon = list.filter((q) => startsAt(q)).length, sample = list.find((q) => { const t = taskOf(q); return t && t.type === 'VIDEO'; });
    if (soon) log('diagnose: ' + soon + ' quest(s) have not started yet');
    if (sample) { const task = taskOf(sample); log('diagnose: ' + task.name + ' · keys ' + taskKeysOf(configOf(sample).tasks).join('|') + ' · app ' + (task.appId || 'none') + ' · ' + orbsOf(sample) + ' orbs'); }
  }
  function claimOutcome(res) { const body = res && (res.body !== undefined ? res.body : res); if (!body || typeof body !== 'object') return { ok: true, note: '', at: '' }; const errors = Array.isArray(body.errors) ? body.errors : [], nested = body.user_status || body.userStatus || body.quest_user_status || body.questUserStatus || {}, status = nested && typeof nested === 'object' ? nested : {}, hasAt = 'claimed_at' in body || 'claimedAt' in body || 'claimed_at' in status || 'claimedAt' in status, at = body.claimed_at || body.claimedAt || status.claimed_at || status.claimedAt || '', first = errors[0], note = errors.length ? String((first && (first.message || first.code)) || 'reward error') : ''; return { ok: hasAt ? Boolean(at) : !errors.length, note, at }; }
  const stalls = new Map();
  async function claim(quest, manual) {
    if (!quest || claimBusy.has(quest.id)) return; if (!state.running) { log('press Start first · claims run while the panel is started', 'warn'); return; }
    claimBusy.add(quest.id);
    const name = taskOf(quest) ? taskOf(quest).name : quest.id;
    let hit = null, lastErr = null, captcha = false, already = false, tries = 0;
    try {
      // One retry: a claim that lost a race with the completion heartbeat is worth another try, a 404 or a captcha is not. A 2xx without claimed_at, or with errors, did not claim the reward.
      for (let attempt = 0; attempt < 2 && !hit; attempt += 1) {
        if (attempt && !(await sleep(3000))) break;
        tries += 1;
        try { const res = await enqueue('/quests/' + quest.id + '/claim-reward', claimBody(quest)), out = claimOutcome(res); if (out.ok) hit = { res, note: out.note, at: out.at }; else lastErr = { status: 0, body: { message: out.note || 'reward not confirmed' } }; }
        catch (err) { lastErr = err; captcha = Boolean(err && err.body && (err.body.captcha_key || err.body.captcha_sitekey)); if (Number((err && err.body && err.body.code) || (err && err.code)) === 260010) { already = true; break; } if (captcha || (err && err.status === 404)) break; }
      }
      if (!hit) { const fresh = state.mods && typeof refreshQuests === 'function' ? refreshQuests(state.mods).find((row) => row.id === quest.id) : null; if (fresh && fresh.userStatus && fresh.userStatus.claimedAt) hit = { res: null, note: '', quest: fresh, already }; else if (already) hit = { res: null, note: '', at: '', already: true }; }
      if (hit) {
        if (hit.note) log('claim for ' + name + ' had a reward error: ' + hit.note, 'warn');
        if (hit.quest && hit.quest.userStatus) mergeStatus(quest, hit.quest.userStatus); const claimedAt = (hit.quest && hit.quest.userStatus && hit.quest.userStatus.claimedAt) || hit.at || (quest.userStatus && quest.userStatus.claimedAt) || new Date().toISOString(); quest.userStatus = Object.assign({}, quest.userStatus || {}, { claimedAt });
        rememberClaimed(quest.id); histAdd(quest.id, name, claimedOrbsOf(quest), Date.parse(claimedAt) || Date.now()); log((hit.already ? 'already claimed ' : 'claimed ') + name + (tries > 1 && !hit.already ? ' (second try)' : ''), 'ok');
        await afterClaimCode(quest, name, hit.res);
        if (state.balance !== null) refreshBalance(false);
      } else {
        rememberClaimFailed(quest.id);
        const unknown = lastErr && lastErr.body && Number(lastErr.body.code) === 10008;
        log(captcha ? 'claim needs the captcha for ' + name + ' · claim it in the Discord Quests tab' : 'claim failed' + (manual ? ' again' : '') + ' for ' + name + ': ' + errorText(lastErr) + (unknown ? ' · press CLAIM on the card or claim it in Discord' : ' · press CLAIM on the card'), 'err');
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
    try { for (let i = 0; i < list.length; i += 1) { if (!state.running) break; const quest = list[i]; await claim(quest, true); if (journalState(quest.id) === 'done') ok += 1; if (state.running && i < list.length - 1) await sleep(actionGapMs()); } } finally { claimAllBusy.on = false; state.sig = ''; render(); }
    log('claimed ' + ok + ' of ' + list.length + (ok < list.length ? ' · press CLAIM on what is left' : ''), ok === list.length ? 'ok' : 'err');
  }
  // A claimed reward-code quest can fetch its code with one read-only GET; the panel shows it in details and copies it.
  async function copyCode(code) { try { if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(code); log('reward code copied to the clipboard', 'ok'); } } catch (err) { /* clipboard off */ } } async function copyCta(quest) { const link = ctaLink(quest), name = taskOf(quest) ? taskOf(quest).name : quest.id; if (!link) { log('no CTA link for ' + name, 'warn'); return; } try { if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(link); log('cta link copied for ' + name, 'ok'); } } catch (err) { /* clipboard off */ } }
  function claimCode(res) { const body = res && (res.body !== undefined ? res.body : res); return String((body && (body.code || body.claim_code || body.redemption_code || body.reward_code || body.rewardCode)) || '').trim(); } function codeMetaOf(res) { const body = res && (res.body !== undefined ? res.body : res), platform = Number(body && body.platform) || 0, rawTier = body && body.tier, tier = rawTier === null || rawTier === undefined || rawTier === '' ? null : Number(rawTier); return { platform, tier: Number.isFinite(tier) ? tier : null }; }
  async function afterClaimCode(quest, name, res) { const code = claimCode(res); if (code) { state.codes.set(quest.id, code); const meta = codeMetaOf(res); if (meta.platform || meta.tier !== null) state.codeMeta.set(quest.id, meta); log('reward code for ' + name + ': ' + code, 'ok'); await copyCode(code); } else if (rewardInfo(quest).type === 1) fetchRewardCode(quest, true).catch(() => {}); }
  async function fetchRewardCode(quest, force) {
    const name = taskOf(quest) ? taskOf(quest).name : quest.id, known = state.codes.get(quest.id); if (!force && !(quest.userStatus && quest.userStatus.claimedAt)) { log('claim the reward first: ' + name, 'warn'); return; } if (known) { log('reward code for ' + name + ': ' + known, 'ok'); await copyCode(known); return; }
    const mods = state.mods || modules(), api = mods && mods.api; let code = '', lastErr = null, body = null; if (api && typeof api.get === 'function') { try { body = await api.get({ url: '/quests/' + quest.id + '/reward-code' }); code = claimCode(body); } catch (err) { lastErr = err; } }
    if (!code && typeof fetch === 'function') { for (const ver of ['v9', 'v10']) { try { const res = await fetch('/api/' + ver + '/quests/' + quest.id + '/reward-code', { credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' } }); if (res && res.ok) { const data = await res.json(); code = claimCode(data); if (code) { body = data; break; } } } catch (err) { /* next */ } } }
    if (!code) { if (lastErr) log('reward code failed for ' + name + ': ' + errorText(lastErr), 'err'); else if (!api || typeof api.get !== 'function') log('reward code needs the client API · open the Quests page and retry', 'err'); else log('no reward code yet for ' + name, 'err'); return; }
    state.codes.set(quest.id, code); const meta = codeMetaOf(body); if (meta.platform || meta.tier !== null) state.codeMeta.set(quest.id, meta); log('reward code for ' + name + ': ' + code, 'ok'); await copyCode(code); state.sig = ''; render();
  }
  // Quests claimed in the app or on another device still belong in the local history, today Orbs and streak.
  async function syncClaimed(mods) {
    const rows = await claimedQuests(mods), known = new Set(histLoad().map((entry) => entry.id)); let added = 0;
    for (const row of rows) { if (known.has(row.id)) continue; histAdd(row.id, row.name, row.orbs, row.at); known.add(row.id); added += 1; }
    if (added) log('history synced: ' + rows.length + ' claimed on Discord · ' + added + ' new', 'ok'); return { total: rows.length, added };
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
      if (suspendedStop(state.mods)) return;
      if (!coolDownLeft()) {
        const fresh = refreshQuests(state.mods); if (fresh.length) state.quests = mergeRefresh(state.quests, fresh);
        const quest = nextVideoQuest();
        render(); if (quest) await videoTick(quest, taskOf(quest));
      } else { render(); }
      if (state.running) state.video = ownedTimeout(loop, videoDelay());
    };
    state.video = ownedTimeout(loop, 500);
  }
  // The client believes a game is running when the store says so and the running games event fired; both are needed, the event alone gets ignored by some quests. One stand-in per app, kept alive: Discord's own heartbeat reports progress every 60 s once the process is in RunningGameStore, so churning the pid only breaks it.
  const standIns = new Map(); let nextPid = 2000000000;
  // Canary derives quest eligibility from the visible and candidate views, not only from getRunningGames: a game missing from those never gets a heartbeat scheduled, which is why patching two methods parked every play quest at 0 %.
  const PATCHED = ['getRunningGames', 'getGameForPID', 'getVisibleGame', 'getVisibleRunningGames', 'getRunningDiscordApplicationIds', 'getCandidateGames'];
  // Discord matches a running process against the game's real executable path from its public app list. A stand-in named after the real game and its real exe looks like the game, not like a custom tool.
  const gameDataCache = new Map(), gameDataReady = new Map(), gameDataAt = new Map(), GAME_DATA_RETRY_MS = 300000;
  function cleanGameName(name) { return String(name || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '').trim() || 'Game'; }
  function pickExecutable(executables, cleanName) { const loose = (v) => String(v).replace(/[^a-z0-9]/gi, '').toLowerCase(), fallback = cleanName.replace(/\s+/g, '') + '.exe', win = (Array.isArray(executables) ? executables : []).filter((x) => x && x.os === 'win32' && typeof x.name === 'string' && x.name.length > 0).map((x) => x.name.replace('>', '').replace(/\\/g, '/')); if (!win.length) return { exeName: fallback, relPath: cleanName + '/' + fallback }; const rank = (n) => [(/(^|[-_./ ])test([-_. ]|\.exe$)/i.test(n) ? '1' : '0'), (/launcher/i.test(n) ? '1' : '0'), (n.includes('/') ? '1' : '0'), n].join(''), chosen = win.slice().sort((a, b) => (rank(a) < rank(b) ? -1 : rank(a) > rank(b) ? 1 : 0))[0], parts = chosen.split('/').filter(Boolean), exeName = parts[parts.length - 1], dirs = parts.slice(0, -1), rooted = dirs.length > 0 && loose(dirs[0]) === loose(cleanName); return { exeName, relPath: (rooted ? parts : [cleanName, ...parts]).join('/') }; }
  function gameDataFrom(appData, appName) { const clean = cleanGameName((appData && appData.name) || appName), picked = pickExecutable(appData && appData.executables, clean), known = (Array.isArray(appData && appData.executables) ? appData.executables : []).some((x) => x && x.os === 'win32' && typeof x.name === 'string' && x.name.length > 0); return { name: (appData && appData.name) || appName || clean, icon: (appData && (appData.icon_hash || appData.iconHash || appData.icon)) || '', exeName: picked.exeName, exePath: 'c:/program files/' + picked.relPath.toLowerCase(), cmdLine: 'C:\\Program Files\\' + picked.relPath.replace(/\//g, '\\'), executables: [{ os: 'win32', name: picked.exeName, is_launcher: false }], known }; }
  function gameRow(res) { const body = res && (res.body !== undefined ? res.body : res), row = Array.isArray(body) ? body[0] : null; return row && typeof row === 'object' ? row : null; } function hasWinExe(row) { return Boolean(row && Array.isArray(row.executables) && row.executables.some((x) => x && x.os === 'win32' && typeof x.name === 'string' && x.name.length > 0)); }
  // December 2026: /applications/public stopped carrying executables. The client asks /games?game_ids=, so try that first and keep the old path as a fallback.
  function loadGameData(mods, appId, appName) { const id = String(appId || ''); if (!id) return Promise.resolve(null); const cached = gameDataCache.get(id); if (cached) { const ready = gameDataReady.get(id); if (!ready || ready.known !== false || Date.now() - (gameDataAt.get(id) || 0) < GAME_DATA_RETRY_MS) return cached; gameDataCache.delete(id); } const api = mods && mods.api, paths = ['/games?game_ids=', '/applications/public?application_ids='], p = (async () => { let row = null; if (api && typeof api.get === 'function') { for (const path of paths) { let res = null; try { res = await api.get({ url: path + id }); } catch (err) { res = null; } const got = gameRow(res); if (got && !row) row = got; if (hasWinExe(got)) { row = got; break; } } } if (!hasWinExe(row) && typeof fetch === 'function') { for (const ver of ['v9', 'v10']) { for (const path of paths) { try { const out = await fetch('/api/' + ver + path + id, { credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' } }); if (out && out.ok) { const got = gameRow(await out.json()); if (got && !row) row = got; if (hasWinExe(got)) { row = got; break; } } } catch (err) { /* next */ } } if (hasWinExe(row)) break; } } const data = row ? gameDataFrom(row, appName) : null; if (data) { gameDataReady.set(id, data); gameDataAt.set(id, Date.now()); } if (data && data.known === false) log('no exe listed for ' + data.name + ' · Discord may need the real game', 'warn'); return data; })(); gameDataCache.set(id, p); p.then((data) => { if (!data) gameDataCache.delete(id); }, () => { gameDataCache.delete(id); }); return p; }
  function applyGameData(game, data) { if (!game || !data) return; game.name = data.name; game.icon = data.icon; game.processName = data.name; game.exeName = data.exeName; game.exePath = data.exePath; game.cmdLine = data.cmdLine; game.executables = data.executables; } function gameDataNote(quest) { const task = taskOf(quest); if (!task || task.type !== 'GAME' || !task.appId) return ''; const data = gameDataReady.get(String(task.appId)); return data && data.known === false ? 'no exe listed · Discord may need the real game' : ''; }
  function fakeGame(appId, appName) {
    const id = appId || '000000000000000000';
    if (standIns.has(id)) return standIns.get(id);
    const now = Date.now(), clean = cleanGameName(appName || 'Quest Activity'), exe = clean.replace(/\s+/g, '') + '.exe';
    const game = {
      pid: nextPid++,
      id,
      name: clean,
      icon: '',
      start: now,
      createdAt: now,
      pidPath: [],
      processName: clean,
      exeName: exe,
      exePath: 'c:/program files/' + clean.toLowerCase() + '/' + exe,
      cmdLine: 'C:\\Program Files\\' + clean + '\\' + exe,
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
    const ready = gameDataReady.get(id); if (ready) applyGameData(game, ready);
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
    const real = {}; for (const name of PATCHED) if (typeof store[name] === 'function') real[name] = store[name];
    const all = () => Array.from(standIns.values());
    store.getRunningGames = function () { return real.getRunningGames.call(store).concat(all()); };
    if (real.getGameForPID) store.getGameForPID = function (pid) { return all().find((g) => g.pid === pid) || real.getGameForPID.call(store, pid); };
    if (real.getVisibleGame) store.getVisibleGame = function () { return all()[0] || real.getVisibleGame.call(store); };
    if (real.getVisibleRunningGames) store.getVisibleRunningGames = function () { return real.getVisibleRunningGames.call(store).concat(all()); };
    if (real.getCandidateGames) store.getCandidateGames = function () { return real.getCandidateGames.call(store).concat(all()); };
    if (real.getRunningDiscordApplicationIds) store.getRunningDiscordApplicationIds = function () { const ids = real.getRunningDiscordApplicationIds.call(store), ours = all().map((game) => String(game.id)); return ids instanceof Set ? new Set(Array.from(ids).concat(ours)) : (ids || []).concat(ours); };
    store.__dqcReal = real; store.__dqcPatched = true;
  }
  // PLAY_ACTIVITY is credited by heartbeat, not by a store: the request needs the call stream key the client itself builds (`call:` for a DM, `guild:` for a channel).
  function guildVoiceKey(guilds, wantId, ownerId) {
    for (const id of Object.keys(guilds || {})) {
      const vocal = guilds[id] && guilds[id].VOCAL && guilds[id].VOCAL[0], chan = vocal && vocal.channel;
      if (chan && chan.id && (!wantId || chan.id === wantId)) return 'guild:' + (chan.guild_id || id) + ':' + chan.id + ':' + ownerId;
    }
    return '';
  }
  function streamKey(mods) {
    try {
      const user = mods.userStore && mods.userStore.getCurrentUser && mods.userStore.getCurrentUser(), ownerId = user && user.id;
      if (!ownerId) return null;
      const guilds = (mods.guildChanStore && mods.guildChanStore.getAllGuilds && mods.guildChanStore.getAllGuilds()) || {};
      // The voice channel the user is in right now wins over a DM: a guild call needs the guild key, and a DM call needs the DM channel id.
      try {
        const voiceId = mods.selectedChanStore && mods.selectedChanStore.getVoiceChannelId && mods.selectedChanStore.getVoiceChannelId();
        if (voiceId) { const chan = mods.chanStore && mods.chanStore.getChannel && mods.chanStore.getChannel(voiceId); if (chan && chan.guild_id) return 'guild:' + chan.guild_id + ':' + voiceId + ':' + ownerId; return guildVoiceKey(guilds, voiceId, ownerId) || 'call:' + voiceId + ':' + ownerId; }
      } catch (err) { /* no selected channel store */ }
      try { const dms = mods.chanStore && mods.chanStore.getSortedPrivateChannels && mods.chanStore.getSortedPrivateChannels(); const dm = dms && dms[0]; if (dm && dm.id) return 'call:' + dm.id + ':' + ownerId; } catch (err) { /* no dm store */ }
      return guildVoiceKey(guilds, '', ownerId) || null;
    } catch (err) { return null; }
  }
  const beating = new Set();
  const activityDriven = (quest, task) => task && state.running && state.selected.has(quest.id) && Boolean(quest.userStatus && quest.userStatus.enrolledAt) && !isHidden(quest.id) && !paused.has(quest.id) && !blocked.has(quest.id) && !(quest.userStatus && quest.userStatus.completedAt) && questValue(quest, task.key) < task.target;
  function beatIfDriven(mods, quest) {
    const task = taskOf(quest);
    if (task && task.type === 'ACTIVITY' && activityDriven(quest, task)) beat(mods, quest, task).catch(() => {});
  }
  async function beat(mods, quest, task) {
    if (beating.has(quest.id) || !state.running || !activityDriven(quest, task)) return;
    const key = streamKey(mods);
    if (!key) { log(task.name + ': needs a voice channel to heartbeat', 'err'); return; }
    beating.add(quest.id); state.sig = ''; render();
    let idle = 0, stalled = false, last = questValue(quest, task.key);
    try {
      // Unticking or pausing a card stops its heartbeat too, not only the next tick.
      while (activityDriven(quest, task)) {
        if (suspendedStop(mods)) break;
        const res = await enqueue('/quests/' + quest.id + '/heartbeat', { stream_key: key, application_id: String(task.appId || ''), terminal: false });
        mergeStatus(quest, res); if (!(quest.userStatus && quest.userStatus.completedAt)) { state.sig = ''; render(); }
        const value = questValue(quest, task.key);
        if (quest.userStatus && quest.userStatus.completedAt) break;
        if (value > last) { last = value; idle = 0; } else idle++;
        if (idle >= 4) { log(task.name + ': Discord is not accepting activity beats', 'err'); stalled = true; break; }
        if (value >= task.target) break;
        if (!(await sleep(15000))) break;
        const fresh = refreshQuests(mods); if (fresh.length) state.quests = mergeRefresh(state.quests, fresh);
        quest = state.quests.find((q) => q.id === quest.id) || quest;
      }
      if (state.running && !stalled) await enqueue('/quests/' + quest.id + '/heartbeat', { stream_key: key, application_id: String(task.appId || ''), terminal: true });
    } catch (err) { log('activity heartbeat failed: ' + errorText(err), 'err'); } finally { beating.delete(quest.id); state.sig = ''; render(); }
  }
