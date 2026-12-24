'use strict';

// 4.53.0: a quest card shows its game icon, details show limited and tiered
// reward facts plus a claimed tier, a mobile activity says it needs the mobile
// app, the Orb goal ladder adds the 2,800 Nitro credit goal, and old quests
// read redemption steps from the config messages too.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel } = require('./panel-harness');
const { version } = require('../package.json');
const BUDGET = require('./budget');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');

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

(async () => {
  assert.equal(version, '4.53.0', 'the package carries the new version');

  const panel = loadPanel([]);
  const api = panel.api;

  // ---- game icon from the quest assets --------------------------------------
  const withTile = videoQuest('q1', { config: { messages: { questName: 'Tile' }, assets: { game_tile: 'quests/q1/123.jpg' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(api.questIcon(withTile), 'https://cdn.discordapp.com/quests/q1/123.jpg', 'a quest game tile becomes a CDN URL');
  const bare = videoQuest('q2', { config: { messages: { questName: 'Bare' }, assets: { game_tile: 'game_tile.png' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(api.questIcon(bare), 'https://cdn.discordapp.com/quests/q2/game_tile.png', 'an old bare game tile becomes a CDN URL');
  const dark = videoQuest('q3', { config: { messages: { questName: 'Dark' }, assets: { game_tile: 'PLACEHOLDER', game_tile_dark: 'quests/q3/dark.png', game_tile_light: 'quests/q3/light.png' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(api.questIcon(dark), 'https://cdn.discordapp.com/quests/q3/dark.png', 'a placeholder game tile falls back to the dark tile');
  const light = videoQuest('q4', { config: { messages: { questName: 'Light' }, assets: { game_tile: 'PLACEHOLDER', game_tile_dark: '', game_tile_light: 'quests/q4/light.png' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(api.questIcon(light), 'https://cdn.discordapp.com/quests/q4/light.png', 'a missing dark tile falls back to the light tile');
  assert.equal(api.questIcon(videoQuest('q5', { config: { messages: { questName: 'None' }, assets: { game_tile: 'PLACEHOLDER' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } })), '', 'a placeholder with no fallback has no icon');
  assert.equal(api.questIcon(videoQuest('q6', { config: { messages: { questName: 'Bad' }, assets: { game_tile: '../evil.png' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } })), '', 'a bad asset path has no icon');
  assert.equal(api.questIcon(videoQuest('bad id', { config: { messages: { questName: 'Bad id' }, assets: { game_tile: 'x.png' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } })), '', 'a bad quest id has no icon');

  const tileCard = api.cardFor(withTile).outerHTML;
  assert.match(tileCard, /class="dqc-icon-img"/, 'the card shows the game icon image');
  assert.match(tileCard, /src="https:\/\/cdn\.discordapp\.com\/quests\/q1\/123\.jpg"/, 'the card image points at the quest CDN');
  assert.match(tileCard, /loading="lazy"/, 'the card image loads lazily');
  const noIconCard = api.cardFor(videoQuest('q7')).outerHTML;
  assert.doesNotMatch(noIconCard, /dqc-icon-img/, 'a quest with no tile keeps the plain icon');

  // ---- reward facts in details ----------------------------------------------
  const limited = videoQuest('l1', { config: { messages: { questName: 'Limited' }, rewards_config: { assignment_method: 1, rewards: [{ type: 1, approximate_count: 300000, messages: { name: 'Bundle' } }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(api.rewardFacts(limited), 'limited ~300,000', 'an approximate count becomes a limited note');
  assert.match(api.questDetails(limited), /limited ~300,000/, 'details show the limited note');
  const tiered = videoQuest('t1', { config: { messages: { questName: 'Tiered' }, rewards_config: { assignment_method: 2, rewards: [{ type: 1, messages: { name: 'Top' } }, { type: 1, messages: { name: 'Low' } }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } }, userStatus: { claimedTier: 2 } });
  assert.equal(api.rewardFacts(tiered), 'tiered · 2 tiers · claimed tier 2', 'a tiered reward names its tiers and claimed tier');
  assert.match(api.questDetails(tiered), /tiered · 2 tiers · claimed tier 2/, 'details show the tiered facts');
  assert.equal(api.rewardFacts(videoQuest('n1')), '', 'a plain reward adds no facts');

  // ---- mobile activity note -------------------------------------------------
  const mobileActivity = { id: 'm1', config: { messages: { questName: 'Mobile Activity' }, features: [36], taskConfigV2: { tasks: { ACHIEVEMENT_IN_ACTIVITY: { target: 1 } } } }, userStatus: {} };
  const mobileTask = api.taskOf(mobileActivity);
  assert.equal(mobileTask.mobileActivity, true, 'feature 36 marks a mobile activity');
  assert.equal(api.taskNote(mobileActivity, mobileTask), 'finish in the Discord mobile app', 'a mobile activity says to use the mobile app');
  assert.match(api.cardFor(mobileActivity).outerHTML, /title="Needs the mobile app"/, 'the mobile activity pill says it needs the mobile app');
  const activity = { id: 'm2', config: { messages: { questName: 'Activity' }, taskConfigV2: { tasks: { ACHIEVEMENT_IN_ACTIVITY: { target: 1 } } } }, userStatus: {} };
  const activityTask = api.taskOf(activity);
  assert.equal(activityTask.mobileActivity, false, 'a plain activity is not a mobile activity');
  assert.equal(api.taskNote(activity, activityTask), 'credited by the activity', 'a plain activity keeps the old note');
  assert.match(api.cardFor(activity).outerHTML, /title="Credited by the activity"/, 'a plain activity keeps the old pill title');

  // ---- Orb goal 2,800 Nitro credit ------------------------------------------
  const goalPanel = loadPanel([]);
  const goal = goalPanel.document.querySelector('[data-orb-goal]');
  goalPanel.context.localStorage.setItem('dqc-orb-goal', '2800');
  goalPanel.api.render();
  assert.match(goal.textContent, /^Orb goal 2800 · .* · Nitro credit$/, 'the 2,800 goal names the Nitro credit');
  assert.match(goal.getAttribute('aria-label'), /Orb goal 2800 \(Nitro credit\)/, 'the 2,800 goal aria label names the Nitro credit');
  assert.equal(goal.getAttribute('title'), 'Nitro credit costs 2,800 Orbs', 'the 2,800 goal title names the price');

  // ---- config-level redemption fallback -------------------------------------
  const old = { id: 'old1', config: { messages: { quest_name: 'Old', reward_name: 'Old Bundle', reward_redemption_instructions_by_platform: { 4: 'Redeem on PC at [site](https://example.test/redeem)' } }, rewards_config: { rewards: [{ tag: 1, messages: { name: 'Old Bundle' } }] } } };
  assert.match(api.redeemText(old), /^redeem: Redeem on PC at site \(https:\/\/example\.test\/redeem\)/, 'old config messages provide the redemption steps');

  // ---- source pins and line budget -----------------------------------------
  const source = read('discord-quest-completer.js');
  for (const needle of ['function questIcon', 'function rewardFacts', 'dqc-icon-img', 'limited ~', 'tiered · ', 'claimed tier ', 'mobileActivity', 'Needs the mobile app', 'finish in the Discord mobile app', 'Nitro credit costs 2,800 Orbs', 'reward_redemption_instructions_by_platform']) {
    assert.ok(source.includes(needle), 'the built script carries: ' + needle);
  }
  const clientSrc = read('src/20-client.js');
  assert.match(clientSrc, /function rewardFacts\(quest\)/, 'the reward facts helper lives with the client helpers');
  assert.match(clientSrc, /mobileActivity: Boolean/, 'the task parser marks mobile activities');
  const workSrc = read('src/40-work.js');
  assert.match(workSrc, /function questIcon\(quest, theme\)/, 'the quest icon helper lives with the work helpers');
  assert.match(workSrc, /iconImg\.addEventListener\('error'/, 'a broken icon is removed so the plain icon stays');
  const panelSrc = read('src/30-panel.js');
  assert.match(panelSrc, /\.dqc-icon-img\{/, 'the game icon has a style');
  assert.match(read('package.json'), /tools\/round451\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.53\.0/, 'the changelog names 4.53.0');
  assert.match(read('README.md'), /4\.53\.0/, 'the README names 4.53.0');
  assert.match(read('docs/VERIFY.md'), /4\.53\.0/, 'VERIFY has the 4.53.0 steps');
  const lines = source.split('\n').length - 1;
  assert.ok(BUDGET - lines >= 25, 'the paste build keeps 25 free lines: ' + lines);

  console.log('round451: game icon, reward facts, mobile activity, Nitro credit goal and old redemption fallback pass');
})().catch((err) => { console.error(err); process.exit(1); });
