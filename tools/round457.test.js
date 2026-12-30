'use strict';

// 4.61.0: quests on one game share one stand-in and Discord credits them in
// turns. A waiting quest keeps its stand-in past 3 minutes, says waiting turn
// and shows no ETA; a quest with no credit for 25 minutes is skipped. Auto
// claims use the paced claim queue, and game data that changes a stand-in is
// announced again.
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

function gameQuest(id, appId, appName) {
  return {
    id,
    config: {
      messages: { questName: 'Play ' + appName },
      rewards: [{ orbQuantity: 30 }],
      application: { id: appId, name: appName },
      taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 1800, applications: [{ id: appId }] } } },
    },
    userStatus: { enrolledAt: new Date(Date.now() - 60000).toISOString(), progress: { PLAY_ON_DESKTOP: { value: 0 } } },
  };
}

function fakeMods(api) {
  const events = [];
  return {
    events,
    mods: {
      questStore: {},
      runStore: { getRunningGames: () => [] },
      dispatcher: { dispatch: (payload) => events.push(payload) },
      userStore: { getCurrentUser: () => ({ id: 'u1' }) },
      chanStore: { getSortedPrivateChannels: () => [{ id: 'dm1' }] },
      ...(api ? { api } : {}),
    },
  };
}

(async () => {
  assert.equal(version, '4.61.0', 'the package carries the new version');

  // ---- a shared game quest waits its turn ----------------------------------
  const turnPanel = loadPanel([]);
  const turnApi = turnPanel.api;
  turnApi.state.selected.clear();
  turnApi.setQuests([gameQuest('ga', '400', 'Turn Game'), gameQuest('gb', '400', 'Turn Game')]);
  turnApi.state.selected.add('ga');
  turnApi.state.selected.add('gb');
  const turn = fakeMods();
  turnApi.state.mods = turn.mods;
  turnApi.pumpGames(turn.mods);
  const turnQuest = (id) => turnApi.state.quests.find((q) => q.id === id);
  assert.ok(turnApi.gameStall.has('ga') && turnApi.gameStall.has('gb'), 'both quests share the stand-in');
  assert.equal(turnApi.gameStall.get('ga').creditAt, 0, 'a fresh quest has no credit yet');
  assert.equal(turnApi.gameStall.get('gb').creditAt, 0, 'a fresh shared quest has no credit yet');
  assert.equal(turn.events.filter((event) => event.added && event.added.length).length, 1, 'one stand-in is announced for the shared game');

  turnQuest('gb').userStatus.progress = { PLAY_ON_DESKTOP: { value: 60 } };
  turnApi.gameStall.get('ga').at = Date.now() - 200000;
  turnApi.pumpGames(turn.mods);
  assert.ok(!turnApi.blocked.has('ga'), 'a waiting quest is not blocked while the other quest got credit');
  assert.ok(turnApi.gameStall.has('ga'), 'the waiting quest keeps its stall clock');
  assert.ok(turnApi.gameStall.get('gb').creditAt > 0, 'the credited quest records its credit time');
  assert.ok(turnApi.gameStall.get('ga').at > Date.now() - 5000, 'the waiting quest gets a fresh turn clock');
  assert.ok(!turnApi.state.lines.some((line) => /no progress from Discord for Play Turn Game/.test(line.text)), 'no stall line is logged for the waiting quest');
  assert.equal(turnApi.gameWaiting(turnQuest('ga')), true, 'the quest without credit waits its turn');
  assert.equal(turnApi.gameWaiting(turnQuest('gb')), false, 'the quest with credit does not wait');
  turnApi.state.sig = '';
  turnApi.render();
  const metaOf = (id) => turnPanel.document.querySelector('.dqc-card[data-quest="' + id + '"] .dqc-meta').textContent;
  assert.match(metaOf('ga'), /waiting turn/, 'the waiting card says it waits its turn');
  assert.ok(!/left/.test(metaOf('ga')), 'the waiting card shows no ETA');
  assert.ok(/left/.test(metaOf('gb')), 'the credited card keeps its ETA');
  assert.ok(!/waiting turn/.test(metaOf('gb')), 'the credited card does not wait');
  assert.match(turnPanel.document.querySelector('.dqc-card[data-quest="ga"] .dqc-pill').textContent, /RUNNING/, 'the waiting card still shows RUNNING');

  turnQuest('ga').userStatus.progress = { PLAY_ON_DESKTOP: { value: 30 } };
  turnApi.pumpGames(turn.mods);
  assert.equal(turnApi.gameWaiting(turnQuest('ga')), false, 'a quest that got credit stops waiting');
  assert.equal(turnApi.gameWaiting(turnQuest('gb')), true, 'the other shared quest waits its turn now');
  turnApi.state.sig = '';
  turnApi.render();
  assert.ok(!/waiting turn/.test(metaOf('ga')), 'the credited card no longer waits');
  assert.ok(/left/.test(metaOf('ga')), 'the credited card shows its ETA again');
  assert.match(metaOf('gb'), /waiting turn/, 'the other card now says it waits its turn');

  turnApi.gameStall.get('ga').since = Date.now() - turnApi.GAME_CREDIT_MS - 1;
  turnApi.pumpGames(turn.mods);
  assert.ok(turnApi.blocked.has('ga'), 'a quest with no credit for 25 minutes is skipped');
  assert.ok(!turnApi.blocked.has('gb'), 'the other shared quest keeps running');
  assert.ok(!turnApi.gameStall.has('ga') && turnApi.gameStall.has('gb'), 'the skipped quest leaves the stall map');
  assert.ok(turnApi.state.lines.some((line) => line.text === 'no progress from Discord for Play Turn Game in 25 min · skipped'), 'the 25 minute limit is logged');
  assert.ok(!turn.events.some((event) => event.type === 'RUNNING_GAMES_CHANGE' && event.removed && event.removed.length), 'the shared stand-in stays for the other quest');
  turnPanel.context.__dqc.stop();

  // A quest at its target no longer holds the turn for the other quest.
  const endPanel = loadPanel([]);
  const endApi = endPanel.api;
  endApi.state.selected.clear();
  endApi.setQuests([gameQuest('ea', '401', 'Turn End'), gameQuest('eb', '401', 'Turn End')]);
  endApi.state.selected.add('ea');
  endApi.state.selected.add('eb');
  const end = fakeMods();
  endApi.state.mods = end.mods;
  endApi.pumpGames(end.mods);
  endApi.state.quests.find((q) => q.id === 'eb').userStatus.progress = { PLAY_ON_DESKTOP: { value: 1800 } };
  endApi.pumpGames(end.mods);
  assert.equal(endApi.gameWaiting(endApi.state.quests.find((q) => q.id === 'ea')), false, 'a quest at its target no longer holds the turn');
  endPanel.context.__dqc.stop();

  // ---- game data that changes the stand-in is announced again --------------
  const dataPanel = loadPanel([]);
  const dataApi = dataPanel.api;
  dataApi.state.selected.clear();
  const dataQuest = gameQuest('gd', '410', 'Fallback Name');
  dataApi.setQuests([dataQuest]);
  dataApi.state.selected.add('gd');
  let releaseData;
  const dataReply = new Promise((resolve) => { releaseData = resolve; });
  const dataEvents = [];
  const dataMods = {
    questStore: { quests: [dataQuest], getQuest: () => dataQuest, getQuests: () => [dataQuest] },
    runStore: { getRunningGames: () => [] },
    dispatcher: { dispatch: (payload) => dataEvents.push(payload) },
    userStore: { getCurrentUser: () => ({ id: 'u1' }) },
    api: {
      get: async (opts) => {
        if (opts.url === '/games?game_ids=410') return dataReply;
        if (opts.url === '/games?game_ids=411') return { body: [{ name: 'Cached Game', icon_hash: 'cachedicon', executables: [{ os: 'win32', name: 'cached.exe' }] }] };
        return { body: [] };
      },
      post: async () => ({ body: {} }),
    },
  };
  dataApi.state.mods = dataMods;
  dataApi.setGameLimit(1);
  assert.equal(dataEvents.length, 1, 'the stand-in is announced once at start');
  assert.equal(dataEvents[0].type, 'RUNNING_GAMES_CHANGE', 'the first event is a running games change');
  assert.equal(dataEvents[0].added.length, 1, 'the first announce adds the fallback stand-in');
  assert.equal(dataEvents[0].added[0].name, 'Fallback Name', 'the fallback name is used until the game data arrives');
  assert.equal(dataEvents[0].added[0].exeName, 'FallbackName.exe', 'the fallback exe is used until the game data arrives');
  releaseData({ body: [{ name: 'Real Game', icon_hash: 'realicon', executables: [{ os: 'win32', name: 'win64/real-game.exe' }] }] });
  assert.ok(await until(() => dataEvents.length === 2, 2000), 'the stand-in is announced again when the game data changes it');
  assert.equal(dataEvents[1].type, 'RUNNING_GAMES_CHANGE', 'the second event is a running games change');
  assert.equal(dataEvents[1].added.length, 0, 'the re-announce adds no process');
  assert.equal(dataEvents[1].removed.length, 0, 'the re-announce removes nothing');
  assert.ok(Array.isArray(dataEvents[1].games), 'the re-announce carries the games field');
  assert.equal(dataEvents[0].added[0].name, 'Real Game', 'the live stand-in takes the real game name');
  assert.equal(dataEvents[0].added[0].exeName, 'real-game.exe', 'the live stand-in takes the real game exe');
  assert.equal(dataEvents[0].added[0].icon, 'realicon', 'the live stand-in takes the game icon');

  const cached = await dataApi.loadGameData(dataMods, '411', 'Cached Start');
  assert.equal(cached.name, 'Cached Game', 'the second game data is loaded and cached');
  const cachedQuest = gameQuest('gd2', '411', 'Cached Start');
  dataApi.setQuests([...dataApi.state.quests, cachedQuest]);
  dataApi.state.selected.add('gd2');
  dataApi.setGameLimit(2);
  assert.equal(dataEvents.length, 3, 'a second game announces its stand-in once');
  assert.equal(dataEvents[2].added.length, 1, 'the second game adds its stand-in');
  assert.equal(dataEvents[2].added[0].name, 'Cached Game', 'cached game data is applied before the announce');
  assert.equal(dataEvents[2].added[0].exeName, 'cached.exe', 'cached game exe is applied before the announce');
  await sleep(40);
  assert.equal(dataEvents.length, 3, 'cached game data that changes nothing sends no extra event');
  dataPanel.context.__dqc.stop();

  // ---- auto claims keep the paced claim gap --------------------------------
  const pacePanel = loadPanel([]);
  const paceApi = pacePanel.api;
  pacePanel.context.Math = Object.assign(Object.create(Math), { random: () => 0 });
  const paceActive = {
    id: 'pace-a',
    config: { messages: { questName: 'Still running' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 600 } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: { WATCH_VIDEO: { value: 100 } } },
  };
  const readyOne = {
    id: 'ra',
    config: { messages: { questName: 'Ready A' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: { WATCH_VIDEO: { value: 60 } }, completedAt: new Date().toISOString() },
  };
  const readyTwo = { ...readyOne, id: 'rb', config: { ...readyOne.config, messages: { questName: 'Ready B' } } };
  paceApi.state.running = true;
  paceApi.state.selected.clear();
  paceApi.setQuests([paceActive]);
  const posts = [];
  paceApi.setPost(async (req) => {
    posts.push({ url: req.url, at: Date.now() });
    return { body: { claimed_at: new Date().toISOString(), errors: [] } };
  });
  paceApi.setQuests([paceActive, readyOne, readyTwo]);
  assert.ok(await until(() => posts.length === 1, 1000), 'the first auto claim goes out at once');
  assert.match(posts[0].url, /\/quests\/ra\/claim-reward$/, 'the first ready quest claims first');
  await sleep(500);
  assert.equal(posts.length, 1, 'the second auto claim waits for the action gap');
  assert.ok(await until(() => posts.length === 2, 4000), 'the second auto claim goes out after the gap');
  assert.ok(posts[1].at - posts[0].at >= 2400, 'auto claims keep the paced gap');
  assert.match(posts[1].url, /\/quests\/rb\/claim-reward$/, 'the second ready quest claims after the gap');
  pacePanel.context.__dqc.stop();

  // ---- source pins and line budget -----------------------------------------
  const source = read('discord-quest-completer.js');
  for (const needle of [
    'function gameWaiting',
    'GAME_CREDIT_MS = 1500000',
    'in 25 min · skipped',
    'waiting turn',
    'queueClaim(due[0])',
    'return claim(quest).catch',
    'if (changed && data.known !== false) dispatchGames(mods, [], [])',
    'now - stall.at >= GAME_STALL_MS && !gameWaiting(quest)',
    'if (waiting || stall.wait) { stall.at = now; stall.wait = waiting; }',
  ]) {
    assert.ok(source.includes(needle), 'the built script carries: ' + needle);
  }
  assert.match(read('src/50-lanes.js'), /GAME_CREDIT_MS = 1500000/, 'the game credit limit lives with the lanes');
  assert.match(read('src/50-lanes.js'), /function gameWaiting/, 'the game turn check lives with the lanes');
  assert.match(read('src/40-work.js'), /!gameWaiting\(quest\) && pctOf\(quest\) < 100/, 'a waiting game card shows no ETA');
  assert.match(read('src/40-work.js'), /waiting turn/, 'a waiting game card says it waits its turn');
  assert.match(read('src/40-work.js'), /queueClaim\(due\[0\]\)/, 'auto claims use the paced claim queue');
  assert.match(read('src/45-work-lanes.js'), /return claim\(quest\)\.catch/, 'a queued claim holds the action gap');
  assert.match(read('package.json'), /tools\/round457\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('package.json'), /"test:round457"/, 'the new test has its own npm script');
  assert.match(read('CHANGELOG.md'), /## 4\.57\.0/, 'the changelog names 4.61.0');
  assert.match(read('README.md'), /4\.57\.0/, 'the README names 4.61.0');
  assert.match(read('docs/VERIFY.md'), /4\.57\.0/, 'VERIFY has the 4.61.0 steps');
  assert.match(read('docs/ROUND87.md'), /Round 87 research/, 'ROUND87 has the round research');
  const lines = source.split('\n').length - 1;
  assert.ok(BUDGET - lines >= 25, 'the paste build keeps 25 free lines: ' + lines);

  console.log('round457: shared game turn, 25 minute credit limit, auto claim pacing and game data re-announce pass');
})().catch((err) => { console.error(err); process.exit(1); });
