'use strict';

// 4.55.0: the footer shows a store suspension and an enrolment block, the
// history sync button, reward code fetch and game data fetch work in the web
// userscript without the client API, a claim with no code fetches the code on
// the web, and the copied plan shows the claim deadline.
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

function codeQuest(id = 'code1') {
  return {
    id,
    config: {
      messages: { questName: 'Jetpack code' },
      rewards_config: { rewards: [{ type: 1, messages: { name: 'Orange Buddy Jetpack' } }] },
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } },
    },
    userStatus: { completedAt: '2026-01-02T00:00:00Z', claimedAt: '2026-01-03T00:00:00Z', progress: { WATCH_VIDEO: { value: 60 } } },
  };
}

(async () => {
  assert.equal(version, '4.55.0', 'the package carries the new version');

  // ---- footer shows a store suspension and an enrolment block -------------
  const footPanel = loadPanel([]);
  const footApi = footPanel.api;
  const future = new Date(Date.now() + HOUR).toISOString();
  footApi.state.mods = { questStore: { questAccessSuspendedUntil: future } };
  footApi.render();
  const count = footPanel.document.querySelector('[data-count]');
  assert.match(count.textContent, /QUEST ACCESS SUSPENDED/, 'the footer shows a store suspension');
  assert.match(count.title, /^Quest access suspended until /, 'the footer title names the suspension date');
  footApi.state.mods = { questStore: { questEnrollmentBlockedUntil: future } };
  footApi.render();
  assert.match(count.textContent, /ENROLMENT BLOCKED/, 'the footer shows an enrolment block');
  assert.match(count.title, /^Enrolment blocked until /, 'the footer title names the block date');
  footApi.state.mods = { questStore: {} };
  footApi.render();
  assert.ok(!count.textContent.includes('QUEST ACCESS SUSPENDED'), 'a clear store removes the suspension text');
  assert.ok(!count.textContent.includes('ENROLMENT BLOCKED'), 'a clear store removes the block text');
  assert.equal(count.title, '', 'a clear store clears the footer title');

  // ---- history sync works on the web without the client API ---------------
  const syncPanel = loadPanel([]);
  const syncApi = syncPanel.api;
  syncApi.state.account = 'u1';
  syncApi.state.mods = {};
  const syncCalls = [];
  syncPanel.context.fetch = async (url, opts) => {
    syncCalls.push({ url, opts });
    if (url.indexOf('/v9/') >= 0) return { ok: false, status: 500 };
    return { ok: true, json: async () => ({ quests: [{ id: 'web1', config: { messages: { quest_name: 'Web claimed' }, rewards: [{ orb_quantity: 25 }] }, user_status: { claimed_at: '2026-02-03T00:00:00Z' } }] }) };
  };
  await syncApi.syncHistory();
  assert.equal(syncCalls.length, 2, 'the web history sync tries v9 and v10');
  assert.equal(syncCalls[0].url, '/api/v9/quests/@me/claimed', 'the web history sync uses the claimed endpoint');
  assert.equal(syncCalls[0].opts.credentials, 'include', 'the web history sync sends cookies');
  assert.equal(syncCalls[0].opts.cache, 'no-store', 'the web history sync is not cached');
  assert.ok(syncApi.state.lines.some((line) => line.text === 'history synced: 1 claimed on Discord · 1 new'), 'the web history sync logs the new claim');
  const saved = JSON.parse(syncPanel.context.localStorage.getItem('dqc-history:u1') || '[]');
  assert.equal(saved.length, 1, 'the web history sync saves the claim');
  assert.equal(saved[0].id, 'web1', 'the saved web claim has the right id');

  // ---- reward code fetch works on the web without the client API ----------
  const codePanel = loadPanel([codeQuest('code1')]);
  const codeApi = codePanel.api;
  codeApi.state.mods = {};
  const codeCalls = [];
  codePanel.context.fetch = async (url, opts) => {
    codeCalls.push({ url, opts });
    if (url.indexOf('/v9/') >= 0) return { ok: false, status: 500 };
    return { ok: true, json: async () => ({ code: 'WEB-7' }) };
  };
  await codeApi.fetchRewardCode(codeApi.state.quests[0], true);
  assert.equal(codeCalls.length, 2, 'the web reward code fetch tries v9 and v10');
  assert.equal(codeCalls[0].url, '/api/v9/quests/code1/reward-code', 'the web reward code fetch uses the reward code endpoint');
  assert.equal(codeCalls[0].opts.credentials, 'include', 'the web reward code fetch sends cookies');
  assert.equal(codeCalls[0].opts.cache, 'no-store', 'the web reward code fetch is not cached');
  assert.equal(codeCalls[0].opts.headers.Accept, 'application/json', 'the web reward code fetch asks for JSON');
  assert.equal(codeApi.state.codes.get('code1'), 'WEB-7', 'the web reward code is stored');
  assert.ok(codeApi.state.lines.some((line) => line.text === 'reward code for Jetpack code: WEB-7'), 'the web reward code is logged');
  assert.ok(codePanel.clipboard.includes('WEB-7'), 'the web reward code is copied');

  // ---- a claim with no code fetches the code on the web -------------------
  const afterPanel = loadPanel([codeQuest('code2')]);
  const afterApi = afterPanel.api;
  afterApi.state.mods = {};
  afterPanel.context.fetch = async (url) => {
    if (url.indexOf('/v9/') >= 0) return { ok: false, status: 500 };
    return { ok: true, json: async () => ({ code: 'AFTER-9' }) };
  };
  await afterApi.afterClaimCode(afterApi.state.quests[0], 'Jetpack code', { body: {} });
  await sleep(30);
  assert.equal(afterApi.state.codes.get('code2'), 'AFTER-9', 'a claim with no code fetches the web reward code');
  assert.ok(afterPanel.clipboard.includes('AFTER-9'), 'the fetched web code is copied');

  // ---- game data fetch works on the web without the client API ------------
  const gamePanel = loadPanel([]);
  const gameApi = gamePanel.api;
  const gameCalls = [];
  const marvel = { name: 'Marvel Rivals', icon: 'iconhash', executables: [{ os: 'win32', name: 'Marvel Rivals/win64/marvel.exe' }] };
  gamePanel.context.fetch = async (url, opts) => {
    gameCalls.push({ url, opts });
    if (url.indexOf('/v9/') >= 0) return { ok: false, status: 500 };
    return { ok: true, json: async () => [marvel] };
  };
  const loaded = await gameApi.loadGameData({}, '900', 'Fallback');
  assert.equal(gameCalls.length, 3, 'the web game data fetch tries v9 games, v9 public and v10 games');
  assert.equal(gameCalls[0].url, '/api/v9/games?game_ids=900', 'the web game data fetch asks /games first');
  assert.equal(gameCalls[1].url, '/api/v9/applications/public?application_ids=900', 'the web game data fetch keeps the public app endpoint as a fallback');
  assert.equal(gameCalls[2].url, '/api/v10/games?game_ids=900', 'the web game data fetch tries v10 next');
  assert.equal(gameCalls[0].opts.credentials, 'include', 'the web game data fetch sends cookies');
  assert.equal(gameCalls[0].opts.cache, 'no-store', 'the web game data fetch is not cached');
  assert.equal(loaded.name, 'Marvel Rivals', 'the web game data reads the game name');
  assert.equal(loaded.exeName, 'marvel.exe', 'the web game data reads the real exe');
  await gameApi.loadGameData({}, '900', 'Fallback');
  assert.equal(gameCalls.length, 3, 'the web game data is cached');
  const fallbackPanel = loadPanel([]);
  fallbackPanel.context.fetch = async (url) => ({ ok: true, json: async () => [marvel] });
  const fallback = await fallbackPanel.api.loadGameData({ api: { get: async () => { throw new Error('offline'); } } }, '901', 'Fallback');
  assert.equal(fallback.name, 'Marvel Rivals', 'a failed client API read falls back to the web game data');

  // ---- copied plan shows the claim deadline -------------------------------
  const planPanel = loadPanel([]);
  const planApi = planPanel.api;
  const ready = {
    id: 'ready1',
    config: { messages: { questName: 'Ready reward' }, rewards_config: { rewards_expire_at: new Date(Date.now() + 2 * HOUR).toISOString(), rewards: [{ orb_quantity: 10 }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } },
    userStatus: { completedAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 60 } } },
  };
  planApi.setQuests([ready]);
  assert.match(planApi.planText(), /claim by 2h$/, 'the copied plan shows the claim deadline');

  // ---- source pins and line budget ----------------------------------------
  const source = read('discord-quest-completer.js');
  for (const needle of ['suspendedUntil(state.mods)', 'blockedUntil = enrollBlockedUntil(state.mods)', 'ENROLMENT BLOCKED', 'function syncHistory', 'function fetchRewardCode', 'function loadGameData', 'claimByText(quest)']) {
    assert.ok(source.includes(needle), 'the built script carries: ' + needle);
  }
  const workSrc = read('src/40-work.js');
  assert.match(workSrc, /suspendedUntil\(state\.mods\)/, 'the footer passes the modules to suspendedUntil');
  assert.match(workSrc, /ENROLMENT BLOCKED/, 'the footer names an enrolment block');
  const panelSrc = read('src/30-panel.js');
  assert.match(panelSrc, /typeof fetch !== 'function'/, 'the history sync checks for a web session');
  assert.match(panelSrc, /claimByText\(quest\)/, 'the plan text shows the claim deadline');
  const lanesSrc = read('src/45-work-lanes.js');
  assert.match(lanesSrc, /\/api\/' \+ ver \+ '\/quests\/' \+ quest\.id \+ '\/reward-code'/, 'the reward code fetch has a web fallback');
  assert.match(lanesSrc, /\/api\/' \+ ver \+ path \+ id/, 'the game data fetch has a web fallback');
  assert.match(lanesSrc, /'\/games\?game_ids='/, 'the game data fetch asks /games first');
  assert.match(read('package.json'), /tools\/round444\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.55\.0/, 'the changelog names 4.55.0');
  assert.match(read('README.md'), /4\.55\.0/, 'the README names 4.55.0');
  assert.match(read('docs/VERIFY.md'), /4\.55\.0/, 'VERIFY has the 4.55.0 steps');
  const lines = source.split('\n').length - 1;
  assert.ok(BUDGET - lines >= 25, 'the paste build keeps 25 free lines: ' + lines);

  console.log('round444: footer gates, web history sync, web reward code, web game data and plan claim deadline pass');
})().catch((err) => { console.error(err); process.exit(1); });
