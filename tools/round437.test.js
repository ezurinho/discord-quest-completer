'use strict';

// 4.52.0: the game stand-in uses the real game name, exe and path from the
// public application list; a claimed reward code can be fetched and copied;
// the sealed blob is read in both shapes; the enrolment block is read from
// the API too; and two quests on the same game share one stand-in.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel } = require('./panel-harness');
const { version } = require('../package.json');
const BUDGET = require('./budget');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const plain = (value) => JSON.parse(JSON.stringify(value));

function gameQuest(id, appId, appName) {
  return {
    id,
    config: {
      messages: { questName: 'Play ' + appName + ' for 30 minutes' },
      rewards: [{ orbQuantity: 30 }],
      application: { id: appId, name: appName },
      taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 1800, applications: [{ id: appId }] } } },
    },
    userStatus: { enrolledAt: new Date(Date.now() - 60000).toISOString(), progress: {} },
  };
}

function fakeMods(store, events, api) {
  return {
    questStore: store || {},
    runStore: { getRunningGames: () => [] },
    dispatcher: { dispatch: (payload) => events.push(payload) },
    userStore: { getCurrentUser: () => ({ id: 'u1' }) },
    chanStore: { getSortedPrivateChannels: () => [{ id: 'dm1' }] },
    ...(api ? { api } : {}),
  };
}

const MARVEL = {
  name: 'Marvel Rivals',
  icon: 'iconhash',
  executables: [
    { os: 'win32', name: 'win64/marvel-win64-test.exe' },
    { os: 'win32', name: 'win64/marvel.exe' },
    { os: 'win32', name: 'launcher.exe' },
  ],
};

(async () => {
  assert.equal(version, '4.52.0', 'the package carries the new version');

  const panel = loadPanel([]);
  const { api, document } = panel;

  // ---- pickExecutable: pick the real game exe -----------------------------
  assert.deepEqual(plain(api.pickExecutable(MARVEL.executables, 'Marvel Rivals')), { exeName: 'marvel.exe', relPath: 'Marvel Rivals/win64/marvel.exe' }, 'a test build and a launcher lose to the real exe');
  assert.deepEqual(plain(api.pickExecutable([{ os: 'win32', name: 'dragonheir silent gods/dragonheir.exe' }], 'Dragonheir Silent Gods')), { exeName: 'dragonheir.exe', relPath: 'dragonheir silent gods/dragonheir.exe' }, 'a rooted path is not doubled');
  assert.deepEqual(plain(api.pickExecutable([{ os: 'win32', name: 'Game/game.exe' }, { os: 'win32', name: 'game.exe' }], 'Clean Name')), { exeName: 'game.exe', relPath: 'Clean Name/game.exe' }, 'a bare exe wins over a nested one');
  assert.deepEqual(plain(api.pickExecutable([{ os: 'win32', name: 'Game/game.exe' }], 'Game')), { exeName: 'game.exe', relPath: 'Game/game.exe' }, 'a folder named like the game is not doubled');
  assert.deepEqual(plain(api.pickExecutable([{ os: 'win32', name: 'win64\\game.exe' }], 'Clean')), { exeName: 'game.exe', relPath: 'Clean/win64/game.exe' }, 'a backslash path is read');
  assert.deepEqual(plain(api.pickExecutable([{ os: 'win32', name: '>win64/game.exe' }], 'Clean')), { exeName: 'game.exe', relPath: 'Clean/win64/game.exe' }, 'a leading marker is stripped');
  assert.deepEqual(plain(api.pickExecutable([{ os: 'win32', name: 'launcher.exe' }, { os: 'win32', name: 'real.exe' }], 'Clean')), { exeName: 'real.exe', relPath: 'Clean/real.exe' }, 'a launcher loses to the real exe');
  assert.deepEqual(plain(api.pickExecutable([{ os: 'win32', name: 'game-test.exe' }, { os: 'win32', name: 'game.exe' }], 'Clean')), { exeName: 'game.exe', relPath: 'Clean/game.exe' }, 'a test build loses to the real exe');
  assert.deepEqual(plain(api.pickExecutable([{ os: 'darwin', name: 'game' }, { os: 'win32', name: '' }], 'My Game')), { exeName: 'MyGame.exe', relPath: 'My Game/MyGame.exe' }, 'no Windows exe falls back to the game name');
  assert.deepEqual(plain(api.pickExecutable(null, 'My Game')), { exeName: 'MyGame.exe', relPath: 'My Game/MyGame.exe' }, 'a missing list falls back to the game name');

  // ---- cleanGameName ------------------------------------------------------
  assert.equal(api.cleanGameName(' A:B/C? '), 'ABC', 'bad path characters are removed');
  assert.equal(api.cleanGameName(''), 'Game', 'an empty name becomes Game');
  assert.equal(api.cleanGameName('  '), 'Game', 'a blank name becomes Game');
  assert.equal(api.cleanGameName('Marvel Rivals'), 'Marvel Rivals', 'a normal name stays the same');

  // ---- gameDataFrom: build the stand-in fields ----------------------------
  const data = api.gameDataFrom(MARVEL, 'Fallback');
  assert.equal(data.name, 'Marvel Rivals');
  assert.equal(data.icon, 'iconhash');
  assert.equal(data.exeName, 'marvel.exe');
  assert.equal(data.exePath, 'c:/program files/marvel rivals/win64/marvel.exe');
  assert.equal(data.cmdLine, 'C:\\Program Files\\Marvel Rivals\\win64\\marvel.exe');
  assert.deepEqual(plain(data.executables), [{ os: 'win32', name: 'marvel.exe', is_launcher: false }]);
  const noName = api.gameDataFrom({}, 'My Game');
  assert.equal(noName.name, 'My Game', 'a missing app name uses the quest name');
  assert.equal(noName.exeName, 'MyGame.exe');
  assert.equal(noName.exePath, 'c:/program files/my game/mygame.exe');
  assert.equal(noName.cmdLine, 'C:\\Program Files\\My Game\\MyGame.exe');
  const onlyName = api.gameDataFrom({ name: 'Cool Game' });
  assert.equal(onlyName.name, 'Cool Game');
  assert.equal(onlyName.exeName, 'CoolGame.exe');

  // ---- applyGameData ------------------------------------------------------
  const stand = { name: 'Old', icon: '', processName: 'Old', exeName: 'Old.exe', exePath: 'x', cmdLine: 'x', executables: [] };
  api.applyGameData(stand, data);
  assert.equal(stand.name, 'Marvel Rivals');
  assert.equal(stand.processName, 'Marvel Rivals');
  assert.equal(stand.icon, 'iconhash');
  assert.equal(stand.exeName, 'marvel.exe');
  assert.equal(stand.exePath, 'c:/program files/marvel rivals/win64/marvel.exe');
  assert.equal(stand.cmdLine, 'C:\\Program Files\\Marvel Rivals\\win64\\marvel.exe');
  assert.deepEqual(plain(stand.executables), [{ os: 'win32', name: 'marvel.exe', is_launcher: false }]);
  api.applyGameData(null, data);
  api.applyGameData(stand, null);

  // ---- loadGameData: read the public application list ---------------------
  const calls = [];
  const mods = { api: { get: async (opts) => { calls.push(opts.url); return { body: [MARVEL] }; } } };
  const loaded = await api.loadGameData(mods, '200', 'Fallback');
  assert.equal(calls[0], '/applications/public?application_ids=200', 'the app list is read by app id');
  assert.equal(loaded.name, 'Marvel Rivals');
  assert.equal(loaded.exeName, 'marvel.exe');
  await api.loadGameData(mods, '200', 'Fallback');
  assert.equal(calls.length, 1, 'the app list is cached');
  assert.equal(await api.loadGameData({}, '201', 'No API'), null, 'no client API reads nothing');
  assert.equal(await api.loadGameData({ api: { get: async () => { throw new Error('offline'); } } }, '202', 'Offline'), null, 'a failed read is null');
  assert.equal(await api.loadGameData({ api: { get: async () => ({ body: [] }) } }, '203', 'Empty'), null, 'an empty list is null');
  assert.equal(await api.loadGameData({ api: { get: async () => ({ body: { message: 'no' } }) } }, '204', 'Bad'), null, 'a bad body is null');
  assert.equal((await api.loadGameData({ api: { get: async () => [MARVEL] } }, '205', 'Bare')).name, 'Marvel Rivals', 'a bare array body is read');

  // ---- the stand-in gets the real game data -------------------------------
  const realPanel = loadPanel([]);
  const realApi = realPanel.api;
  const realEvents = [];
  const realQuest = gameQuest('real', '300', 'Marvel Rivals');
  realApi.state.selected.add(realQuest.id);
  realApi.state.mods = fakeMods({}, realEvents, { get: async () => ({ body: [MARVEL] }) });
  realApi.state.running = true;
  realApi.setQuests([realQuest]);
  realApi.setGameLimit(1);
  assert.equal(realEvents.length, 1, 'the stand-in is announced once');
  assert.equal(realEvents[0].added[0].name, 'Marvel Rivals', 'the stand-in starts with the game name');
  assert.equal(realEvents[0].added[0].exeName, 'MarvelRivals.exe', 'the first dispatch uses the fallback exe');
  await sleep(30);
  const realGame = realEvents[0].added[0];
  assert.equal(realGame.name, 'Marvel Rivals', 'the stand-in keeps the game name');
  assert.equal(realGame.processName, 'Marvel Rivals', 'the process name is the game name');
  assert.equal(realGame.icon, 'iconhash', 'the icon comes from the app list');
  assert.equal(realGame.exeName, 'marvel.exe', 'the stand-in uses the real exe');
  assert.equal(realGame.exePath, 'c:/program files/marvel rivals/win64/marvel.exe', 'the stand-in uses the real path');
  assert.equal(realGame.cmdLine, 'C:\\Program Files\\Marvel Rivals\\win64\\marvel.exe', 'the stand-in uses the real command line');
  assert.deepEqual(plain(realGame.executables), [{ os: 'win32', name: 'marvel.exe', is_launcher: false }], 'the stand-in lists the real exe');

  // A prefetched game starts with the real data at once.
  const prePanel = loadPanel([]);
  const preApi = prePanel.api;
  const preEvents = [];
  const preMods = fakeMods({}, preEvents, { get: async () => ({ body: [MARVEL] }) });
  await preApi.loadGameData(preMods, '301', 'Marvel Rivals');
  const preQuest = gameQuest('pre', '301', 'Marvel Rivals');
  preApi.state.selected.add(preQuest.id);
  preApi.state.mods = preMods;
  preApi.state.running = true;
  preApi.setQuests([preQuest]);
  preApi.setGameLimit(1);
  assert.equal(preEvents[0].added[0].exeName, 'marvel.exe', 'a prefetched game starts with the real exe');
  assert.equal(preEvents[0].added[0].exePath, 'c:/program files/marvel rivals/win64/marvel.exe', 'a prefetched game starts with the real path');

  // No client API keeps the old fallback stand-in.
  const fallbackPanel = loadPanel([]);
  const fallbackApi = fallbackPanel.api;
  const fallbackEvents = [];
  const fallbackQuest = gameQuest('fallback', '302', 'Play');
  fallbackApi.state.selected.add(fallbackQuest.id);
  fallbackApi.state.mods = fakeMods({}, fallbackEvents);
  fallbackApi.state.running = true;
  fallbackApi.setQuests([fallbackQuest]);
  fallbackApi.setGameLimit(1);
  await sleep(20);
  assert.equal(fallbackEvents[0].added[0].name, 'Play', 'no API keeps the quest app name');
  assert.equal(fallbackEvents[0].added[0].exeName, 'Play.exe', 'no API keeps the fallback exe');
  assert.equal(fallbackEvents[0].added[0].exePath, 'c:/program files/play/Play.exe', 'no API keeps the fallback path');

  // ---- two quests on the same game share one stand-in ---------------------
  const sharePanel = loadPanel([]);
  const shareApi = sharePanel.api;
  shareApi.state.account = 'u1';
  const shareEvents = [];
  const shareMods = fakeMods({}, shareEvents);
  const shareOne = gameQuest('g1', '400', 'Shared Game');
  const shareTwo = gameQuest('g2', '400', 'Shared Game');
  shareApi.state.selected.add('g1');
  shareApi.state.selected.add('g2');
  shareApi.state.mods = shareMods;
  shareApi.state.running = true;
  shareApi.setQuests([shareOne, shareTwo]);
  shareApi.setGameLimit(1);
  assert.equal(sharePanel.context.__dqc.lanes().game, 1, 'one game counts as one lane slot');
  assert.equal(sharePanel.context.__dqc.lanes().quests, 2, 'both quests are active');
  assert.deepEqual(plain(sharePanel.context.__dqc.lanes().active.slice().sort()), ['g1', 'g2'], 'both quests are on the lane');
  assert.equal(shareEvents.filter((event) => event.type === 'RUNNING_GAMES_CHANGE' && event.added && event.added.length).length, 1, 'the stand-in is announced once');
  const shareBox = sharePanel.document.querySelector('[data-lanes]');
  assert.match(shareBox.textContent, /Game 1\/1 · 2 quests/, 'the lane shows the shared quest count');
  assert.match(shareBox.getAttribute('aria-label'), /2 quests on one game/, 'the lane label names the shared quests');
  shareApi.toggleHidden('g2');
  shareApi.setGameLimit(1);
  assert.equal(sharePanel.context.__dqc.lanes().game, 1, 'the stand-in stays while one quest still wants it');
  assert.equal(sharePanel.context.__dqc.lanes().quests, 1, 'the hidden quest leaves the lane');
  assert.ok(!shareEvents.some((event) => event.type === 'RUNNING_GAMES_CHANGE' && event.removed && event.removed.length), 'the stand-in is not removed early');
  shareApi.toggleHidden('g1');
  shareApi.setGameLimit(1);
  assert.equal(sharePanel.context.__dqc.lanes().game, 0, 'the stand-in goes when no quest wants it');
  assert.ok(shareEvents.some((event) => event.type === 'RUNNING_GAMES_CHANGE' && event.removed && event.removed.length === 1), 'the stand-in is removed once');

  // Two different games still respect the lane limit.
  const limitPanel = loadPanel([]);
  const limitApi = limitPanel.api;
  const limitEvents = [];
  const limitOne = gameQuest('l1', '410', 'Game One');
  const limitTwo = gameQuest('l2', '411', 'Game Two');
  limitApi.state.selected.add('l1');
  limitApi.state.selected.add('l2');
  limitApi.state.mods = fakeMods({}, limitEvents);
  limitApi.state.running = true;
  limitApi.setQuests([limitOne, limitTwo]);
  limitApi.setGameLimit(1);
  assert.equal(limitPanel.context.__dqc.lanes().game, 1, 'a second game waits for a free slot');
  assert.equal(limitPanel.context.__dqc.lanes().quests, 1, 'only one quest is active');
  assert.deepEqual(plain(limitPanel.context.__dqc.lanes().active), ['l1'], 'the first game takes the slot');

  // ---- sealed blob: both shapes and the store fallback --------------------
  assert.equal(api.sealedFor({ id: 's1', trafficMetadataSealed: 'blob1' }), 'blob1', 'the camelCase blob is read');
  assert.equal(api.sealedFor({ id: 's2', traffic_metadata_sealed: 'blob2' }), 'blob2', 'the snake_case blob is read');
  assert.equal(api.sealedFor({ id: 's3' }), null, 'no blob reads null');
  assert.equal(api.sealedFor(null), null, 'no quest reads null');
  const sealPanel = loadPanel([]);
  sealPanel.api.state.mods = { questStore: { getQuest: (id) => (id === 's4' ? { trafficMetadataSealed: 'blob4' } : id === 's5' ? { traffic_metadata_sealed: 'blob5' } : null) } };
  assert.equal(sealPanel.api.sealedFor({ id: 's4' }), 'blob4', 'the store camelCase blob is read');
  assert.equal(sealPanel.api.sealedFor({ id: 's5' }), 'blob5', 'the store snake_case blob is read');
  assert.equal(sealPanel.api.sealedFor({ id: 's6' }), null, 'a missing store quest reads null');
  sealPanel.api.state.mods = { questStore: { getQuest: () => { throw new Error('gone'); } } };
  assert.equal(sealPanel.api.sealedFor({ id: 's7' }), null, 'a broken store reads null');
  const listed = sealPanel.api.questList([{ id: 's8', config: { taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } }, traffic_metadata_sealed: 'blob8' }, { id: 's9', config: { taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } }, trafficMetadataSealed: 'blob9' }]);
  assert.equal(listed[0].trafficMetadataSealed, 'blob8', 'questList copies the snake_case blob');
  assert.equal(listed[1].trafficMetadataSealed, 'blob9', 'questList keeps the camelCase blob');

  // The enroll body sends the snake_case blob.
  const enrollPanel = loadPanel([{ id: 'e1', config: { messages: { questName: 'Join me' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60, applications: [{ id: '1' }] } } } }, userStatus: {}, traffic_metadata_sealed: 'seal-1' }]);
  const enrollPosts = [];
  enrollPanel.api.setPost(async (req) => { enrollPosts.push(req); return { body: {} }; });
  const enrollQuest = enrollPanel.api.state.quests[0];
  enrollPanel.api.state.selected.add('e1');
  enrollPanel.api.queueJoin(enrollQuest, enrollPanel.api.taskOf(enrollQuest));
  await sleep(250);
  assert.equal(enrollPosts.length, 1, 'the join goes out');
  assert.equal(enrollPosts[0].body.traffic_metadata_sealed, 'seal-1', 'the join sends the snake_case blob');
  assert.equal(enrollPosts[0].body.metadata_sealed, null, 'the join sends a null metadata blob');
  assert.equal(enrollPosts[0].body.platform, 0, 'the join sends the desktop platform');
  assert.equal(enrollPosts[0].body.location, 11, 'the join sends the quest home location');
  assert.equal(enrollPosts[0].body.is_targeted, false, 'the join is not targeted');

  // ---- enrolment block from the API response ------------------------------
  const blockPanel = loadPanel([]);
  const blockApi = blockPanel.api;
  const future = new Date(Date.now() + 3600000).toISOString();
  const later = new Date(Date.now() + 7200000).toISOString();
  const past = new Date(Date.now() - 3600000).toISOString();
  assert.equal(blockApi.enrollBlockedUntil({}), '', 'no block reads empty');
  assert.equal(blockApi.enrollBlockedUntil({ questStore: { questEnrollmentBlockedUntil: past } }), '', 'a past block reads empty');
  assert.equal(blockApi.enrollBlockedUntil({ questStore: { questEnrollmentBlockedUntil: future } }), future, 'the store block is read');
  blockApi.state.mods = { api: { get: async () => ({ body: { quests: [], quest_enrollment_blocked_until: future } }) } };
  const blockRead = await blockApi.apiQuestsState(blockApi.state.mods);
  assert.equal(blockRead.ok, true, 'the quest list read works');
  assert.equal(blockRead.quests.length, 0, 'the empty quest list is read');
  assert.equal(blockApi.enrollBlockedUntil(blockApi.state.mods), future, 'the API block is read');
  assert.equal(blockApi.enrollBlockedUntil({ questStore: { questEnrollmentBlockedUntil: later } }), later, 'the later block wins');
  blockPanel.document.querySelector('#dqc-doctor-open').click();
  assert.match(blockPanel.document.querySelector('[data-doctor]').textContent, /blocked until/, 'the setup check shows the API block');

  // ---- reward code: fetch, show, copy -------------------------------------
  const codeQuest = {
    id: 'code1',
    config: {
      messages: { questName: 'Jetpack code' },
      rewards_config: { rewards: [{ type: 1, messages: { name: 'Orange Buddy Jetpack' } }] },
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } },
    },
    userStatus: { completedAt: '2026-01-02T00:00:00Z', claimedAt: '2026-01-03T00:00:00Z', progress: { WATCH_VIDEO: { value: 60 } } },
  };
  const unclaimedCode = {
    id: 'code2',
    config: { messages: { questName: 'Unclaimed code' }, rewards_config: { rewards: [{ type: 1 }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } },
    userStatus: { completedAt: '2026-01-02T00:00:00Z', progress: { WATCH_VIDEO: { value: 60 } } },
  };
  const orbDone = {
    id: 'orb1',
    config: { messages: { questName: 'Orbs done' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } },
    userStatus: { completedAt: '2026-01-02T00:00:00Z', claimedAt: '2026-01-03T00:00:00Z', progress: { WATCH_VIDEO: { value: 60 } } },
  };
  const codePanel = loadPanel([codeQuest, unclaimedCode, orbDone]);
  const codeApi = codePanel.api;
  const codeGets = [];
  codeApi.state.mods = { api: { get: async (opts) => { codeGets.push(opts.url); return { body: { code: 'ABC-123' } }; } } };
  const clickCode = (id) => { const list = codePanel.document.querySelector('[data-list]'); const node = codePanel.document.querySelector('.dqc-card[data-quest="' + id + '"] .dqc-card-code'); for (const handler of list.listeners.get('click') || []) handler({ target: node, preventDefault() {} }); };
  const codeCards = codePanel.document.querySelectorAll('.dqc-card');
  const cardFor = (id) => codeCards.find((node) => node.dataset.quest === id);
  assert.ok(cardFor('code1').querySelector('.dqc-card-code'), 'a claimed reward-code quest has a code button');
  assert.ok(!cardFor('code2').querySelector('.dqc-card-code'), 'an unclaimed reward-code quest has no code button');
  assert.ok(!cardFor('orb1').querySelector('.dqc-card-code'), 'a claimed Orb quest has no code button');
  assert.ok(!codeApi.questDetails(codeQuest).includes('code ABC-123'), 'details show no code before the fetch');
  clickCode('code1');
  await sleep(30);
  assert.equal(codeGets[0], '/quests/code1/reward-code', 'the reward code is read by quest id');
  assert.equal(codeApi.state.codes.get('code1'), 'ABC-123', 'the code is stored');
  assert.ok(codeApi.state.lines.some((line) => line.text === 'reward code for Jetpack code: ABC-123'), 'the code is logged');
  assert.ok(codePanel.clipboard.includes('ABC-123'), 'the code is copied to the clipboard');
  assert.match(codeApi.questDetails(codeQuest), /code ABC-123/, 'details show the code');
  assert.match(codePanel.document.querySelector('.dqc-card[data-quest="code1"] .dqc-card-code').getAttribute('title'), /Copy the reward code again/, 'the code button says it copies again');

  // A second click copies the code again without a new request.
  clickCode('code1');
  await sleep(30);
  assert.equal(codeGets.length, 1, 'the code is not fetched twice');
  assert.equal(codePanel.clipboard.filter((text) => text === 'ABC-123').length, 2, 'the code is copied again');

  // Missing API, missing code, failed read and unclaimed quest each log a clear line.
  const noApiPanel = loadPanel([codeQuest]);
  noApiPanel.api.state.mods = {};
  await noApiPanel.api.fetchRewardCode(noApiPanel.api.state.quests[0]);
  assert.ok(noApiPanel.api.state.lines.some((line) => line.text === 'reward code needs the client API · open the Quests page and retry'), 'no API logs a clear line');
  assert.equal(noApiPanel.api.state.codes.has('code1'), false, 'no API stores no code');
  const emptyPanel = loadPanel([codeQuest]);
  emptyPanel.api.state.mods = { api: { get: async () => ({ body: {} }) } };
  await emptyPanel.api.fetchRewardCode(emptyPanel.api.state.quests[0]);
  assert.ok(emptyPanel.api.state.lines.some((line) => line.text === 'no reward code yet for Jetpack code'), 'an empty code logs a clear line');
  const failPanel = loadPanel([codeQuest]);
  failPanel.api.state.mods = { api: { get: async () => { throw new Error('offline'); } } };
  await failPanel.api.fetchRewardCode(failPanel.api.state.quests[0]);
  assert.ok(failPanel.api.state.lines.some((line) => line.text.startsWith('reward code failed for Jetpack code:')), 'a failed read logs a clear line');
  const earlyPanel = loadPanel([unclaimedCode]);
  earlyPanel.api.state.mods = { api: { get: async () => ({ body: { code: 'NOPE' } }) } };
  await earlyPanel.api.fetchRewardCode(earlyPanel.api.state.quests[0]);
  assert.ok(earlyPanel.api.state.lines.some((line) => line.text === 'claim the reward first: Unclaimed code'), 'an unclaimed quest asks to claim first');
  assert.equal(earlyPanel.api.state.codes.has('code2'), false, 'an unclaimed quest stores no code');

  // ---- source and artifact pins -------------------------------------------
  const built = read('discord-quest-completer.js');
  const clientSrc = read('src/20-client.js');
  const workSrc = read('src/40-work.js');
  const lanesSrc = read('src/45-work-lanes.js');
  const mainSrc = read('src/50-lanes.js');
  const panelSrc = read('src/30-panel.js');
  for (const needle of ['function pickExecutable(', 'function loadGameData(', 'function applyGameData(', 'function fetchRewardCode(', 'function enrollBlockedUntil(', 'applications/public?application_ids=', 'traffic_metadata_sealed', 'dqc-card-code', 'code ', 'shared']) {
    assert.ok(built.includes(needle), 'the built script carries ' + needle);
  }
  assert.match(clientSrc, /function enrollBlockedUntil\(mods\)/, 'enrollBlockedUntil lives in the client helpers');
  assert.match(clientSrc, /traffic_metadata_sealed/, 'the client reads the snake_case blob');
  assert.match(lanesSrc, /function pickExecutable\(executables, cleanName\)/, 'pickExecutable is a pure helper');
  assert.match(lanesSrc, /applications\/public\?application_ids=/, 'the game data comes from the public app list');
  assert.match(lanesSrc, /function fetchRewardCode\(quest, force\)/, 'the reward code fetch lives in the work helpers');
  assert.match(workSrc, /dqc-card-code/, 'the card has a code button');
  assert.match(workSrc, /'code ' \+ code/, 'details show the code');
  assert.match(mainSrc, /const shared = Boolean\(task\.appId\) && apps\.has\(task\.appId\);/, 'a second quest on the same game shares the stand-in');
  assert.match(mainSrc, /quests: activeGames\.size/, 'the lane reports the active quest count');
  assert.match(panelSrc, /dqc-card-code\[data-id\]/, 'the panel listens for the code button');
  assert.match(read('package.json'), /tools\/round437\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.52\.0/, 'the changelog names 4.52.0');
  assert.match(read('README.md'), /4\.52\.0/, 'the README names 4.52.0');
  assert.match(read('docs/VERIFY.md'), /4\.52\.0/, 'VERIFY has the 4.52.0 steps');
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND68.md')), 'the round 68 research doc exists');
  const lines = built.split('\n').length - 1;
  const left = BUDGET - lines;
  assert.ok(left >= 25, 'the paste build keeps at least 25 free lines, has ' + left);

  console.log('round437 ok');
})().catch((err) => { console.error(err); process.exit(1); });
