'use strict';

// 4.54.0: the game icon follows the panel theme, a reward code claim picks the
// PC platform when the quest lists one, a co-sponsor shows in details and
// supplies redemption steps when the reward has none, and the reward filter
// names code, collectible, Nitro trial and in-game rewards.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel } = require('./panel-harness');
const { version } = require('../package.json');
const BUDGET = require('./budget');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

  // ---- theme-aware game icon ------------------------------------------------
  const allTiles = videoQuest('t1', { config: { messages: { questName: 'Tiles' }, assets: { game_tile: 'quests/t1/main.png', game_tile_dark: 'quests/t1/dark.png', game_tile_light: 'quests/t1/light.png' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  const darkPanel = loadPanel([], { theme: 'dark' });
  assert.equal(darkPanel.api.questIcon(allTiles), 'https://cdn.discordapp.com/quests/t1/dark.png', 'the dark theme picks the dark game tile');
  assert.equal(darkPanel.api.questIcon(allTiles, 'light'), 'https://cdn.discordapp.com/quests/t1/light.png', 'an explicit light theme picks the light game tile');
  const lightPanel = loadPanel([], { theme: 'light' });
  assert.equal(lightPanel.api.questIcon(allTiles), 'https://cdn.discordapp.com/quests/t1/light.png', 'the light panel picks the light game tile');
  const mainOnly = videoQuest('t2', { config: { messages: { questName: 'Main' }, assets: { game_tile: 'quests/t2/main.png' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(lightPanel.api.questIcon(mainOnly), 'https://cdn.discordapp.com/quests/t2/main.png', 'a quest with only the main tile keeps it in the light theme');
  const placeholderDark = videoQuest('t3', { config: { messages: { questName: 'Fallback' }, assets: { game_tile: 'PLACEHOLDER', game_tile_dark: 'PLACEHOLDER', game_tile_light: 'quests/t3/light.png' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(darkPanel.api.questIcon(placeholderDark), 'https://cdn.discordapp.com/quests/t3/light.png', 'a dark placeholder falls through to the light tile');

  const themePanel = loadPanel([allTiles], { theme: 'dark' });
  const cardSrc = () => themePanel.document.querySelector('.dqc-card .dqc-icon-img').getAttribute('src');
  assert.equal(cardSrc(), 'https://cdn.discordapp.com/quests/t1/dark.png', 'the card starts with the dark game tile');
  themePanel.document.querySelector('#dqc-theme').click();
  assert.equal(themePanel.document.querySelector('#dqc-panel').getAttribute('data-theme'), 'light', 'the theme button switches to light');
  assert.equal(cardSrc(), 'https://cdn.discordapp.com/quests/t1/light.png', 'the card swaps to the light game tile after the theme switch');

  // ---- reward code claim platform ------------------------------------------
  const claimApi = loadPanel([]).api;
  const pcCode = rewardQuest('pc1', [{ type: 1, messages: { name: 'PC code' } }], { config: { messages: { questName: 'PC code' }, rewards_config: { assignment_method: 1, platforms: [4], rewards: [{ type: 1, messages: { name: 'PC code' } }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(claimApi.claimBody(pcCode).platform, 4, 'a PC-only reward code claims on the PC platform');
  const multiCode = rewardQuest('pc2', [{ type: 1, messages: { name: 'Multi code' } }], { config: { messages: { questName: 'Multi code' }, rewards_config: { assignment_method: 1, platforms: [1, 2, 4], rewards: [{ type: 1, messages: { name: 'Multi code' } }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(claimApi.claimBody(multiCode).platform, 4, 'a reward code that lists PC claims on the PC platform');
  const anyCode = rewardQuest('pc3', [{ type: 1, messages: { name: 'Any code' } }], { config: { messages: { questName: 'Any code' }, rewards_config: { assignment_method: 1, platforms: [0, 1, 2, 3, 4], rewards: [{ type: 1, messages: { name: 'Any code' } }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(claimApi.claimBody(anyCode).platform, 0, 'a cross-platform reward code keeps platform 0');
  const consoleOnlyCode = rewardQuest('pc4', [{ type: 1, messages: { name: 'Console code' } }], { config: { messages: { questName: 'Console code' }, rewards_config: { assignment_method: 1, platforms: [1, 2], rewards: [{ type: 1, messages: { name: 'Console code' } }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(claimApi.claimBody(consoleOnlyCode).platform, 1, 'a console-only reward code uses the first listed platform');
  const oldCode = { id: 'pc5', config: { messages: { quest_name: 'Old code' }, reward_code_platforms: [4], rewards_config: { rewards: [{ type: 1, messages: { name: 'Old code' } }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } };
  assert.equal(claimApi.claimBody(oldCode).platform, 4, 'an old reward_code_platforms list picks the PC platform');
  const inGamePc = rewardQuest('pc6', [{ type: 2, messages: { name: 'Mask' } }], { config: { messages: { questName: 'In game' }, rewards_config: { assignment_method: 1, platforms: [4], rewards: [{ type: 2, messages: { name: 'Mask' } }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(claimApi.claimBody(inGamePc).platform, 4, 'an in-game reward keeps its first configured platform');
  const inGameMulti = rewardQuest('pc7', [{ type: 2, messages: { name: 'Mask' } }], { config: { messages: { questName: 'In game multi' }, rewards_config: { assignment_method: 1, platforms: [1, 2, 4], rewards: [{ type: 2, messages: { name: 'Mask' } }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(claimApi.claimBody(inGameMulti).platform, 1, 'an in-game reward keeps the first platform in the list');
  const collectiblePc = rewardQuest('pc8', [{ type: 3, messages: { name: 'Ornament' } }], { config: { messages: { questName: 'Collectible' }, rewards_config: { assignment_method: 1, platforms: [4], rewards: [{ type: 3, messages: { name: 'Ornament' } }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(claimApi.claimBody(collectiblePc).platform, 0, 'a collectible stays cross-platform');

  const claimPanel = loadPanel([{ ...pcCode, userStatus: { completedAt: '2026-01-02T00:00:00Z', progress: { WATCH_VIDEO: { value: 60 } } } }]);
  const claimPosts = [];
  claimPanel.api.state.selected.add('pc1');
  claimPanel.api.setPost(async (req) => { claimPosts.push(req); return { body: { claimed_at: '2026-01-03T00:00:00Z', errors: [] } }; });
  claimPanel.api.queueClaim(claimPanel.api.state.quests[0]);
  for (let i = 0; i < 80 && (claimPanel.api.state.journal.get('pc1') || {}).state !== 'done'; i += 1) await sleep(25);
  assert.equal(claimPosts.length, 1, 'the PC reward code claim sends one request');
  assert.equal(claimPosts[0].body.platform, 4, 'the claim request sends the PC platform');

  // ---- co-sponsor metadata --------------------------------------------------
  const coQuest = rewardQuest('co1', [{ type: 1, messages: { name: 'Crown' } }], { config: { messages: { questName: 'WoW x Mtn Dew' }, cosponsor_metadata: { name: 'Mountain Dew', redemption_instructions: 'Grab a pack at [the site](https://example.test/pack)' }, rewards_config: { assignment_method: 1, platforms: [0], rewards: [{ type: 1, messages: { name: 'Crown' } }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.match(claimApi.questDetails(coQuest), /co-sponsor Mountain Dew/, 'details name the co-sponsor');
  assert.equal(claimApi.redeemText(coQuest), 'redeem: Grab a pack at the site (https://example.test/pack)', 'co-sponsor steps fill in when the reward has no steps');
  const coWithSteps = rewardQuest('co2', [{ type: 1, messages: { name: 'Crown', redemption_instructions_by_platform: { '0': 'Redeem in the game.' } } }], { config: { messages: { questName: 'WoW x Mtn Dew' }, cosponsor_metadata: { name: 'Mountain Dew', redemption_instructions: 'Grab a pack at the site.' }, rewards_config: { assignment_method: 1, platforms: [0], rewards: [{ type: 1, messages: { name: 'Crown', redemption_instructions_by_platform: { '0': 'Redeem in the game.' } } }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(claimApi.redeemText(coWithSteps), 'redeem: Redeem in the game.', 'reward steps win over the co-sponsor steps');
  assert.doesNotMatch(claimApi.questDetails(videoQuest('co3')), /co-sponsor/, 'a quest without a co-sponsor adds no co-sponsor line');

  // ---- reward filter names every reward type --------------------------------
  assert.equal(claimApi.rewardKind(rewardQuest('r1', [{ type: 1, messages: { name: 'Code' } }])), 'code', 'a reward code quest is a code quest');
  assert.equal(claimApi.rewardKind(rewardQuest('r2', [{ type: 3, messages: { name: 'Ornament' } }])), 'collectible', 'a collectible quest is a collectible quest');
  assert.equal(claimApi.rewardKind(rewardQuest('r3', [{ type: 5, messages: { name: '1 day of Nitro' } }])), 'nitro', 'a Nitro trial quest is a nitro quest');
  assert.equal(claimApi.rewardKind(rewardQuest('r4', [{ type: 2, messages: { name: 'Mask' } }])), 'ingame', 'an in-game reward quest is an ingame quest');
  assert.equal(claimApi.rewardKind(rewardQuest('r5', [{ orbQuantity: 10 }])), 'orbs', 'an Orb quest is an orbs quest');
  assert.equal(claimApi.rewardKind(rewardQuest('r6', [])), 'other', 'a quest with no known reward is other');

  // ---- source pins and line budget -----------------------------------------
  const source = read('discord-quest-completer.js');
  for (const needle of ['function questIcon(quest, theme)', 'function cosponsorOf', 'function claimPlatform', 'co-sponsor ', "REWARD_KEYS = ['all', 'orbs', 'code', 'collectible', 'nitro', 'ingame', 'other']", 'data-theme']) {
    assert.ok(source.includes(needle), 'the built script carries: ' + needle);
  }
  const workSrc = read('src/40-work.js');
  assert.match(workSrc, /function questIcon\(quest, theme\)/, 'the quest icon helper takes a theme');
  assert.match(workSrc, /coText = co && co\.name \? 'co-sponsor ' \+ co\.name : ''/, 'details build the co-sponsor line');
  const clientSrc = read('src/20-client.js');
  assert.match(clientSrc, /function cosponsorOf\(quest\)/, 'the co-sponsor helper lives with the client helpers');
  const lanesSrc = read('src/45-work-lanes.js');
  assert.match(lanesSrc, /function claimPlatform\(quest, kind\)/, 'the claim platform helper lives with the claim');
  const panelSrc = read('src/30-panel.js');
  assert.match(panelSrc, /panelTheme\(\{ dark: 'light', light: 'rgb', rgb: 'dark' \}\[panelTheme\(\)\] \|\| 'light'\); state\.sig = ''; render\(\);/, 'the theme switch re-renders the card icons');
  assert.match(read('package.json'), /tools\/round452\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.54\.0/, 'the changelog names 4.54.0');
  assert.match(read('README.md'), /4\.54\.0/, 'the README names 4.54.0');
  assert.match(read('docs/VERIFY.md'), /4\.54\.0/, 'VERIFY has the 4.54.0 steps');
  const lines = source.split('\n').length - 1;
  assert.ok(BUDGET - lines >= 25, 'the paste build keeps 25 free lines: ' + lines);

  console.log('round452: theme icon, reward code platform, co-sponsor and reward filter pass');
})().catch((err) => { console.error(err); process.exit(1); });
