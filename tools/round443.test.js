'use strict';

// 4.45.0: OR task progress takes the best key, enroll and heartbeat replies
// merge the quest status, API block and suspension state clears on a fresh
// read and on an account switch, the web claimed endpoint is read without the
// client API, ready cards show the claim deadline, and active game quests
// show RUNNING.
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
      messages: { questName: 'Watch a video' },
      rewards: [{ orbQuantity: 10 }],
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60, applications: [{ id: '1' }] } } },
    },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: { WATCH_VIDEO: { value: 0 } } },
    ...extra,
  };
}

function gameQuest(id = 'g1') {
  return {
    id,
    config: {
      messages: { questName: 'Play a game on your desktop for 30 minutes' },
      rewards: [{ orbQuantity: 30 }],
      application: { id: '200', name: 'Play' },
      taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 1800, applications: [{ id: '200' }] } } },
    },
    userStatus: { enrolledAt: new Date(Date.now() - 60000).toISOString(), progress: {} },
  };
}

function activityQuest(id = 'a1') {
  return {
    id,
    config: { messages: { questName: 'Join a voice channel' }, taskConfigV2: { tasks: { PLAY_ACTIVITY: { target: 100, applications: [{ id: '777' }] } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: { PLAY_ACTIVITY: { value: 0 } } },
  };
}

function fakeMods(events = []) {
  return {
    questStore: {},
    runStore: { getRunningGames: () => [] },
    dispatcher: { dispatch: (payload) => events.push(payload) },
    userStore: { getCurrentUser: () => ({ id: 'u1' }) },
    chanStore: { getSortedPrivateChannels: () => [{ id: 'dm1' }] },
  };
}

(async () => {
  assert.equal(version, '4.45.0', 'the package carries the new version');

  // ---- OR multi-task progress takes the best key --------------------------
  const orPanel = loadPanel([]);
  const orApi = orPanel.api;
  const orQuest = {
    id: 'or1',
    config: {
      messages: { questName: 'Watch on desktop or mobile' },
      rewards: [{ orbQuantity: 20 }],
      taskConfigV2: { join_operator: 'or', tasks: { WATCH_VIDEO: { target: 60 }, WATCH_VIDEO_ON_MOBILE: { target: 60 } } },
    },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: { WATCH_VIDEO: { value: 10 }, WATCH_VIDEO_ON_MOBILE: { value: 45 } } },
  };
  assert.equal(orApi.taskOf(orQuest).key, 'WATCH_VIDEO', 'the desktop video key stays the task key');
  assert.equal(orApi.questValue(orQuest, 'WATCH_VIDEO'), 45, 'an OR quest reads the best task progress');
  orApi.setQuests([orQuest]);
  const orCard = orPanel.document.querySelector('.dqc-card[data-quest="or1"]');
  assert.match(orCard.querySelector('.dqc-meta').textContent, /45 \/ 60 s/, 'the card shows the best OR progress');
  assert.match(orCard.querySelector('.dqc-meta').textContent, /75%/, 'the card percent follows the best OR progress');
  const orMap = {
    id: 'or2',
    config: { messages: { questName: 'Map OR' }, taskConfigV2: { join_operator: 'or', tasks: { WATCH_VIDEO: { target: 60 }, WATCH_VIDEO_ON_MOBILE: { target: 60 } } } },
    userStatus: { progress: new Map([['WATCH_VIDEO', { value: 10 }], ['WATCH_VIDEO_ON_MOBILE', { value: 45 }]]) },
  };
  assert.equal(orApi.questValue(orMap, 'WATCH_VIDEO'), 45, 'a Map OR quest reads the best task progress');
  const andQuest = {
    id: 'and1',
    config: { messages: { questName: 'AND quest' }, taskConfigV2: { join_operator: 'and', tasks: { WATCH_VIDEO: { target: 60 }, WATCH_VIDEO_ON_MOBILE: { target: 60 } } } },
    userStatus: { progress: { WATCH_VIDEO: { value: 10 }, WATCH_VIDEO_ON_MOBILE: { value: 45 } } },
  };
  assert.equal(orApi.questValue(andQuest, 'WATCH_VIDEO'), 10, 'an AND quest keeps the chosen task value');

  // ---- enroll and heartbeat replies merge the quest status ----------------
  const enrollPanel = loadPanel([]);
  const enrollApi = enrollPanel.api;
  const enrollQuest = videoQuest('en1');
  enrollQuest.userStatus = { progress: { WATCH_VIDEO: { value: 0 } } };
  enrollApi.setQuests([enrollQuest]);
  enrollApi.state.selected.add('en1');
  enrollApi.state.mods = fakeMods();
  const enrollPosts = [];
  enrollApi.setPost(async (opts) => {
    enrollPosts.push(opts);
    return { body: { quest_user_status: { enrolled_at: '2026-02-01T00:00:00Z', progress: { WATCH_VIDEO: { value: 7 } } } } };
  });
  enrollApi.queueJoin(enrollQuest, enrollApi.taskOf(enrollQuest));
  await sleep(30);
  assert.equal(enrollPosts.length, 1, 'one enroll request is sent');
  assert.ok(enrollPosts[0].url.endsWith('/quests/en1/enroll'), 'the enroll endpoint is used');
  assert.equal(enrollQuest.userStatus.enrolledAt, '2026-02-01T00:00:00Z', 'the enroll reply keeps the server join time');
  assert.equal(enrollApi.questValue(enrollQuest, 'WATCH_VIDEO'), 7, 'the enroll reply merges progress');

  const beatPanel = loadPanel([]);
  const beatApi = beatPanel.api;
  const beatQuest = activityQuest('a1');
  beatApi.setQuests([beatQuest]);
  beatApi.state.selected.add('a1');
  beatApi.state.mods = fakeMods();
  const beatPosts = [];
  beatApi.setPost(async (opts) => {
    beatPosts.push(opts);
    return { body: { quest_user_status: { progress: { PLAY_ACTIVITY: { value: 40 } }, completed_at: '2026-02-02T00:00:00Z' } } };
  });
  await beatApi.beat(beatQuest);
  assert.equal(beatPosts.length, 2, 'a completed heartbeat sends one beat and one terminal beat');
  assert.equal(beatPosts[0].body.terminal, false, 'the first beat is not terminal');
  assert.equal(beatPosts[1].body.terminal, true, 'the last beat is terminal');
  assert.equal(beatApi.questValue(beatQuest, 'PLAY_ACTIVITY'), 40, 'the heartbeat reply merges progress');
  assert.equal(beatQuest.userStatus.completedAt, '2026-02-02T00:00:00Z', 'the heartbeat reply merges completion');

  // ---- API block and suspension state clears on a fresh read --------------
  const apiPanel = loadPanel([]);
  const api = apiPanel.api;
  const future = new Date(Date.now() + HOUR).toISOString();
  await api.apiQuestsState({ api: { get: async () => ({ body: { quests: [], excluded_quests: [{ id: 'x' }, { id: 'y' }], quest_enrollment_blocked_until: future, quest_access_suspended_until: future } }) } });
  assert.equal(api.enrollBlockedUntil({}), future, 'the API block is read');
  assert.equal(api.suspendedUntil({}).getTime(), Date.parse(future), 'the API suspension is read');
  await api.apiQuestsState({ api: { get: async () => ({ body: { quests: [], excluded_quests: [] } }) } });
  assert.equal(api.enrollBlockedUntil({}), '', 'a fresh read clears the old API block');
  assert.equal(api.suspendedUntil({}), null, 'a fresh read clears the old API suspension');
  await api.apiQuestsState({ api: { get: async () => ({ body: { quests: [], quest_enrollment_blocked_until: future, quest_access_suspended_until: future } }) } });
  api.resetApiState();
  assert.equal(api.enrollBlockedUntil({}), '', 'resetApiState clears the API block');
  assert.equal(api.suspendedUntil({}), null, 'resetApiState clears the API suspension');

  const switchPanel = loadPanel();
  const switchApi = switchPanel.api;
  switchApi.state.account = 'a1';
  await switchApi.apiQuestsState({ api: { get: async () => ({ body: { quests: [], quest_enrollment_blocked_until: future, quest_access_suspended_until: future } }) } });
  assert.equal(switchApi.suspendedUntil({}).getTime(), Date.parse(future), 'the old account is suspended');
  switchApi.state.mods = { userStore: { getCurrentUser: () => ({ id: 'b1' }) } };
  switchApi.toggleDetails('watch');
  assert.equal(switchApi.state.account, 'b1', 'the account switch is applied');
  assert.equal(switchApi.enrollBlockedUntil({}), '', 'an account switch clears the old API block');
  assert.equal(switchApi.suspendedUntil({}), null, 'an account switch clears the old API suspension');

  // ---- claimedQuests reads the web endpoint without the client API --------
  const webPanel = loadPanel([]);
  const webApi = webPanel.api;
  const webCalls = [];
  const webBody = { quests: [{ id: 'web1', config: { messages: { quest_name: 'Web one' }, rewards: [{ orb_quantity: 25 }] }, user_status: { claimed_at: '2026-02-03T00:00:00Z' } }] };
  webPanel.context.fetch = async (url, opts) => {
    webCalls.push({ url, opts });
    if (url.indexOf('/v9/') >= 0) return { ok: false, status: 500 };
    return { ok: true, json: async () => webBody };
  };
  const webRows = await webApi.claimedQuests({});
  assert.equal(webCalls.length, 2, 'v9 is tried, then v10');
  assert.equal(webCalls[0].url, '/api/v9/quests/@me/claimed', 'the v9 claimed endpoint is tried first');
  assert.equal(webCalls[1].url, '/api/v10/quests/@me/claimed', 'the v10 claimed endpoint is the fallback');
  assert.equal(webCalls[0].opts.credentials, 'include', 'the web read sends cookies');
  assert.equal(webCalls[0].opts.cache, 'no-store', 'the web read is not cached');
  assert.equal(webCalls[0].opts.headers.Accept, 'application/json', 'the web read asks for JSON');
  assert.equal(webRows.length, 1, 'the web claimed list is parsed');
  assert.equal(webRows[0].id, 'web1', 'the web claimed id is read');
  assert.equal(webRows[0].name, 'Web one', 'the web claimed name is read');
  assert.equal(webRows[0].orbs, 25, 'the web claimed Orbs are read');
  assert.equal(webRows[0].at, Date.parse('2026-02-03T00:00:00Z'), 'the web claimed time is read');
  webCalls.length = 0;
  webPanel.context.fetch = async (url, opts) => { webCalls.push({ url, opts }); return { ok: true, json: async () => webBody }; };
  assert.equal((await webApi.claimedQuests({})).length, 1, 'a v9 success is used');
  assert.equal(webCalls.length, 1, 'v10 is not called after a v9 success');
  webPanel.context.fetch = async () => ({ ok: false, status: 503 });
  assert.equal((await webApi.claimedQuests({})).length, 0, 'both web versions failing reads empty');
  webPanel.context.fetch = async () => ({ ok: true, json: async () => webBody });
  assert.equal((await webApi.claimedQuests({ api: { get: async () => ({ ok: false }) } })).length, 1, 'a failed client API read falls back to the web endpoint');

  // ---- ready cards show the claim deadline --------------------------------
  const claimPanel = loadPanel([]);
  const claimApi = claimPanel.api;
  const ready = {
    id: 'ready1',
    config: { messages: { questName: 'Ready reward' }, rewards_config: { rewards_expire_at: new Date(Date.now() + 2 * HOUR).toISOString(), rewards: [{ orb_quantity: 10 }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } },
    userStatus: { completedAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 60 } } },
  };
  const ended = {
    id: 'ended1',
    config: { messages: { questName: 'Ended reward' }, rewards_config: { rewards_expire_at: new Date(Date.now() - HOUR).toISOString(), rewards: [{ orb_quantity: 10 }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } },
    userStatus: { completedAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 60 } } },
  };
  const claimed = {
    id: 'claimed1',
    config: { messages: { questName: 'Claimed reward' }, rewards_config: { rewards_expire_at: new Date(Date.now() + 2 * HOUR).toISOString(), rewards: [{ orb_quantity: 10 }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } },
    userStatus: { completedAt: new Date().toISOString(), claimedAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 60 } } },
  };
  const open = videoQuest('open1');
  claimApi.setQuests([ready, ended, claimed, open]);
  assert.match(claimApi.claimByText(ready), /^ · claim by 2h$/, 'a ready quest names the claim window');
  assert.match(claimPanel.document.querySelector('.dqc-card[data-quest="ready1"] .dqc-meta').textContent, /· claim by 2h$/, 'the ready card shows the claim deadline');
  assert.match(claimApi.claimByText(ended), /^ · claim window ended$/, 'a past claim window says it ended');
  assert.match(claimPanel.document.querySelector('.dqc-card[data-quest="ended1"] .dqc-meta').textContent, /· claim window ended$/, 'the ended card shows the closed claim window');
  assert.equal(claimApi.claimByText(claimed), '', 'a claimed quest has no claim deadline');
  assert.equal(claimApi.claimByText(open), '', 'an open quest has no claim deadline');

  // ---- active game quests show RUNNING ------------------------------------
  const gamePanel = loadPanel([gameQuest('g1')]);
  const gameApi = gamePanel.api;
  const gameEvents = [];
  const gameMods = fakeMods(gameEvents);
  gameApi.state.selected.add('g1');
  gameApi.state.mods = gameMods;
  gameApi.pumpGames(gameMods);
  gameApi.render();
  const liveCard = gamePanel.document.querySelector('.dqc-card[data-quest="g1"]');
  assert.equal(liveCard.querySelector('.dqc-pill').textContent, 'RUNNING', 'an active game quest shows RUNNING');
  assert.ok(liveCard.classList.contains('live'), 'the active game card has the live class');
  gamePanel.context.__dqc.stop();
  assert.equal(gamePanel.document.querySelector('.dqc-card[data-quest="g1"] .dqc-pill').textContent, 'QUEUE', 'a stopped game quest goes back to QUEUE');

  // ---- source pins and line budget ----------------------------------------
  const source = read('discord-quest-completer.js');
  for (const needle of ['function resetApiState', 'function mergeStatus', 'function claimByText', 'function claimedRows', "task.join === 'and'", 'activeGames.has(quest.id)', 'resetApiState();']) {
    assert.ok(source.includes(needle), 'the built script carries: ' + needle);
  }
  const clientSrc = read('src/20-client.js');
  assert.match(clientSrc, /function resetApiState\(\)/, 'resetApiState lives in the client helpers');
  assert.match(clientSrc, /function mergeStatus\(quest, raw\)/, 'mergeStatus lives in the client helpers');
  assert.match(clientSrc, /function claimedRows\(body\)/, 'claimedRows lives in the client helpers');
  const workSrc = read('src/40-work.js');
  assert.match(workSrc, /function claimByText\(quest, now = Date\.now\(\)\)/, 'claimByText lives in the work helpers');
  assert.match(workSrc, /activeGames\.has\(quest\.id\)/, 'the pill reads the active game lane');
  const lanesSrc = read('src/45-work-lanes.js');
  assert.match(lanesSrc, /mergeStatus\(quest, res\)/, 'the lanes merge reply status');
  assert.match(lanesSrc, /!\(quest\.userStatus && quest\.userStatus\.completedAt\)/, 'a completed activity stops beating');
  const mainSrc = read('src/50-lanes.js');
  const runStart = mainSrc.indexOf('async function runOnce()');
  const runHead = mainSrc.slice(runStart, mainSrc.indexOf('resetRetryState()', runStart));
  assert.ok(runHead.includes('resetApiState();'), 'Start clears the old API state');
  assert.ok(runHead.indexOf('resetApiState();') < runHead.indexOf('suspendedUntil(mods)'), 'Start clears the old API state before the suspension check');
  assert.match(read('package.json'), /tools\/round443\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.45\.0/, 'the changelog names 4.45.0');
  assert.match(read('README.md'), /4\.45\.0/, 'the README names 4.45.0');
  assert.match(read('docs/VERIFY.md'), /4\.45\.0/, 'VERIFY has the 4.45.0 steps');
  const lines = source.split('\n').length - 1;
  assert.ok(BUDGET - lines >= 25, 'the paste build keeps 25 free lines: ' + lines);

  console.log('round443: OR progress, reply merge, API reset, web claimed list, claim deadline and game RUNNING pass');
})().catch((err) => { console.error(err); process.exit(1); });
