'use strict';

// 4.45.0: a quest access suspension stops the run mid-flight, a finished game
// quest keeps its stand-in for a random tail, and the panel reads Discord's
// own isProgressingOnDesktop flag to show whether the game was accepted.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel } = require('./panel-harness');
const { version } = require('../package.json');
const BUDGET = require('./budget');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');

function gameQuest(id = 'play') {
  return {
    id,
    config: {
      messages: { questName: 'Play a game on your desktop for 30 minutes' },
      rewards: [{ orbQuantity: 30 }],
      expiresAt: new Date(Date.now() + 48 * 3600000).toISOString(),
      application: { id: '200', name: 'Play' },
      taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 1800, applications: [{ id: '200' }] } } },
    },
    userStatus: { enrolledAt: new Date(Date.now() - 60000).toISOString(), progress: {} },
  };
}

function activityQuest(id = 'q-act') {
  return {
    id,
    config: { messages: { questName: 'Join a voice channel' }, taskConfigV2: { tasks: { PLAY_ACTIVITY: { target: 100, applications: [{ id: '777' }] } } } },
    userStatus: { enrolledAt: new Date().toISOString(), progress: {} },
  };
}

function fakeMods(store, events) {
  return {
    questStore: store,
    runStore: { getRunningGames: () => [] },
    dispatcher: { dispatch: (payload) => events.push(payload) },
    userStore: { getCurrentUser: () => ({ id: 'u1' }) },
    chanStore: { getSortedPrivateChannels: () => [{ id: 'dm1' }] },
  };
}

(async () => {
  assert.equal(version, '4.45.0', 'the package carries the new version');

  // ---- gameTailMs: 48 s to 120 s, clamped --------------------------------
  const tailPanel = loadPanel([]);
  const { api } = tailPanel;
  assert.equal(api.gameTailMs(() => 0), 48000, 'the shortest tail is 48 s');
  assert.equal(api.gameTailMs(() => 0.5), 84000, 'the middle tail is 84 s');
  assert.equal(api.gameTailMs(() => 1), 120000, 'the longest tail is 120 s');
  assert.equal(api.gameTailMs(() => 2), 120000, 'a value over one clamps to 120 s');
  assert.equal(api.gameTailMs(() => -1), 48000, 'a negative value clamps to 48 s');
  assert.equal(api.gameTailMs(() => NaN), 48000, 'a broken value falls back to 48 s');

  // ---- desktopAccepted: reads Discord's own flag --------------------------
  assert.equal(api.desktopAccepted(null, 'play'), null, 'no modules reads null');
  assert.equal(api.desktopAccepted({}, 'play'), null, 'no store reads null');
  assert.equal(api.desktopAccepted({ questStore: {} }, 'play'), null, 'an older store without the method reads null');
  assert.equal(api.desktopAccepted({ questStore: { isProgressingOnDesktop: (id) => id === 'play' } }, 'play'), true, 'an accepted game reads true');
  assert.equal(api.desktopAccepted({ questStore: { isProgressingOnDesktop: (id) => id === 'play' } }, 'other'), false, 'a game Discord did not accept reads false');
  assert.equal(api.desktopAccepted({ questStore: { isProgressingOnDesktop: () => { throw new Error('gone'); } } }, 'play'), null, 'a throwing store reads null');

  // ---- suspendedStop: stops the run and logs the date ---------------------
  const future = new Date(Date.now() + 3600000).toISOString();
  const stopPanel = loadPanel([]);
  const stopApi = stopPanel.api;
  stopApi.state.running = true;
  stopApi.state.lines.length = 0;
  assert.equal(stopApi.suspendedStop({ questStore: { questAccessSuspendedUntil: new Date(Date.now() - 1000).toISOString() } }), false, 'a past suspension does not stop the run');
  assert.equal(stopApi.state.running, true, 'the run stays live after a past suspension');
  assert.equal(stopApi.suspendedStop({ questStore: { questAccessSuspendedUntil: future } }), true, 'a future suspension stops the run');
  assert.equal(stopApi.state.running, false, 'the run is stopped');
  assert.ok(stopApi.state.lines.some((line) => line.text.includes('suspended quest access') && line.text.includes('stopping')), 'the stop is logged with the date');
  stopApi.state.running = true;
  stopApi.state.lines.length = 0;
  assert.equal(stopApi.suspendedStop({ questStore: { isQuestAccessSuspended: true } }), true, 'the boolean suspension flag stops the run');
  assert.ok(stopApi.state.lines.some((line) => line.text.includes('on this account') && line.text.includes('stopping')), 'the boolean flag names the account');
  assert.equal(stopApi.suspendedStop(null), false, 'no modules does not stop the run');

  // ---- a suspended account sends no heartbeat -----------------------------
  const beatPanel = loadPanel([]);
  const beatApi = beatPanel.api;
  const beatCalls = [];
  beatApi.setPost(async (opts) => { beatCalls.push(opts); return { body: { progress: { PLAY_ACTIVITY: { value: 0 } } } }; });
  const act = activityQuest();
  beatApi.state.selected.add(act.id);
  beatApi.state.mods = fakeMods({ questAccessSuspendedUntil: future }, []);
  beatApi.state.running = true;
  beatApi.state.lines.length = 0;
  await beatApi.beat(act);
  assert.equal(beatCalls.length, 0, 'a suspended account sends no heartbeat');
  assert.equal(beatApi.state.running, false, 'the beat stops the run');
  assert.ok(beatApi.state.lines.some((line) => line.text.includes('suspended quest access')), 'the beat logs the suspension');

  // ---- a suspended account starts no game stand-in ------------------------
  const gamePanel = loadPanel([]);
  const gameApi = gamePanel.api;
  const gameEvents = [];
  const game = gameQuest();
  gameApi.state.selected.add(game.id);
  gameApi.state.mods = fakeMods({ isQuestAccessSuspended: true }, gameEvents);
  gameApi.state.running = true;
  gameApi.state.lines.length = 0;
  gameApi.setQuests([game]);
  gameApi.setGameLimit(1);
  assert.equal(gameEvents.length, 0, 'a suspended account announces no game');
  assert.equal(gamePanel.context.__dqc.lanes().game, 0, 'no stand-in is alive');
  assert.equal(gameApi.state.running, false, 'the game pump stops the run');

  // ---- a finished game keeps its stand-in for a random tail ---------------
  const tailGamePanel = loadPanel([]);
  const tailGameApi = tailGamePanel.api;
  const tailEvents = [];
  const tailGame = gameQuest();
  tailGameApi.state.selected.add(tailGame.id);
  tailGameApi.state.mods = fakeMods({ isProgressingOnDesktop: (id) => id === tailGame.id }, tailEvents);
  tailGameApi.state.running = true;
  tailGameApi.state.lines.length = 0;
  tailGameApi.setQuests([tailGame]);
  tailGameApi.setGameLimit(1);
  assert.equal(tailGamePanel.context.__dqc.lanes().game, 1, 'the game stand-in starts');
  assert.ok(tailEvents.some((event) => event.type === 'RUNNING_GAMES_CHANGE' && event.added && event.added.length === 1), 'the stand-in is announced');
  assert.ok(tailGameApi.state.lines.some((line) => line.text === 'game started: Play a game on your desktop for 30 minutes'), 'the game start is logged');
  const lanesBox = tailGamePanel.document.querySelector('[data-lanes]');
  assert.match(lanesBox.textContent, /Game 1\/1 · 1\/1 accepted/, 'the lane shows Discord accepted the game');
  assert.match(lanesBox.getAttribute('aria-label'), /1 of 1 accepted by Discord/, 'the lane label names the accepted count');
  tailGameApi.state.mods.questStore.isProgressingOnDesktop = () => false;
  tailGameApi.render();
  assert.match(lanesBox.textContent, /Game 1\/1 · 0\/1 accepted/, 'the lane shows a game Discord has not accepted');
  delete tailGameApi.state.mods.questStore.isProgressingOnDesktop;
  tailGameApi.render();
  assert.ok(!lanesBox.textContent.includes('accepted'), 'an older store shows no accepted count');

  // diagnose prints the accepted flag for an active game.
  tailGameApi.state.mods.questStore.isProgressingOnDesktop = () => true;
  tailGameApi.state.lines.length = 0;
  tailGamePanel.document.querySelector('#dqc-diag').click();
  assert.ok(tailGameApi.state.lines.some((line) => line.text === 'diagnose: game play accepted: yes'), 'diagnose prints the accepted flag');

  // Completion starts the tail and keeps the process alive.
  tailGame.userStatus.completedAt = new Date().toISOString();
  tailGameApi.state.lines.length = 0;
  tailGameApi.setGameLimit(1);
  assert.equal(tailGamePanel.context.__dqc.lanes().game, 1, 'the stand-in stays alive after the quest completes');
  assert.ok(tailGameApi.gameTail.has(tailGame.id), 'the tail is tracked');
  const tailLeft = tailGameApi.gameTail.get(tailGame.id) - Date.now();
  assert.ok(tailLeft > 47000 && tailLeft <= 120000, 'the tail is between 48 s and 120 s, got ' + tailLeft);
  assert.ok(tailGameApi.state.lines.some((line) => line.text.includes('done · keeping the game open for')), 'the tail is logged');
  assert.ok(!tailEvents.some((event) => event.type === 'RUNNING_GAMES_CHANGE' && event.removed && event.removed.length), 'the process is not removed at completion');

  // After the tail the process is released.
  tailGameApi.gameTail.set(tailGame.id, Date.now() - 1);
  tailGameApi.state.lines.length = 0;
  tailGameApi.setGameLimit(1);
  assert.equal(tailGamePanel.context.__dqc.lanes().game, 0, 'the stand-in is released after the tail');
  assert.equal(tailGameApi.gameTail.has(tailGame.id), false, 'the tail entry is cleared');
  assert.ok(tailEvents.some((event) => event.type === 'RUNNING_GAMES_CHANGE' && event.removed && event.removed.length === 1), 'the release is announced');
  assert.ok(tailGameApi.state.lines.some((line) => line.text.includes('game closed')), 'the release is logged');

  // Stop releases a tail at once.
  const stopTailPanel = loadPanel([]);
  const stopTailApi = stopTailPanel.api;
  const stopTailEvents = [];
  const stopTailGame = gameQuest();
  stopTailApi.state.selected.add(stopTailGame.id);
  stopTailApi.state.mods = fakeMods({}, stopTailEvents);
  stopTailApi.state.running = true;
  stopTailApi.setQuests([stopTailGame]);
  stopTailApi.setGameLimit(1);
  stopTailGame.userStatus.completedAt = new Date().toISOString();
  stopTailApi.setGameLimit(1);
  assert.equal(stopTailPanel.context.__dqc.lanes().game, 1, 'the tail is holding before Stop');
  stopTailPanel.context.__dqc.stop();
  assert.equal(stopTailPanel.context.__dqc.lanes().game, 0, 'Stop releases the tail at once');
  assert.equal(stopTailApi.gameTail.size, 0, 'Stop clears the tail table');
  assert.ok(stopTailEvents.some((event) => event.type === 'RUNNING_GAMES_CHANGE' && event.removed && event.removed.length === 1), 'Stop announces the removal');

  // Unticking a completed game quest releases its tail at once.
  const untickPanel = loadPanel([]);
  const untickApi = untickPanel.api;
  const untickEvents = [];
  const untickGame = gameQuest();
  untickApi.state.selected.add(untickGame.id);
  untickApi.state.mods = fakeMods({}, untickEvents);
  untickApi.state.running = true;
  untickApi.setQuests([untickGame]);
  untickApi.setGameLimit(1);
  untickGame.userStatus.completedAt = new Date().toISOString();
  untickApi.setGameLimit(1);
  assert.equal(untickPanel.context.__dqc.lanes().game, 1, 'the tail is holding before the untick');
  untickApi.state.selected.delete(untickGame.id);
  untickApi.setGameLimit(1);
  assert.equal(untickPanel.context.__dqc.lanes().game, 0, 'unticking a completed game releases its tail at once');
  assert.equal(untickApi.gameTail.size, 0, 'the unticked tail is cleared');

  // A paused game quest releases at once with no tail.
  const pausePanel = loadPanel([]);
  const pauseApi = pausePanel.api;
  const pauseEvents = [];
  const pauseGame = gameQuest();
  pauseApi.state.selected.add(pauseGame.id);
  pauseApi.state.mods = fakeMods({}, pauseEvents);
  pauseApi.state.running = true;
  pauseApi.setQuests([pauseGame]);
  pauseApi.setGameLimit(1);
  pauseApi.state.lines.length = 0;
  pauseApi.togglePause(pauseGame.id);
  assert.equal(pausePanel.context.__dqc.lanes().game, 0, 'a paused game releases its stand-in');
  assert.equal(pauseApi.gameTail.size, 0, 'a paused game gets no tail');
  assert.ok(!pauseApi.state.lines.some((line) => line.text.includes('keeping the game open')), 'a paused game logs no tail');

  // ---- the i18n proxy is never the REST client or the quest store --------
  const proxyPanel = loadPanel([]);
  const proxyApi = proxyPanel.api;
  const i18nProxy = new Proxy({}, {
    get(target, key) { if (key === Symbol.toStringTag) return 'IntlMessagesProxy'; if (key === 'constructor') return Object; return () => 'text'; },
    has() { return true; },
    getOwnPropertyDescriptor() { return { value: () => 'text', enumerable: true, configurable: true }; },
  });
  const realRest = { get() {}, post() {}, put() {}, patch() {}, del() {} };
  const realStore = { getQuest() { return null; }, quests: new Map(), questAccessSuspendedUntil: null };
  assert.equal(proxyApi.apiIn({ default: i18nProxy }), null, 'the i18n proxy is not the REST client');
  assert.equal(proxyApi.storeIn({ default: i18nProxy }), null, 'the i18n proxy is not the quest store');
  assert.equal(proxyApi.apiIn(i18nProxy), null, 'a direct i18n proxy is not the REST client');
  assert.equal(proxyApi.storeIn(i18nProxy), null, 'a direct i18n proxy is not the quest store');
  assert.equal(proxyApi.apiIn({ default: i18nProxy, Bo: realRest }), realRest, 'the real REST client wins over the i18n proxy');
  assert.equal(proxyApi.storeIn({ default: i18nProxy, A: realStore }), realStore, 'the real quest store wins over the i18n proxy');
  const proxyReq = { c: { 1: { exports: { default: i18nProxy } }, 2: { exports: { Bo: realRest } }, 3: { exports: { A: realStore } } } };
  proxyPanel.context.webpackChunkdiscord_app = { push: (arr) => { arr[2](proxyReq); return proxyReq; }, pop: () => ({}) };
  const proxyMods = proxyApi.modules();
  assert.equal(proxyMods.api, realRest, 'modules skips the i18n proxy and finds the REST client');
  assert.equal(proxyMods.questStore, realStore, 'modules skips the i18n proxy and finds the quest store');
  delete proxyPanel.context.webpackChunkdiscord_app;

  // ---- source and artifact pins -------------------------------------------
  const built = read('discord-quest-completer.js');
  const clientSrc = read('src/20-client.js');
  const lanesSrc = read('src/45-work-lanes.js');
  const mainSrc = read('src/50-lanes.js');
  const workSrc = read('src/40-work.js');
  for (const needle of ['function suspendedStop(', 'function desktopAccepted(', 'function gameTailMs(', 'isProgressingOnDesktop', 'keeping the game open for', 'accepted by Discord', 'function plainObject(', '[object Object]']) {
    assert.ok(built.includes(needle), 'the built script carries ' + needle);
  }
  assert.match(clientSrc, /function plainObject\(v\)/, 'the plain object guard lives in the client helpers');
  assert.match(clientSrc, /function suspendedStop\(mods\)/, 'suspendedStop lives in the client helpers');
  assert.match(lanesSrc, /if \(suspendedStop\(state\.mods\)\) return false;/, 'enroll stops on a suspension');
  assert.match(lanesSrc, /if \(suspendedStop\(state\.mods\)\) return;/, 'the video loop stops on a suspension');
  assert.match(lanesSrc, /if \(suspendedStop\(mods\)\) break;/, 'the activity beat stops on a suspension');
  assert.match(mainSrc, /if \(suspendedStop\(mods\)\) return;/, 'the pulse and game pump stop on a suspension');
  assert.match(mainSrc, /gameTail\.delete\(id\);/, 'releaseGame clears the tail');
  assert.match(mainSrc, /gameTail\.clear\(\);/, 'stop clears the tail table');
  assert.match(workSrc, /desktopAccepted\(state\.mods, id\)/, 'the lane label reads the accepted flag');
  assert.match(read('package.json'), /tools\/round435\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.45\.0/, 'the changelog names 4.45.0');
  assert.match(read('README.md'), /4\.45\.0/, 'the README names 4.45.0');
  assert.match(read('docs/VERIFY.md'), /4\.45\.0/, 'VERIFY has the 4.45.0 steps');
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND66.md')), 'the round 66 research doc exists');
  const lines = built.split('\n').length - 1;
  const left = BUDGET - lines;
  assert.ok(left >= 25, 'the paste build keeps at least 25 free lines, has ' + left);

  console.log('round435 ok');
})().catch((err) => { console.error(err); process.exit(1); });
