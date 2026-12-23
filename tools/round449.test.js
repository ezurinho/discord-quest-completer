'use strict';

// 4.50.0: claims follow Discord's reward modal (platform and location), an
// already-claimed reply counts as done, a nested claim reply is read, CTA
// subtitles and old quest fields show in details, and tiered Orbs keep the
// base and Nitro amounts apart.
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

function doneQuest(id, name, rewards, extra = {}) {
  return {
    id,
    config: {
      messages: { questName: name },
      rewards_config: { assignment_method: 1, platforms: [0], rewards },
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } },
    },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', completedAt: '2026-01-02T00:00:00Z', progress: { WATCH_VIDEO: { value: 60 } } },
    ...extra,
  };
}

function manualQuest(id, cta, extra = {}) {
  return {
    id,
    config: {
      messages: { questName: 'Manual ' + id },
      rewards: [{ orbQuantity: 10 }],
      cta_config: cta,
      taskConfigV2: { tasks: { ACHIEVEMENT_IN_ACTIVITY: { target: 1 } } },
    },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: {} },
    ...extra,
  };
}

(async () => {
  assert.equal(version, '4.50.0', 'the package carries the new version');

  const panel = loadPanel([]);
  const api = panel.api;

  // ---- claim modal kind and body -------------------------------------------
  assert.equal(api.claimModalKind(rewardQuest('k1', [{ type: 1 }])), 'rewardCode', 'a reward code uses the reward code modal');
  assert.equal(api.claimModalKind(rewardQuest('k2', [{ type: 2 }])), 'inGame', 'an in-game reward uses the in-game modal');
  assert.equal(api.claimModalKind(rewardQuest('k3', [{ type: 3 }])), 'collectible', 'a collectible uses the collectible modal');
  assert.equal(api.claimModalKind(rewardQuest('k4', [{ type: 4 }])), 'virtualCurrency', 'Orbs use the virtual currency modal');
  assert.equal(api.claimModalKind(rewardQuest('k5', [{ type: 5 }])), 'fractionalPremium', 'a Nitro trial uses the fractional premium modal');
  assert.equal(api.claimModalKind(rewardQuest('k6', [{ tag: 1, messages: { name: 'Old' } }])), 'rewardCode', 'an old tag 1 reward uses the reward code modal');
  assert.equal(api.claimModalKind(rewardQuest('k7', [])), 'rewardCode', 'a quest with no reward list uses the reward code modal');
  assert.equal(api.claimModalKind(rewardQuest('k8', [{ type: 2 }, { type: 3 }])), 'collectible', 'a collectible wins over an in-game reward');
  assert.equal(api.claimModalKind(rewardQuest('k9', [{ type: 3 }, { type: 5 }])), 'fractionalPremium', 'a Nitro trial wins over a collectible');
  assert.equal(api.claimModalKind(rewardQuest('k10', [{ type: 1 }, { type: 4 }])), 'virtualCurrency', 'Orbs win over a reward code');
  assert.equal(api.claimModalKind(rewardQuest('k11', [{ type: 1 }, { type: 2 }])), 'inGame', 'an in-game reward wins over a reward code');

  assert.deepEqual(plain(api.claimBody(rewardQuest('b1', [{ type: 1 }]))), { platform: 0, location: 25, is_targeted: false, metadata_sealed: null, traffic_metadata_sealed: null }, 'a reward code claims from the reward modal on cross-platform');
  assert.deepEqual(plain(api.claimBody(rewardQuest('b2', [{ type: 4 }]))), { platform: 0, location: 11, is_targeted: false, metadata_sealed: null, traffic_metadata_sealed: null }, 'Orbs claim from Quest Home on cross-platform');
  assert.deepEqual(plain(api.claimBody(rewardQuest('b3', [{ type: 3 }]))), { platform: 0, location: 11, is_targeted: false, metadata_sealed: null, traffic_metadata_sealed: null }, 'a collectible claims from Quest Home on cross-platform');
  assert.deepEqual(plain(api.claimBody(rewardQuest('b4', [{ type: 2 }], { config: { messages: { questName: 'In game' }, rewards_config: { assignment_method: 1, platforms: [4], rewards: [{ type: 2 }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } }))), { platform: 4, location: 11, is_targeted: false, metadata_sealed: null, traffic_metadata_sealed: null }, 'an in-game reward uses the first configured platform');
  assert.equal(api.claimBody(rewardQuest('b5', [{ type: 2 }], { config: { messages: { questName: 'Console' }, rewards_config: { assignment_method: 1, platforms: [1, 2, 4], rewards: [{ type: 2 }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } })).platform, 1, 'the first platform in the list wins');
  assert.equal(api.claimBody(rewardQuest('b6', [{ type: 2 }], { config: { messages: { questName: 'Bad platforms' }, rewards_config: { assignment_method: 1, platforms: ['x', 9, 4], rewards: [{ type: 2 }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } })).platform, 4, 'an invalid platform is skipped');
  assert.equal(api.claimBody(rewardQuest('b7', [{ type: 2 }], { config: { messages: { questName: 'No platforms' }, rewards_config: { assignment_method: 1, rewards: [{ type: 2 }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } })).platform, 0, 'a missing platform list falls back to cross-platform');
  assert.equal(api.claimBody(rewardQuest('b8', [{ type: 2 }, { type: 3 }], { config: { messages: { questName: 'Mixed' }, rewards_config: { assignment_method: 1, platforms: [4], rewards: [{ type: 2 }, { type: 3 }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } })).platform, 0, 'a collectible mixed with an in-game reward stays cross-platform');
  assert.equal(api.claimBody(rewardQuest('b9', [{ type: 1 }], { trafficMetadataSealed: 'seal-1' })).traffic_metadata_sealed, 'seal-1', 'the claim body keeps the sealed blob');

  // ---- the claim request uses the modal body --------------------------------
  const codePanel = loadPanel([doneQuest('c1', 'Code claim', [{ type: 1, messages: { name: 'Code' } }])]);
  const codeApi = codePanel.api;
  codeApi.state.selected.add('c1');
  const codePosts = [];
  codeApi.setPost(async (req) => { codePosts.push(req); return { body: { claimed_at: '2026-01-03T00:00:00Z', errors: [] } }; });
  codeApi.queueClaim(codeApi.state.quests[0]);
  for (let i = 0; i < 80 && (codeApi.state.journal.get('c1') || {}).state !== 'done'; i += 1) await sleep(25);
  assert.equal(codePosts.length, 1, 'the reward code claim sends one request');
  assert.match(codePosts[0].url, /\/quests\/c1\/claim-reward$/);
  assert.equal(codePosts[0].body.location, 25, 'the reward code claim uses the reward modal location');
  assert.equal(codePosts[0].body.platform, 0, 'the reward code claim uses cross-platform');

  const gamePanel = loadPanel([doneQuest('g1', 'Game claim', [{ type: 2, messages: { name: 'Mask' } }], { config: { messages: { questName: 'Game claim' }, rewards_config: { assignment_method: 1, platforms: [4], rewards: [{ type: 2, messages: { name: 'Mask' } }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } })]);
  const gameApi = gamePanel.api;
  gameApi.state.selected.add('g1');
  const gamePosts = [];
  gameApi.setPost(async (req) => { gamePosts.push(req); return { body: { claimed_at: '2026-01-03T00:00:00Z', errors: [] } }; });
  gameApi.queueClaim(gameApi.state.quests[0]);
  for (let i = 0; i < 80 && (gameApi.state.journal.get('g1') || {}).state !== 'done'; i += 1) await sleep(25);
  assert.equal(gamePosts.length, 1, 'the in-game claim sends one request');
  assert.equal(gamePosts[0].body.location, 11, 'the in-game claim uses the Quest Home location');
  assert.equal(gamePosts[0].body.platform, 4, 'the in-game claim uses the first configured platform');

  // ---- nested claim reply and already claimed -------------------------------
  assert.deepEqual(plain(api.claimOutcome({ body: { user_status: { claimed_at: '2026-01-05T00:00:00Z' } } })), { ok: true, note: '', at: '2026-01-05T00:00:00Z' }, 'a nested user_status claimed_at is read');
  assert.deepEqual(plain(api.claimOutcome({ body: { questUserStatus: { claimedAt: '2026-01-06T00:00:00Z' } } })), { ok: true, note: '', at: '2026-01-06T00:00:00Z' }, 'a nested camelCase claimedAt is read');
  assert.deepEqual(plain(api.claimOutcome({ body: { user_status: { claimed_at: null }, errors: [] } })), { ok: false, note: '', at: '' }, 'a nested null claimed_at did not claim');
  assert.deepEqual(plain(api.claimOutcome({ body: { user_status: { claimed_at: '2026-01-05T00:00:00Z' }, errors: [{ message: 'bonus sku failed' }] } })), { ok: true, note: 'bonus sku failed', at: '2026-01-05T00:00:00Z' }, 'a nested claim with a partial error still counts');

  const alreadyPanel = loadPanel([doneQuest('a1', 'Already claimed', [{ orbQuantity: 10 }])]);
  const alreadyApi = alreadyPanel.api;
  alreadyApi.state.selected.add('a1');
  let alreadyPosts = 0;
  alreadyApi.setPost(async () => { alreadyPosts += 1; throw { status: 400, body: { code: 260010, message: 'User has already claimed a reward for the given quest' } }; });
  alreadyApi.queueClaim(alreadyApi.state.quests[0]);
  for (let i = 0; i < 80 && (alreadyApi.state.journal.get('a1') || {}).state !== 'done'; i += 1) await sleep(25);
  assert.equal(alreadyPosts, 1, 'an already claimed reply is not retried');
  assert.equal(alreadyApi.state.journal.get('a1').state, 'done', 'an already claimed reply is saved as done');
  assert.ok(alreadyApi.state.quests[0].userStatus.claimedAt, 'an already claimed reply marks the quest claimed');
  assert.ok(alreadyApi.state.lines.some((line) => line.text === 'already claimed Already claimed'), 'the log says the reward was already claimed');
  assert.equal(alreadyPanel.document.querySelector('.dqc-card[data-quest="a1"] .dqc-pill').textContent, 'DONE', 'the already claimed card says DONE');

  // ---- CTA subtitle and old quest link --------------------------------------
  const withSub = manualQuest('m1', { link: 'https://example.test/tickets', button_label: 'Get Tickets', subtitle: 'In Theatres Christmas Day' });
  assert.match(api.questDetails(withSub), /cta: Get Tickets · In Theatres Christmas Day · https:\/\/example\.test\/tickets/, 'details show the CTA label, subtitle and link');
  const subOnly = manualQuest('m2', { link: 'https://example.test/watch', subtitle: 'Watch Now' });
  assert.match(api.questDetails(subOnly), /cta: Watch Now · https:\/\/example\.test\/watch/, 'a CTA with no label shows the subtitle and link');
  const sameSub = manualQuest('m3', { link: 'https://example.test/same', button_label: 'Play Now', subtitle: 'Play Now' });
  assert.match(api.questDetails(sameSub), /cta: Play Now · https:\/\/example\.test\/same/, 'a subtitle that matches the label is not repeated');
  const oldLink = { id: 'old1', config: { messages: { quest_name: 'V2.2' }, application_name: 'Honkai Star Rail', application_id: '1121201675240210523', get_game_link: 'https://hsr.hoyoverse.com/gift', rewards_config: { rewards: [{ tag: 1, messages: { name: 'V2.2 Bundle' } }] } } };
  assert.match(api.questDetails(oldLink), /cta: https:\/\/hsr\.hoyoverse\.com\/gift/, 'an old quest with no CTA config shows its game link');
  assert.match(api.questDetails(oldLink), /app Honkai Star Rail/, 'an old quest shows its application name');
  const supportedCta = { id: 'v1', config: { messages: { questName: 'Watch' }, rewards: [{ orbQuantity: 10 }], cta_config: { link: 'https://example.test/ad', button_label: 'Learn More', subtitle: 'Ad' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } }, userStatus: { progress: {} } };
  assert.doesNotMatch(api.questDetails(supportedCta), /cta:/, 'a supported quest adds no CTA line');

  // ---- old application fields and reward code platforms ---------------------
  const oldAppTask = { id: 'old2', config: { messages: { questName: 'Old app' }, application_name: 'Old Game', application_id: '999', rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 900 } } } }, userStatus: { progress: {} } };
  const oldTask = api.taskOf(oldAppTask);
  assert.equal(oldTask.appId, '999', 'a task without config.application reads application_id');
  assert.equal(oldTask.appName, 'Old Game', 'a task without config.application reads application_name');
  assert.match(api.questDetails(oldAppTask), /app Old Game/, 'details show the old application name');

  const oldPlatform = { id: 'old3', config: { messages: { quest_name: 'Erangel Classic' }, reward_code_platforms: [4], rewards_config: { rewards: [{ type: 1, messages: { name: 'Pack', redemption_instructions_by_platform: { '4': 'Redeem on PUBG' } } }] } } };
  assert.equal(api.platformsText(oldPlatform), 'redeem on PC', 'reward_code_platforms is read when rewards_config.platforms is missing');
  assert.match(api.questDetails(oldPlatform), /redeem: Redeem on PUBG · redeem on PC/, 'details show the redemption text and the old platform list');
  const anyOld = { id: 'old4', config: { messages: { quest_name: 'Any' }, reward_code_platforms: [0], rewards_config: { rewards: [{ type: 1 }] } } };
  assert.equal(api.platformsText(anyOld), '', 'a cross-platform-only old list adds no line');
  const wilds = { id: 'wilds', config: { messages: { quest_name: 'Wilds' }, rewards_config: { platforms: [1, 2, 4], rewards: [{ type: 1, messages: { name: 'Wilds', redemption_instructions_by_platform: { '1': 'Xbox steps', '2': 'PlayStation steps', '4': 'PC steps' } } }] } } };
  assert.equal((api.questDetails(wilds).match(/redeem on Xbox, PlayStation, PC/g) || []).length, 1, 'the platform list is not repeated when the redemption text is the platform list');

  // ---- tiered Orbs keep base and Nitro apart --------------------------------
  const tiered = rewardQuest('t1', [{ orbQuantity: 0, tiers: [{ orbQuantity: 100, premiumOrbQuantity: 120 }, { orbQuantity: 200, premiumOrbQuantity: 240 }] }], { config: { messages: { questName: 'Tiered' }, rewards_config: { assignment_method: 2, platforms: [0], rewards: [{ orbQuantity: 0, tiers: [{ orbQuantity: 100, premiumOrbQuantity: 120 }, { orbQuantity: 200, premiumOrbQuantity: 240 }] }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(api.orbsOf(tiered), 200, 'a tiered reward shows the top base amount, not the Nitro amount');
  assert.equal(api.nitroTotalOf(tiered), 240, 'a tiered reward shows the top Nitro amount');
  assert.equal(api.nitroOrbsOf(tiered), 240, 'a tiered reward keeps the Nitro bonus');
  const tie = rewardQuest('t2', [{ orbQuantity: 0, tiers: [{ orbQuantity: 100, premiumOrbQuantity: 100 }, { orbQuantity: 100, premiumOrbQuantity: 120 }] }], { config: { messages: { questName: 'Tie' }, rewards_config: { assignment_method: 2, platforms: [0], rewards: [{ orbQuantity: 0, tiers: [{ orbQuantity: 100, premiumOrbQuantity: 100 }, { orbQuantity: 100, premiumOrbQuantity: 120 }] }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(api.orbsOf(tie), 100, 'a tier tie keeps the base amount');
  assert.equal(api.nitroOrbsOf(tie), 120, 'a tier tie picks the higher Nitro amount');
  assert.equal(api.nitroTotalOf(tie), 120, 'a tier tie shows the higher Nitro total');
  const premiumOnly = rewardQuest('t3', [{ orbQuantity: 0, tiers: [{ premiumOrbQuantity: 150 }] }], { config: { messages: { questName: 'Premium only' }, rewards_config: { assignment_method: 2, platforms: [0], rewards: [{ orbQuantity: 0, tiers: [{ premiumOrbQuantity: 150 }] }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(api.orbsOf(premiumOnly), 150, 'a tier list with only a Nitro amount still shows a number');
  assert.equal(api.nitroTotalOf(premiumOnly), 150, 'a tier list with only a Nitro amount keeps the Nitro total');

  // ---- source pins and line budget -----------------------------------------
  const source = read('discord-quest-completer.js');
  for (const needle of ['function claimBody', 'function claimModalKind', '260010', 'already claimed ', 'reward_code_platforms', 'get_game_link', 'application_name', 'platforms = platformsText(quest)']) {
    assert.ok(source.includes(needle), 'the built script carries: ' + needle);
  }
  const lanesSrc = read('src/45-work-lanes.js');
  assert.match(lanesSrc, /function claimBody\(quest\)/, 'the claim body helper lives with the claim');
  assert.match(lanesSrc, /function claimModalKind\(quest\)/, 'the reward modal helper lives with the claim');
  assert.match(lanesSrc, /Number\(err\.body\.code\) === 260010/, 'an already claimed reply is handled');
  const clientSrc = read('src/20-client.js');
  assert.match(clientSrc, /reward_code_platforms/, 'the platform helper reads the old reward code platform list');
  assert.match(clientSrc, /cfg\.application_name/, 'the task helper reads the old application name');
  const workSrc = read('src/40-work.js');
  assert.match(workSrc, /subtitle/, 'the CTA helper reads the subtitle');
  assert.match(workSrc, /get_game_link/, 'the CTA helper reads the old game link');
  assert.match(read('package.json'), /tools\/round449\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.50\.0/, 'the changelog names 4.50.0');
  assert.match(read('README.md'), /4\.50\.0/, 'the README names 4.50.0');
  assert.match(read('docs/VERIFY.md'), /4\.50\.0/, 'VERIFY has the 4.50.0 steps');
  const lines = source.split('\n').length - 1;
  assert.ok(BUDGET - lines >= 25, 'the paste build keeps 25 free lines: ' + lines);

  console.log('round449: claim modal body, already claimed, CTA subtitle, old fields and tiered Orbs pass');
})().catch((err) => { console.error(err); process.exit(1); });
