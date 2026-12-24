'use strict';

// 4.54.0: placeholder names are skipped, a test task title does not hide the
// real task text, a Nitro trial without a name uses its day count, and a
// reward image shows in the details box.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel } = require('./panel-harness');
const { version } = require('../package.json');
const BUDGET = require('./budget');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');

function watchQuest(id, extra = {}) {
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

function rewardQuest(id, rewards, extra = {}) {
  return {
    id,
    config: {
      messages: { questName: 'Reward ' + id },
      rewards_config: { assignment_method: 1, platforms: [0], rewards },
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } },
    },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: { WATCH_VIDEO: { value: 0 } } },
    ...extra,
  };
}

(async () => {
  assert.equal(version, '4.54.0', 'the package carries the new version');
  const api = loadPanel([]).api;

  // ---- placeholder names ----------------------------------------------------
  const allPlaceholder = watchQuest('p1', { config: { messages: { quest_name: 'PLACEHOLDER', game_title: 'PLACEHOLDER', game_publisher: 'PLACEHOLDER' }, application: { id: '111', name: 'PLACEHOLDER' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(api.taskOf(allPlaceholder).name, 'p1', 'a quest with only placeholder names falls back to its id');
  assert.equal(api.taskOf(allPlaceholder).appName, '', 'a placeholder app name is not kept as the game name');
  const gameName = watchQuest('p2', { config: { messages: { quest_name: 'PLACEHOLDER', game_title: 'The Bad Guys 2' }, application: { id: '222', name: 'PLACEHOLDER' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(api.taskOf(gameName).name, 'The Bad Guys 2', 'a placeholder quest name falls back to the game title');
  const appName = watchQuest('p3', { config: { messages: { quest_name: 'PLACEHOLDER', game_title: 'PLACEHOLDER' }, application: { id: '333', name: 'Old Game' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(api.taskOf(appName).name, 'Old Game', 'a placeholder quest name falls back to a real app name');
  const discordApp = watchQuest('p4', { config: { messages: { quest_name: 'PLACEHOLDER', game_title: 'PLACEHOLDER' }, application: { id: '444', name: 'Discord' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(api.taskOf(discordApp).name, 'p4', 'the Discord app name is not used as a quest name');

  const placeholderDetails = watchQuest('p5', { config: { messages: { quest_name: 'HIM', game_title: 'Only in theaters September 19', game_publisher: 'PLACEHOLDER' }, application: { id: '555', name: 'PLACEHOLDER' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  const detailText = api.questDetails(placeholderDetails);
  assert.ok(!detailText.includes('PLACEHOLDER'), 'details skip placeholder app, game and publisher names');
  assert.ok(!detailText.includes('app PLACEHOLDER'), 'a placeholder app name is not shown');
  assert.match(detailText, /game Only in theaters September 19/, 'a real game title still shows when the app name is a placeholder');
  const discordGame = watchQuest('p6', { config: { messages: { quest_name: 'Discord Orbs Intro', game_title: 'Discord' }, application: { id: '666', name: 'PLACEHOLDER' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.ok(!api.questDetails(discordGame).includes('game Discord'), 'the plain Discord game title is not shown as a game');

  // ---- test task title does not hide the real task text ---------------------
  const mobileActivity = watchQuest('m1', { config: { features: [36], messages: { quest_name: 'Werwulf', game_title: 'Werwulf' }, rewards: [{ orbQuantity: 700 }], taskConfigV2: { tasks: { ACHIEVEMENT_IN_ACTIVITY: { target: 5, messages: { task_title: '[Prod] Full-moon', task_description: 'Find shelter from the Werwulf to earn 700 Discord Orbs!' } } } } } });
  const mobileTask = api.taskOf(mobileActivity);
  assert.equal(mobileTask.title, '', 'a bracketed test task title is skipped');
  assert.match(api.taskNote(mobileActivity, mobileTask), /Find shelter from the Werwulf to earn 700 Discord Orbs!/, 'the real task description is shown instead');
  assert.match(api.questDetails(mobileActivity), /Find shelter from the Werwulf to earn 700 Discord Orbs!/, 'details show the real task text');
  assert.ok(!api.questDetails(mobileActivity).includes('[Prod]'), 'details hide the test task title');
  const realTitle = watchQuest('m2', { config: { messages: { quest_name: 'Real title' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { ACHIEVEMENT_IN_ACTIVITY: { target: 3, messages: { task_title: 'Complete 3 matches' } } } } } });
  assert.equal(api.taskOf(realTitle).title, 'Complete 3 matches', 'a real task title is kept');

  // ---- placeholder reward name and Nitro trial day count --------------------
  const placeholderReward = rewardQuest('r1', [{ type: 1, messages: { name: 'PLACEHOLDER' } }]);
  assert.equal(api.rewardInfo(placeholderReward).name, '', 'a placeholder reward name is dropped');
  assert.equal(api.rewardMeta(placeholderReward), ' · reward code', 'a reward code without a name still shows its type');
  const nitroDays = rewardQuest('r2', [{ type: 5, quantity: 3 }]);
  assert.equal(api.rewardInfo(nitroDays).name, '3 days of Nitro', 'a Nitro trial without a name uses its day count');
  assert.equal(api.rewardText(nitroDays), 'Nitro trial · 3 days of Nitro', 'the reward text shows the Nitro trial day count');
  const nitroOne = rewardQuest('r3', [{ type: 5, quantity: 1 }]);
  assert.equal(api.rewardInfo(nitroOne).name, '1 day of Nitro', 'one Nitro day uses the singular word');
  const nitroNamed = rewardQuest('r4', [{ type: 5, quantity: 3, messages: { name: '1 day of Nitro' } }]);
  assert.equal(api.rewardInfo(nitroNamed).name, '1 day of Nitro', 'a real Nitro reward name wins over the day count');

  // ---- reward image in the details box ---------------------------------------
  const imageReward = rewardQuest('i1', [{ type: 3, messages: { name: 'Goose Thug' }, asset: 'quests/i1/1583312157452279858.png' }]);
  assert.equal(api.rewardIcon(imageReward), 'https://cdn.discordapp.com/quests/i1/1583312157452279858.png', 'a reward image becomes a CDN URL');
  const bareReward = rewardQuest('i2', [{ type: 3, messages: { name: 'Old reward' }, asset: 'reward.jpg' }]);
  assert.equal(api.rewardIcon(bareReward), 'https://cdn.discordapp.com/quests/i2/reward.jpg', 'an old bare reward image becomes a CDN URL');
  const videoReward = rewardQuest('i3', [{ type: 3, messages: { name: 'Movie' }, asset: 'quests/i3/reward.mp4' }]);
  assert.equal(api.rewardIcon(videoReward), '', 'a reward video is not used as an image');
  const placeholderAsset = rewardQuest('i4', [{ type: 3, messages: { name: 'Test' }, asset: 'PLACEHOLDER' }]);
  assert.equal(api.rewardIcon(placeholderAsset), '', 'a placeholder reward image is skipped');
  const badAsset = rewardQuest('i5', [{ type: 3, messages: { name: 'Bad' }, asset: '../evil.png' }]);
  assert.equal(api.rewardIcon(badAsset), '', 'a bad reward image path is skipped');
  const secondImage = rewardQuest('i6', [{ type: 3, messages: { name: 'Movie' }, asset: 'quests/i6/reward.mp4' }, { type: 3, messages: { name: 'Mask' }, asset: 'quests/i6/mask.webp' }]);
  assert.equal(api.rewardIcon(secondImage), 'https://cdn.discordapp.com/quests/i6/mask.webp', 'the first image reward in the list is used');
  assert.equal(api.rewardIcon({ id: 'bad id', config: { rewards_config: { rewards: [{ asset: 'x.png' }] } } }), '', 'a bad quest id gives no reward image');

  const detailPanel = loadPanel([imageReward]);
  detailPanel.api.toggleDetails('i1');
  const shown = detailPanel.document.querySelector('.dqc-detail-img');
  assert.ok(shown, 'an open details box shows the reward image');
  assert.equal(shown.getAttribute('src'), 'https://cdn.discordapp.com/quests/i1/1583312157452279858.png', 'the details image uses the reward CDN URL');
  const plainPanel = loadPanel([videoReward]);
  plainPanel.api.toggleDetails('i3');
  assert.equal(plainPanel.document.querySelector('.dqc-detail-img'), null, 'a reward video adds no image in details');

  // ---- source pins and line budget -------------------------------------------
  const source = read('discord-quest-completer.js');
  for (const needle of ['function labelText', 'function rewardIcon', 'dqc-detail-img', 'overflow:hidden', 'rawTitle', 'qty']) {
    assert.ok(source.includes(needle), 'the built script carries: ' + needle);
  }
  const workSrc = read('src/40-work.js');
  assert.match(workSrc, /function rewardIcon\(quest\)/, 'the reward image helper lives with the work helpers');
  assert.match(workSrc, /detailImg\.addEventListener\('error'/, 'a broken reward image is removed');
  const panelSrc = read('src/30-panel.js');
  assert.match(panelSrc, /\.dqc-detail-img\{/, 'the reward image has a style');
  const clientSrc = read('src/20-client.js');
  assert.match(clientSrc, /function labelText\(v\)/, 'the placeholder text helper lives with the client helpers');
  assert.match(read('package.json'), /tools\/round453\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.54\.0/, 'the changelog names 4.54.0');
  assert.match(read('README.md'), /4\.54\.0/, 'the README names 4.54.0');
  assert.match(read('docs/VERIFY.md'), /4\.54\.0/, 'VERIFY has the 4.54.0 steps');
  const lines = source.split('\n').length - 1;
  assert.ok(BUDGET - lines >= 25, 'the paste build keeps 25 free lines: ' + lines);

  console.log('round453: placeholder names, test title, Nitro days and reward image pass');
})().catch((err) => { console.error(err); process.exit(1); });
