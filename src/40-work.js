  // ---- work: 5 s of video per 900 ms: the only honest ETA is that ratio, not a guess.
  const SPEED = 1;
  // The video lane is one cadence for every selected video quest, so a card's own time left is only honest when it is multiplied by how many quests share the lane. The total already sums them and stays 1x.
  function etaText(value, target, lanes = 1) { const left = Math.max(0, target - value) * lanes; if (!left) return ''; const seconds = Math.ceil(left / SPEED); if (seconds < 60) return '· ~' + seconds + 's left'; return '· ~' + Math.ceil(seconds / 60) + ' min left'; }
  function videoLaneSize() { return state.quests.filter((q) => { const t = taskOf(q); return t && t.type === 'VIDEO' && isSupported(t, q) && state.selected.has(q.id) && !paused.has(q.id) && !blocked.has(q.id) && !(q.userStatus && q.userStatus.completedAt) && questValue(q, t.key) < t.target; }).length; }
  // Discord empties the store when a quest expires, so the card has to say it while the quest is still there.
  function expiresIn(quest) { const config = (quest && quest.config) || {}; const raw = config.expiresAt || config.expires_at || (quest && quest.expiresAt) || null; const at = raw ? new Date(raw).getTime() : 0; return Number.isFinite(at) && at > Date.now() ? at - Date.now() : 0; }
  function endsIn(quest) { const left = expiresIn(quest); return left ? ' · ends in ' + (left >= 1728e5 ? Math.round(left / 864e5) + 'd' : left >= 36e5 ? Math.round(left / 36e5) + 'h' : Math.max(1, Math.round(left / 6e4)) + 'm') : ''; }
  function totalLeftSeconds() { return state.quests.reduce((sum, quest) => { const task = taskOf(quest), target = Number(task && task.target); return sum + (task && Number.isFinite(target) && state.selected.has(quest.id) && !(quest.userStatus && quest.userStatus.completedAt) && !paused.has(quest.id) && !blocked.has(quest.id) && isSupported(task, quest) ? Math.max(0, target - questValue(quest, task.key)) : 0); }, 0); }
  function totalEtaText() { const left = totalLeftSeconds(); return left ? etaText(0, left).replace(' left', ' total') : ''; } function finishClockText(now = Date.now()) { const left = totalLeftSeconds(); if (!left) return ''; return ' · done by ' + coolDownClock(now + Math.ceil(left / SPEED) * 1000, now); }
  // Discord starts its 24 h timer when the third quest closes, so the window is not a calendar day: it can still be open at 00:30. Claimed quests leave the store, so the saved journal is the other source: without it the cap vanished exactly after claiming.
  function dailyDoneTimes(quests, journal = []) { const done = new Map(); for (const quest of quests || []) { const at = Date.parse(quest && quest.userStatus && quest.userStatus.completedAt); if (quest && quest.id && Number.isFinite(at) && !done.has(quest.id)) done.set(quest.id, at); } for (const row of journal || []) { const at = Number(row && row.at); if (row && row.id && Number.isFinite(at) && !done.has(row.id)) done.set(row.id, at); } return done; }
  function dailyQuestCount(quests, now = Date.now(), journal = []) { const start = new Date(now); start.setHours(0, 0, 0, 0); const end = new Date(start); end.setDate(end.getDate() + 1); let count = 0; for (const at of dailyDoneTimes(quests, journal).values()) if (at >= start.getTime() && at < end.getTime()) count += 1; return count; }
  function dailyCapWindow(quests, now = Date.now(), journal = []) { const times = [...dailyDoneTimes(quests, journal).values()].filter((at) => at <= now).sort((a, b) => a - b); let three = 0, until = 0, first = 0; for (const at of times) { if (at < until) continue; if (!three) first = at; three += 1; if (three === 3) { three = 0; until = at + 864e5; } } return until > now ? { until, first } : null; }
  function dailyCapResetAt(quests, now = Date.now(), journal = []) { const window = dailyCapWindow(quests, now, journal); return window ? window.until : 0; }
  function dailyCapText(quests, now = Date.now(), journal = []) { const window = dailyCapWindow(quests, now, journal); const done = window ? [...dailyDoneTimes(quests, journal).values()].filter((at) => at >= window.first && at <= now).length : dailyQuestCount(quests, now, journal); let text = 'Daily ' + done + ' completed · teen cap 3'; if (window) { const left = window.until - now; const total = Math.max(1, Math.ceil(left / 6e4)); const at = new Date(window.until); const hh = String(at.getHours()).padStart(2, '0') + ':' + String(at.getMinutes()).padStart(2, '0'); const tomorrow = new Date(now).toDateString() !== at.toDateString(); text += ' · cap reached · resets in ' + Math.floor(total / 60) + 'h ' + (total % 60) + 'm · at ' + hh + (tomorrow ? ' tomorrow' : ''); } else if (done < 3) text += ' · ' + (3 - done) + ' left'; return text; } function weeklyQuestCounts(quests, now = Date.now(), journal = []) { const today = new Date(now); today.setHours(0, 0, 0, 0); const counts = [0, 0, 0, 0, 0, 0, 0]; const ids = new Set(); const add = (id, at) => { if (!Number.isFinite(at) || at >= today.getTime() + 864e5) return; const day = new Date(at); day.setHours(0, 0, 0, 0); const back = Math.round((today.getTime() - day.getTime()) / 864e5); if (back < 0 || back > 6) return; const key = String(id || '') + ':' + back; if (ids.has(key)) return; ids.add(key); counts[6 - back] += 1; }; for (const quest of quests || []) add(quest.id, Date.parse(quest && quest.userStatus && quest.userStatus.completedAt)); for (const row of journal || []) add(row.id, row.at); return counts; }   function weeklyStreak(counts) { let index = 6; if (!counts[index]) index -= 1; let streak = 0; while (index >= 0 && counts[index] > 0) { streak += 1; index -= 1; } return streak; }   function weeklyQuestText(quests, now = Date.now(), journal = []) { const counts = weeklyQuestCounts(quests, now, journal); const total = counts.reduce((sum, value) => sum + value, 0); const best = Math.max.apply(null, counts); const streak = weeklyStreak(counts); const active = counts.filter((value) => value > 0).length; const average = active ? Math.round(total / active) : 0; const day = total ? ' · top ' + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(new Date(now).setHours(0, 0, 0, 0) - (6 - counts.indexOf(best)) * 864e5).getDay()] : ''; return 'Last 7 days: ' + total + ' completed · best ' + best + ' in a day · streak ' + streak + (streak === 1 ? ' day' : ' days') + ' · avg ' + average + '/day' + day; }
  // A claimed quest leaves Discord's store; the journal keeps its completion so the week strip does not shrink after a reload.
  function journalDoneRows() { const rows = []; state.journal.forEach((entry, id) => { if (entry.state === 'done') rows.push({ id, at: entry.at }); }); return rows; }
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
    return { label, title: off ? 'Resume this quest' : claim ? 'Claim the reward again' : done ? 'Done' : later ? 'Not started yet' : label === 'NEEDS VOICE' ? 'Join a voice channel first' : !ok ? (task && task.type === 'CONSOLE' ? 'Needs a linked console' : task && task.type === 'ACHIEVEMENT' ? 'Credited by the game' : 'Finish this quest by hand') : !pick ? 'Not selected' : 'Pause this quest', usable: off || claim || (pick && !done && !later && ok && !no), done, supported: ok, later, showEta: !off && (label === 'RUNNING' || (state.running && !done && !no && enrolled)) && pctOf(quest) < 100, kind: off ? ' dqc-pause' : claim ? ' dqc-claim' : '' };
  }
  function cardFor(quest) {
    const task = taskOf(quest);
    const value = task ? questValue(quest, task.key) : 0;
    const target = task ? task.target : 0;
    const pill = pillState(quest, task);
    const rawPct = target ? Math.min(100, (value / target) * 100) : pill.done ? 100 : 0; const pct = target && rawPct < 100 ? Math.min(99, Math.round(rawPct)) : Math.round(rawPct);
    // A video card shares the single lane with every other selected video quest.
    const lanes = task && task.type === 'VIDEO' ? Math.max(1, videoLaneSize()) : 1;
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
      '<div class="dqc-meta">' + (target ? Math.round(value) + ' / ' + Math.round(target) + ' s' + (pct ? ' · ' + pct + '%' : '') + (pill.showEta ? ' ' + etaText(value, target, lanes) : '') : 'waiting for a task config') + (orbs ? ' · ' + orbs + ' Orbs' : '') + endsIn(quest) + '</div></div>';
    return card;
  }
  // A signature of what is already on screen decides whether to touch the list.
  function signature() {
    return state.quests.map((quest) => {
      const task = taskOf(quest);
      return [quest.id, task && task.type, task && task.target, task ? questValue(quest, task.key) : 0, quest.userStatus && quest.userStatus.completedAt ? 1 : 0, blocked.has(quest.id) ? 1 : 0, state.selected.has(quest.id) ? 1 : 0, journalState(quest.id) === 'failed' ? 1 : 0, paused.has(quest.id) ? 1 : 0, startsAt(quest) ? 1 : 0, state.running ? 1 : 0, state.key ? 1 : 0, state.retries.get(quest.id) || 0].join('|');
    }).join(',');
  }
  function tally() {
    const count = state.ui && state.ui.querySelector('[data-count]'); if (!count) return;
    const done = state.quests.filter((q) => q.userStatus && q.userStatus.claimedAt).length;
    const orbs = state.quests.reduce((sum, quest) => sum + orbsOf(quest), 0);
    const wait = Math.round(coolDownLeft() / 1000), mmss = Math.floor(wait / 60) + ':' + String(wait % 60).padStart(2, '0');
    const suspended = suspendedUntil(state.mods && state.mods.questStore);
    count.textContent = done + ' / ' + state.quests.length + ' claimed'
      + (orbs ? ' · ' + orbs + ' Orbs' : '')
      + (wait ? ' · rate limited, ' + mmss + ' left · until ' + coolDownClock(Date.now() + coolDownLeft()) + (coolDownStrike() ? ' · strike ' + coolDownStrike() : '') : '')
      + (suspended ? ' · QUEST ACCESS SUSPENDED' : '')
      + (journalNote() ? ' · ' + journalNote() : '');
    const laneBox = state.ui.querySelector('[data-lanes]'); if (laneBox) { laneBox.textContent = 'Video ' + (state.video ? 1 : 0) + '/1 · Game ' + activeGames.size + '/' + gameLimit() + (paused.size ? ' · ' + paused.size + ' paused' : ''); laneBox.setAttribute('aria-label', 'Video ' + (state.video ? 1 : 0) + ' of 1, game lane limit ' + activeGames.size + ' of ' + gameLimit() + (paused.size ? ', ' + paused.size + ' paused' : '') + '. Activate to change the game lane limit.'); }
    const pauseAll = state.ui.querySelector('[data-pause-all]'); if (pauseAll) { const live = state.quests.filter((quest) => state.selected.has(quest.id) && !(quest.userStatus && quest.userStatus.completedAt) && isSupported(taskOf(quest), quest)); const label = live.some((quest) => !paused.has(quest.id)) ? 'pause all' : 'resume all'; pauseAll.textContent = label; pauseAll.setAttribute('aria-label', label + ' · ' + live.length + ' quest' + (live.length === 1 ? '' : 's')); }
    const queue = state.ui.querySelector('[data-queue]'); if (queue) {
      const rows = state.quests.filter((quest) => !(quest.userStatus && quest.userStatus.claimedAt) && (state.selected.has(quest.id) || Boolean(quest.userStatus && quest.userStatus.completedAt))), shown = rows.slice(0, 3);
      const row = queue.querySelector('[data-queue-row]'), count = queue.querySelector('[data-queue-count]');
      row.textContent = '';
      shown.forEach((quest) => {
        const task = taskOf(quest), pill = pillState(quest, task), retries = state.retries.get(quest.id) || 0;
        const left = Math.max(0, Math.ceil(((state.retryUntil.get(quest.id) || 0) - Date.now()) / 1000));
        const item = document.createElement('div'); item.className = 'dqc-queue-item'; item.dataset.state = pill.label; item.innerHTML = '<strong>' + esc(task ? task.name : quest.id) + '</strong><em>' + pill.label
          + (retries ? ' · retry ' + retries + (left ? ' in ' + left + 's' : '') : '') + '</em>';
        row.appendChild(item);
      });
      if (!shown.length) { const empty = document.createElement('div'); empty.className = 'dqc-queue-item'; empty.innerHTML = '<strong>No active quest</strong><em>WAITING</em>'; row.appendChild(empty); }
      count.textContent = shown.length + (rows.length > shown.length ? ' of ' + rows.length : '') + ' active ' + totalEtaText() + finishClockText();
      queue.setAttribute('aria-label', 'Next ' + shown.length + ' of ' + rows.length + ' quest' + (rows.length === 1 ? '' : 's') + ': ' + shown.map((quest) => {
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
      if (totalBox) totalBox.textContent = claimed + ' / ' + total + ' claimed'; const dailyBox = chart.querySelector('[data-daily]'); if (dailyBox) { const capText = dailyCapText(state.quests, Date.now(), journalDoneRows()); dailyBox.textContent = capText; dailyBox.setAttribute('aria-label', capText + '. Discord limits accounts aged 13 to 17 to three quests per day.'); } const weekBox = chart.querySelector('[data-week]'); const weekBars = chart.querySelector('[data-week-bars]'); const doneRows = journalDoneRows(), now = Date.now(); if (weekBox) { const counts = weeklyQuestCounts(state.quests, now, doneRows); const label = weeklyQuestText(state.quests, now, doneRows); weekBox.textContent = label;         weekBox.setAttribute('aria-label', label + '. A streak counts consecutive days with at least one completed quest. The seven bars are the last seven local days, oldest first.'); if (weekBars) { if (weekBars.children.length !== 7) { weekBars.textContent = ''; for (let i = 0; i < 7; i += 1) weekBars.appendChild(document.createElement('i')); } const peak = Math.max(1, Math.max.apply(null, counts)); for (let i = 0; i < 7; i += 1) { const bar = weekBars.children[i]; bar.setAttribute('style', 'height:' + (4 + Math.round(counts[i] / peak * 12)) + 'px'); bar.setAttribute('title', (i === 6 ? 'Today' : (6 - i) + ' days ago') + ': ' + counts[i] + ' completed'); bar.setAttribute('aria-label', (i === 6 ? 'Today' : (6 - i) + ' days ago') + ': ' + counts[i] + ' completed'); } } }
      const monthBox = chart.querySelector('[data-month-total]'), monthBars = chart.querySelector('[data-month-bars]'); if (monthBox) { const monthCounts = monthlyQuestCounts(state.quests, doneRows); const monthTotal = monthCounts.reduce((sum, value) => sum + value, 0); const monthLabels = ['4w', '3w', '2w', '7d']; monthBox.textContent = monthTotal + ' in 4 weeks'; if (monthBars) { if (monthBars.children.length !== 4) { monthBars.textContent = ''; for (let i = 0; i < 4; i += 1) { const col = document.createElement('div'); col.className = 'dqc-month-col'; col.appendChild(document.createElement('b')); col.appendChild(document.createElement('i')); col.appendChild(document.createElement('span')); monthBars.appendChild(col); } } const monthPeak = Math.max(1, Math.max.apply(null, monthCounts)); for (let i = 0; i < 4; i += 1) { const col = monthBars.children[i]; col.children[0].textContent = String(monthCounts[i]); col.children[1].setAttribute('style', 'height:' + (monthCounts[i] ? 6 + Math.round(monthCounts[i] / monthPeak * 20) : 0) + 'px'); col.children[2].textContent = monthLabels[i]; col.setAttribute('title', monthLabels[i] + ': ' + monthCounts[i] + ' completed'); col.setAttribute('aria-label', monthLabels[i] + ': ' + monthCounts[i] + ' completed'); } monthBars.setAttribute('aria-label', 'Completed quests per week, oldest first: ' + monthCounts.join(', ')); } }
      const mix = chart.querySelector('[data-mix-bar]');
      if (mix) { const counts = { video: 0, game: 0, other: 0 }; state.quests.forEach((q) => { const task = taskOf(q); const key = task && task.type === 'VIDEO' ? 'video' : task && task.type === 'GAME' ? 'game' : 'other'; counts[key] += 1; }); for (const key of Object.keys(counts)) { const seg = mix.querySelector('[data-mixseg="' + key + '"]'); const label = chart.querySelector('[data-mixkey="' + key + '"]'); const pct = total ? Math.round(counts[key] / total * 100) : 0; if (seg) { seg.setAttribute('style', 'width:' + pct + '%;display:' + (counts[key] ? 'block' : 'none')); seg.setAttribute('aria-label', key + ' ' + counts[key]); } if (label) label.textContent = key[0].toUpperCase() + key.slice(1) + ' ' + counts[key]; } const mixTotal = chart.querySelector('[data-mix-total]'); if (mixTotal) mixTotal.textContent = total + ' quest' + (total === 1 ? '' : 's'); mix.setAttribute('aria-label', 'Video ' + counts.video + ', game ' + counts.game + ', other ' + counts.other + ' quests'); }
      const bar = chart.querySelector('[data-chart-bar]');
      if (bar) bar.setAttribute('aria-label', 'Claimed ' + claimed + ', ready ' + ready + ', running ' + running + ', waiting ' + waiting + ' of ' + total + ' quests');
      chart.setAttribute('aria-label', 'Quest status: ' + claimed + ' claimed, ' + ready + ' ready, ' + running + ' running, ' + waiting + ' waiting');
    }
  }
  function scheduleTick() { if (state.tick) return; const retrying = state.running && Array.from(state.retryUntil.values()).some((at) => at > Date.now()); if (coolDownLeft() > 0 || retrying) state.tick = setTimeout(() => { state.tick = null; render(); }, 1000); }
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
    tally(); scheduleTick();
  }
  // Discord seals an attribution blob per quest and echoes it back on every enroll and claim. Our old body sent `{ location: 1 }` and nothing else, which is why every enroll answered 404 on a quest the client would have accepted.
