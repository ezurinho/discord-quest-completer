  // ---- work ------------------------------------------------------------
  // 5 s of video per 900 ms: the only honest ETA is that ratio, not a guess.
  const SPEED = 1;
  function etaText(value, target) { const left = Math.max(0, target - value); if (!left) return ''; const seconds = Math.ceil(left / SPEED); if (seconds < 60) return '· ~' + seconds + 's left'; return '· ~' + Math.ceil(seconds / 60) + ' min left'; }
  function totalLeftSeconds() { return state.quests.reduce((sum, quest) => { const task = taskOf(quest), target = Number(task && task.target); return sum + (task && Number.isFinite(target) && state.selected.has(quest.id) && !(quest.userStatus && quest.userStatus.completedAt) && !paused.has(quest.id) && isSupported(task, quest) ? Math.max(0, target - questValue(quest, task.key)) : 0); }, 0); }
  function totalEtaText() { const left = totalLeftSeconds(); return left ? etaText(0, left).replace(' left', ' total') : ''; } function finishClockText(now = Date.now()) { const left = totalLeftSeconds(); if (!left) return ''; const done = new Date(now + Math.ceil(left / SPEED) * 1000); return ' · done by ' + String(done.getHours()).padStart(2, '0') + ':' + String(done.getMinutes()).padStart(2, '0'); }
  function dailyQuestCount(quests, now = Date.now()) { const start = new Date(now); start.setHours(0, 0, 0, 0); const end = new Date(start); end.setDate(end.getDate() + 1); const ids = new Set(); for (const quest of quests || []) { const at = Date.parse(quest && quest.userStatus && quest.userStatus.completedAt); if (Number.isFinite(at) && at >= start.getTime() && at < end.getTime()) ids.add(quest.id); } return ids.size; } function dailyCapText(quests, now = Date.now()) { const done = dailyQuestCount(quests, now); return 'Daily ' + done + ' completed · teen cap 3' + (done >= 3 ? ' · cap reached' : ''); } function weeklyQuestCounts(quests, now = Date.now()) { const today = new Date(now); today.setHours(0, 0, 0, 0); const counts = [0, 0, 0, 0, 0, 0, 0]; const ids = new Set(); for (const quest of quests || []) { const at = Date.parse(quest && quest.userStatus && quest.userStatus.completedAt); if (!Number.isFinite(at) || at >= today.getTime() + 864e5) continue; const day = new Date(at); day.setHours(0, 0, 0, 0); const back = Math.round((today.getTime() - day.getTime()) / 864e5); if (back < 0 || back > 6) continue; const key = String(quest.id || '') + ':' + back; if (ids.has(key)) continue; ids.add(key); counts[6 - back] += 1; } return counts; }   function weeklyStreak(counts) { let index = 6; if (!counts[index]) index -= 1; let streak = 0; while (index >= 0 && counts[index] > 0) { streak += 1; index -= 1; } return streak; }   function weeklyQuestText(quests, now = Date.now()) { const counts = weeklyQuestCounts(quests, now); const total = counts.reduce((sum, value) => sum + value, 0); const best = Math.max.apply(null, counts); const streak = weeklyStreak(counts); return 'Last 7 days: ' + total + ' completed · best ' + best + ' in a day · streak ' + streak + (streak === 1 ? ' day' : ' days'); }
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