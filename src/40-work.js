  // ---- work: 5 s of video per 900 ms: the only honest ETA is that ratio, not a guess.
  const SPEED = 1;
  const SORT_KEY = 'dqc-sort', SORT_MODES = ['progress', 'value', 'deadline'], LANE_RANK = { ready: 3, running: 2, waiting: 1, done: 0 }; function sortMode() { try { const saved = localStorage.getItem(SORT_KEY); return SORT_MODES.indexOf(saved) >= 0 ? saved : 'progress'; } catch (err) { return 'progress'; } } function sortNext(mode) { return SORT_MODES[(SORT_MODES.indexOf(mode) + 1) % SORT_MODES.length]; } function sortLabel(mode) { return mode === 'value' ? 'Orbs per minute' : mode === 'deadline' ? 'deadline' : 'progress'; } function setSort() { try { localStorage.setItem(SORT_KEY, sortNext(sortMode())); } catch (err) { /* private mode */ } state.sig = ''; render(); } function deadlineKey(quest) { const raw = (quest && quest.config && (quest.config.expiresAt || quest.config.expires_at)) || (quest && quest.expiresAt) || null; const at = raw ? new Date(raw).getTime() : 0; return Number.isFinite(at) && at > Date.now() ? at : Infinity; } function compareQuests(a, b) { const mode = sortMode(); if (mode === 'value') return (LANE_RANK[laneOf(b)] - LANE_RANK[laneOf(a)]) || (valueRate(b) - valueRate(a)) || (pctOf(b) - pctOf(a)); if (mode === 'deadline') { const ea = deadlineKey(a), eb = deadlineKey(b); return (LANE_RANK[laneOf(b)] - LANE_RANK[laneOf(a)]) || (ea === eb ? 0 : ea < eb ? -1 : 1) || (orderKey(a) - orderKey(b)) || (pctOf(b) - pctOf(a)); } return (orderKey(a) - orderKey(b)) || (pctOf(b) - pctOf(a)); } function valueRate(quest) { const task = taskOf(quest), target = Number(task && task.target); if (!task || task.type === 'ACTIVITY' || task.type === 'ACHIEVEMENT' || !Number.isFinite(target) || !isSupported(task, quest) || (quest.userStatus && (quest.userStatus.completedAt || quest.userStatus.claimedAt))) return 0; const left = Math.max(0, target - questValue(quest, task.key)); return left ? orbsOf(quest) / (left / 60) : 0; } function rateText(rate) { return (rate >= 10 ? String(Math.round(rate)) : rate.toFixed(1)) + ' Orbs/min'; }
  function videoLaneSize() { return state.quests.filter((q) => { const t = taskOf(q); return t && t.type === 'VIDEO' && isSupported(t, q) && state.selected.has(q.id) && !paused.has(q.id) && !blocked.has(q.id) && !(q.userStatus && q.userStatus.completedAt) && questValue(q, t.key) < t.target; }).length; }
  function expiresIn(quest) { const config = (quest && quest.config) || {}; const raw = config.expiresAt || config.expires_at || (quest && quest.expiresAt) || null; const at = raw ? new Date(raw).getTime() : 0; return Number.isFinite(at) && at > Date.now() ? at - Date.now() : 0; }
  function endsIn(quest) { const left = expiresIn(quest); return left ? ' · ends in ' + (left >= 1728e5 ? Math.round(left / 864e5) + 'd' : left >= 36e5 ? Math.round(left / 36e5) + 'h' : Math.max(1, Math.round(left / 6e4)) + 'm') : ''; }
  function etaText(value, target, lanes = 1) { const left = Math.max(0, target - value) * lanes; if (!left) return ''; const seconds = Math.ceil(left / SPEED); if (seconds < 60) return '· ~' + seconds + 's left'; return '· ~' + Math.ceil(seconds / 60) + ' min left'; }
  function totalLeftSeconds() { return state.quests.reduce((sum, quest) => { const task = taskOf(quest), target = Number(task && task.target); return sum + (task && task.type !== 'ACTIVITY' && task.type !== 'ACHIEVEMENT' && Number.isFinite(target) && state.selected.has(quest.id) && !(quest.userStatus && quest.userStatus.completedAt) && !paused.has(quest.id) && !blocked.has(quest.id) && isSupported(task, quest) ? Math.max(0, target - questValue(quest, task.key)) : 0); }, 0); }
  function totalEtaText() { const left = totalLeftSeconds(); return left ? etaText(0, left).replace(' left', ' total') : ''; } function finishClockText(now = Date.now()) { const left = totalLeftSeconds(); if (!left) return ''; return ' · done by ' + coolDownClock(now + Math.ceil(left / SPEED) * 1000, now); }
  function dailyDoneTimes(quests, journal = []) { const done = new Map(); for (const quest of quests || []) { const at = Date.parse(quest && quest.userStatus && quest.userStatus.completedAt); if (quest && quest.id && Number.isFinite(at) && !done.has(quest.id)) done.set(quest.id, at); } for (const row of journal || []) { const at = Number(row && row.at); if (row && row.id && Number.isFinite(at) && !done.has(row.id)) done.set(row.id, at); } return done; }
  function dailyQuestCount(quests, now = Date.now(), journal = []) { const start = new Date(now); start.setHours(0, 0, 0, 0); const end = new Date(start); end.setDate(end.getDate() + 1); let count = 0; for (const at of dailyDoneTimes(quests, journal).values()) if (at >= start.getTime() && at < end.getTime()) count += 1; return count; }
  function dailyCapWindow(quests, now = Date.now(), journal = []) { const times = [...dailyDoneTimes(quests, journal).values()].filter((at) => at <= now).sort((a, b) => a - b); let three = 0, until = 0, first = 0; for (const at of times) { if (at < until) continue; if (!three) first = at; three += 1; if (three === 3) { three = 0; until = at + 864e5; } } return until > now ? { until, first } : null; }
  function dailyCapResetAt(quests, now = Date.now(), journal = []) { const window = dailyCapWindow(quests, now, journal); return window ? window.until : 0; }
  function dailyCapText(quests, now = Date.now(), journal = []) { const window = dailyCapWindow(quests, now, journal); const done = window ? [...dailyDoneTimes(quests, journal).values()].filter((at) => at >= window.first && at <= now).length : dailyQuestCount(quests, now, journal); let text = 'Daily ' + done + ' completed · teen cap 3'; if (window) { const left = window.until - now; const total = Math.max(1, Math.ceil(left / 6e4)); const at = new Date(window.until); const hh = String(at.getHours()).padStart(2, '0') + ':' + String(at.getMinutes()).padStart(2, '0'); const tomorrow = new Date(now).toDateString() !== at.toDateString(); text += ' · cap reached · resets in ' + Math.floor(total / 60) + 'h ' + (total % 60) + 'm · at ' + hh + (tomorrow ? ' tomorrow' : ''); } else if (done < 3) text += ' · ' + (3 - done) + ' left'; return text; } function weeklyQuestCounts(quests, now = Date.now(), journal = []) { const today = new Date(now); today.setHours(0, 0, 0, 0); const counts = [0, 0, 0, 0, 0, 0, 0]; const ids = new Set(); const add = (id, at) => { if (!Number.isFinite(at) || at >= today.getTime() + 864e5) return; const day = new Date(at); day.setHours(0, 0, 0, 0); const back = Math.round((today.getTime() - day.getTime()) / 864e5); if (back < 0 || back > 6) return; const key = String(id || '') + ':' + back; if (ids.has(key)) return; ids.add(key); counts[6 - back] += 1; }; for (const quest of quests || []) add(quest.id, Date.parse(quest && quest.userStatus && quest.userStatus.completedAt)); for (const row of journal || []) add(row.id, row.at); return counts; }   function weeklyStreak(counts) { let index = 6; if (!counts[index]) index -= 1; let streak = 0; while (index >= 0 && counts[index] > 0) { streak += 1; index -= 1; } return streak; }   function weeklyQuestText(quests, now = Date.now(), journal = []) { const counts = weeklyQuestCounts(quests, now, journal); const total = counts.reduce((sum, value) => sum + value, 0); const best = Math.max.apply(null, counts); const streak = weeklyStreak(counts); const active = counts.filter((value) => value > 0).length; const average = active ? Math.round(total / active) : 0; const day = total ? ' · top ' + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(new Date(now).setHours(0, 0, 0, 0) - (6 - counts.indexOf(best)) * 864e5).getDay()] : ''; return 'Last 7 days: ' + total + ' completed · best ' + best + ' in a day · streak ' + streak + (streak === 1 ? ' day' : ' days') + ' · avg ' + average + '/day' + day; }
  function journalDoneRows() { const rows = []; state.journal.forEach((entry, id) => { if (entry.state === 'done') rows.push({ id, at: entry.at }); }); return rows; }
  function monthlyQuestCounts(quests, journal, now = Date.now()) { const today = new Date(now); today.setHours(0, 0, 0, 0); const first = today.getTime() - 27 * 864e5; const counts = [0, 0, 0, 0]; const seen = new Set(); const add = (id, at) => { if (!Number.isFinite(at) || at < first || at >= today.getTime() + 864e5) return; const day = new Date(at); day.setHours(0, 0, 0, 0); const back = Math.round((today.getTime() - day.getTime()) / 864e5); if (back < 0 || back > 27) return; const key = String(id || '') + ':' + back; if (seen.has(key)) return; seen.add(key); counts[3 - Math.floor(back / 7)] += 1; }; for (const quest of quests || []) add(quest.id, Date.parse(quest && quest.userStatus && quest.userStatus.completedAt)); for (const row of journal || []) add(row.id, row.at); return counts; }
  function orbBuckets(rows) { const out = { claimed: 0, ready: 0, running: 0, waiting: 0 }; for (const row of rows || []) { const orbs = Math.max(0, Math.round(Number(row && row.orbs) || 0)); const key = row && row.state; if (Object.prototype.hasOwnProperty.call(out, key)) out[key] += orbs; } return out; }
  const ORB_GOALS = [0, 500, 1000, 2000, 5000, 10000], ORB_GOAL_KEY = 'dqc-orb-goal';
  function orbGoal() { try { const raw = localStorage.getItem(ORB_GOAL_KEY); if (raw === null) return 1000; const n = Number(raw); return ORB_GOALS.indexOf(n) >= 0 ? n : 1000; } catch (err) { return 1000; } }
  function setOrbGoal() { const at = ORB_GOALS.indexOf(orbGoal()); try { localStorage.setItem(ORB_GOAL_KEY, String(ORB_GOALS[(at + 1) % ORB_GOALS.length])); } catch (err) { /* private mode */ } render(); }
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
    const showEta = pill.showEta, lanes = task && task.type === 'VIDEO' ? Math.max(1, videoLaneSize()) : 1;
    const icon = task && task.type === 'VIDEO' ? ICON.video : task && (task.type === 'GAME' || task.type === 'ACTIVITY') ? ICON.game : ICON.clock;
    const orbs = orbsOf(quest);
    const card = document.createElement('div');
    card.className = 'dqc-card' + (pill.done ? ' done' : pill.label === 'RUNNING' ? ' live' : ''); card.setAttribute('data-quest', quest.id); card.setAttribute('tabindex', '-1');
    const questName = task ? task.name : quest.id;
    const pillAction = pill.usable ? ' data-id="' + quest.id + '" role="button" tabindex="0" aria-label="' + esc(pill.title + ': ' + questName) + '"' : '';
    const pillHtml = '<span class="dqc-pill' + pill.kind + '"' + pillAction + ' title="' + pill.title + '">' + pill.label + '</span>';
    card.innerHTML = '<input type="checkbox" class="dqc-pick" data-id="' + quest.id + '" aria-label="' + esc('Select ' + questName) + '"' +
      (pill.supported ? '' : ' disabled') + (state.selected.has(quest.id) ? ' checked' : '') + '>' +
      '<div class="dqc-icon">' + icon + '</div>' +
      '<div class="dqc-main"><div class="dqc-name">' + pillHtml +
      esc(task ? task.name : quest.id) + '</div>' +
      '<div class="dqc-track"><div class="dqc-fill" style="width:' + pct + '%"></div></div>' +
      '<div class="dqc-meta">' + (target ? Math.round(value) + ' / ' + Math.round(target) + (task && task.type !== 'ACTIVITY' && task.type !== 'ACHIEVEMENT' ? ' s' : '') + (pct ? ' · ' + pct + '%' : '') + (showEta && task && task.type !== 'ACTIVITY' && task.type !== 'ACHIEVEMENT' ? ' ' + etaText(value, target, lanes) : '') : 'waiting for a task config') + (orbs ? ' · ' + orbs + ' Orbs' : '') + (sortMode() === 'value' && valueRate(quest) ? ' · ' + rateText(valueRate(quest)) : '') + endsIn(quest) + '</div></div>';
    return card;
  }
  // A signature of what is already on screen decides whether to touch the list.
  function signature() {
    return (state.loadError ? 'error|' : '') + state.quests.map((quest) => {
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
      + (journalNote() ? ' · ' + journalNote() : '');
    const laneBox = state.ui.querySelector('[data-lanes]');
    if (laneBox) {
      laneBox.textContent = 'Video ' + (state.video ? 1 : 0) + '/1 · Game ' + activeGames.size + '/' + gameLimit() + (paused.size ? ' · ' + paused.size + ' paused' : '');
      laneBox.setAttribute('aria-label', 'Video ' + (state.video ? 1 : 0) + ' of 1, game lane limit ' + activeGames.size + ' of ' + gameLimit() + (paused.size ? ', ' + paused.size + ' paused' : '') + '. Activate to change the game lane limit.');
    }
    const queue = state.ui.querySelector('[data-queue]');
    if (queue) {
      const all = state.quests.filter((quest) => !(quest.userStatus && quest.userStatus.claimedAt) && (state.selected.has(quest.id) || Boolean(quest.userStatus && quest.userStatus.completedAt))), rows = all.slice(0, 3);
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
      const active = questFilter(), activeCount = active === 'all' ? total : counts[active], query = nameQuery(), filterBox = chart.querySelector('[data-filter-state]'); if (filterBox) filterBox.textContent = 'Showing ' + FILTER_LABELS[active] + ' · ' + (query ? visibleQuests().length + ' of ' + activeCount : activeCount); for (const button of chart.querySelectorAll('[data-filter]')) button.setAttribute('aria-pressed', button.dataset.filter === active ? 'true' : 'false'); const sortBox = chart.querySelector('[data-sort]'); if (sortBox) { const mode = sortMode(); sortBox.textContent = 'By ' + mode; sortBox.setAttribute('aria-pressed', mode === 'progress' ? 'false' : 'true'); sortBox.setAttribute('aria-label', 'Ordered by ' + sortLabel(mode) + '. Activate to order by ' + sortLabel(sortNext(mode)) + '.'); }
      const totalBox = chart.querySelector('[data-chart-total]');
      if (totalBox) totalBox.textContent = claimed + ' / ' + total + ' claimed'; const dailyBox = chart.querySelector('[data-daily]'), doneRows = journalDoneRows(); if (dailyBox) { const daily = dailyQuestCount(state.quests, Date.now(), doneRows); dailyBox.textContent = dailyCapText(state.quests, Date.now(), doneRows); dailyBox.setAttribute('aria-label', daily + ' quest' + (daily === 1 ? '' : 's') + ' completed today. Discord limits accounts aged 13 to 17 to three quests per day.'); } const weekBox = chart.querySelector('[data-week]'); const weekBars = chart.querySelector('[data-week-bars]'); if (weekBox) { const counts = weeklyQuestCounts(state.quests, Date.now(), doneRows); const label = weeklyQuestText(state.quests, Date.now(), doneRows); weekBox.textContent = label;         weekBox.setAttribute('aria-label', label + '. A streak counts consecutive days with at least one completed quest. The seven bars are the last seven local days, oldest first.'); if (weekBars) { if (weekBars.children.length !== 7) { weekBars.textContent = ''; for (let i = 0; i < 7; i += 1) weekBars.appendChild(document.createElement('i')); } const peak = Math.max(1, Math.max.apply(null, counts)); for (let i = 0; i < 7; i += 1) { const bar = weekBars.children[i]; bar.setAttribute('style', 'height:' + (4 + Math.round(counts[i] / peak * 12)) + 'px'); bar.setAttribute('title', (i === 6 ? 'Today' : (6 - i) + ' days ago') + ': ' + counts[i] + ' completed'); bar.setAttribute('aria-label', (i === 6 ? 'Today' : (6 - i) + ' days ago') + ': ' + counts[i] + ' completed'); } } }
      const monthBox = chart.querySelector('[data-month-total]'), monthBars = chart.querySelector('[data-month-bars]'); if (monthBox) { const monthCounts = monthlyQuestCounts(state.quests, doneRows); const monthTotal = monthCounts.reduce((sum, value) => sum + value, 0); const monthLabels = ['4w', '3w', '2w', '7d']; monthBox.textContent = monthTotal + ' in 4 weeks'; if (monthBars) { if (monthBars.children.length !== 4) { monthBars.textContent = ''; for (let i = 0; i < 4; i += 1) { const col = document.createElement('div'); col.className = 'dqc-month-col'; col.appendChild(document.createElement('b')); col.appendChild(document.createElement('i')); col.appendChild(document.createElement('span')); monthBars.appendChild(col); } } const monthPeak = Math.max(1, Math.max.apply(null, monthCounts)); for (let i = 0; i < 4; i += 1) { const col = monthBars.children[i]; col.children[0].textContent = String(monthCounts[i]); col.children[1].setAttribute('style', 'height:' + (monthCounts[i] ? 6 + Math.round(monthCounts[i] / monthPeak * 20) : 0) + 'px'); col.children[2].textContent = monthLabels[i]; col.setAttribute('title', monthLabels[i] + ': ' + monthCounts[i] + ' completed'); col.setAttribute('aria-label', monthLabels[i] + ': ' + monthCounts[i] + ' completed'); } monthBars.setAttribute('aria-label', 'Completed quests per week, oldest first: ' + monthCounts.join(', ')); } }
      const mix = chart.querySelector('[data-mix-bar]');
      if (mix) { const counts = { video: [0, 0], game: [0, 0], other: [0, 0] }; state.quests.forEach((q) => { const task = taskOf(q); const key = task && task.type === 'VIDEO' ? 'video' : task && task.type === 'GAME' ? 'game' : 'other'; counts[key][1] += 1; if (q.userStatus && q.userStatus.claimedAt) counts[key][0] += 1; }); for (const key of Object.keys(counts)) { const seg = mix.querySelector('[data-mixseg="' + key + '"]'); const label = chart.querySelector('[data-mixkey="' + key + '"]'); const pct = total ? Math.round(counts[key][1] / total * 100) : 0; if (seg) { seg.setAttribute('style', 'width:' + pct + '%;display:' + (counts[key][1] ? 'block' : 'none')); seg.setAttribute('aria-label', key + ' ' + counts[key][0] + ' of ' + counts[key][1]); } if (label) label.textContent = key[0].toUpperCase() + key.slice(1) + ' ' + counts[key][0] + '/' + counts[key][1]; } const mixTotal = chart.querySelector('[data-mix-total]'); if (mixTotal) mixTotal.textContent = total + ' quest' + (total === 1 ? '' : 's'); mix.setAttribute('aria-label', 'Video ' + counts.video[0] + ' of ' + counts.video[1] + ', game ' + counts.game[0] + ' of ' + counts.game[1] + ', other ' + counts.other[0] + ' of ' + counts.other[1] + ' quests'); }
      const due = chart.querySelector('[data-expiry]'); if (due) { const rows = planRows(state.quests); const label = (row) => row.task ? row.task.name : row.quest.id; const work = (row) => row.state === 'manual' ? 'manual' : !row.effort ? 'ready' : row.effort < 60 ? Math.ceil(row.effort) + 's' : row.effort < 3600 ? Math.ceil(row.effort / 60) + 'm' : Math.round(row.effort / 360) / 10 + 'h'; const count = (name) => rows.filter((row) => row.state === name).length; const parts = [count('fits') + ' fit', count('late') + ' late', count('manual') + ' manual'].filter((text) => text[0] !== '0'); const rtf = new Intl.RelativeTimeFormat(undefined, { style: 'long' }); due.querySelector('[data-expiry-count]').textContent = rows.length ? parts.join(' · ') : 'none'; due.querySelector('[data-expiry-rows]').innerHTML = rows.length ? rows.map((row) => '<div class="dqc-due-row" data-plan="' + row.state + '" title="' + esc(label(row) + ': ' + work(row) + ' work, ' + (row.hours < 24 ? Math.ceil(row.hours) + 'h' : Math.ceil(row.hours / 24) + 'd') + ' left') + '"><span>' + esc(label(row)) + '</span><span class="dqc-due-track" aria-hidden="true"><span class="dqc-due-work" style="width:' + Math.min(100, Math.round(row.effort / (row.hours * 3600) * 100)) + '%"></span></span><span class="dqc-due-num"><b>' + (row.hours < 24 ? Math.ceil(row.hours) + 'h' : Math.ceil(row.hours / 24) + 'd') + '</b><em>' + esc(work(row)) + '</em></span></div>').join('') : '<div class="dqc-meta">No dated quest.</div>'; due.setAttribute('aria-label', 'Deadline runway. ' + (rows.length ? rows.map((row) => label(row) + ': ' + work(row) + ' work, ' + (row.hours < 24 ? rtf.format(Math.ceil(row.hours), 'hour') : rtf.format(Math.ceil(row.hours / 24), 'day')) + ', ' + row.state).join('; ') : 'No quest has a deadline.') + '.'); }
      const dl = state.ui && state.ui.querySelector('[data-deadline]'); if (dl) { const rows = expiryRows(state.quests), next = deadlineText(rows); if (next) { const many = next.due > 1 ? ' · ' + next.due + ' due' : ''; const endsAt = new Date(rows[0].at).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' }); dl.textContent = 'next deadline ' + next.text + many; dl.setAttribute('data-soon', next.soon ? '1' : '0'); dl.hidden = false; dl.setAttribute('title', 'ends ' + endsAt); dl.setAttribute('aria-label', 'Next deadline in ' + next.text + (next.due > 1 ? ', ' + next.due + ' quests due' : '') + ', ends ' + endsAt); } else { dl.hidden = true; dl.setAttribute('data-soon', '0'); dl.textContent = ''; dl.setAttribute('title', ''); } }
      const orbBox = chart.querySelector('[data-orb-bar]'); if (orbBox) { const orbCounts = orbBuckets(state.quests.map((q) => { const claimed = Boolean(q.userStatus && q.userStatus.claimedAt), ready = !claimed && Boolean((q.userStatus && q.userStatus.completedAt) || journalState(q.id) === 'failed'); return { orbs: orbsOf(q), state: claimed ? 'claimed' : ready ? 'ready' : pillState(q).label === 'RUNNING' ? 'running' : 'waiting' }; })); const orbSum = orbCounts.claimed + orbCounts.ready + orbCounts.running + orbCounts.waiting; for (const key of Object.keys(orbCounts)) { const seg = orbBox.querySelector('[data-orbseg="' + key + '"]'); if (seg) { seg.setAttribute('style', 'width:' + (orbSum ? Math.round(orbCounts[key] / orbSum * 100) : 0) + '%;display:' + (orbCounts[key] ? 'block' : 'none')); seg.setAttribute('aria-label', key + ' ' + orbCounts[key] + ' Orbs'); } } const topQuest = state.quests.reduce((best, q) => orbsOf(q) > (best ? orbsOf(best) : 0) ? q : best, null), topOrbs = topQuest ? orbsOf(topQuest) : 0; const orbText = 'Orbs ' + orbSum + ' · ' + orbCounts.claimed + ' claimed · ' + orbCounts.ready + ' ready · ' + orbCounts.running + ' running · ' + orbCounts.waiting + ' waiting' + (topOrbs ? ' · top ' + topOrbs + ' Orbs' : ''); const orbKey = chart.querySelector('[data-orb-keyline]'); if (orbKey) orbKey.textContent = orbText; orbBox.setAttribute('aria-label', orbText.replace(' · ', ': ')); if (topOrbs && orbKey) orbKey.setAttribute('title', 'Top reward: ' + taskOf(topQuest).name + ' · ' + topOrbs + ' Orbs'); const readyBox = chart.querySelector('[data-ready-orbs]'); if (readyBox) { const readyOrbs = orbCounts.ready; readyBox.textContent = readyOrbs + ' Orb' + (readyOrbs === 1 ? '' : 's') + ' ready'; readyBox.setAttribute('data-state', readyOrbs ? 'ready' : 'none'); readyBox.setAttribute('aria-label', readyOrbs ? readyOrbs + ' Orbs ready to claim. Activate to show the ready quests.' : 'No Orbs ready to claim.'); } const goal = orbGoal(), goalBox = chart.querySelector('[data-orb-goal]'); if (goalBox) { const goalPct = goal ? Math.min(100, Math.round(orbCounts.claimed / goal * 100)) : 0; goalBox.textContent = goal ? 'Orb goal ' + goal + ' · ' + orbCounts.claimed + ' / ' + goal + ' · ' + goalPct + '%' : 'Orb goal off · ' + orbCounts.claimed + ' claimed · click to set'; goalBox.setAttribute('aria-label', goal ? 'Orb goal ' + goal + '. ' + orbCounts.claimed + ' Orbs claimed, ' + goalPct + ' percent. Activate to change the goal.' : 'No Orb goal. ' + orbCounts.claimed + ' Orbs claimed. Activate to set a goal.'); } }
const bar = chart.querySelector('[data-chart-bar]');
      if (bar) bar.setAttribute('aria-label', 'Claimed ' + claimed + ', ready ' + ready + ', running ' + running + ', waiting ' + waiting + ' of ' + total + ' quests');
      chart.setAttribute('aria-label', 'Quest status: ' + claimed + ' claimed, ' + ready + ' ready, ' + running + ' running, ' + waiting + ' waiting');
    }
  }
  function focusQuest() { const rows = state.quests.filter((quest) => { const task = taskOf(quest), pill = task ? pillState(quest, task) : null; return pill && pill.supported && !pill.done && !blocked.has(quest.id) && !paused.has(quest.id) && state.selected.has(quest.id); }); if (!rows.length) return null; const order = new Map(planRows(rows).map((row, at) => [row.quest.id, at])); return rows.sort((a, b) => ((order.get(a.id) ?? 99) - (order.get(b.id) ?? 99)) || (pctOf(b) - pctOf(a)))[0]; }
  function scheduleTick() { if (state.tick) return; const retrying = state.running && Array.from(state.retryUntil.values()).some((at) => at > Date.now()); if (coolDownLeft() > 0 || retrying || state.waitingNext) state.tick = setTimeout(() => { state.tick = null; render(); }, 1000); else if (expiryRows(state.quests).some((row) => row.at - Date.now() < 36e5)) state.tick = setTimeout(() => { state.tick = null; render(); }, 30000); }
  function renderFocus() { const box = state.ui && state.ui.querySelector('[data-focus]'); if (!box) return; const quest = focusQuest(), task = quest && taskOf(quest), value = task ? questValue(quest, task.key) : 0, target = task ? Number(task.target) || 0 : 0, sig = quest ? quest.id + '|' + value + '|' + target + '|' + orbsOf(quest) + '|' + state.running : 'clear'; if (sig === state.focusSig) return; state.focusSig = sig; const name = box.querySelector('[data-focus-name]'), meta = box.querySelector('[data-focus-meta]'), go = box.querySelector('[data-focus-go]'), text = task ? (target ? Math.round(value) + ' / ' + Math.round(target) + ' s · ' + Math.round(pctOf(quest)) + '%' : 'Waiting for a task config') + (target > value ? ' · ' + etaText(value, target).replace('· ', '') : '') + (orbsOf(quest) ? ' · ' + orbsOf(quest) + ' Orbs' : '') : (state.quests.length ? 'No selected quest needs work.' : 'No quests loaded. Open the Quests page once.'); box.setAttribute('data-state', quest ? 'ready' : 'clear'); name.textContent = quest ? task.name : 'All clear'; meta.textContent = text; go.hidden = !quest; if (quest) { go.setAttribute('data-quest', quest.id); go.textContent = pillState(quest, task).label === 'RUNNING' ? 'Show' : 'Focus'; go.setAttribute('aria-label', (go.textContent === 'Show' ? 'Show ' : 'Focus ') + task.name + ' in the quest list'); } box.setAttribute('aria-label', quest ? 'Next up: ' + task.name + '. ' + text : 'Next up. ' + text); }
  function focusCard(id) { const panel = state.ui, list = panel && panel.querySelector('#dqc-body'); let card = panel && panel.querySelector('.dqc-card[data-quest="' + id + '"]'); if (!card && questFilter() !== 'all') { try { localStorage.setItem('dqc-filter', 'all'); } catch (err) { /* private mode */ } state.sig = ''; render(); card = panel.querySelector('.dqc-card[data-quest="' + id + '"]'); } if (!card) return; card.classList.add('dqc-focus-hit'); if (card.focus) card.focus({ preventScroll: true }); if (list && card.offsetTop) list.scrollTop = Math.max(0, card.offsetTop - list.offsetTop - 6); if (state.focusTimer) clearTimeout(state.focusTimer); state.focusTimer = setTimeout(() => card.classList.remove('dqc-focus-hit'), 1600); }
  function render() {
    const list = state.ui && state.ui.querySelector('[data-list]');
    if (!list) return;
    state.quests = state.quests.slice().sort(compareQuests);
    const sig = signature();
    if (sig !== state.sig) {
      state.sig = sig;
              const keep = list.scrollTop || 0, visible = visibleQuests();
        list.textContent = '';
        if (!state.quests.length) {
          const empty = document.createElement('div');
          empty.className = 'dqc-empty';
          empty.innerHTML = state.loadError ? '<b>Could not read quests</b><span>Press Info for the client report.</span>' : '<b>No quests yet</b><span>Open the Quests page once, then press Info.</span>';
          list.appendChild(empty);
        } else if (!visible.length) { const empty = document.createElement('div'); empty.className = 'dqc-empty'; if (nameQuery()) { empty.innerHTML = '<b>No ' + (questFilter() === 'all' ? 'quests' : FILTER_LABELS[questFilter()] + ' quests') + ' match</b><span>Nothing matches "' + esc(state.nameFilter.trim()) + '".</span><button type="button" class="dqc-filter-reset" data-empty-clear>Clear filter</button>'; empty.querySelector('[data-empty-clear]').addEventListener('click', () => setNameFilter('')); } else { empty.innerHTML = '<b>No ' + FILTER_LABELS[questFilter()] + ' quests</b><span>Choose All to see every quest.</span><button type="button" class="dqc-filter-reset" data-empty-all>Show all</button>'; empty.querySelector('[data-empty-all]').addEventListener('click', () => setQuestFilter('all')); } list.appendChild(empty); } else {
          for (const quest of visible) list.appendChild(cardFor(quest));
        }
      list.scrollTop = keep;
    }
    tally(); scheduleTick(); renderFocus();
  }
  const FILTER_LABELS = { all: 'all', done: 'claimed', ready: 'ready', running: 'running', waiting: 'waiting' }, FILTER_KEY = 'dqc-filter'; function questFilter() { try { const value = localStorage.getItem(FILTER_KEY); return Object.prototype.hasOwnProperty.call(FILTER_LABELS, value) ? value : 'all'; } catch (err) { return 'all'; } } function laneOf(quest) { if (quest.userStatus && quest.userStatus.claimedAt) return 'done'; if ((quest.userStatus && quest.userStatus.completedAt) || journalState(quest.id) === 'failed') return 'ready'; return pillState(quest).label === 'RUNNING' ? 'running' : 'waiting'; } function setQuestFilter(next) { if (!Object.prototype.hasOwnProperty.call(FILTER_LABELS, next)) return; try { localStorage.setItem(FILTER_KEY, next); } catch (err) { /* private mode */ } state.sig = ''; render(); } function nameQuery() { return String(state.nameFilter || '').trim().toLowerCase(); } function questNameOf(quest) { const task = taskOf(quest); return String((task && task.name) || quest.id || ''); } function visibleQuests() { const active = questFilter(), query = nameQuery(); return state.quests.filter((quest) => (active === 'all' || laneOf(quest) === active) && (!query || questNameOf(quest).toLowerCase().includes(query))); } function setNameFilter(value) { state.nameFilter = String(value || ''); const input = state.ui && state.ui.querySelector('[data-name-filter]'); if (input && input.value !== state.nameFilter) input.value = state.nameFilter; state.sig = ''; render(); }
  // Discord seals an attribution blob per quest and echoes it back on every enroll and claim. Our old body sent `{ location: 1 }` and nothing else, which is why every enroll answered 404 on a quest the client would have accepted.
