'use strict';

// 4.48.0: the module scan picks the largest webpack runtime and falls back to
// Vencord, a claim captcha is named and not retried, a game quest with no
// progress for 3 minutes closes its stand-in, details show the game title,
// and a skipped quest says so in its pill tooltip.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel } = require('./panel-harness');
const { version } = require('../package.json');
const BUDGET = require('./budget');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const questStoreExport = { A: { getQuest() {}, getQuests() {}, quests: new Map() } };
const apiExport = { Bo: { get() {}, post() {}, put() {}, patch() {}, del() {} } };

function doneQuest(id, name) {
  return {
    id,
    config: {
      messages: { questName: name },
      rewards: [{ orbQuantity: 10 }],
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } },
    },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', completedAt: '2026-01-02T00:00:00Z', progress: { WATCH_VIDEO: { value: 60 } } },
  };
}

function gameQuest(id, progress, appId = '555') {
  return {
    id,
    config: {
      messages: { questName: 'Play ' + id },
      rewards: [{ orbQuantity: 20 }],
      taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 900, applications: [{ id: appId }] } } },
    },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress },
  };
}

function fakeMods(events) {
  const runStore = { getRunningGames: () => [], getGameForPID: () => null, getVisibleGame: () => null, getVisibleRunningGames: () => [], getCandidateGames: () => [], getRunningDiscordApplicationIds: () => new Set() };
  return { runStore, dispatcher: { dispatch: (payload) => events.push(payload) }, questStore: { quests: new Map(), getQuest() {}, getQuests() {} } };
}

(async () => {
  assert.equal(version, '4.48.0', 'the package carries the new version');

  const panel = loadPanel([]);
  const { api, context } = panel;

  // ---- module scan: largest runtime, Vencord fallback, none ----------------
  delete context.webpackChunkdiscord_app;
  delete context.Vencord;
  assert.equal(api.allModules().length, 0, 'no webpack and no Vencord reads no modules');
  assert.equal(api.moduleSource(), 'none', 'the source is none');

  context.webpackChunkdiscord_app = {
    push: (arr) => {
      arr[2]({ c: { 1: { exports: { X: 1 } } } });
      arr[2]({ c: { 1: { exports: questStoreExport }, 2: { exports: apiExport } } });
      return 0;
    },
    pop: () => {},
  };
  assert.equal(api.allModules().length, 2, 'the largest webpack runtime wins');
  assert.equal(api.moduleSource(), 'native', 'the source is native');
  assert.ok(api.modules().questStore, 'the quest store is found in the largest runtime');
  assert.ok(api.modules().api, 'the API is found in the largest runtime');

  context.webpackChunkdiscord_app = { push: () => ({ c: { 1: { exports: questStoreExport } } }), pop: () => {} };
  assert.equal(api.allModules().length, 1, 'a push that returns the require still works');
  assert.equal(api.moduleSource(), 'native', 'the returned require counts as native');

  delete context.webpackChunkdiscord_app;
  context.Vencord = { Webpack: { cache: { 1: { exports: questStoreExport }, 2: { exports: apiExport } } } };
  assert.equal(api.allModules().length, 2, 'the Vencord cache is read when webpack is missing');
  assert.equal(api.moduleSource(), 'vencord', 'the source is vencord');
  assert.ok(api.modules().questStore, 'the quest store is found through Vencord');
  assert.ok(api.modules().api, 'the API is found through Vencord');

  context.Vencord = { Webpack: { wreq: { c: { 1: { exports: apiExport } } } } };
  assert.equal(api.allModules().length, 1, 'the Vencord raw require cache is read too');
  assert.equal(api.moduleSource(), 'vencord', 'the raw require counts as vencord');
  assert.ok(api.modules().api, 'the API is found through the raw require');

  delete context.Vencord;
  assert.equal(api.allModules().length, 0, 'no webpack and no Vencord reads no modules again');
  assert.equal(api.moduleSource(), 'none', 'the source returns to none');

  // ---- diagnose names the module source and the Phoenix hint --------------
  const nonePanel = loadPanel([]);
  delete nonePanel.context.webpackChunkdiscord_app;
  delete nonePanel.context.Vencord;
  nonePanel.api.state.mods = null;
  nonePanel.document.querySelector('#dqc-diag').click();
  assert.ok(nonePanel.api.state.lines.some((line) => line.text === 'diagnose: modules none'), 'diagnose names the module source');
  assert.ok(nonePanel.api.state.lines.some((line) => line.text === 'diagnose: no quest store · Discord Phoenix has no webpack · use the Electron client or the web userscript'), 'diagnose names the Phoenix hint');

  const nativePanel = loadPanel([]);
  nativePanel.context.webpackChunkdiscord_app = { push: (arr) => { arr[2]({ c: { 1: { exports: questStoreExport } } }); return 0; }, pop: () => {} };
  nativePanel.api.state.mods = null;
  nativePanel.document.querySelector('#dqc-diag').click();
  assert.ok(nativePanel.api.state.lines.some((line) => line.text === 'diagnose: modules native'), 'diagnose names the native source');
  assert.ok(nativePanel.api.state.lines.some((line) => line.text === 'diagnose: 0 quests · 0 video · 0 game · 0 other · 0 joined · 0 done'), 'diagnose reads the quest store');

  const vencordPanel = loadPanel([]);
  delete vencordPanel.context.webpackChunkdiscord_app;
  vencordPanel.context.Vencord = { Webpack: { cache: { 1: { exports: questStoreExport } } } };
  vencordPanel.api.state.mods = null;
  vencordPanel.document.querySelector('#dqc-diag').click();
  assert.ok(vencordPanel.api.state.lines.some((line) => line.text === 'diagnose: modules vencord'), 'diagnose names the Vencord source');

  // ---- a claim captcha is named and not retried ---------------------------
  const capPanel = loadPanel([doneQuest('cap1', 'Captcha quest')]);
  const capApi = capPanel.api;
  capApi.state.selected.add('cap1');
  let capPosts = 0;
  capApi.setPost(async () => { capPosts += 1; throw { status: 400, body: { captcha_key: ['invalid'], captcha_sitekey: 'abc' } }; });
  capApi.queueClaim(capApi.state.quests[0]);
  await sleep(250);
  assert.equal(capPosts, 1, 'a captcha claim is not retried');
  assert.ok(capApi.state.lines.some((line) => line.text === 'claim needs the captcha for Captcha quest · claim it in the Discord Quests tab'), 'the captcha line is logged');
  assert.equal(capApi.state.journal.get('cap1').state, 'failed', 'the captcha claim is saved as failed');
  assert.equal(capPanel.document.querySelector('.dqc-card[data-quest="cap1"] .dqc-pill').textContent, 'CLAIM', 'the card keeps the CLAIM pill');

  const sitePanel = loadPanel([doneQuest('cap2', 'Site key quest')]);
  const siteApi = sitePanel.api;
  siteApi.state.selected.add('cap2');
  let sitePosts = 0;
  siteApi.setPost(async () => { sitePosts += 1; throw { status: 400, body: { captcha_sitekey: 'abc' } }; });
  siteApi.queueClaim(siteApi.state.quests[0]);
  await sleep(250);
  assert.equal(sitePosts, 1, 'a site key captcha is not retried');
  assert.ok(siteApi.state.lines.some((line) => line.text === 'claim needs the captcha for Site key quest · claim it in the Discord Quests tab'), 'a site key alone names the captcha');

  // ---- a stalled game quest closes its stand-in ---------------------------
  const gamePanel = loadPanel([gameQuest('g1', {})]);
  const gameApi = gamePanel.api;
  gameApi.state.selected.add('g1');
  const events = [];
  const mods = fakeMods(events);
  gameApi.state.mods = mods;
  gameApi.pumpGames(mods);
  assert.ok(gameApi.state.lines.some((line) => line.text === 'game started: Play g1'), 'the game quest starts');
  assert.ok(gameApi.gameStall.has('g1'), 'the stall clock starts with the stand-in');
  assert.equal(gameApi.gameStall.get('g1').value, 0, 'the stall clock starts at the current progress');
  assert.ok(events.some((event) => event.type === 'RUNNING_GAMES_CHANGE' && event.added && event.added.length), 'the stand-in is announced');

  gameApi.state.quests[0].userStatus.progress = { PLAY_ON_DESKTOP: { value: 60 } };
  gameApi.gameStall.get('g1').at = Date.now() - 200000;
  gameApi.pumpGames(mods);
  assert.ok(!gameApi.blocked.has('g1'), 'progress resets the stall clock');
  assert.equal(gameApi.gameStall.get('g1').value, 60, 'the stall clock follows the new progress');
  assert.ok(Date.now() - gameApi.gameStall.get('g1').at < 5000, 'the stall clock is fresh after progress');

  gameApi.gameStall.get('g1').at = Date.now() - 200000;
  gameApi.pumpGames(mods);
  assert.ok(gameApi.blocked.has('g1'), 'a stalled game quest is blocked');
  assert.ok(!gameApi.gameStall.has('g1'), 'the stalled quest leaves the stall map');
  assert.ok(gameApi.state.lines.some((line) => line.text === 'no progress from Discord for Play g1 · game closed'), 'the stall line is logged');
  assert.ok(events.some((event) => event.type === 'RUNNING_GAMES_CHANGE' && event.removed && event.removed.length), 'the stand-in is removed');
  gameApi.render();
  const stalledPill = gamePanel.document.querySelector('.dqc-card[data-quest="g1"] .dqc-pill');
  assert.equal(stalledPill.textContent, 'UNAVAILABLE', 'the stalled card says UNAVAILABLE');
  assert.equal(stalledPill.getAttribute('title'), 'This quest is skipped for now', 'the stalled card explains the skip');

  // A quest already at its target is not stalled.
  const targetPanel = loadPanel([gameQuest('g2', { PLAY_ON_DESKTOP: { value: 900 } })]);
  const targetApi = targetPanel.api;
  targetApi.state.selected.add('g2');
  const targetEvents = [];
  const targetMods = fakeMods(targetEvents);
  targetApi.state.mods = targetMods;
  targetApi.pumpGames(targetMods);
  targetApi.gameStall.get('g2').at = Date.now() - 200000;
  targetApi.pumpGames(targetMods);
  assert.ok(!targetApi.blocked.has('g2'), 'a quest at its target is not stalled');
  assert.ok(targetApi.gameStall.has('g2'), 'a quest at its target keeps its stand-in');

  // A shared stand-in stays while another quest on the same game still wants it.
  const sharedPanel = loadPanel([gameQuest('s1', {}), gameQuest('s2', {})]);
  const sharedApi = sharedPanel.api;
  sharedApi.state.selected.add('s1');
  sharedApi.state.selected.add('s2');
  const sharedEvents = [];
  const sharedMods = fakeMods(sharedEvents);
  sharedApi.state.mods = sharedMods;
  sharedApi.pumpGames(sharedMods);
  assert.ok(sharedApi.gameStall.has('s1') && sharedApi.gameStall.has('s2'), 'both quests share the stand-in');
  sharedApi.gameStall.get('s1').at = Date.now() - 200000;
  sharedApi.pumpGames(sharedMods);
  assert.ok(sharedApi.blocked.has('s1'), 'the stalled quest is blocked');
  assert.ok(sharedApi.gameStall.has('s2'), 'the other quest keeps its stall clock');
  assert.ok(!sharedEvents.some((event) => event.type === 'RUNNING_GAMES_CHANGE' && event.removed && event.removed.length), 'the shared stand-in stays for the other quest');

  // ---- details show the game title ----------------------------------------
  const details = (config) => api.questDetails({ id: 'd1', config, userStatus: {} });
  const videoDetails = details({ messages: { questName: 'Wuthering Waves Trailer', game_title: 'Wuthering Waves' }, application: { id: '1', name: 'Discord' }, rewards: [{ orbQuantity: 100 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } });
  assert.match(videoDetails, /game Wuthering Waves/, 'details show the game title');
  assert.ok(!videoDetails.includes('app Discord'), 'details drop the Discord app name when a game title is there');
  const sameName = details({ messages: { questName: 'Welcome to Motorfest!', game_title: 'The Crew Motorfest' }, application: { id: '2', name: 'The Crew: Motorfest' }, rewards: [{ orbQuantity: 100 }], taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 60, applications: [{ id: '2' }] } } } });
  assert.match(sameName, /app The Crew: Motorfest/, 'a real app name stays in details');
  assert.ok(!sameName.includes('game The Crew Motorfest'), 'a game title that matches the app name is not repeated');
  const prodApp = details({ messages: { questName: 'Werwulf', game_title: 'In Theaters Christmas Day' }, application: { id: '3', name: '[Prod] Full-moon' }, rewards: [{ orbQuantity: 700 }], taskConfigV2: { tasks: { ACHIEVEMENT_IN_ACTIVITY: { target: 1 } } } });
  assert.match(prodApp, /game In Theaters Christmas Day/, 'a test app name is replaced by the game title');
  assert.ok(!prodApp.includes('[Prod]'), 'the test app name is hidden');
  const sameTask = details({ messages: { questName: 'Ragnarok Zero: Americas', game_title: 'Ragnarok Zero: Americas' }, application: { id: '4', name: 'Discord' }, rewards: [{ orbQuantity: 200 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } });
  assert.ok(!sameTask.includes('app Discord'), 'the Discord app name is dropped');
  assert.ok(!sameTask.includes('game Ragnarok'), 'a game title that matches the quest name is not repeated');
  const noApp = details({ messages: { questName: 'No app' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } });
  assert.match(noApp, /app unknown/, 'a quest with no app and no game title still says app unknown');
  const camelGame = details({ messages: { questName: 'Camel', gameTitle: 'Camel Game' }, application: { id: '6', name: 'Discord' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } });
  assert.match(camelGame, /game Camel Game/, 'camelCase gameTitle is read');

  // ---- source and artifact pins -------------------------------------------
  const built = read('discord-quest-completer.js');
  const clientSrc = read('src/20-client.js');
  const lanesSrc = read('src/45-work-lanes.js');
  const workSrc = read('src/40-work.js');
  const panelSrc = read('src/50-lanes.js');
  const gameSrc = read('src/50-lanes.js');
  for (const needle of ['Vencord', 'moduleSource', 'captcha_key', 'claim needs the captcha for ', 'no progress from Discord for ', 'GAME_STALL_MS', 'gameStall', 'game_title', 'Discord Phoenix has no webpack', 'This quest is skipped for now']) {
    assert.ok(built.includes(needle), 'the built script carries ' + needle);
  }
  assert.match(clientSrc, /window\.Vencord/, 'the client reads the Vencord Webpack API');
  assert.match(clientSrc, /vc\.cache/, 'the client reads the Vencord cache');
  assert.match(clientSrc, /moduleSource = 'vencord'/, 'the client records the Vencord source');
  assert.match(clientSrc, /Object\.keys\(r\.c\)\.length/, 'the client picks the largest webpack runtime');
  assert.match(lanesSrc, /captcha_key/, 'the claim reads the captcha fields');
  assert.match(lanesSrc, /claim needs the captcha for /, 'the claim names the captcha');
  assert.match(gameSrc, /no progress from Discord for /, 'the game lane names a stall');
  assert.match(lanesSrc, /Discord Phoenix has no webpack/, 'diagnose names Phoenix');
  assert.match(gameSrc, /GAME_STALL_MS = 180000/, 'the game stall window is 3 minutes');
  assert.match(gameSrc, /gameStall\.set/, 'the game lane tracks the stall clock');
  assert.match(workSrc, /game_title/, 'details read the game title');
  assert.match(workSrc, /This quest is skipped for now/, 'the skipped pill has a clear tooltip');
  assert.match(read('package.json'), /tools\/round440\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.48\.0/, 'the changelog names 4.48.0');
  assert.match(read('README.md'), /4\.48\.0/, 'the README names 4.48.0');
  assert.match(read('docs/VERIFY.md'), /4\.48\.0/, 'VERIFY has the 4.48.0 steps');
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND71.md')), 'the round 71 research doc exists');
  const lines = built.split('\n').length - 1;
  const left = BUDGET - lines;
  assert.ok(left >= 25, 'the paste build keeps at least 25 free lines, has ' + left);

  console.log('round440 ok');
})().catch((err) => { console.error(err); process.exit(1); });
