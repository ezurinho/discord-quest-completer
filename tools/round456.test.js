'use strict';

// 4.56.0: a live enrolment block stops new joins and counts the quests that
// wait, a lifted block joins them, a join that gives up keeps its seen mark
// until the card is ticked again, a refresh keeps the old config and
// progress, a shared game stand-in is announced again for the new quest, an
// activity beat repaints its card, a manual claim asks for Start first, and
// game data with no exe is retried after five minutes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel } = require('./panel-harness');
const { version } = require('../package.json');
const BUDGET = require('./budget');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (check, ms = 4000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (check()) return true;
    await sleep(25);
  }
  return check();
};

function videoQuest(id, extra = {}) {
  return {
    id,
    config: {
      messages: { questName: 'Watch ' + id },
      rewards: [{ orbQuantity: 10 }],
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 600 } } },
    },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: { WATCH_VIDEO: { value: 0 } } },
    ...extra,
  };
}

function gameQuest(id, appId, appName, extra = {}) {
  return {
    id,
    config: {
      messages: { questName: 'Play ' + appName },
      rewards: [{ orbQuantity: 30 }],
      application: { id: appId, name: appName },
      taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 1800, applications: [{ id: appId }] } } },
    },
    userStatus: { enrolledAt: new Date(Date.now() - 60000).toISOString(), progress: {} },
    ...extra,
  };
}

function activityQuest(id, extra = {}) {
  return {
    id,
    config: { messages: { questName: 'Join voice ' + id }, taskConfigV2: { tasks: { PLAY_ACTIVITY: { target: 100, applications: [{ id: '777' }] } } } },
    userStatus: { enrolledAt: new Date().toISOString(), progress: { PLAY_ACTIVITY: { value: 0 } } },
    ...extra,
  };
}

function fakeVoiceMods() {
  return {
    userStore: { getCurrentUser: () => ({ id: 'u1' }) },
    selectedChanStore: { getVoiceChannelId: () => 'vc1' },
    chanStore: { getChannel: () => ({ guild_id: 'g1' }) },
    guildChanStore: { getAllGuilds: () => ({}) },
  };
}

function fakeApi(handlers = {}) {
  const calls = [];
  const api = {
    calls,
    get: async (req) => {
      calls.push({ method: 'GET', url: req.url });
      if (handlers.get) return handlers.get(req);
      if (req.url === '/quests/@me') return { body: { quests: [] } };
      if (req.url === '/quests/@me/claimed') return { body: { quests: [] } };
      return { body: {} };
    },
    post: async (req) => {
      calls.push({ method: 'POST', url: req.url, body: req.body });
      if (handlers.post) return handlers.post(req);
      return { body: {} };
    },
    put: async () => ({}),
    patch: async () => ({}),
    del: async () => ({}),
  };
  return api;
}

function attachModules(panel, parts) {
  const list = [
    { A: parts.store },
    { Ay: parts.runStore || { getRunningGames: () => [] } },
    { Bo: parts.api },
    { h: parts.dispatcher || { flushWaitQueue() {}, dispatch() {} } },
    { A: parts.userStore || { getCurrentUser: () => ({ id: 'u1' }) } },
    { A: parts.chanStore || { getSortedPrivateChannels: () => [{ id: 'dm1' }] } },
  ];
  const c = {};
  list.forEach((exports, index) => { c[String(index + 1)] = { exports }; });
  panel.context.webpackChunkdiscord_app = { push: (arr) => { arr[2]({ c }); return 0; }, pop: () => {} };
}

(async () => {
  assert.equal(version, '4.56.0', 'the package carries the new version');

  // ---- mergeRefresh keeps the old config and progress ----------------------
  const mergeApi = loadPanel([]).api;
  const future = new Date(Date.now() + 48 * 3600000).toISOString();
  const past = new Date(Date.now() - 3600000).toISOString();
  const config = { messages: { questName: 'Watch keep' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } };
  const oldRow = { id: 'keep', config, userStatus: { enrolledAt: '2026-01-01T00:00:00Z', completedAt: '2026-01-02T00:00:00Z', progress: { WATCH_VIDEO: { value: 30 } } } };
  const domRow = { id: 'keep', fromDom: true, config: { messages: { questName: 'Card' } }, userStatus: { progress: { WATCH_VIDEO: { value: 45 } } } };
  const mergedDom = mergeApi.mergeRefresh([oldRow], [domRow]);
  assert.equal(mergedDom.length, 1, 'the refresh keeps the row');
  assert.equal(mergeApi.taskOf(mergedDom[0]).name, 'Watch keep', 'the old config fills a DOM row without one');
  assert.equal(mergedDom[0].userStatus.enrolledAt, '2026-01-01T00:00:00Z', 'the refresh keeps the join time');
  assert.equal(mergedDom[0].userStatus.completedAt, '2026-01-02T00:00:00Z', 'the refresh keeps the completion time');
  assert.equal(mergedDom[0].userStatus.progress.WATCH_VIDEO.value, 45, 'the fresh progress wins');
  assert.equal(mergedDom[0].fromDom, true, 'the fresh row flags stay');

  const oldStore = { id: 'store1', config, userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: { WATCH_VIDEO: { value: 10 } } } };
  const freshStore = { id: 'store1', config, userStatus: { progress: { WATCH_VIDEO: { value: 55 } }, completedAt: '2026-01-03T00:00:00Z' } };
  const mergedStore = mergeApi.mergeRefresh([oldStore], [freshStore]);
  assert.equal(mergedStore.length, 1, 'a store refresh keeps the row');
  assert.equal(mergedStore[0].userStatus.enrolledAt, '2026-01-01T00:00:00Z', 'a store refresh keeps the join time');
  assert.equal(mergedStore[0].userStatus.progress.WATCH_VIDEO.value, 55, 'a store refresh moves progress');
  assert.equal(mergedStore[0].userStatus.completedAt, '2026-01-03T00:00:00Z', 'a store refresh marks completion');

  const oldKeep = { id: 'oldkeep', config: { ...config, expiresAt: future }, userStatus: {} };
  const oldGone = { id: 'oldgone', config: { ...config, expiresAt: past }, userStatus: {} };
  const freshDomOnly = [{ id: 'card1', fromDom: true, config: { messages: { questName: 'Card one' } }, userStatus: {} }];
  const mergedDomOnly = mergeApi.mergeRefresh([oldKeep, oldGone], freshDomOnly);
  assert.deepEqual(mergedDomOnly.map((q) => q.id), ['card1', 'oldkeep'], 'a DOM-only refresh keeps old live rows and drops expired ones');
  const mergedStoreOnly = mergeApi.mergeRefresh([oldKeep, oldGone], [{ id: 'newstore', config, userStatus: {} }]);
  assert.deepEqual(mergedStoreOnly.map((q) => q.id), ['newstore'], 'a store refresh drops rows the store no longer lists');
  assert.deepEqual(mergeApi.mergeRefresh(null, [domRow]).map((q) => q.id), ['keep'], 'a first refresh accepts a fresh list');

  // ---- a live enrolment block holds new joins and counts them --------------
  const runPanel = loadPanel([]);
  const runApi = runPanel.api;
  const blockUntil = new Date(Date.now() + 30 * 60000).toISOString();
  const blocked = videoQuest('u1', { userStatus: { progress: { WATCH_VIDEO: { value: 0 } } } });
  const joined = videoQuest('v1');
  const blockStore = {
    quests: [blocked, joined],
    questEnrollmentBlockedUntil: blockUntil,
    isQuestAccessSuspended: false,
    getQuest(id) { return this.quests.find((q) => q.id === id) || null; },
    getQuests() { return this.quests; },
  };
  const blockApi = fakeApi({
    get: (req) => {
      if (req.url === '/quests/@me') return { body: { quests: [blocked, joined] } };
      if (req.url === '/quests/@me/claimed') return { body: { quests: [] } };
      return { body: {} };
    },
    post: (req) => {
      if (/\/enroll$/.test(req.url)) return { body: { user_status: { enrolled_at: new Date().toISOString(), progress: {} } } };
      return { body: {} };
    },
  });
  runApi.state.running = false;
  runApi.state.selected.clear();
  attachModules(runPanel, { store: blockStore, api: blockApi, userStore: { getCurrentUser: () => ({ id: 'u1' }) }, chanStore: { getSortedPrivateChannels: () => [{ id: 'dm1' }] } });
  runPanel.document.querySelector('#dqc-start').click();
  assert.ok(await until(() => runApi.state.lines.some((line) => line.text === 'running: leave the app open'), 4000), 'Start runs the panel');
  const postUrls = () => blockApi.calls.filter((call) => call.method === 'POST').map((call) => call.url);
  assert.ok(runApi.state.lines.some((line) => line.text.indexOf('Discord blocked enrolment until ') === 0 && line.text.endsWith('· driving joined quests only')), 'the block is logged');
  assert.ok(runApi.state.lines.some((line) => line.text === '1 quest waiting for Discord to accept new quests again'), 'the waiting quest is counted');
  assert.ok(!postUrls().some((url) => url === '/quests/u1/enroll'), 'a blocked quest is not joined');
  const blockedPill = () => runPanel.document.querySelector('.dqc-card[data-quest="u1"] .dqc-pill');
  assert.equal(blockedPill().getAttribute('title'), 'Waiting for Discord to accept new quests', 'the card says why it waits');
  assert.ok(await until(() => postUrls().some((url) => url === '/quests/v1/video-progress'), 3000), 'a joined video quest still runs under the block');

  // A tick while blocked queues nothing, and the guard drops it.
  const tickBox = runPanel.document.querySelector('.dqc-pick[data-id="u1"]');
  const runList = runPanel.document.querySelector('[data-list]');
  const fireChange = (box) => { for (const handler of runList.listeners.get('change') || []) handler({ target: box }); };
  tickBox.checked = false;
  fireChange(tickBox);
  tickBox.checked = true;
  fireChange(tickBox);
  await sleep(80);
  assert.ok(!postUrls().some((url) => url === '/quests/u1/enroll'), 'a tick under the block sends no join');
  assert.ok(!runApi.state.lines.some((line) => line.text.indexOf('not joined: ') === 0), 'a tick under the block does not start a join');

  // Clearing the store block lets the pulse join the waiting quest.
  blockStore.questEnrollmentBlockedUntil = '';
  runPanel.context.__dqc.pulse();
  assert.ok(runApi.state.lines.some((line) => line.text === 'Discord accepts new quests again · joining waiting quests'), 'the lifted block is logged');
  assert.ok(await until(() => postUrls().some((url) => url === '/quests/u1/enroll'), 4000), 'the lifted block joins the waiting quest');
  assert.ok(await until(() => Boolean(runApi.state.quests.find((q) => q.id === 'u1').userStatus.enrolledAt), 3000), 'the waiting quest is joined');
  const enrollCall = blockApi.calls.find((call) => call.method === 'POST' && call.url === '/quests/u1/enroll');
  assert.equal(enrollCall.body.platform, 0, 'the join sends the client platform');
  assert.equal(enrollCall.body.location, 11, 'the join sends the quest page location');
  assert.ok(runApi.state.lines.some((line) => line.text === 'joined Watch u1'), 'the join is logged');
  assert.equal(blockedPill().getAttribute('title'), 'Pause this quest', 'a joined card offers Pause again');
  assert.equal(blockedPill().textContent, 'RUNNING', 'a joined video card shows RUNNING');
  runPanel.context.__dqc.stop();
  assert.equal(runApi.state.running, false, 'Stop ends the run');

  // ---- a join that gives up waits for a tick -------------------------------
  const givePanel = loadPanel([]);
  const giveApi = givePanel.api;
  const giveQuest = videoQuest('gv', { userStatus: {} });
  giveApi.state.running = true;
  giveApi.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u1' }) } };
  giveApi.setQuests([giveQuest]);
  giveApi.state.selected.add('gv');
  giveApi.state.seen.add('gv');
  giveApi.state.retries.set('gv', 2);
  const givePosts = [];
  giveApi.setPost(async (req) => { givePosts.push(req); throw { status: 400, body: { message: 'nope' } }; });
  giveApi.queueJoin(giveApi.state.quests[0], giveApi.taskOf(giveApi.state.quests[0]));
  assert.ok(await until(() => giveApi.state.lines.some((line) => line.text === 'join gave up after 2 retries: Watch gv · tick it to try again'), 2000), 'the give-up names the tick');
  assert.ok(giveApi.state.seen.has('gv'), 'the given-up quest stays seen so the pulse does not adopt it again');
  assert.ok(!giveApi.state.selected.has('gv'), 'the given-up quest is unticked');
  assert.ok(!giveApi.state.retries.has('gv'), 'the retry count is cleared for the next tick');
  assert.equal(giveApi.state.journal.get('gv'), undefined, 'a join give-up is not a failed claim');
  assert.equal(givePosts.length, 1, 'the failed join is tried once');

  giveApi.setPost(async (req) => {
    givePosts.push(req);
    if (/\/enroll$/.test(req.url)) return { body: { user_status: { enrolled_at: new Date().toISOString(), progress: {} } } };
    return { body: {} };
  });
  const giveBox = givePanel.document.querySelector('.dqc-pick[data-id="gv"]');
  assert.ok(giveBox, 'the quest card has a tick box');
  giveBox.checked = true;
  const giveList = givePanel.document.querySelector('[data-list]');
  for (const handler of giveList.listeners.get('change') || []) handler({ target: giveBox });
  assert.ok(await until(() => Boolean(giveApi.state.quests[0].userStatus.enrolledAt), 2000), 'ticking the card queues the join again');
  assert.equal(givePosts.filter((req) => req.url === '/quests/gv/enroll').length, 2, 'the tick sends a fresh join');
  assert.ok(giveApi.state.seen.has('gv'), 'the retried quest stays seen');
  givePanel.context.__dqc.stop();

  // ---- a manual claim before Start says so and sends nothing ---------------
  const claimPanel = loadPanel([]);
  const claimApi = claimPanel.api;
  const readyQuest = {
    id: 'ready1',
    config: { messages: { questName: 'Watch ready1' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: { WATCH_VIDEO: { value: 60 } }, completedAt: new Date().toISOString() },
  };
  claimApi.state.running = false;
  claimApi.state.account = 'u1';
  claimApi.setQuests([readyQuest]);
  const claimPosts = [];
  claimApi.setPost(async (req) => { claimPosts.push(req); return { body: { claimed_at: '2026-12-29T00:00:00Z', errors: [] } }; });
  const claimList = claimPanel.document.querySelector('[data-list]');
  const clickInList = (node) => { for (const handler of claimList.listeners.get('click') || []) handler({ target: node, preventDefault() {} }); };
  clickInList(claimPanel.document.querySelector('.dqc-claim[data-id="ready1"]'));
  await sleep(30);
  assert.ok(claimApi.state.lines.some((line) => line.text === 'press Start first · claims run while the panel is started' && line.kind === 'warn'), 'a claim before Start says to press Start');
  assert.equal(claimPosts.length, 0, 'a claim before Start sends nothing');
  assert.equal(claimApi.state.journal.get('ready1'), undefined, 'a claim before Start marks nothing failed');
  claimApi.state.running = true;
  clickInList(claimPanel.document.querySelector('.dqc-claim[data-id="ready1"]'));
  assert.ok(await until(() => (claimApi.state.journal.get('ready1') || {}).state === 'done', 2000), 'the same click claims once the panel runs');
  assert.equal(claimPosts.length, 1, 'the running claim sends one request');
  assert.equal(claimPosts[0].url, '/quests/ready1/claim-reward', 'the running claim asks the claim endpoint');
  const claimHistory = JSON.parse(claimPanel.context.localStorage.getItem('dqc-history:u1') || '[]');
  assert.equal(claimHistory.length, 1, 'the running claim lands in history');
  assert.equal(claimHistory[0].id, 'ready1', 'history keeps the claimed quest');
  claimPanel.context.__dqc.stop();

  // ---- an activity beat repaints its card before the terminal reply --------
  const beatPanel = loadPanel([]);
  const beatApi = beatPanel.api;
  const beatQuest = activityQuest('b1');
  beatApi.setQuests([beatQuest]);
  beatApi.state.selected.add('b1');
  beatApi.state.key = 'guild:g1:vc1:u1';
  beatApi.state.mods = fakeVoiceMods();
  const beatPosts = [];
  let releaseTerminal;
  const terminalReply = new Promise((resolve) => { releaseTerminal = resolve; });
  beatApi.setPost(async (req) => {
    beatPosts.push(req);
    if (beatPosts.length === 1) return { body: { progress: { PLAY_ACTIVITY: { value: 100 } } } };
    return terminalReply;
  });
  const beatRun = beatApi.beat(beatQuest);
  assert.ok(await until(() => beatPosts.length === 2, 3000), 'the activity beat sends the terminal heartbeat');
  const beatMeta = beatPanel.document.querySelector('.dqc-card[data-quest="b1"] .dqc-meta').textContent;
  assert.match(beatMeta, /100 \/ 100/, 'the card repaints after the heartbeat reply');
  assert.equal(beatPosts[1].body.terminal, true, 'the second beat is the terminal one');
  releaseTerminal({ body: {} });
  await beatRun;
  beatPanel.context.__dqc.stop();

  // ---- game data with no exe is retried after five minutes -----------------
  const ttlPanel = loadPanel([]);
  const ttlApi = ttlPanel.api;
  assert.equal(ttlApi.GAME_DATA_RETRY_MS, 300000, 'the game data retry window is five minutes');
  let unknownApiCalls = 0;
  let fetches = 0;
  ttlPanel.context.fetch = async () => { fetches += 1; return { ok: false, status: 500 }; };
  const unknownMods = { api: { get: async () => { unknownApiCalls += 1; return { body: [{ name: 'No Exe Game', icon_hash: 'x', executables: [] }] }; } } };
  const firstUnknown = await ttlApi.loadGameData(unknownMods, '950', 'Fallback');
  assert.equal(firstUnknown.known, false, 'a game with no exe is unknown');
  const unknownCallsAfterFirst = unknownApiCalls;
  const fetchesAfterFirst = fetches;
  const secondUnknown = await ttlApi.loadGameData(unknownMods, '950', 'Fallback');
  assert.equal(secondUnknown.known, false, 'the cached unknown game is still unknown');
  assert.equal(unknownApiCalls, unknownCallsAfterFirst, 'an unknown game stays cached inside the retry window');
  assert.equal(fetches, fetchesAfterFirst, 'the web fallback is not asked again inside the retry window');
  ttlApi.gameDataAt.set('950', Date.now() - ttlApi.GAME_DATA_RETRY_MS - 1);
  await ttlApi.loadGameData(unknownMods, '950', 'Fallback');
  assert.equal(unknownApiCalls, unknownCallsAfterFirst + 2, 'an unknown game is read again after five minutes');
  assert.ok(fetches > fetchesAfterFirst, 'the web fallback is asked again after five minutes');

  let knownApiCalls = 0;
  const knownMods = { api: { get: async () => { knownApiCalls += 1; return { body: [{ name: 'Known Game', icon_hash: 'k', executables: [{ os: 'win32', name: 'known.exe' }] }] }; } } };
  const known = await ttlApi.loadGameData(knownMods, '951', 'Fallback');
  assert.equal(known.known, true, 'a game with an exe is known');
  const knownCallsAfterFirst = knownApiCalls;
  ttlApi.gameDataAt.set('951', Date.now() - ttlApi.GAME_DATA_RETRY_MS - 1);
  await ttlApi.loadGameData(knownMods, '951', 'Fallback');
  assert.equal(knownApiCalls, knownCallsAfterFirst, 'a known game stays cached past the retry window');

  // ---- a shared game stand-in is announced again for the new quest ---------
  const sharePanel = loadPanel([]);
  const shareApi = sharePanel.api;
  const sharedA = gameQuest('sg1', '300', 'Shared Game');
  const sharedB = gameQuest('sg2', '300', 'Shared Game');
  shareApi.setQuests([sharedA, sharedB]);
  shareApi.state.selected.add('sg1');
  shareApi.state.selected.add('sg2');
  const shareEvents = [];
  const shareMods = {
    questStore: { quests: [sharedA, sharedB], getQuest: () => null, getQuests: () => [sharedA, sharedB] },
    runStore: { getRunningGames: () => [] },
    dispatcher: { dispatch: (payload) => shareEvents.push(payload) },
  };
  shareApi.state.mods = shareMods;
  shareApi.setGameLimit(1);
  assert.equal(shareEvents.length, 2, 'the stand-in is announced and then re-announced for the shared quest');
  assert.equal(shareEvents[0].type, 'RUNNING_GAMES_CHANGE', 'the first event is a running games change');
  assert.equal(shareEvents[0].added.length, 1, 'the first quest announces the stand-in');
  assert.equal(shareEvents[0].removed.length, 0, 'the first quest removes nothing');
  assert.equal(shareEvents[1].type, 'RUNNING_GAMES_CHANGE', 'the second event is a running games change');
  assert.equal(shareEvents[1].added.length, 0, 'the shared quest re-announces with no new process');
  assert.equal(shareEvents[1].removed.length, 0, 'the shared quest removes nothing');
  assert.ok(Array.isArray(shareEvents[1].games), 'the re-announce carries the games field');
  assert.ok(shareApi.state.lines.some((line) => line.text === 'same game: Play Shared Game · 2 quests on one stand-in'), 'the log says the game is shared');
  sharePanel.context.__dqc.stop();

  // ---- the game data note repaints details without another render ----------
  const notePanel = loadPanel([]);
  const noteApi = notePanel.api;
  const noExeQuest = gameQuest('ng1', '203', 'No Exe Game');
  noteApi.setQuests([noExeQuest]);
  noteApi.state.selected.add('ng1');
  noteApi.state.expanded.add('ng1');
  const noteEvents = [];
  const noteCalls = [];
  noteApi.state.mods = {
    questStore: { quests: [noExeQuest], getQuest: () => noExeQuest, getQuests: () => [noExeQuest] },
    runStore: { getRunningGames: () => [] },
    dispatcher: { dispatch: (payload) => noteEvents.push(payload) },
    api: { get: async (opts) => { noteCalls.push(opts.url); return { body: [{ name: 'No Exe Game', icon_hash: 'x', executables: [] }] }; }, post: async () => ({ body: {} }) },
  };
  noteApi.setGameLimit(1);
  assert.ok(await until(() => {
    const detail = notePanel.document.querySelector('.dqc-card[data-quest="ng1"] .dqc-detail');
    return Boolean(detail && /no exe listed · Discord may need the real game/.test(detail.textContent));
  }, 2000), 'the details repaint when the game data arrives');
  assert.equal(noteCalls[0], '/games?game_ids=203', 'the game data asks /games first');
  assert.equal(noteEvents.length, 1, 'the stand-in is announced once');
  notePanel.context.__dqc.stop();

  // ---- source pins and line budget -----------------------------------------
  const source = read('discord-quest-completer.js');
  for (const needle of [
    'function mergeRefresh',
    'if (enrollClosed) waitingBlock += 1',
    'waiting for Discord to accept new quests again',
    'Discord accepts new quests again · joining waiting quests',
    'tick it to try again',
    'if (shared > 1) dispatchGames(mods, [], [])',
    'GAME_DATA_RETRY_MS',
    "mergeStatus(quest, res); if (!(quest.userStatus && quest.userStatus.completedAt)) { state.sig = ''; render(); }",
    "if (!state.running) { log('press Start first · claims run while the panel is started', 'warn'); return; }",
    "enrollClosed && !enrolled ? 'Waiting for Discord to accept new quests'",
    'if (state.running && !enrollClosed && state.selected.has(quest.id)',
    'mergeRefresh(state.quests, fresh)',
    "applyGameData(game, data); state.sig = ''; render();",
  ]) {
    assert.ok(source.includes(needle), 'the built script carries: ' + needle);
  }
  assert.match(read('src/20-client.js'), /function mergeRefresh\(oldList, freshList\)/, 'the refresh merge lives in the client helpers');
  assert.match(read('src/30-panel.js'), /queueJoin\(quest, task\)/, 'a ticked quest queues its join');
  assert.match(read('src/40-work.js'), /enrollClosed && !enrolled/, 'the card says when a quest waits for the block');
  assert.match(read('src/45-work-lanes.js'), /GAME_DATA_RETRY_MS/, 'the game data retry window lives with the lanes');
  assert.match(read('src/45-work-lanes.js'), /tick it to try again/, 'a failed join says how to retry');
  assert.match(read('src/50-lanes.js'), /wasClosed && !enrollClosed/, 'a lifted block joins waiting quests');
  assert.match(read('package.json'), /tools\/round456\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.56\.0/, 'the changelog names 4.56.0');
  assert.match(read('README.md'), /4\.56\.0/, 'the README names 4.56.0');
  assert.match(read('docs/VERIFY.md'), /4\.56\.0/, 'VERIFY has the 4.56.0 steps');
  assert.match(read('docs/ROUND86.md'), /Round 86 research/, 'ROUND86 has the round research');
  const lines = source.split('\n').length - 1;
  assert.ok(BUDGET - lines >= 25, 'the paste build keeps 25 free lines: ' + lines);

  console.log('round456: enrolment block joins, join give-up tick, refresh merge, shared game re-announce, claim guard, beat repaint and game data retry pass');
})().catch((err) => { console.error(err); process.exit(1); });
