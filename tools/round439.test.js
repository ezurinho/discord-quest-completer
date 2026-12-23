'use strict';

// 4.49.0: a reward code from the claim reply is saved and copied at once,
// a claim with no code fetches the reward code right away, video quests show
// their video title in details, and the history dialog has a sync button.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel } = require('./panel-harness');
const { version } = require('../package.json');
const BUDGET = require('./budget');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function codeQuest(id) {
  return {
    id,
    config: {
      messages: { questName: 'Jetpack code' },
      rewards_config: { rewards: [{ type: 1, messages: { name: 'Orange Buddy Jetpack' } }] },
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } },
    },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', completedAt: '2026-01-02T00:00:00Z', progress: { WATCH_VIDEO: { value: 60 } } },
  };
}

(async () => {
  assert.equal(version, '4.49.0', 'the package carries the new version');

  const panel = loadPanel([]);
  const { api, document } = panel;

  // ---- claimCode: read a code from a claim or reward-code reply -----------
  assert.equal(api.claimCode({ body: { code: 'A-1' } }), 'A-1', 'the code field is read');
  assert.equal(api.claimCode({ body: { claim_code: 'B-2' } }), 'B-2', 'claim_code is read');
  assert.equal(api.claimCode({ body: { redemption_code: 'C-3' } }), 'C-3', 'redemption_code is read');
  assert.equal(api.claimCode({ body: { reward_code: 'D-4' } }), 'D-4', 'reward_code is read');
  assert.equal(api.claimCode({ body: { rewardCode: 'E-5' } }), 'E-5', 'rewardCode is read');
  assert.equal(api.claimCode({ code: 'F-6' }), 'F-6', 'a bare body is read');
  assert.equal(api.claimCode({ body: { code: '  G-7  ' } }), 'G-7', 'the code is trimmed');
  assert.equal(api.claimCode({ body: {} }), '', 'no code reads empty');
  assert.equal(api.claimCode(null), '', 'no reply reads empty');

  // ---- a claim reply with a code saves and copies it at once --------------
  const claimPanel = loadPanel([codeQuest('rc1')]);
  const claimApi = claimPanel.api;
  claimApi.state.selected.add('rc1');
  claimApi.setPost(async () => ({ body: { code: 'CLAIM-9' } }));
  claimApi.queueClaim(claimApi.state.quests[0]);
  await sleep(250);
  assert.equal(claimApi.state.codes.get('rc1'), 'CLAIM-9', 'the claim reply code is stored');
  assert.ok(claimApi.state.lines.some((line) => line.text === 'claimed Jetpack code'), 'the claim is logged');
  assert.ok(claimApi.state.lines.some((line) => line.text === 'reward code for Jetpack code: CLAIM-9'), 'the code is logged');
  assert.ok(claimApi.state.lines.some((line) => line.text === 'reward code copied to the clipboard'), 'the copy is logged');
  assert.ok(claimPanel.clipboard.includes('CLAIM-9'), 'the code is copied to the clipboard');
  assert.match(claimApi.questDetails(claimApi.state.quests[0]), /code CLAIM-9/, 'details show the code');
  const claimChip = claimPanel.document.querySelector('.dqc-card[data-quest="rc1"] .dqc-card-code');
  assert.ok(claimChip, 'the claimed reward-code quest has a code chip');
  assert.match(claimChip.getAttribute('title'), /Copy the reward code again/, 'the code chip says it copies again');

  // ---- a claim reply with no code fetches the reward code right away ------
  const autoPanel = loadPanel([codeQuest('rc2')]);
  const autoApi = autoPanel.api;
  autoApi.state.selected.add('rc2');
  const autoGets = [];
  autoApi.state.mods = { api: { get: async (opts) => { autoGets.push(opts.url); return { body: { code: 'FETCH-7' } }; } } };
  autoApi.setPost(async () => ({ body: {} }));
  autoApi.queueClaim(autoApi.state.quests[0]);
  await sleep(250);
  assert.equal(autoGets[0], '/quests/rc2/reward-code', 'the reward code is fetched after a claim with no code');
  assert.equal(autoApi.state.codes.get('rc2'), 'FETCH-7', 'the fetched code is stored');
  assert.ok(autoApi.state.lines.some((line) => line.text === 'reward code for Jetpack code: FETCH-7'), 'the fetched code is logged');
  assert.ok(autoPanel.clipboard.includes('FETCH-7'), 'the fetched code is copied to the clipboard');

  // A claim with no code on an Orb quest makes no reward-code request.
  const orbPanel = loadPanel([{ id: 'orb1', config: { messages: { questName: 'Orbs done' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } }, userStatus: { enrolledAt: '2026-01-01T00:00:00Z', completedAt: '2026-01-02T00:00:00Z', progress: { WATCH_VIDEO: { value: 60 } } } }]);
  const orbApi = orbPanel.api;
  orbApi.state.selected.add('orb1');
  const orbGets = [];
  orbApi.state.mods = { api: { get: async (opts) => { orbGets.push(opts.url); return { body: { code: 'NOPE' } }; } } };
  orbApi.setPost(async () => ({ body: {} }));
  orbApi.queueClaim(orbApi.state.quests[0]);
  await sleep(250);
  assert.equal(orbGets.length, 0, 'an Orb claim makes no reward-code request');
  assert.equal(orbApi.state.codes.size, 0, 'an Orb claim stores no code');

  // ---- video title in details ---------------------------------------------
  const videoQuest = { id: 'v1', config: { messages: { questName: 'Watch a video' }, rewards: [{ orbQuantity: 10 }], video_metadata: { messages: { video_title: 'Dune: Prophecy Trailer' } }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 900 } } } }, userStatus: {} };
  assert.equal(api.taskOf(videoQuest).title, 'Dune: Prophecy Trailer', 'the video title is read from video_metadata');
  assert.match(api.questDetails(videoQuest), /Dune: Prophecy Trailer/, 'details show the video title');
  const camelVideo = { id: 'v2', config: { messages: { questName: 'Watch a video' }, rewards: [{ orbQuantity: 10 }], videoMetadata: { messages: { video_title: 'Camel Trailer' } }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 900 } } } }, userStatus: {} };
  assert.equal(api.taskOf(camelVideo).title, 'Camel Trailer', 'camelCase videoMetadata is read');
  const taskVideo = { id: 'v3', config: { messages: { questName: 'Watch a video' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 900, messages: { video_title: 'Task Video' } } } } }, userStatus: {} };
  assert.equal(api.taskOf(taskVideo).title, 'Task Video', 'task messages video_title is read');
  const taskWins = { id: 'v4', config: { messages: { questName: 'Watch a video' }, rewards: [{ orbQuantity: 10 }], video_metadata: { messages: { video_title: 'Video Title' } }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 900, messages: { task_title: 'Task Title', video_title: 'Task Video' } } } } }, userStatus: {} };
  assert.equal(api.taskOf(taskWins).title, 'Task Title', 'task_title wins over the video title');
  const plainVideo = { id: 'v5', config: { messages: { questName: 'Watch a video' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 900 } } } }, userStatus: {} };
  assert.ok(!api.questDetails(plainVideo).includes('Dune'), 'a video quest without a title shows none');

  // ---- history sync button ------------------------------------------------
  const histPanel = loadPanel([]);
  const histApi = histPanel.api;
  histApi.state.account = 'u1';
  histPanel.document.querySelector('[data-history-open]').click();
  assert.equal(histPanel.document.querySelector('#dqc-history').hidden, false, 'the history dialog opens');
  const syncButton = histPanel.document.querySelector('#dqc-history-sync');
  assert.ok(syncButton, 'the history dialog has a sync button');
  const claimedBody = { quests: [{ id: 'h1', config: { messages: { quest_name: 'Synced one' }, rewards: [{ orb_quantity: 120 }] }, user_status: { claimed_at: '2026-01-05T00:00:00Z' } }] };
  histApi.state.mods = { api: { get: async () => ({ body: claimedBody }) } };
  syncButton.click();
  await sleep(50);
  const saved = JSON.parse(histPanel.context.localStorage.getItem('dqc-history:u1') || '[]');
  assert.equal(saved.length, 1, 'the sync button adds the claimed quest');
  assert.equal(saved[0].id, 'h1');
  assert.equal(saved[0].orbs, 120);
  assert.equal(saved[0].at, Date.parse('2026-01-05T00:00:00Z'));
  assert.ok(histApi.state.lines.some((line) => line.text === 'history synced: 1 claimed on Discord · 1 new'), 'the sync is logged');
  assert.match(histPanel.document.querySelector('[data-history-list]').textContent, /Synced one/, 'the history list shows the synced quest');
  syncButton.click();
  await sleep(50);
  assert.ok(histApi.state.lines.some((line) => line.text === 'history is up to date · 1 claimed on Discord'), 'a second sync says it is up to date');
  assert.equal(JSON.parse(histPanel.context.localStorage.getItem('dqc-history:u1') || '[]').length, 1, 'a second sync adds nothing');

  const noApiPanel = loadPanel([]);
  noApiPanel.document.querySelector('[data-history-open]').click();
  noApiPanel.api.state.mods = {};
  noApiPanel.context.fetch = undefined;
  noApiPanel.document.querySelector('#dqc-history-sync').click();
  await sleep(30);
  assert.ok(noApiPanel.api.state.lines.some((line) => line.text === 'history sync needs the client API · open the Quests page and retry'), 'no API logs a clear line');

  const emptyPanel = loadPanel([]);
  emptyPanel.document.querySelector('[data-history-open]').click();
  emptyPanel.api.state.mods = { api: { get: async () => ({ body: { quests: [] } }) } };
  emptyPanel.document.querySelector('#dqc-history-sync').click();
  await sleep(30);
  assert.ok(emptyPanel.api.state.lines.some((line) => line.text === 'no claimed quests on Discord'), 'an empty claimed list logs a clear line');

  // ---- source and artifact pins -------------------------------------------
  const built = read('discord-quest-completer.js');
  const clientSrc = read('src/20-client.js');
  const lanesSrc = read('src/45-work-lanes.js');
  const panelSrc = read('src/30-panel.js');
  for (const needle of ['function claimCode(', 'function afterClaimCode(', 'function copyCode(', 'function syncHistory(', 'dqc-history-sync', 'video_title', 'history is up to date · ', 'no claimed quests on Discord', 'history sync needs the client API', 'reward code for ']) {
    assert.ok(built.includes(needle), 'the built script carries ' + needle);
  }
  assert.match(clientSrc, /video_metadata/, 'the client reads the video metadata');
  assert.match(clientSrc, /video_title/, 'the client reads the video title');
  assert.match(lanesSrc, /function claimCode\(res\)/, 'claimCode is a pure helper');
  assert.match(lanesSrc, /function afterClaimCode\(quest, name, res\)/, 'afterClaimCode handles the claim reply code');
  assert.match(lanesSrc, /function fetchRewardCode\(quest, force\)/, 'fetchRewardCode takes a force flag');
  assert.match(lanesSrc, /function copyCode\(code\)/, 'copyCode is shared by the claim and the fetch');
  assert.match(panelSrc, /dqc-history-sync/, 'the history dialog has a sync button');
  assert.match(panelSrc, /function syncHistory\(\)/, 'syncHistory lives in the panel helpers');
  assert.match(read('package.json'), /tools\/round439\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.49\.0/, 'the changelog names 4.49.0');
  assert.match(read('README.md'), /4\.49\.0/, 'the README names 4.49.0');
  assert.match(read('docs/VERIFY.md'), /4\.49\.0/, 'VERIFY has the 4.49.0 steps');
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND70.md')), 'the round 70 research doc exists');
  const lines = built.split('\n').length - 1;
  const left = BUDGET - lines;
  assert.ok(left >= 25, 'the paste build keeps at least 25 free lines, has ' + left);

  console.log('round439 ok');
})().catch((err) => { console.error(err); process.exit(1); });
