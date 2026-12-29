'use strict';

// 4.57.0: game data comes from /games?game_ids= first, because
// /applications/public stopped carrying executables in December 2026. The game
// icon reads icon_hash, and a game quest shows no ETA while it waits for a
// lane slot.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel } = require('./panel-harness');
const { version } = require('../package.json');
const BUDGET = require('./budget');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');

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
  assert.equal(version, '4.57.0', 'the package carries the new version');
  const api = loadPanel([]).api;

  // ---- /games is asked first and its row is used ---------------------------
  const calls = [];
  const GAME = { id: '200', name: 'Marvel Rivals', icon_hash: 'newicon', executables: [{ os: 'win32', name: 'win64/marvel-win64-shipping.exe' }] };
  const mods = { api: { get: async (opts) => { calls.push(opts.url); return { body: [GAME] }; } } };
  const loaded = await api.loadGameData(mods, '200', 'Fallback');
  assert.equal(calls.length, 1, 'the game list is read once');
  assert.equal(calls[0], '/games?game_ids=200', 'the game list is read from /games first');
  assert.equal(loaded.name, 'Marvel Rivals', 'the game name comes from /games');
  assert.equal(loaded.icon, 'newicon', 'the game icon reads icon_hash');
  assert.equal(loaded.exeName, 'marvel-win64-shipping.exe', 'the real exe comes from /games');
  assert.equal(loaded.exePath, 'c:/program files/marvel rivals/win64/marvel-win64-shipping.exe', 'the real path comes from /games');
  assert.equal(loaded.known, true, 'a game with a Windows exe is known');
  await api.loadGameData(mods, '200', 'Fallback');
  assert.equal(calls.length, 1, 'the /games reply is cached');

  // ---- a /games row without an exe falls back to the old endpoint ----------
  const fallbackCalls = [];
  const fallbackMods = { api: { get: async (opts) => {
    fallbackCalls.push(opts.url);
    if (opts.url.indexOf('/games?') === 0) return { body: [{ name: 'Old Game', icon_hash: 'oldicon', executables: [] }] };
    return { body: [{ name: 'Old Game', icon: 'oldicon', executables: [{ os: 'win32', name: 'old.exe' }] }] };
  } } };
  const fallback = await api.loadGameData(fallbackMods, '201', 'Fallback');
  assert.deepEqual(fallbackCalls, ['/games?game_ids=201', '/applications/public?application_ids=201'], 'a row without an exe asks the old endpoint too');
  assert.equal(fallback.exeName, 'old.exe', 'the old endpoint still supplies the exe when /games has none');
  assert.equal(fallback.known, true, 'the old exe makes the game known');

  // ---- a failed /games read falls back to the old endpoint -----------------
  const failCalls = [];
  const failMods = { api: { get: async (opts) => {
    failCalls.push(opts.url);
    if (opts.url.indexOf('/games?') === 0) throw new Error('offline');
    return { body: [{ name: 'Old Game', icon: 'oldicon', executables: [{ os: 'win32', name: 'old.exe' }] }] };
  } } };
  const failed = await api.loadGameData(failMods, '202', 'Fallback');
  assert.deepEqual(failCalls, ['/games?game_ids=202', '/applications/public?application_ids=202'], 'a failed /games read asks the old endpoint');
  assert.equal(failed.exeName, 'old.exe', 'the old endpoint still works');

  // ---- no exe on either endpoint keeps the name and marks it unknown ------
  const nonePanel = loadPanel([]);
  const noneCalls = [];
  nonePanel.context.fetch = async (url) => { noneCalls.push(url); return { ok: false, status: 500 }; };
  const noneMods = { api: { get: async (opts) => { noneCalls.push(opts.url); return { body: [{ name: 'No Exe Game', icon_hash: 'x', executables: [] }] }; } } };
  const none = await nonePanel.api.loadGameData(noneMods, '203', 'Fallback');
  assert.equal(none.name, 'No Exe Game', 'the /games name is kept when no exe is listed');
  assert.equal(none.known, false, 'a game with no Windows exe is still marked unknown');
  assert.ok(nonePanel.api.state.lines.some((line) => line.text === 'no exe listed for No Exe Game · Discord may need the real game'), 'the missing exe is logged');
  assert.equal(noneCalls[0], '/games?game_ids=203', 'the client API asks /games first');
  assert.equal(noneCalls[1], '/applications/public?application_ids=203', 'the client API asks the old endpoint next');
  assert.equal(noneCalls[2], '/api/v9/games?game_ids=203', 'the web fallback asks /games on v9');
  assert.equal(noneCalls[3], '/api/v9/applications/public?application_ids=203', 'the web fallback asks the old endpoint on v9');
  assert.equal(noneCalls[4], '/api/v10/games?game_ids=203', 'the web fallback asks /games on v10');
  assert.equal(noneCalls[5], '/api/v10/applications/public?application_ids=203', 'the web fallback asks the old endpoint on v10');

  // ---- the web fallback reads /games with cookies and no cache -------------
  const webPanel = loadPanel([]);
  const webCalls = [];
  webPanel.context.fetch = async (url, opts) => {
    webCalls.push({ url, opts });
    if (url.indexOf('/v9/') >= 0) return { ok: false, status: 500 };
    return { ok: true, json: async () => [{ name: 'Web Game', icon_hash: 'webicon', executables: [{ os: 'win32', name: 'web.exe' }] }] };
  };
  const web = await webPanel.api.loadGameData({}, '204', 'Fallback');
  assert.equal(web.name, 'Web Game', 'the web fallback reads the game name');
  assert.equal(web.icon, 'webicon', 'the web fallback reads icon_hash');
  assert.equal(web.exeName, 'web.exe', 'the web fallback reads the real exe');
  assert.equal(webCalls.length, 3, 'the web fallback tries v9 games, v9 public and v10 games');
  assert.equal(webCalls[0].url, '/api/v9/games?game_ids=204', 'the web fallback asks /games on v9 first');
  assert.equal(webCalls[1].url, '/api/v9/applications/public?application_ids=204', 'the web fallback asks the old endpoint on v9 next');
  assert.equal(webCalls[2].url, '/api/v10/games?game_ids=204', 'the web fallback asks /games on v10');
  assert.equal(webCalls[0].opts.credentials, 'include', 'the web fallback sends cookies');
  assert.equal(webCalls[0].opts.cache, 'no-store', 'the web fallback is not cached');

  // ---- icon_hash, iconHash and the old icon field --------------------------
  assert.equal(api.gameDataFrom({ name: 'A', icon_hash: 'hash1' }, 'A').icon, 'hash1', 'icon_hash is read');
  assert.equal(api.gameDataFrom({ name: 'A', iconHash: 'hash2' }, 'A').icon, 'hash2', 'iconHash is read');
  assert.equal(api.gameDataFrom({ name: 'A', icon: 'hash3' }, 'A').icon, 'hash3', 'the old icon field still works');
  assert.equal(api.gameDataFrom({ name: 'A' }, 'A').icon, '', 'a missing icon is empty');

  // ---- a game quest shows no ETA while it waits for a lane slot ------------
  const etaPanel = loadPanel([]);
  const etaApi = etaPanel.api;
  const game = gameQuest('g1', '300', 'Marvel Rivals');
  const video = { id: 'v1', config: { messages: { questName: 'Watch a video' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 600 } } } }, userStatus: { enrolledAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 0 } } } };
  etaApi.setQuests([game, video]);
  etaApi.state.selected.add('g1');
  etaApi.state.selected.add('v1');
  etaApi.state.running = true;
  etaApi.render();
  const gameMeta = () => etaPanel.document.querySelector('.dqc-card[data-quest="g1"] .dqc-meta').textContent;
  const videoMeta = () => etaPanel.document.querySelector('.dqc-card[data-quest="v1"] .dqc-meta').textContent;
  assert.ok(!/left/.test(gameMeta()), 'a game quest waiting for a lane slot shows no ETA');
  assert.match(videoMeta(), /~10 min left/, 'a selected video quest still shows its ETA');
  etaApi.state.selected.delete('v1');
  etaApi.render();
  assert.ok(!/left/.test(videoMeta()), 'an unselected video quest shows no ETA');
  etaApi.state.selected.add('v1');
  const fake = fakeMods({ get: async () => ({ body: [{ name: 'Marvel Rivals', icon_hash: 'x', executables: [{ os: 'win32', name: 'marvel.exe' }] }] }) });
  etaApi.state.mods = fake.mods;
  etaApi.setGameLimit(1);
  assert.match(gameMeta(), /~30 min left/, 'a live game quest shows its ETA');
  assert.equal(fake.events.length, 1, 'the game stand-in is announced');
  assert.equal(fake.events[0].added[0].name, 'Marvel Rivals', 'the stand-in uses the game name');

  // ---- source pins and line budget -----------------------------------------
  const source = read('discord-quest-completer.js');
  for (const needle of ["'/games?game_ids='", "'/applications/public?application_ids='", 'icon_hash', "task.type !== 'GAME' || activeGames.has(quest.id)", 'function gameRow', 'function hasWinExe']) {
    assert.ok(source.includes(needle), 'the built script carries: ' + needle);
  }
  const lanesSrc = read('src/45-work-lanes.js');
  assert.match(lanesSrc, /function loadGameData\(mods, appId, appName\)/, 'the game data helper lives with the lanes');
  assert.match(lanesSrc, /function gameRow\(res\)/, 'the game row helper lives with the lanes');
  assert.match(lanesSrc, /function hasWinExe\(row\)/, 'the Windows exe helper lives with the lanes');
  const workSrc = read('src/40-work.js');
  assert.match(workSrc, /task\.type !== 'GAME' \|\| activeGames\.has\(quest\.id\)/, 'the ETA waits for the game stand-in');
  const lines = source.split('\n').length - 1;
  assert.ok(lines <= BUDGET, 'the paste file stays under the line budget');

  console.log('round455: /games game data, icon_hash and the game ETA pass');
})().catch((err) => { console.error(err); process.exit(1); });
