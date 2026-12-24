'use strict';

// 4.54.0: a claim reply must confirm the reward (claimed_at or a clean errors
// list), a claim that Discord reports as Unknown Message recovers when the
// store already shows claimedAt, a join captcha is named and not retried, a
// game stand-in waits for the join, Stop and Start announce it again, the
// hide activity toggle flips Discord's showCurrentGame setting and restores it,
// the name filter finds game titles and publishers, and details show the publisher.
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

function gameQuest(id, appId = '777') {
  return {
    id,
    config: {
      messages: { questName: 'Play ' + id },
      rewards: [{ orbQuantity: 20 }],
      taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 900, applications: [{ id: appId }] } } },
    },
    userStatus: { progress: {} },
  };
}

function enrolledGame(id, appId = '778') {
  const quest = gameQuest(id, appId);
  quest.userStatus = { enrolledAt: '2026-01-01T00:00:00Z', progress: {} };
  return quest;
}

function fakeMods(events, quests) {
  const runStore = { getRunningGames: () => [], getGameForPID: () => null, getVisibleGame: () => null, getVisibleRunningGames: () => [], getCandidateGames: () => [], getRunningDiscordApplicationIds: () => new Set() };
  return { runStore, dispatcher: { dispatch: (payload) => events.push(payload) }, questStore: { quests: quests || new Map(), getQuest() {}, getQuests() {} } };
}

function fakeActivity(options = {}) {
  const current = options.current || { status: {} };
  const writes = [];
  const actions = {
    type: options.type === undefined ? 1 : options.type,
    getCurrentValue: () => current,
    updateAsync: (table, change, delay) => {
      writes.push({ table, delay });
      if (options.throwSync) throw new Error('settings closed');
      if (options.reject) return Promise.reject(new Error('settings locked'));
      change(current.status);
      return Promise.resolve();
    },
  };
  if (options.proto) actions.ProtoClass = { typeName: 'discord_protos.discord_users.v1.PreloadedUserSettings' };
  const bool = { typeName: 'BoolValue', create: (value) => ({ value: value.value }) };
  const exportsObj = options.noBool ? { Z: actions, UserSettingsDelay: { INFREQUENT_USER_ACTION: 7 } } : { Z: actions, B: bool, UserSettingsDelay: { INFREQUENT_USER_ACTION: 7 } };
  return { current, writes, exportsObj, actions, bool };
}

function withWebpack(context, modules) {
  context.webpackChunkdiscord_app = {
    push: (arr) => { arr[2]({ c: modules }); return 0; },
    pop: () => {},
  };
}

(async () => {
  assert.equal(version, '4.54.0', 'the package carries the new version');

  const panel = loadPanel([]);
  const { api } = panel;

  // ---- claim reply validation ---------------------------------------------
  const outcome = (body) => plain(api.claimOutcome(body));
  assert.deepEqual(outcome({ body: { claimed_at: '2026-01-02T00:00:00Z', errors: [] } }), { ok: true, note: '', at: '2026-01-02T00:00:00Z' }, 'a claimed_at with no errors is a claim');
  assert.deepEqual(outcome({ body: { claimed_at: null, errors: [] } }), { ok: false, note: '', at: '' }, 'a null claimed_at did not claim the reward');
  assert.deepEqual(outcome({ body: { claimed_at: null, errors: [{ message: 'bad sku', code: 50035 }] } }), { ok: false, note: 'bad sku', at: '' }, 'an error names the reason');
  assert.deepEqual(outcome({ body: { claimed_at: null, errors: [{ code: 50035 }] } }), { ok: false, note: '50035', at: '' }, 'an error code is the reason when there is no message');
  assert.deepEqual(outcome({ body: { claimed_at: null, errors: [{}] } }), { ok: false, note: 'reward error', at: '' }, 'an empty error still reads as reward error');
  assert.deepEqual(outcome({ body: { claimed_at: '2026-01-02T00:00:00Z', errors: [{ message: 'bonus sku failed' }] } }), { ok: true, note: 'bonus sku failed', at: '2026-01-02T00:00:00Z' }, 'a claimed reward with a partial error is still claimed');
  assert.deepEqual(outcome({ body: {} }), { ok: true, note: '', at: '' }, 'an empty reply keeps the old behavior');
  assert.deepEqual(outcome({ body: { code: 'CLAIM-9' } }), { ok: true, note: '', at: '' }, 'a reward code reply is a claim');
  assert.deepEqual(outcome({ body: { errors: [{ message: 'nope' }] } }), { ok: false, note: 'nope', at: '' }, 'errors without claimed_at did not claim');
  assert.deepEqual(outcome({ body: { claimedAt: '2026-01-02T00:00:00Z' } }), { ok: true, note: '', at: '2026-01-02T00:00:00Z' }, 'camelCase claimedAt is read');
  assert.deepEqual(outcome({ body: { claimedAt: null } }), { ok: false, note: '', at: '' }, 'camelCase null claimedAt did not claim');
  assert.deepEqual(outcome(null), { ok: true, note: '', at: '' }, 'a missing reply keeps the old behavior');

  // ---- a partial reward error is logged and the claim still counts --------
  const errPanel = loadPanel([doneQuest('e1', 'Error quest')]);
  const errApi = errPanel.api;
  errApi.state.selected.add('e1');
  errApi.setPost(async () => ({ body: { claimed_at: '2026-01-03T00:00:00Z', errors: [{ message: 'bonus sku failed' }] } }));
  errApi.queueClaim(errApi.state.quests[0]);
  for (let i = 0; i < 60 && (errApi.state.journal.get('e1') || {}).state !== 'done'; i += 1) await sleep(25);
  assert.equal(errApi.state.journal.get('e1').state, 'done', 'the claim is saved as done');
  assert.ok(errApi.state.lines.some((line) => line.text === 'claim for Error quest had a reward error: bonus sku failed'), 'the reward error is logged');
  assert.ok(errApi.state.lines.some((line) => line.text === 'claimed Error quest'), 'the claim is logged');
  assert.ok(errApi.state.quests[0].userStatus.claimedAt, 'the quest is marked claimed at once');
  assert.match(errPanel.document.querySelector('[data-count]').textContent, /^1 \/ 1 claimed/, 'the header count updates right away');
  assert.equal(errPanel.document.querySelector('.dqc-card[data-quest="e1"] .dqc-pill').textContent, 'DONE', 'the claimed card says DONE');

  // ---- unconfirmed replies and Unknown Message ----------------------------
  const nullPanel = loadPanel([doneQuest('n1', 'Null claim')]);
  const nullApi = nullPanel.api;
  nullApi.state.selected.add('n1');
  let nullPosts = 0;
  nullApi.setPost(async () => { nullPosts += 1; return { body: { claimed_at: null, errors: [] } }; });
  nullApi.queueClaim(nullApi.state.quests[0]);

  const unknownPanel = loadPanel([doneQuest('u1', 'Unknown claim')]);
  const unknownApi = unknownPanel.api;
  unknownApi.state.selected.add('u1');
  let unknownPosts = 0;
  unknownApi.setPost(async () => { unknownPosts += 1; throw { status: 400, body: { code: 10008, message: 'Unknown Message' } }; });
  unknownApi.queueClaim(unknownApi.state.quests[0]);

  const recoverPanel = loadPanel([doneQuest('r1', 'Recovered claim')]);
  const recoverApi = recoverPanel.api;
  recoverApi.state.selected.add('r1'); recoverApi.state.account = 'u1';
  let recoverPosts = 0;
  const fresh = doneQuest('r1', 'Recovered claim');
  fresh.userStatus.claimedAt = '2026-01-04T00:00:00Z';
  recoverApi.state.mods = fakeMods([], new Map([['r1', fresh]]));
  recoverApi.setPost(async () => { recoverPosts += 1; throw { status: 400, body: { code: 10008, message: 'Unknown Message' } }; });
  recoverApi.queueClaim(recoverApi.state.quests[0]);

  for (let i = 0; i < 140; i += 1) {
    const a = (nullApi.state.journal.get('n1') || {}).state === 'failed';
    const b = (unknownApi.state.journal.get('u1') || {}).state === 'failed';
    const c = (recoverApi.state.journal.get('r1') || {}).state === 'done';
    if (a && b && c) break;
    await sleep(50);
  }
  await sleep(60);
  assert.equal(nullPosts, 2, 'an unconfirmed reply is retried once');
  assert.equal(nullApi.state.journal.get('n1').state, 'failed', 'an unconfirmed reply is saved as failed');
  assert.ok(!nullApi.state.quests[0].userStatus.claimedAt, 'an unconfirmed reply does not mark the quest claimed');
  assert.ok(nullApi.state.lines.some((line) => line.text === 'claim failed for Null claim: reward not confirmed · press CLAIM on the card'), 'the unconfirmed reply is named');
  assert.equal(nullPanel.document.querySelector('.dqc-card[data-quest="n1"] .dqc-pill').textContent, 'CLAIM', 'the card keeps the CLAIM pill');
  assert.ok(nullApi.readyClaimable().some((quest) => quest.id === 'n1'), 'the quest stays ready to claim');

  assert.equal(unknownPosts, 2, 'Unknown Message is retried once');
  assert.equal(unknownApi.state.journal.get('u1').state, 'failed', 'Unknown Message with no claim in the store stays failed');
  assert.ok(unknownApi.state.lines.some((line) => line.text === 'claim failed for Unknown claim: Unknown Message · press CLAIM on the card or claim it in Discord'), 'Unknown Message gets a clear hint');

  assert.equal(recoverPosts, 2, 'the recovery claim still tried twice');
  assert.equal(recoverApi.state.journal.get('r1').state, 'done', 'a store that shows claimedAt turns the failed claim into done');
  assert.equal(recoverApi.state.quests[0].userStatus.claimedAt, '2026-01-04T00:00:00Z', 'the store claimed time is copied to the quest');
  assert.ok(recoverApi.state.lines.some((line) => line.text === 'claimed Recovered claim (second try)'), 'the recovered claim is logged');
  assert.ok(!recoverApi.state.lines.some((line) => /claim failed for Recovered/.test(line.text)), 'no failure line for the recovered claim');
  const savedHistory = JSON.parse(recoverPanel.context.localStorage.getItem('dqc-history:u1') || '[]');
  assert.ok(savedHistory.some((entry) => entry.id === 'r1'), 'the recovered claim lands in the history');
  assert.equal(recoverPanel.document.querySelector('.dqc-card[data-quest="r1"] .dqc-pill').textContent, 'DONE', 'the recovered card says DONE');

  // ---- ready to claim pill and journal cleanup ----------------------------
  const readyPanel = loadPanel([doneQuest('ready1', 'Ready quest')]);
  const readyPill = readyPanel.document.querySelector('.dqc-card[data-quest="ready1"] .dqc-pill');
  assert.equal(readyPill.textContent, 'CLAIM', 'a completed quest with no claim shows CLAIM');
  assert.equal(readyPill.getAttribute('title'), 'Claim the reward', 'the pill says what the click does');
  assert.match(readyPill.getAttribute('class'), /dqc-claim/, 'the pill is a claim button');
  assert.equal(readyPill.getAttribute('data-id'), 'ready1', 'the pill carries the quest id');

  const stalePanel = loadPanel([doneQuest('claim', 'Already claimed')]);
  const staleQuest = stalePanel.api.state.quests[0];
  staleQuest.userStatus.claimedAt = '2026-01-05T00:00:00Z';
  stalePanel.api.render();
  assert.equal(stalePanel.document.querySelector('.dqc-card[data-quest="claim"] .dqc-pill').textContent, 'DONE', 'a claimed quest never shows CLAIM');
  assert.equal(stalePanel.api.state.journal.get('claim').state, 'done', 'a claimed quest clears its failed journal entry');

  // ---- a join captcha is named and not retried ---------------------------
  const joinPanel = loadPanel([{ id: 'j1', config: { messages: { questName: 'Captcha join' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } }, userStatus: {} }]);
  const joinApi = joinPanel.api;
  joinApi.state.selected.add('j1');
  let joinPosts = 0;
  joinApi.setPost(async () => { joinPosts += 1; throw { status: 400, body: { captcha_key: ['invalid'], captcha_sitekey: 'abc' } }; });
  joinApi.queueJoin(joinApi.state.quests[0], joinApi.taskOf(joinApi.state.quests[0]));
  await sleep(250);
  assert.equal(joinPosts, 1, 'a join captcha is not retried');
  assert.ok(joinApi.state.lines.some((line) => line.text === 'join needs the captcha for Captcha join · join it in the Discord Quests tab'), 'the join captcha is named with the fix');
  assert.ok(!joinApi.state.quests[0].userStatus.enrolledAt, 'the quest is not marked joined');
  assert.equal(joinApi.blocked.has('j1'), false, 'a captcha join is not a skipped quest');
  assert.equal(joinApi.state.journal.get('j1'), undefined, 'a captcha join writes no journal entry');
  assert.equal(joinApi.state.retries.get('j1') || 0, 0, 'a captcha join leaves no retry counter');
  assert.equal(joinApi.state.retryUntil.get('j1') || 0, 0, 'a captcha join arms no retry timer');

  // ---- a game stand-in waits for the join ---------------------------------
  const gatePanel = loadPanel([]);
  const gateApi = gatePanel.api;
  const gateEvents = [];
  const gateMods = fakeMods(gateEvents);
  const gateQuest = gameQuest('g1', '801');
  gateApi.state.mods = gateMods;
  gateApi.state.selected.add('g1');
  gateApi.setQuests([gateQuest]);
  gateApi.setPost(async () => ({ body: {} }));
  gateApi.pumpGames(gateMods);
  assert.equal(gatePanel.context.__dqc.lanes().game, 0, 'an unjoined game quest starts no stand-in');
  assert.ok(!gateApi.state.lines.some((line) => line.text === 'game started: Play g1'), 'no game start is logged before the join');
  gateApi.queueJoin(gateQuest, gateApi.taskOf(gateQuest));
  for (let i = 0; i < 80 && gatePanel.context.__dqc.lanes().game !== 1; i += 1) await sleep(25);
  assert.ok(gateQuest.userStatus.enrolledAt, 'a good join marks the quest joined at once');
  assert.equal(gatePanel.context.__dqc.lanes().game, 1, 'the stand-in starts after the join succeeds');
  assert.ok(gateEvents.some((event) => event.type === 'RUNNING_GAMES_CHANGE' && event.added && event.added.length === 1), 'the stand-in is announced after the join');
  assert.ok(gateApi.state.lines.some((line) => line.text === 'game started: Play g1'), 'the game start is logged after the join');
  gatePanel.context.__dqc.stop();

  // ---- Stop and Start announce the stand-in again -------------------------
  const restartPanel = loadPanel([]);
  const restartApi = restartPanel.api;
  const restartEvents = [];
  const restartMods = fakeMods(restartEvents);
  restartApi.state.mods = restartMods;
  restartApi.state.selected.add('g2');
  restartApi.setQuests([enrolledGame('g2', '802')]);
  restartApi.setGameLimit(1);
  assert.equal(restartPanel.context.__dqc.lanes().game, 1, 'the stand-in starts');
  const addedBefore = restartEvents.filter((event) => event.type === 'RUNNING_GAMES_CHANGE' && event.added && event.added.length === 1).length;
  restartPanel.context.__dqc.stop();
  assert.equal(restartPanel.context.__dqc.lanes().game, 0, 'Stop closes the stand-in');
  assert.ok(restartEvents.some((event) => event.type === 'RUNNING_GAMES_CHANGE' && event.removed && event.removed.length === 1), 'Stop announces the removal');
  restartApi.state.running = true;
  restartApi.setGameLimit(1);
  assert.equal(restartPanel.context.__dqc.lanes().game, 1, 'Start brings the stand-in back');
  const addedAfter = restartEvents.filter((event) => event.type === 'RUNNING_GAMES_CHANGE' && event.added && event.added.length === 1).length;
  assert.equal(addedAfter, addedBefore + 1, 'the restarted stand-in is announced again');
  restartPanel.context.__dqc.stop();

  // ---- the name filter finds game titles, publishers and task titles ------
  const filterPanel = loadPanel([]);
  const filterApi = filterPanel.api;
  const filterQuests = [
    {
      id: 'f1',
      config: {
        messages: { questName: 'Main quest', game_title: 'The Crew Motorfest', game_publisher: 'Ubisoft' },
        application: { id: '10', name: '[Prod] Full-moon' },
        rewards: [{ orbQuantity: 25 }],
        taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 900, applications: [{ id: '10' }], title: 'Complete 3 races' } } },
      },
      userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: {} },
    },
    {
      id: 'f2',
      config: {
        messages: { questName: 'Second quest' },
        application: { id: '20', name: 'Other App' },
        rewards: [{ orbQuantity: 10 }],
        taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } },
      },
      userStatus: {},
    },
  ];
  filterApi.setQuests(filterQuests);
  const filterBox = filterPanel.document.querySelector('[data-name-filter]');
  const cards = () => Array.from(filterPanel.document.querySelectorAll('.dqc-card')).map((card) => card.dataset.quest).sort();
  filterBox.input('ubisoft');
  assert.deepEqual(cards(), ['f1'], 'the publisher matches');
  filterBox.input('motorfest');
  assert.deepEqual(cards(), ['f1'], 'the game title matches');
  filterBox.input('races');
  assert.deepEqual(cards(), ['f1'], 'the task title matches');
  filterBox.input('other app');
  assert.deepEqual(cards(), ['f2'], 'the application name still matches');
  filterBox.input('');
  assert.deepEqual(cards(), ['f1', 'f2'], 'an empty box shows every quest');

  // ---- details show the publisher -----------------------------------------
  const pubText = filterApi.questDetails(filterQuests[0]);
  assert.match(pubText, /game The Crew Motorfest · by Ubisoft/, 'details show the game title and the publisher');
  assert.ok(!pubText.includes('[Prod]'), 'the test app name stays hidden');
  const samePublisher = { id: 'p1', config: { messages: { questName: 'Same publisher', game_title: 'Motorfest', game_publisher: 'Ubisoft' }, application: { id: '11', name: 'Ubisoft' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } }, userStatus: {} };
  assert.ok(!filterApi.questDetails(samePublisher).includes('by Ubisoft'), 'a publisher that matches the app name is not repeated');
  const sameTitle = { id: 'p2', config: { messages: { questName: 'Same title', game_title: 'Motorfest', game_publisher: 'Motorfest' }, application: { id: '12', name: 'Discord' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } }, userStatus: {} };
  assert.ok(!filterApi.questDetails(sameTitle).includes('by Motorfest'), 'a publisher that matches the game title is not repeated');
  const noPublisher = { id: 'p3', config: { messages: { questName: 'No publisher' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } }, userStatus: {} };
  assert.ok(!filterApi.questDetails(noPublisher).includes('by '), 'a quest without a publisher shows no publisher text');

  // ---- hide activity: adapter, toggle, restore and crash recovery ---------
  assert.equal(api.hideActivityOn(), false, 'hide activity starts off');
  assert.equal(api.activityActions(), null, 'no webpack means no settings adapter');
  assert.deepEqual(plain(api.prefsData().global['dqc-hide-activity']), '0', 'prefs export carries the hide activity setting off');

  const actPanel = loadPanel([]);
  const actApi = actPanel.api;
  const actButton = actPanel.document.querySelector('[data-hide-activity]');
  assert.ok(actButton, 'the footer has a hide activity toggle');
  assert.equal(actButton.textContent, 'hide activity off', 'the toggle names its state');
  assert.equal(actButton.getAttribute('aria-pressed'), 'false');
  const actSettings = fakeActivity({ current: { status: { showCurrentGame: { value: true } } } });
  withWebpack(actPanel.context, { 1: { exports: actSettings.exportsObj } });
  const adapter = actApi.activityActions();
  assert.ok(adapter, 'the settings adapter is found by shape');
  assert.equal(adapter.read(), true, 'the adapter reads showCurrentGame');
  const actEvents = [];
  actApi.state.mods = fakeMods(actEvents);
  actApi.state.selected.add('g3');
  actApi.setQuests([enrolledGame('g3', '803')]);
  actApi.setGameLimit(1);
  await sleep(30);
  assert.equal(actPanel.context.__dqc.lanes().game, 1, 'the stand-in starts with hide activity off');
  assert.equal(actSettings.writes.length, 0, 'no setting is touched while hide activity is off');
  actButton.click();
  await sleep(40);
  assert.equal(actApi.hideActivityOn(), true, 'the toggle turns hide activity on');
  assert.equal(actButton.textContent, 'hide activity on');
  assert.equal(actButton.getAttribute('aria-pressed'), 'true');
  assert.equal(actSettings.current.status.showCurrentGame.value, false, 'showCurrentGame is turned off while the stand-in runs');
  assert.deepEqual(plain(actSettings.writes[0]), { table: 'status', delay: 7 }, 'the settings write uses the status table and the user settings delay');
  assert.equal(actPanel.context.localStorage.getItem('dqc-activity-restore'), '1', 'the restore marker is saved while hidden');
  assert.ok(actApi.state.lines.some((line) => line.text === 'activity hidden while quests run · Stop puts it back'), 'the panel says what it did');
  assert.ok(actApi.state.lines.some((line) => /hide activity on/.test(line.text)), 'the toggle is logged');
  actPanel.context.__dqc.stop();
  await sleep(40);
  assert.equal(actSettings.current.status.showCurrentGame.value, true, 'Stop puts showCurrentGame back on');
  assert.equal(actPanel.context.localStorage.getItem('dqc-activity-restore'), null, 'Stop clears the restore marker');
  assert.ok(actApi.state.lines.some((line) => line.text === 'activity setting restored'), 'the restore is logged');
  actButton.click();
  await sleep(20);
  assert.equal(actApi.hideActivityOn(), false, 'a second press turns hide activity off');
  assert.equal(actButton.textContent, 'hide activity off');
  assert.ok(actApi.state.lines.some((line) => line.text === 'hide activity off'), 'turning it off is logged');

  // Settings without a showCurrentGame field use the BoolValue proto.
  const boolPanel = loadPanel([]);
  const boolApi = boolPanel.api;
  const boolSettings = fakeActivity({ current: { status: {} }, proto: true, type: 2 });
  withWebpack(boolPanel.context, { 1: { exports: boolSettings.exportsObj } });
  assert.equal(boolApi.activityActions().read(), undefined, 'a missing showCurrentGame reads undefined');
  boolApi.state.mods = fakeMods([]);
  boolApi.state.selected.add('g4');
  boolApi.setQuests([enrolledGame('g4', '804')]);
  boolPanel.context.localStorage.setItem('dqc-hide-activity', '1');
  boolApi.paintActivity();
  boolApi.setGameLimit(1);
  await sleep(40);
  assert.deepEqual(plain(boolSettings.current.status.showCurrentGame), { value: false }, 'the BoolValue wrapper is created when the field is missing');
  assert.deepEqual(plain(boolSettings.writes[0]), { table: 'status', delay: 7 }, 'the ProtoClass match uses the user settings delay');
  boolPanel.context.__dqc.stop();
  await sleep(40);
  assert.deepEqual(plain(boolSettings.current.status.showCurrentGame), { value: true }, 'the BoolValue field is restored to on');

  // A setting that was already off is left alone.
  const offPanel = loadPanel([]);
  const offApi = offPanel.api;
  const offSettings = fakeActivity({ current: { status: { showCurrentGame: { value: false } } } });
  withWebpack(offPanel.context, { 1: { exports: offSettings.exportsObj } });
  offApi.state.mods = fakeMods([]);
  offApi.state.selected.add('g5');
  offApi.setQuests([enrolledGame('g5', '805')]);
  offPanel.context.localStorage.setItem('dqc-hide-activity', '1');
  offApi.setGameLimit(1);
  await sleep(40);
  assert.equal(offSettings.writes.length, 0, 'a setting that is already off is not written');
  assert.equal(offPanel.context.localStorage.getItem('dqc-activity-restore'), null, 'no restore marker is saved when nothing changed');
  offPanel.context.__dqc.stop();
  await sleep(20);

  // No settings module: the feature skips and logs a clear line.
  const skipPanel = loadPanel([]);
  const skipApi = skipPanel.api;
  delete skipPanel.context.webpackChunkdiscord_app;
  skipApi.state.mods = fakeMods([]);
  skipApi.state.selected.add('g6');
  skipApi.setQuests([enrolledGame('g6', '806')]);
  skipPanel.context.localStorage.setItem('dqc-hide-activity', '1');
  skipApi.setGameLimit(1);
  await sleep(30);
  assert.ok(skipApi.state.lines.some((line) => line.text === 'hide activity needs the Discord desktop settings · skipped'), 'a client without the settings skips with a line');
  skipPanel.context.__dqc.stop();

  // A settings write that fails logs a warning and leaves the run alone.
  const failPanel = loadPanel([]);
  const failApi = failPanel.api;
  const failSettings = fakeActivity({ current: { status: {} }, reject: true });
  withWebpack(failPanel.context, { 1: { exports: failSettings.exportsObj } });
  failApi.state.mods = fakeMods([]);
  failApi.state.selected.add('g7');
  failApi.setQuests([enrolledGame('g7', '807')]);
  failPanel.context.localStorage.setItem('dqc-hide-activity', '1');
  failApi.setGameLimit(1);
  await sleep(40);
  assert.ok(failApi.state.lines.some((line) => line.text === 'could not hide activity: settings locked'), 'a rejected write logs the reason');
  assert.equal(failPanel.context.localStorage.getItem('dqc-activity-restore'), null, 'a failed hide saves no restore marker');
  failPanel.context.__dqc.stop();

  // A sync throw is caught too.
  const throwPanel = loadPanel([]);
  const throwApi = throwPanel.api;
  const throwSettings = fakeActivity({ current: { status: {} }, throwSync: true });
  withWebpack(throwPanel.context, { 1: { exports: throwSettings.exportsObj } });
  throwApi.state.mods = fakeMods([]);
  throwApi.state.selected.add('g8');
  throwApi.setQuests([enrolledGame('g8', '808')]);
  throwPanel.context.localStorage.setItem('dqc-hide-activity', '1');
  throwApi.setGameLimit(1);
  await sleep(30);
  assert.ok(throwApi.state.lines.some((line) => line.text === 'could not hide activity: settings closed'), 'a sync throw logs the reason');
  throwPanel.context.__dqc.stop();

  // Adapter fallbacks: no BoolValue with an existing field, and the missing-proto error.
  const noBool = fakeActivity({ current: { status: { showCurrentGame: { value: true } } }, noBool: true });
  withWebpack(panel.context, { 1: { exports: noBool.exportsObj } });
  const noBoolAdapter = api.activityActions();
  assert.ok(noBoolAdapter, 'an action creator without a BoolValue export still adapts an existing field');
  await noBoolAdapter.write(false);
  assert.equal(noBool.current.status.showCurrentGame.value, false, 'an existing boolean field is changed in place');
  const noBoolEmpty = fakeActivity({ current: { status: {} }, noBool: true });
  withWebpack(panel.context, { 1: { exports: noBoolEmpty.exportsObj } });
  assert.throws(() => api.activityActions().write(false), /BoolValue proto type not found/, 'a missing field without a BoolValue proto throws a clear error');
  withWebpack(panel.context, { 1: { exports: { Z: { updateAsync() {}, type: 2 } } } });
  assert.equal(api.activityActions(), null, 'an unrelated updateAsync module is ignored');

  // Crash recovery: a marker left from the last run restores the setting on load.
  const crashPanel = loadPanel([], { store: { 'dqc-activity-restore': '1' } });
  const crashApi = crashPanel.api;
  const crashSettings = fakeActivity({ current: { status: { showCurrentGame: { value: false } } } });
  withWebpack(crashPanel.context, { 1: { exports: crashSettings.exportsObj } });
  crashApi.restoreHiddenActivity();
  await sleep(40);
  assert.equal(crashSettings.current.status.showCurrentGame.value, true, 'the crash marker turns showCurrentGame back on');
  assert.equal(crashPanel.context.localStorage.getItem('dqc-activity-restore'), null, 'the crash marker is cleared after the restore');
  assert.ok(crashApi.state.lines.some((line) => line.text === 'activity setting restored after the last run'), 'the crash restore is logged');
  crashApi.restoreHiddenActivity();
  await sleep(20);
  assert.equal(crashSettings.writes.length, 1, 'no marker means no restore write');
  crashPanel.context.localStorage.setItem('dqc-activity-restore', '1');
  delete crashPanel.context.webpackChunkdiscord_app;
  crashApi.restoreHiddenActivity();
  await sleep(20);
  assert.equal(crashPanel.context.localStorage.getItem('dqc-activity-restore'), '1', 'with no settings module the marker waits for the next load');

  // Prefs import carries the hide activity toggle.
  const prefPanel = loadPanel([]);
  const prefApi = prefPanel.api;
  const prefButton = prefPanel.document.querySelector('[data-hide-activity]');
  prefApi.importPrefsText(JSON.stringify({ schema: 'dqc-prefs', version: 1, prefs: {}, global: { 'dqc-hide-activity': '1' }, lists: {} }));
  assert.equal(prefApi.hideActivityOn(), true, 'prefs import turns hide activity on');
  assert.equal(prefButton.textContent, 'hide activity on', 'prefs import repaints the toggle');
  prefApi.importPrefsText(JSON.stringify({ schema: 'dqc-prefs', version: 1, prefs: {}, global: { 'dqc-hide-activity': '0' }, lists: {} }));
  assert.equal(prefApi.hideActivityOn(), false, 'prefs import turns hide activity off');

  // ---- source and artifact pins -------------------------------------------
  const built = read('discord-quest-completer.js');
  const lanesSrc = read('src/45-work-lanes.js');
  const gameSrc = read('src/50-lanes.js');
  const workSrc = read('src/40-work.js');
  const panelSrc = read('src/30-panel.js');
  for (const needle of ['function claimOutcome', 'reward not confirmed', 'join needs the captcha for ', 'hide activity', 'showCurrentGame', 'dqc-activity-restore', 'gamePublisher', 'claim it in Discord']) {
    assert.ok(built.includes(needle), 'the built script carries ' + needle);
  }
  assert.match(lanesSrc, /function claimOutcome/, 'the claim reply check lives with the claim');
  assert.match(lanesSrc, /join needs the captcha for /, 'enroll names the captcha');
  assert.match(lanesSrc, /enrolledAt: \(quest\.userStatus/, 'a good join marks the quest joined');
  assert.match(gameSrc, /function activityActions/, 'the settings adapter lives in the game lane');
  assert.match(gameSrc, /PreloadedUserSettings/, 'the adapter looks for the user settings proto');
  assert.match(gameSrc, /standIns\.clear\(\)/, 'Stop clears the stand-in table so Start can announce it again');
  assert.match(gameSrc, /quest\.userStatus && quest\.userStatus\.enrolledAt\)\) continue;/, 'the game lane waits for the join');
  assert.match(workSrc, /game_publisher/, 'details read the publisher');
  assert.match(workSrc, /Claim the reward'/, 'the ready pill says what it does');
  assert.match(panelSrc, /data-hide-activity/, 'the panel has the hide activity toggle');
  assert.match(read('package.json'), /tools\/round441\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.54\.0/, 'the changelog names 4.54.0');
  assert.match(read('README.md'), /4\.54\.0/, 'the README names 4.54.0');
  assert.match(read('docs/VERIFY.md'), /4\.54\.0/, 'VERIFY has the 4.54.0 steps');
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND72.md')), 'the round 72 research doc exists');
  const lines = built.split('\n').length - 1;
  const left = BUDGET - lines;
  assert.ok(left >= 25, 'the paste build keeps at least 25 free lines, has ' + left);

  console.log('round441 ok');
})().catch((err) => { console.error(err); process.exit(1); });
