'use strict';

// 4.43.0: quest progress can arrive as a Map, a video progress reply updates
// the card at once, a console quest with both console keys stays a console
// quest, the render signature follows names, dates and joins, claimed history
// uses Discord's claimed Orb amount, an account switch drops the old balance
// and reward codes, and details name reward and code expiry dates.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel } = require('./panel-harness');
const { version } = require('../package.json');
const BUDGET = require('./budget');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const now = () => new Date().toISOString();

(async () => {
  assert.equal(version, '4.43.0', 'the package carries the new version');

  // ---- Map progress, console pair, video key and video reply --------------
  const mapQuest = {
    id: 'map1',
    config: {
      messages: { questName: 'Map video' },
      rewards: [{ orbQuantity: 15 }],
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } },
    },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: new Map([['WATCH_VIDEO', { value: 30 }]]) },
  };
  const consolePair = {
    id: 'both',
    config: {
      messages: { questName: 'Console pair' },
      application: { id: '555', name: 'Console App' },
      rewards: [{ orbQuantity: 5 }],
      taskConfigV2: { tasks: { PLAY_ON_XBOX: { target: 600 }, PLAY_ON_PLAYSTATION: { target: 600 } } },
    },
    userStatus: {},
  };
  const videoPair = {
    id: 'vp',
    config: {
      messages: { questName: 'Video pair' },
      rewards: [{ orbQuantity: 5 }],
      taskConfigV2: { tasks: { WATCH_VIDEO_ON_MOBILE: { target: 60 }, WATCH_VIDEO: { target: 60 } } },
    },
    userStatus: {},
  };
  const panel = loadPanel([]);
  const { api, document } = panel;
  api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u1' }) } };
  api.state.selected.add('map1');
  api.setQuests([mapQuest, consolePair, videoPair]);

  assert.equal(api.questValue(mapQuest, 'WATCH_VIDEO'), 30, 'a Map progress entry is read');
  let card = document.querySelector('.dqc-card[data-quest="map1"]');
  assert.match(card.querySelector('.dqc-meta').textContent, /30 \/ 60 s/, 'a Map progress paints the real amount');
  assert.match(card.querySelector('.dqc-meta').textContent, /50%/, 'a Map progress paints the real percent');

  const consoleTask = api.taskOf(consolePair);
  assert.equal(consoleTask.type, 'CONSOLE', 'a quest with Xbox and PlayStation keys is not a desktop game');
  assert.equal(consoleTask.key, 'PLAY_ON_XBOX', 'the first console key stays the task key');
  assert.deepEqual(Array.from(consoleTask.consoles), ['PLAY_ON_XBOX', 'PLAY_ON_PLAYSTATION'], 'both console keys are named');
  card = document.querySelector('.dqc-card[data-quest="both"]');
  assert.equal(card.querySelector('.dqc-pill').textContent, 'MANUAL', 'a console quest stays manual');
  assert.equal(card.querySelector('.dqc-pill').getAttribute('title'), 'Needs a linked Xbox or PlayStation', 'both consoles are named in the tooltip');
  assert.equal(card.querySelector('.dqc-pick').getAttribute('disabled'), '', 'a console quest has no selectable checkbox');
  assert.match(api.taskNote(consolePair, consoleTask), /link your Xbox or PlayStation account/, 'the task note names both consoles');
  assert.match(api.questDetails(consolePair), /^console · target 600 s/, 'details still call it a console task');

  const videoTask = api.taskOf(videoPair);
  assert.equal(videoTask.key, 'WATCH_VIDEO', 'the desktop video key wins over the mobile key');
  assert.equal(videoTask.type, 'VIDEO', 'a video pair quest is a video quest');

  const posts = [];
  api.setPost(async (opts) => {
    posts.push(opts);
    return { body: { progress: { WATCH_VIDEO: { value: 45 } }, completed_at: '2026-12-23T12:00:00Z' } };
  });
  api.state.running = true;
  await api.videoTick(mapQuest, api.taskOf(mapQuest));
  assert.equal(posts.length, 1, 'one video progress request is sent');
  assert.ok(posts[0].url.endsWith('/quests/map1/video-progress'), 'the video progress endpoint is used');
  assert.ok(posts[0].body.timestamp >= 32, 'the Map progress value sets the video clock base: ' + posts[0].body.timestamp);
  assert.equal(api.questValue(mapQuest, 'WATCH_VIDEO'), 45, 'the video reply merges progress at once');
  assert.equal(mapQuest.userStatus.completedAt, '2026-12-23T12:00:00Z', 'the video reply merges completion at once');
  api.render();
  card = document.querySelector('.dqc-card[data-quest="map1"]');
  assert.equal(card.querySelector('.dqc-pill').textContent, 'CLAIM', 'a completed unclaimed quest from the reply shows CLAIM');
  assert.match(card.querySelector('.dqc-meta').textContent, /45 \/ 60 s/, 'the card shows the progress from the reply');

  const wrapQuest = {
    id: 'wrap',
    config: { messages: { questName: 'Wrapped video' }, rewards: [{ orbQuantity: 5 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: {} },
  };
  api.setQuests([wrapQuest]);
  api.state.selected.add('wrap');
  api.setPost(async () => ({ body: { quest_user_status: { progress: { WATCH_VIDEO: { value: 12 } } } } }));
  await api.videoTick(wrapQuest, api.taskOf(wrapQuest));
  assert.equal(api.questValue(wrapQuest, 'WATCH_VIDEO'), 12, 'a wrapped quest_user_status reply is merged too');

  const plainQuest = {
    id: 'plain',
    config: { messages: { questName: 'Plain reply' }, rewards: [{ orbQuantity: 5 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: { WATCH_VIDEO: { value: 5 } } },
  };
  api.setPost(async () => ({ ok: true }));
  await api.videoTick(plainQuest, api.taskOf(plainQuest));
  assert.equal(api.questValue(plainQuest, 'WATCH_VIDEO'), 5, 'a reply without a status keeps the old progress');

  // ---- render signature follows name, join and expiry ---------------------
  const sigPanel = loadPanel([]);
  const sigApi = sigPanel.api;
  sigApi.state.running = false;
  sigApi.state.mods = { userStore: { getCurrentUser: () => ({ id: 's1' }) } };
  sigApi.state.selected.add('s1');
  const base = {
    id: 's1',
    config: {
      messages: { questName: 'Old name' },
      rewards: [{ orbQuantity: 10 }],
      expiresAt: new Date(Date.now() + 2 * 86400000 + 60000).toISOString(),
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } },
    },
    userStatus: { progress: {} },
  };
  sigApi.setQuests([base]);
  let sigCard = sigPanel.document.querySelector('.dqc-card[data-quest="s1"]');
  assert.match(sigCard.querySelector('.dqc-meta').textContent, /ends in 2d/, 'a two day quest shows two days');
  assert.equal(sigCard.querySelector('.dqc-pill').textContent, 'NOT JOINED', 'an unjoined quest says NOT JOINED');
  const joined = JSON.parse(JSON.stringify(base));
  joined.userStatus.enrolledAt = now();
  sigApi.setQuests([joined]);
  sigCard = sigPanel.document.querySelector('.dqc-card[data-quest="s1"]');
  assert.equal(sigCard.querySelector('.dqc-pill').textContent, 'QUEUE', 'a join updates the pill on render');
  const renamed = JSON.parse(JSON.stringify(joined));
  renamed.config.messages.questName = 'New name';
  renamed.config.expiresAt = new Date(Date.now() + 3 * 3600000).toISOString();
  sigApi.setQuests([renamed]);
  sigCard = sigPanel.document.querySelector('.dqc-card[data-quest="s1"]');
  assert.match(sigCard.querySelector('.dqc-name').textContent, /New name/, 'a new quest name updates the card');
  assert.match(sigCard.querySelector('.dqc-meta').textContent, /ends in 3h/, 'a new end date updates the card');

  // ---- claimed history uses Discord's claimed Orb amount ------------------
  const claimPanel = loadPanel([]);
  const claimApi = claimPanel.api;
  claimApi.state.mods = {
    userStore: { getCurrentUser: () => ({ id: 'u9' }) },
    api: {
      get: async ({ url }) => {
        assert.equal(url, '/quests/@me/claimed', 'the claimed endpoint is read');
        return { body: { quests: [
          { id: 'c1', config: { messages: { quest_name: 'Orb Nitro' }, rewards: [{ type: 4, orb_quantity: 200 }] }, user_status: { claimed_at: '2026-12-20T10:00:00Z', orb_quantity_claimed: 240 } },
          { id: 'c2', config: { messages: { quest_name: 'Plain Orb' }, rewards: [{ type: 4, orb_quantity: 150 }] }, user_status: { claimed_at: '2026-12-19T10:00:00Z' } },
        ] } };
      },
    },
  };
  const claimed = await claimApi.claimedQuests(claimApi.state.mods);
  assert.equal(claimed.find((row) => row.id === 'c1').orbs, 240, 'orb_quantity_claimed wins over the base reward');
  assert.equal(claimed.find((row) => row.id === 'c2').orbs, 150, 'a quest without the claimed field falls back to the reward');
  const synced = await claimApi.syncClaimed(claimApi.state.mods);
  assert.equal(synced.added, 2, 'both claimed quests sync into history');
  const savedHistory = JSON.parse(claimPanel.context.localStorage.getItem('dqc-history:u9') || '[]');
  assert.equal(savedHistory.find((row) => row.id === 'c1').orbs, 240, 'history saves the claimed Orb amount');

  // ---- account switch clears the old balance and reward code --------------
  const acctPanel = loadPanel([]);
  const acctApi = acctPanel.api;
  let userId = 'a1';
  acctApi.state.mods = { userStore: { getCurrentUser: () => ({ id: userId }) }, currencyStore: { getCurrentBalance: () => 1250 } };
  acctApi.setQuests([{
    id: 'ac1',
    config: { messages: { questName: 'Account quest' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } },
    userStatus: {},
  }]);
  acctApi.toggleDetails('ac1');
  acctApi.state.codes.set('ac1', 'OLD-CODE');
  acctApi.render();
  assert.equal(acctPanel.document.querySelector('[data-balance]').textContent, 'balance 1,250 orbs', 'the first account balance shows');
  userId = 'b2';
  acctApi.toggleDetails('ac1');
  assert.equal(acctPanel.document.querySelector('[data-balance]').textContent, 'balance —', 'an account switch drops the old store balance');
  assert.equal(acctApi.state.codes.size, 0, 'an account switch clears the old reward codes');
  let balanceGets = 0;
  acctApi.state.mods.api = { get: async ({ url }) => { assert.equal(url, '/users/@me/virtual-currency/balance'); balanceGets += 1; return { body: { balance: 777 } }; } };
  assert.equal(await acctApi.refreshBalance(true), 777, 'the new account reads its own balance');
  assert.equal(acctPanel.document.querySelector('[data-balance]').textContent, 'balance 777 orbs', 'the new account balance shows');
  assert.equal(balanceGets, 1, 'one balance read is sent');
  assert.equal(acctApi.state.balanceStale, true, 'a store still showing the old number stays untrusted');

  // ---- reward expiry, code expiry and search by reward name ---------------
  const detailPanel = loadPanel([]);
  const detailApi = detailPanel.api;
  const expiryQuest = {
    id: 'ex1',
    config: {
      messages: { questName: 'Expiry quest' },
      rewards_config: { rewards: [{ type: 3, orb_quantity: 0, expires_at: '2027-03-02T08:00:00+00:00' }] },
      reward_code_expires_at: '2027-01-05T00:00:00+00:00',
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } },
    },
    userStatus: {},
  };
  const detailText = detailApi.questDetails(expiryQuest);
  assert.match(detailText, /reward expires /, 'details name the reward expiry date');
  assert.match(detailText, /code expires /, 'details name the code expiry date');
  const camelExpiry = {
    id: 'ex2',
    config: {
      messages: { questName: 'Camel expiry' },
      rewards: [{ orbQuantity: 0, expiresAt: '2027-04-02T08:00:00+00:00' }],
      rewardCodeExpiresAt: '2027-02-05T00:00:00+00:00',
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } },
    },
    userStatus: {},
  };
  assert.match(detailApi.questDetails(camelExpiry), /reward expires .+ · code expires /, 'camelCase expiry fields are read too');

  const searchPanel = loadPanel([]);
  const searchApi = searchPanel.api;
  searchApi.state.mods = { userStore: { getCurrentUser: () => ({ id: 's1' }) } };
  searchApi.setQuests([
    { id: 'sq1', config: { messages: { questName: 'Watch a video' }, rewards_config: { rewards: [{ type: 3, messages: { name: 'Goose Thug' } }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } }, userStatus: {} },
    { id: 'sq2', config: { messages: { questName: 'Play a game' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 60, applications: [{ id: '1' }] } } } }, userStatus: {} },
  ]);
  searchPanel.document.querySelector('[data-name-filter]').input('goose');
  const found = Array.from(searchPanel.document.querySelectorAll('.dqc-card'));
  assert.equal(found.length, 1, 'the name filter finds a quest by its reward name');
  assert.equal(found[0].dataset.quest, 'sq1', 'the reward name match is the right quest');
  assert.match(searchPanel.document.querySelector('[data-filter-state]').textContent, /1 of 2/, 'the filter state counts the reward name match');
  searchPanel.document.querySelector('[data-name-filter]').input('');

  // ---- source pins and line budget ----------------------------------------
  const source = read('discord-quest-completer.js');
  for (const needle of ['function progressEntry', 'function setQuestValue', 'state.balanceStale', 'reward expires ', 'Needs a linked Xbox or PlayStation', 'claimedOrbsOf({ config, userStatus: status })']) {
    assert.ok(source.includes(needle), 'the built script carries: ' + needle);
  }
  assert.ok(read('src/20-client.js').includes("key === 'WATCH_VIDEO'"), 'the desktop video key is preferred');
  assert.ok(read('src/40-work.js').includes('task.consoles && task.consoles.length > 1'), 'both consoles are named');
  const lines = source.split('\n').length - 1;
  assert.ok(BUDGET - lines >= 25, 'the paste build keeps 25 free lines: ' + lines);

  console.log('round442: map progress, video reply, console pair, render signature, claimed orbs, account switch, expiry and reward search pass');
})();
