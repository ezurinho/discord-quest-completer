'use strict';

// 4.51.0: DOM quests get their public config, activity quests show DONE and
// RUNNING and only beat when joined, joins and claims wait for the last
// request, claim history keeps the real claimed time and Orbs, game data
// retries after a failed read, and the balance falls back to v9.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel } = require('./panel-harness');
const { version } = require('../package.json');
const BUDGET = require('./budget');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const HOUR = 3600000;

function videoQuest(id, extra = {}) {
  return {
    id,
    config: {
      messages: { questName: 'Watch ' + id },
      rewards: [{ orbQuantity: 10 }],
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } },
    },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: { WATCH_VIDEO: { value: 0 } } },
    ...extra,
  };
}

function activityQuest(id, status = {}) {
  return {
    id,
    config: { messages: { questName: 'Join voice ' + id }, taskConfigV2: { tasks: { PLAY_ACTIVITY: { target: 100, applications: [{ id: '777' }] } } } },
    userStatus: { enrolledAt: new Date().toISOString(), progress: { PLAY_ACTIVITY: { value: 0 } }, ...status },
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

(async () => {
  assert.equal(version, '4.51.0', 'the package carries the new version');

  // ---- public quest config fills a DOM card --------------------------------
  const cfgPanel = loadPanel([]);
  const cfgApi = cfgPanel.api;
  const future = new Date(Date.now() + 48 * HOUR).toISOString();
  const past = new Date(Date.now() - HOUR).toISOString();
  const publicConfig = {
    id: 'dom1',
    messages: { quest_name: 'Ragnarok Zero' },
    starts_at: past,
    expires_at: future,
    application: { id: '545', name: 'Discord' },
    task_config_v2: { tasks: { WATCH_VIDEO: { target: 21 }, WATCH_VIDEO_ON_MOBILE: { target: 21 } } },
    rewards_config: { assignment_method: 1, rewards: [{ type: 4, orb_quantity: 200, premium_orb_quantity: 240 }], rewards_expire_at: future },
  };
  const cfgCalls = [];
  cfgPanel.context.fetch = async (url, opts) => {
    cfgCalls.push({ url, opts });
    if (url === '/api/v9/quests/dom1') return { ok: false, status: 404 };
    if (url === '/api/v10/quests/dom1') return { ok: true, json: async () => publicConfig };
    return { ok: false, status: 404 };
  };
  const cfg = await cfgApi.fetchQuestConfig('dom1');
  assert.equal(cfgCalls.length, 2, 'the public config tries v9 and v10');
  assert.equal(cfgCalls[0].url, '/api/v9/quests/dom1', 'the public config uses the quest config endpoint');
  assert.equal(cfgCalls[0].opts.credentials, 'omit', 'the public config sends no cookies');
  assert.equal(cfgCalls[0].opts.cache, 'no-store', 'the public config is not cached');
  assert.equal(cfg.messages.quest_name, 'Ragnarok Zero', 'the public config is read');
  await cfgApi.fetchQuestConfig('dom1');
  assert.equal(cfgCalls.length, 2, 'a public config is cached');

  const domQuest = { id: 'dom1', config: { messages: { questName: 'Card title' } }, userStatus: {}, fromDom: true };
  const enriched = await cfgApi.enrichQuests([domQuest]);
  assert.equal(enriched.length, 1, 'the enriched list keeps the quest');
  assert.equal(cfgApi.taskOf(enriched[0]).name, 'Ragnarok Zero', 'the public config gives the real name');
  assert.equal(cfgApi.taskOf(enriched[0]).target, 21, 'the public config gives the task target');
  assert.equal(cfgApi.orbsOf(enriched[0]), 200, 'the public config gives the base Orbs');
  assert.equal(cfgApi.nitroOrbsOf(enriched[0]), 240, 'the public config gives the Nitro Orbs');
  assert.ok(cfgApi.claimByAt(enriched[0]) > Date.now(), 'the public config gives the claim deadline');

  const domPanel = loadPanel([]);
  const domApi = domPanel.api;
  const dom2 = { id: 'dom2', config: { messages: { questName: 'Card title' } }, userStatus: {}, fromDom: true };
  domApi.setQuests([dom2]);
  domPanel.context.fetch = async (url) => {
    if (url === '/api/v9/quests/dom2') return { ok: false, status: 404 };
    if (url === '/api/v10/quests/dom2') return { ok: true, json: async () => ({ ...publicConfig, id: 'dom2' }) };
    return { ok: false, status: 404 };
  };
  assert.equal(await domApi.enrichDomQuests(), 1, 'the DOM quest is enriched in place');
  assert.equal(domApi.taskOf(domApi.state.quests[0]).name, 'Ragnarok Zero', 'the DOM quest gets the real name');
  assert.match(domPanel.document.querySelector('.dqc-card[data-quest="dom2"] .dqc-meta').textContent, /200 Orbs/, 'the DOM card shows the real reward');

  const retryCfg = loadPanel([]);
  let retryCfgCalls = 0;
  retryCfg.context.fetch = async (url) => {
    retryCfgCalls += 1;
    if (retryCfgCalls <= 2) return { ok: false, status: 500 };
    return { ok: true, json: async () => ({ ...publicConfig, id: 'dom3' }) };
  };
  assert.equal(await retryCfg.api.fetchQuestConfig('dom3'), null, 'a failed public config read returns null');
  assert.ok(await retryCfg.api.fetchQuestConfig('dom3'), 'a failed public config read is retried');
  assert.equal(retryCfgCalls, 3, 'the retry asks the endpoint again');

  const loadPanel2 = loadPanel([]);
  const card = loadPanel2.document.createElement('div');
  card.setAttribute('data-quest-id', 'dom4');
  card.textContent = 'Card title';
  loadPanel2.document.body.appendChild(card);
  loadPanel2.context.fetch = async (url) => {
    if (url === '/api/v9/quests/@me') return { ok: false, status: 401 };
    if (url === '/api/v10/quests/@me') return { ok: true, json: async () => ({ quests: [] }) };
    if (url === '/api/v9/quests/dom4') return { ok: false, status: 404 };
    if (url === '/api/v10/quests/dom4') return { ok: true, json: async () => ({ ...publicConfig, id: 'dom4' }) };
    return { ok: false, status: 404 };
  };
  const loaded = await loadPanel2.api.loadQuests({});
  assert.equal(loaded.length, 1, 'loadQuests keeps the DOM quest');
  assert.equal(loadPanel2.api.taskOf(loaded[0]).name, 'Ragnarok Zero', 'loadQuests enriches the DOM quest');

  // ---- activity quests show DONE, RUNNING and only beat when joined --------
  const donePanel = loadPanel([]);
  const doneApi = donePanel.api;
  const doneAct = activityQuest('doneAct', { completedAt: new Date().toISOString(), claimedAt: new Date().toISOString(), progress: { PLAY_ACTIVITY: { value: 100 } } });
  doneApi.setQuests([doneAct]);
  assert.equal(donePanel.document.querySelector('.dqc-card[data-quest="doneAct"] .dqc-pill').textContent, 'DONE', 'a done activity shows DONE without a voice key');
  doneApi.blocked.add('doneAct');
  doneApi.render();
  assert.equal(donePanel.document.querySelector('.dqc-card[data-quest="doneAct"] .dqc-pill').textContent, 'DONE', 'a blocked done activity still shows DONE');

  const readyPanel = loadPanel([]);
  const readyAct = activityQuest('readyAct', { completedAt: new Date().toISOString(), progress: { PLAY_ACTIVITY: { value: 100 } } });
  readyPanel.api.setQuests([readyAct]);
  assert.equal(readyPanel.document.querySelector('.dqc-card[data-quest="readyAct"] .dqc-pill').textContent, 'CLAIM', 'a done unclaimed activity shows CLAIM');

  const runPanel = loadPanel([]);
  const runApi = runPanel.api;
  const runAct = activityQuest('runAct');
  runApi.setQuests([runAct]);
  runApi.state.selected.add('runAct');
  runApi.state.key = 'guild:g1:vc1:u1';
  runApi.state.mods = fakeVoiceMods();
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  runApi.setPost(async () => pending);
  const beatPromise = runApi.beat(runAct);
  await sleep(20);
  runApi.render();
  assert.equal(runPanel.document.querySelector('.dqc-card[data-quest="runAct"] .dqc-pill').textContent, 'RUNNING', 'a beating activity shows RUNNING');
  release({ body: { progress: { PLAY_ACTIVITY: { value: 100 } } } });
  await beatPromise;

  const pausePanel = loadPanel([]);
  const pauseApi = pausePanel.api;
  const pauseAct = activityQuest('pauseAct');
  pauseApi.setQuests([pauseAct]);
  pauseApi.state.selected.add('pauseAct');
  pauseApi.state.key = 'guild:g1:vc1:u1';
  pauseApi.state.mods = fakeVoiceMods();
  pauseApi.togglePause('pauseAct');
  let pauseCalls = 0;
  pauseApi.setPost(async () => { pauseCalls += 1; return { body: {} }; });
  await pauseApi.beat(pauseAct);
  assert.equal(pauseCalls, 0, 'a paused activity sends no heartbeat');

  const unjoinedPanel = loadPanel([]);
  const unjoinedApi = unjoinedPanel.api;
  const unjoinedAct = activityQuest('unjoinedAct', { enrolledAt: undefined });
  unjoinedApi.setQuests([unjoinedAct]);
  unjoinedApi.state.selected.add('unjoinedAct');
  unjoinedApi.state.key = 'guild:g1:vc1:u1';
  unjoinedApi.state.mods = fakeVoiceMods();
  let unjoinedCalls = 0;
  unjoinedApi.setPost(async () => { unjoinedCalls += 1; return { body: {} }; });
  await unjoinedApi.beat(unjoinedAct);
  assert.equal(unjoinedCalls, 0, 'an unjoined activity sends no heartbeat');

  // ---- joins wait for the last request before the gap ----------------------
  const pacePanel = loadPanel([videoQuest('p1', { userStatus: {} }), videoQuest('p2', { userStatus: {} })]);
  const paceApi = pacePanel.api;
  paceApi.state.selected.add('p1');
  paceApi.state.selected.add('p2');
  pacePanel.context.Math = Object.assign(Object.create(Math), { random: () => 0 });
  const paceEvents = [];
  let releaseFirst;
  const firstPending = new Promise((resolve) => { releaseFirst = resolve; });
  paceApi.setPost(async (req) => {
    paceEvents.push({ url: req.url, at: Date.now() });
    if (paceEvents.length === 1) return firstPending;
    return { body: {} };
  });
  paceApi.queueJoin(paceApi.state.quests.find((q) => q.id === 'p1'), paceApi.taskOf(paceApi.state.quests.find((q) => q.id === 'p1')));
  paceApi.queueJoin(paceApi.state.quests.find((q) => q.id === 'p2'), paceApi.taskOf(paceApi.state.quests.find((q) => q.id === 'p2')));
  await sleep(100);
  assert.equal(paceEvents.length, 1, 'the second join waits for the first request to finish');
  releaseFirst({ body: {} });
  for (let i = 0; i < 90 && paceEvents.length < 2; i += 1) await sleep(50);
  assert.equal(paceEvents.length, 2, 'the second join goes out after the gap');
  assert.ok(paceEvents[1].at - paceEvents[0].at >= 2500, 'the second join waits the gap after the first finishes');

  // ---- claim history keeps the real claimed time and Orbs ------------------
  const histPanel = loadPanel([videoQuest('h1')]);
  const histApi = histPanel.api;
  histApi.state.account = 'u1';
  histApi.state.selected.add('h1');
  histApi.setPost(async () => ({ body: { claimed_at: '2026-01-05T00:00:00Z', errors: [] } }));
  histApi.queueClaim(histApi.state.quests[0]);
  await sleep(250);
  const histSaved = JSON.parse(histPanel.context.localStorage.getItem('dqc-history:u1') || '[]');
  assert.equal(histSaved.length, 1, 'the claim is saved to history');
  assert.equal(histSaved[0].at, Date.parse('2026-01-05T00:00:00Z'), 'history keeps the claimed time from the reply');
  assert.equal(histSaved[0].orbs, 10, 'history keeps the claimed Orbs');

  const freshPanel = loadPanel([videoQuest('f1')]);
  const freshApi = freshPanel.api;
  freshApi.state.account = 'u1';
  freshApi.state.selected.add('f1');
  const freshQuest = { id: 'f1', config: videoQuest('f1').config, userStatus: { claimedAt: '2026-01-06T00:00:00Z', orbQuantityClaimed: 240, progress: { WATCH_VIDEO: { value: 60 } } } };
  freshApi.state.mods = { questStore: { quests: [freshQuest] } };
  freshApi.setPost(async () => ({ body: { claimed_at: null, errors: [{ message: 'not ready' }] } }));
  freshApi.queueClaim(freshApi.state.quests[0]);
  await sleep(3400);
  const freshSaved = JSON.parse(freshPanel.context.localStorage.getItem('dqc-history:u1') || '[]');
  assert.equal(freshSaved.length, 1, 'the fresh claim is saved to history');
  assert.equal(freshSaved[0].orbs, 240, 'history keeps the claimed Orbs from the fresh status');
  assert.equal(freshSaved[0].at, Date.parse('2026-01-06T00:00:00Z'), 'history keeps the fresh claimed time');

  // ---- reply status merges progress keys -----------------------------------
  const mergePanel = loadPanel([]);
  const mergeApi = mergePanel.api;
  const mergeQuest = { id: 'm1', config: { taskConfigV2: { join_operator: 'or', tasks: { WATCH_VIDEO: { target: 60 }, WATCH_VIDEO_ON_MOBILE: { target: 60 } } } }, userStatus: { progress: { WATCH_VIDEO: { value: 10 }, WATCH_VIDEO_ON_MOBILE: { value: 45 } } } };
  mergeApi.mergeStatus(mergeQuest, { progress: { WATCH_VIDEO: { value: 20 } } });
  assert.equal(mergeQuest.userStatus.progress.WATCH_VIDEO.value, 20, 'the reply updates its own key');
  assert.equal(mergeQuest.userStatus.progress.WATCH_VIDEO_ON_MOBILE.value, 45, 'the reply keeps the other progress key');
  assert.equal(mergeApi.questValue(mergeQuest, 'WATCH_VIDEO'), 45, 'the OR quest keeps the best progress');
  const mapQuest = { id: 'm2', config: mergeQuest.config, userStatus: { progress: new Map([['WATCH_VIDEO', { value: 10 }], ['WATCH_VIDEO_ON_MOBILE', { value: 45 }]]) } };
  mergeApi.mergeStatus(mapQuest, { progress: new Map([['WATCH_VIDEO', { value: 20 }]]) });
  assert.equal(mapQuest.userStatus.progress.get('WATCH_VIDEO').value, 20, 'a Map reply updates its own key');
  assert.equal(mapQuest.userStatus.progress.get('WATCH_VIDEO_ON_MOBILE').value, 45, 'a Map reply keeps the other key');

  // ---- game data falls back and retries after a failed read ----------------
  const marvel = { name: 'Marvel Rivals', icon: 'iconhash', executables: [{ os: 'win32', name: 'Marvel Rivals/win64/marvel.exe' }] };
  const gamePanel = loadPanel([]);
  const gameCalls = [];
  gamePanel.context.fetch = async (url) => {
    gameCalls.push(url);
    if (url.indexOf('/v9/') >= 0) return { ok: false, status: 401 };
    return { ok: true, json: async () => [marvel] };
  };
  const gameData = await gamePanel.api.loadGameData({ api: { get: async () => ({ status: 401 }) } }, '900', 'Fallback');
  assert.equal(gameData.name, 'Marvel Rivals', 'a failed client API read falls back to the web game data');
  assert.equal(gameCalls.length, 2, 'the web game data tries v9 and v10');
  assert.equal(gameCalls[0], '/api/v9/applications/public?application_ids=900', 'the web game data uses the public app endpoint');

  const retryGame = loadPanel([]);
  let retryGameCalls = 0;
  retryGame.context.fetch = async () => {
    retryGameCalls += 1;
    if (retryGameCalls <= 2) return { ok: false, status: 500 };
    return { ok: true, json: async () => [marvel] };
  };
  assert.equal(await retryGame.api.loadGameData({}, '901', 'Fallback'), null, 'a failed game data read returns null');
  const retryData = await retryGame.api.loadGameData({}, '901', 'Fallback');
  assert.equal(retryData.name, 'Marvel Rivals', 'a failed game data read is retried');
  assert.equal(retryGameCalls, 3, 'the retry asks the endpoint again');

  // ---- balance falls back to v9 and to the web read ------------------------
  const balPanel = loadPanel([]);
  const balUrls = [];
  balPanel.api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u1' }) }, api: { get: async () => { throw new Error('api down'); } } };
  balPanel.context.fetch = async (url) => {
    balUrls.push(url);
    if (url.indexOf('/v10/') >= 0) return { ok: false, status: 401 };
    return { ok: true, json: async () => ({ balance: 321 }) };
  };
  assert.equal(await balPanel.api.refreshBalance(true), 321, 'the balance falls back to v9');
  assert.equal(balUrls[0], '/api/v10/users/@me/virtual-currency/balance', 'the balance tries v10 first');
  assert.equal(balUrls[1], '/api/v9/users/@me/virtual-currency/balance', 'the balance tries v9 next');

  // ---- setup check counts API-loaded quests --------------------------------
  const docPanel = loadPanel([]);
  docPanel.api.state.account = 'u1';
  docPanel.api.state.mods = { api: { get: async () => ({ body: { quests: [] } }) } };
  docPanel.document.querySelector('#dqc-doctor-open').click();
  const docText = docPanel.document.querySelector('[data-doctor]').textContent;
  assert.match(docText, /Quest data0 quests loaded/, 'the setup check counts API-loaded quests');
  assert.ok(!docText.includes('Open the Quests page once.'), 'the setup check does not ask for the Quests page when the API works');

  // ---- claimed rows fall back to the quest end date ------------------------
  const claimedPanel = loadPanel([]);
  const claimedRows = await claimedPanel.api.claimedQuests({ api: { get: async () => ({ body: { quests: [{ id: 'old1', config: { messages: { quest_name: 'Old claim' }, rewards: [{ orb_quantity: 50 }], expires_at: '2026-01-01T00:00:00Z' }, user_status: null }] } }) } });
  assert.equal(claimedRows.length, 1, 'the claimed row is read');
  assert.equal(claimedRows[0].at, Date.parse('2026-01-01T00:00:00Z'), 'a claimed row without claimed_at uses the quest end date');
  assert.equal(claimedRows[0].orbs, 50, 'the claimed row keeps its Orbs');

  // ---- claim outcome carries the claimed time ------------------------------
  assert.equal(claimedPanel.api.claimOutcome({ body: { claimed_at: '2026-01-05T00:00:00Z', errors: [] } }).at, '2026-01-05T00:00:00Z', 'the claim outcome carries claimed_at');
  assert.equal(claimedPanel.api.claimOutcome({ body: { errors: [{ message: 'nope' }] } }).ok, false, 'a reward error is not a claim');

  // ---- source pins and line budget -----------------------------------------
  const source = read('discord-quest-completer.js');
  for (const needle of ['function fetchQuestConfig', 'function enrichQuests', 'function enrichDomQuests', "credentials: 'omit'", 'await row.run()', 'beating.has(quest.id)', 'Boolean(quest.userStatus && quest.userStatus.enrolledAt)', 'no client API · cannot send progress', 'Date.parse(claimedAt) || Date.now()', 'gameDataCache.delete(id)', "for (const ver of ['v10', 'v9'])", 'state.key = streamKey(mods)', 'return enrichQuests(']) {
    assert.ok(source.includes(needle), 'the built script carries: ' + needle);
  }
  const clientSrc = read('src/20-client.js');
  assert.match(clientSrc, /function fetchQuestConfig\(id\)/, 'the public config fetch lives in the client helpers');
  assert.match(clientSrc, /function enrichQuests\(list\)/, 'the quest enrichment lives in the client helpers');
  assert.match(clientSrc, /function enrichDomQuests\(\)/, 'the DOM enrichment lives in the client helpers');
  assert.match(read('src/40-work.js'), /beating\.has\(quest\.id\)/, 'a beating activity shows RUNNING');
  assert.match(read('src/45-work-lanes.js'), /await row\.run\(\)/, 'the action queue waits for the last request');
  assert.match(read('src/45-work-lanes.js'), /Boolean\(quest\.userStatus && quest\.userStatus\.enrolledAt\)/, 'only a joined activity beats');
  assert.match(read('src/50-lanes.js'), /no client API · cannot send progress/, 'Start stops with a clear line when the client API is missing');
  assert.match(read('src/30-panel.js'), /for \(const ver of \['v10', 'v9'\]\)/, 'the balance falls back to v9');
  assert.match(read('package.json'), /tools\/round445\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.51\.0/, 'the changelog names 4.51.0');
  assert.match(read('README.md'), /4\.51\.0/, 'the README names 4.51.0');
  assert.match(read('docs/VERIFY.md'), /4\.51\.0/, 'VERIFY has the 4.51.0 steps');
  const lines = source.split('\n').length - 1;
  assert.ok(BUDGET - lines >= 25, 'the paste build keeps 25 free lines: ' + lines);

  console.log('round445: public quest config, activity lane, paced actions, claim history, game data retry, balance fallback and setup check pass');
})().catch((err) => { console.error(err); process.exit(1); });
