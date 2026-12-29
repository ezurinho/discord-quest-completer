'use strict';

// Audit hardening: quest ids are escaped in every card attribute and never
// become a CSS selector, the updater never executes downloaded code, the
// video loop keeps the merged quest list, stand-in PIDs stay out of the real
// process range, the dead timer table is gone, a stalled activity beat does
// not send a terminal heartbeat, and snake_case expiry fields reach the panel.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel } = require('./panel-harness');

const root = path.join(__dirname, '..');
const lanes = fs.readFileSync(path.join(root, 'src', '45-work-lanes.js'), 'utf8');
const work = fs.readFileSync(path.join(root, 'src', '40-work.js'), 'utf8');
const panelSrc = fs.readFileSync(path.join(root, 'src', '30-panel.js'), 'utf8');
const setup = fs.readFileSync(path.join(root, 'src', '10-setup.js'), 'utf8');
const boot = fs.readFileSync(path.join(root, 'src', '50-lanes.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-quest-completer.js'), 'utf8');

// ---- quest.id cannot break out of an HTML attribute ----------------------
const evilId = 'x" onmouseover="alert(1)';
const evilQuest = {
  id: evilId,
  config: { messages: { questName: 'Evil <b>quest</b>' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } },
  userStatus: { enrolledAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 0 } } },
};
const panel = loadPanel([evilQuest]);
const { document, api } = panel;
api.state.selected.add(evilId);
api.render();
const card = document.querySelector('.dqc-card');
assert.ok(card, 'the card renders');
const pick = card.querySelector('.dqc-pick');
assert.equal(pick.getAttribute('data-id'), evilId, 'the id survives as an attribute value');
assert.equal(pick.getAttribute('onmouseover'), null, 'the checkbox cannot be injected');
assert.equal(card.querySelector('.dqc-card-pin').getAttribute('onmouseover'), null, 'the pin button cannot be injected');
assert.equal(card.querySelector('.dqc-card-hide').getAttribute('onmouseover'), null, 'the hide button cannot be injected');
assert.equal(card.querySelector('.dqc-card-detail').getAttribute('onmouseover'), null, 'the detail button cannot be injected');
assert.equal(card.querySelector('.dqc-pill').getAttribute('onmouseover'), null, 'the pill cannot be injected');
assert.equal(card.querySelector('.dqc-pill').getAttribute('data-id'), evilId, 'the pill keeps the real id');
assert.equal(card.querySelector('.dqc-name b'), null, 'the quest name cannot inject markup');
assert.ok(card.querySelector('.dqc-name').textContent.includes('<b>quest</b>'), 'the quest name stays text');
api.focusCard(evilId);
assert.equal(card.classList.contains('dqc-focus-hit'), true, 'focusCard finds a card whose id has quotes');

// ---- streamKey falls through to the guild channel ------------------------
const mods = {
  userStore: { getCurrentUser: () => ({ id: 'u1' }) },
  chanStore: { getSortedPrivateChannels: () => undefined },
  guildChanStore: { getAllGuilds: () => ({ g1: { VOCAL: [{ channel: { id: 'c1', guild_id: 'g1' } }] } }) },
};
assert.equal(api.streamKey(mods), 'guild:g1:c1:u1', 'an undefined DM list falls through to the guild voice channel');
mods.chanStore = { getSortedPrivateChannels: () => { throw new Error('no dm store'); } };
assert.equal(api.streamKey(mods), 'guild:g1:c1:u1', 'a throwing DM store falls through to the guild voice channel');
mods.chanStore = { getSortedPrivateChannels: () => [{ id: 'dm1' }] };
assert.equal(api.streamKey(mods), 'call:dm1:u1', 'a DM call key still wins when present');

// ---- snake_case expiry reaches the card, details, CSV and deadline sort ---
const snake = {
  id: 'snake',
  config: {
    messages: { quest_name: 'Snake quest' },
    expires_at: new Date(Date.now() + 2 * 3600000).toISOString(),
    task_config_v2: { tasks: { WATCH_VIDEO: { target: 60 } } },
    rewards_config: { rewards: [{ orb_quantity: 25 }] },
  },
  user_status: { enrolled_at: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 0 } } },
};
const snakePanel = loadPanel([snake]);
const snakeCard = snakePanel.document.querySelector('.dqc-card');
assert.match(snakeCard.querySelector('.dqc-meta').textContent, /· ends in 2h$/, 'a snake_case expiry shows on the card');
assert.match(snakePanel.api.questDetails(snake), /ends /, 'the details row reads snake_case expires_at');
assert.ok(snakePanel.api.csvText().includes(snake.config.expires_at), 'the CSV carries snake_case expires_at');

const sortPanel = loadPanel([]);
sortPanel.context.localStorage.setItem('dqc-sort', 'deadline');
const soonSnake = { id: 'soon', config: { expires_at: new Date(Date.now() + 2 * 3600000).toISOString(), taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } }, userStatus: {} };
const laterCamel = { id: 'later', config: { expiresAt: new Date(Date.now() + 10 * 3600000).toISOString(), taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } }, userStatus: {} };
sortPanel.api.setQuests([laterCamel, soonSnake]);
assert.deepEqual([...sortPanel.document.querySelectorAll('.dqc-card')].map((node) => node.dataset.quest), ['soon', 'later'], 'deadline sort reads snake_case expires_at');

// ---- source contract for the audit fixes --------------------------------
assert.ok(!built.includes('new Function'), 'the shipped script never executes downloaded code');
assert.ok(!lanes.includes('stopVideo') && !setup.includes('timers:') && !boot.includes('state.timers'), 'the dead per-quest timer table is gone');
assert.match(lanes, /let nextPid = 2000000000;/, 'stand-in PIDs start outside the real process range');
assert.match(lanes, /pid: nextPid\+\+,/, 'each stand-in gets a unique PID');
assert.match(lanes, /if \(state\.running && !stalled\) await enqueue/, 'a stalled activity beat sends no terminal heartbeat');
assert.match(lanes, /stalled = true; break;/, 'the stall path marks the beat stalled');
assert.match(lanes, /const fresh = refreshQuests\(state\.mods\); if \(fresh\.length\) state\.quests = mergeRefresh\(state\.quests, fresh\);/, 'the video loop merges instead of overwriting the quest list');
assert.ok(!lanes.includes('state.quests = allQuests('), 'the lanes no longer drop the merged list');
assert.ok(!work.includes('data-id="\' + quest.id'), 'card attributes escape quest.id');
assert.match(work, /esc\(quest\.id\)/, 'card attributes use the escaper');
assert.ok(!work.includes('querySelector(\'.dqc-card[data-quest="\' + id'), 'focusCard does not build a selector from the id');
assert.match(panelSrc, /if \(!moved\) return;/, 'a header click does not move the panel');

(async () => {
  const beatPanel = loadPanel([]);
  const realTimeout = beatPanel.context.setTimeout;
  beatPanel.context.setTimeout = (fn, ms, ...args) => (ms >= 15000 ? realTimeout(fn, 0, ...args) : realTimeout(fn, ms, ...args));
  const calls = [];
  beatPanel.api.setPost(async (opts) => { calls.push(opts); return { body: { progress: { PLAY_ACTIVITY: { value: 0 } } } }; });
  beatPanel.api.state.mods = {
    userStore: { getCurrentUser: () => ({ id: 'u1' }) },
    chanStore: { getSortedPrivateChannels: () => [{ id: 'dm1' }] },
  };
  const quest = { id: 'q-act', config: { taskConfigV2: { tasks: { PLAY_ACTIVITY: { target: 100, applications: [{ id: '777' }] } } } }, userStatus: { enrolledAt: new Date().toISOString(), progress: {} } };
  beatPanel.api.state.selected.add(quest.id);
  await beatPanel.api.beat(quest);
  assert.equal(calls.length, 4, 'four stalled beats are sent');
  assert.ok(calls.every((call) => call.body && call.body.terminal === false), 'a stalled beat sends no terminal heartbeat');
  assert.ok(beatPanel.api.state.lines.some((line) => line.text.includes('not accepting activity beats')), 'the stall is logged');
  console.log('hardening: id escaping, focusCard, streamKey, snake_case expiry, updater and lane contracts pass');
})().catch((err) => { console.error(err); process.exit(1); });
