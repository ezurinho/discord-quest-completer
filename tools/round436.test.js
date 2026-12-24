'use strict';

// 4.51.0: rewards tell the truth (Nitro bonus Orbs, non-Orb reward names, the
// claim window, claimed Orbs), task types are named right (mobile, stream,
// console, achievement, unknown), and joins and claims go out one at a time
// with a random gap instead of a burst.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel } = require('./panel-harness');
const { version } = require('../package.json');
const BUDGET = require('./budget');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function video(id, name, extra) {
  return {
    id,
    config: {
      messages: { questName: name },
      rewards: [{ orbQuantity: 10 }],
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60, applications: [{ id: '1' }] } } },
      ...(extra || {}),
    },
    userStatus: { enrolledAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 0 } } },
  };
}

function quest(id, tasks, extra) {
  return {
    id,
    config: {
      messages: { questName: id },
      taskConfigV2: { tasks },
      ...(extra || {}),
    },
    userStatus: {},
  };
}

(async () => {
  assert.equal(version, '4.51.0', 'the package carries the new version');

  const panel = loadPanel([]);
  const { api, document } = panel;

  // ---- Orbs: base stays the sort number, Nitro bonus is separate ----------
  const rq = (id, config, userStatus) => ({ id, config: { taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } }, ...config }, userStatus: userStatus || {} });
  const nitro = rq('n1', { rewards_config: { assignment_method: 1, rewards: [{ type: 4, orb_quantity: 200, premium_orb_quantity: 240 }] } });
  assert.equal(api.orbsOf(nitro), 200, 'orbsOf keeps the base amount');
  assert.equal(api.nitroOrbsOf(nitro), 240, 'nitroOrbsOf reads the Nitro amount');
  const baseOnly = rq('n2', { rewards_config: { rewards: [{ type: 4, orb_quantity: 100 }] } });
  assert.equal(api.nitroOrbsOf(baseOnly), 0, 'no premium amount reads zero');
  const same = rq('n3', { rewards_config: { rewards: [{ orb_quantity: 100, premium_orb_quantity: 100 }] } });
  assert.equal(api.nitroOrbsOf(same), 0, 'an equal premium amount is not a bonus');
  const tiered = rq('n4', { rewards_config: { assignment_method: 2, rewards: [{ orb_quantity: 100, premium_orb_quantity: 120 }, { orb_quantity: 300, premium_orb_quantity: 360 }] } });
  assert.equal(api.orbsOf(tiered), 300, 'a tiered quest pays one tier, not the sum');
  assert.equal(api.nitroOrbsOf(tiered), 360, 'the top tier carries the Nitro amount');
  const flat = rq('n5', { rewards: [{ orbQuantity: 50 }, { orb_quantity: 25 }] });
  assert.equal(api.orbsOf(flat), 75, 'flat rewards still add up');
  const tiers = rq('n6', { rewards: { rewards: [{ orbQuantity: 0, tiers: [{ orbQuantity: 100 }, { orb_quantity: 700 }] }] } });
  assert.equal(api.orbsOf(tiers), 700, 'tier lists still show the top tier');
  const camelCfg = rq('n7', { rewardsConfig: { rewards: [{ orbQuantity: 80, premiumOrbQuantity: 96 }] } });
  assert.equal(api.orbsOf(camelCfg), 80, 'camelCase rewardsConfig counts');
  assert.equal(api.nitroOrbsOf(camelCfg), 96, 'camelCase premiumOrbQuantity counts');

  // ---- rewardInfo, rewardMeta and rewardText ------------------------------
  const info = api.rewardInfo(nitro);
  assert.equal(info.orbs, 200);
  assert.equal(info.nitro, 240);
  assert.equal(info.type, 4);
  assert.equal(info.label, 'Orbs');
  assert.equal(api.rewardMeta(nitro), ' · 200 Orbs · 240 with Nitro');
  assert.equal(api.rewardText(nitro), '200 Orbs · 240 with Nitro');
  const collectible = rq('c1', { rewards_config: { rewards: [{ type: 3, messages: { name: 'Goose Thug', name_with_article: 'a Goose Thug' } }] } });
  assert.equal(api.rewardInfo(collectible).label, 'collectible');
  assert.equal(api.rewardInfo(collectible).name, 'Goose Thug');
  assert.equal(api.rewardMeta(collectible), ' · collectible: Goose Thug');
  assert.equal(api.rewardText(collectible), 'collectible · Goose Thug');
  const code = rq('c2', { rewards_config: { rewards: [{ type: 1, messages: { name: 'Orange Buddy Jetpack' } }] } });
  assert.equal(api.rewardMeta(code), ' · reward code: Orange Buddy Jetpack');
  const ingame = rq('c3', { rewards_config: { rewards: [{ type: 2, messages: { name: 'Methane Mask' } }] } });
  assert.equal(api.rewardMeta(ingame), ' · in-game item: Methane Mask');
  const trial = rq('c4', { rewards_config: { rewards: [{ type: 5, messages: { name: '1 day of Nitro' } }] } });
  assert.equal(api.rewardMeta(trial), ' · Nitro trial: 1 day of Nitro');
  const legacy = rq('c5', { rewards: [{ rewardType: 'COLLECTIBLE' }] });
  assert.equal(api.rewardInfo(legacy).label, 'collectible', 'a legacy rewardType string still names the reward');
  const none = rq('c6', {});
  assert.equal(api.rewardMeta(none), '', 'no reward adds no text');
  assert.equal(api.rewardText(none), 'no Orbs', 'no reward keeps the old details text');
  const named = rq('c7', { messages: { reward_name: 'V2.2 Bundle' }, rewards_config: { rewards: [{ type: 1 }] } });
  assert.equal(api.rewardInfo(named).name, 'V2.2 Bundle', 'messages.reward_name is the fallback name');

  // ---- claim window and claimed Orbs --------------------------------------
  const claimBy = rq('w1', { rewards_config: { rewards_expire_at: '2027-01-30T00:00:00Z', rewards: [{ orb_quantity: 10 }] } });
  assert.ok(api.claimByAt(claimBy) > 0, 'rewards_expire_at is read');
  assert.equal(api.claimByAt(rq('w2', { rewardsConfig: { rewardsExpireAt: '2027-01-30T00:00:00Z' } })), api.claimByAt(claimBy), 'camelCase rewardsExpireAt is read');
  assert.equal(api.claimByAt(rq('w3', {})), 0, 'no claim window reads zero');
  assert.equal(api.claimByAt(rq('w4', { rewards_config: { rewards_expire_at: 'not a date' } })), 0, 'a bad date reads zero');
  const claimed = rq('o1', { rewards_config: { rewards: [{ orb_quantity: 200, premium_orb_quantity: 240 }] } }, { orbQuantityClaimed: 240 });
  assert.equal(api.claimedOrbsOf(claimed), 240, 'claimed Orbs use the amount Discord says was claimed');
  const claimedSnake = rq('o2', { rewards_config: { rewards: [{ orb_quantity: 200 }] } }, { orb_quantity_claimed: 120 });
  assert.equal(api.claimedOrbsOf(claimedSnake), 120, 'snake_case claimed Orbs are read');
  assert.equal(api.claimedOrbsOf(nitro), 200, 'without a claimed amount the base reward is used');

  // ---- task types and pill titles -----------------------------------------
  const mobile = quest('mobile', { PLAY_ON_MOBILE: { target: 600, applications: [{ id: '9' }] } });
  assert.equal(api.taskOf(mobile).type, 'MOBILE', 'PLAY_ON_MOBILE is a mobile quest, not a desktop game');
  const win = quest('win', { win: { target: 5, event_name: 'win', title: 'Share 5 wins', description: 'Share your next 5 wins' } }, { application: { id: '10', name: 'Krunker Strike FRVR' } });
  const winTask = api.taskOf(win);
  assert.equal(winTask.type, 'ACHIEVEMENT', 'an unknown key with an event is credited by the app');
  assert.equal(winTask.unknown, true);
  assert.equal(winTask.title, 'Share 5 wins', 'the task title is read');
  assert.equal(winTask.description, 'Share your next 5 wins', 'the task description is read');
  const odd = quest('odd', { mystery: { target: 3 } });
  assert.equal(api.taskOf(odd).type, 'OTHER', 'an unknown key with no event is a manual task');
  const stream = quest('stream', { STREAM_ON_DESKTOP: { target: 600, applications: [{ id: '11' }] } });
  assert.equal(api.taskOf(stream).type, 'STREAM');
  const v2 = quest('v2', { PLAY_ON_DESKTOP_V2: { target: 900, applications: [{ id: '12' }] } });
  assert.equal(api.taskOf(v2).type, 'GAME', 'PLAY_ON_DESKTOP_V2 is a desktop game');
  const xbox = quest('xbox', { PLAY_ON_XBOX: { target: 900 } });
  const ps = quest('ps', { PLAY_ON_PLAYSTATION: { target: 900 } });
  const achAct = quest('achact', { ACHIEVEMENT_IN_ACTIVITY: { target: 5, event_name: 'progress', applications: [{ id: '13' }] } });
  const achGame = quest('achgame', { ACHIEVEMENT_IN_GAME: { target: 3, applications: [{ id: '14' }], messages: { task_title: 'Complete 3 multiplayer matches', task_description: 'Play 3 multiplayer matches' }, account_link_instructions: 'https://example.test/link' } });
  assert.equal(api.taskOf(achGame).title, 'Complete 3 multiplayer matches', 'task_title is read');
  assert.equal(api.taskOf(achGame).link, 'https://example.test/link', 'account_link_instructions is read');

  const cards = loadPanel([mobile, win, odd, stream, v2, xbox, ps, achAct, achGame, nitro, collectible]);
  cards.api.state.selected.add('v2');
  cards.api.render();
  const html = (id) => {
    const card = cards.document.querySelectorAll('.dqc-card').find((node) => node.dataset.quest === id);
    return card ? card.outerHTML : '';
  };
  assert.match(html('mobile'), /title="Needs the mobile app"/, 'a mobile quest says it needs the phone app');
  assert.match(html('mobile'), /MANUAL/, 'a mobile quest is manual');
  assert.match(html('win'), /title="Credited by the app"/, 'an unknown event quest says the app credits it');
  assert.match(html('odd'), /title="Finish this quest in the app"/, 'an unknown quest says to finish it in the app');
  assert.match(html('stream'), /title="Needs Go Live with a friend"/, 'a stream quest says it needs Go Live');
  assert.match(html('xbox'), /title="Needs a linked Xbox"/, 'an Xbox quest names Xbox');
  assert.match(html('ps'), /title="Needs a linked PlayStation"/, 'a PlayStation quest names PlayStation');
  assert.match(html('achact'), /title="Credited by the activity"/, 'an activity achievement names the activity');
  assert.match(html('achgame'), /title="Credited by the game"/, 'a game achievement names the game');
  assert.match(html('v2'), /title="Pause this quest"/, 'a desktop v2 game is drivable');
  assert.match(html('n1'), /200 Orbs · 240 with Nitro/, 'the card shows the Nitro bonus');
  assert.match(html('c1'), /collectible: Goose Thug/, 'the card names a non-Orb reward');

  // ---- details: reward, claim window and how to finish --------------------
  const details = (q) => api.questDetails(q);
  assert.match(details(nitro), /200 Orbs · 240 with Nitro/, 'details show the Nitro bonus');
  assert.match(details(claimBy), /claim by /, 'details show the claim window');
  assert.match(details(collectible), /collectible · Goose Thug/, 'details name the collectible');
  assert.match(details(mobile), /finish in the Discord mobile app/, 'details say how to finish a mobile quest');
  assert.match(details(stream), /go live with a friend in a call/, 'details say how to finish a stream quest');
  assert.match(details(xbox), /link your Xbox account/, 'details say how to finish an Xbox quest');
  assert.match(details(ps), /link your PlayStation account/, 'details say how to finish a PlayStation quest');
  assert.match(details(achAct), /credited by the activity/, 'details say the activity credits the achievement');
  assert.match(details(achGame), /Complete 3 multiplayer matches · credited by the game · link your account first/, 'details show the task title, the game note and the link note');
  assert.match(details(win), /Share 5 wins · credited by the app/, 'details show the task title and the app note');
  assert.match(details(odd), /task · target 3 s · app unknown · no Orbs · no end date · not started · finish this quest in the app/, 'details name an unknown task');

  // ---- pacing: one join or claim at a time, with a random gap -------------
  assert.equal(api.actionGapMs(() => 0), 2500, 'the shortest gap is 2.5 s');
  assert.equal(api.actionGapMs(() => 0.5), 4500, 'the middle gap is 4.5 s');
  assert.equal(api.actionGapMs(() => 1), 6500, 'the longest gap is 6.5 s');
  assert.equal(api.actionGapMs(() => 2), 6500, 'a value over one clamps');
  assert.equal(api.actionGapMs(() => -1), 2500, 'a negative value clamps');
  assert.equal(api.actionGapMs(() => NaN), 2500, 'a broken value falls back to 2.5 s');

  const fresh = (id, name) => ({ id, config: { messages: { questName: name }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60, applications: [{ id: '1' }] } } } }, userStatus: {} });
  const pace = loadPanel([fresh('p1', 'First join'), fresh('p2', 'Second join')]);
  pace.context.Math = Object.assign(Object.create(Math), { random: () => 0 });
  pace.api.state.selected.add('p1');
  pace.api.state.selected.add('p2');
  const joins = [];
  pace.api.setPost(async (req) => {
    joins.push(req.url);
    const hit = /\/quests\/([^/]+)\/enroll/.exec(req.url);
    if (hit) { const row = pace.api.state.quests.find((q) => q.id === hit[1]); if (row) row.userStatus = { ...(row.userStatus || {}), enrolledAt: new Date().toISOString() }; }
    return { body: {} };
  });
  pace.api.queueJoin(pace.api.state.quests.find((q) => q.id === 'p1'), pace.api.taskOf(pace.api.state.quests.find((q) => q.id === 'p1')));
  pace.api.queueJoin(pace.api.state.quests.find((q) => q.id === 'p2'), pace.api.taskOf(pace.api.state.quests.find((q) => q.id === 'p2')));
  await sleep(250);
  assert.equal(joins.length, 1, 'the first join goes out at once');
  assert.match(joins[0], /\/quests\/p1\/enroll$/, 'the first join is the first quest');
  pace.api.queueJoin(pace.api.state.quests.find((q) => q.id === 'p1'), pace.api.taskOf(pace.api.state.quests.find((q) => q.id === 'p1')));
  for (let i = 0; i < 80 && joins.length < 2; i += 1) await sleep(50);
  assert.equal(joins.length, 2, 'the second join waits for the gap');
  assert.match(joins[1], /\/quests\/p2\/enroll$/, 'the second join is the next quest');
  await sleep(300);
  assert.equal(joins.length, 2, 'a quest that is already joined is not queued again');

  const claimPace = loadPanel([
    { id: 'k1', config: { messages: { questName: 'Ready one' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } }, userStatus: { enrolledAt: '2026-01-01T00:00:00Z', completedAt: '2026-01-02T00:00:00Z', progress: { WATCH_VIDEO: { value: 60 } } } },
    { id: 'k2', config: { messages: { questName: 'Ready two' }, rewards: [{ orbQuantity: 20 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } }, userStatus: { enrolledAt: '2026-01-01T00:00:00Z', completedAt: '2026-01-02T00:00:00Z', progress: { WATCH_VIDEO: { value: 60 } } } },
  ]);
  claimPace.context.Math = Object.assign(Object.create(Math), { random: () => 0 });
  const claims = [];
  claimPace.api.setPost(async (req) => { claims.push(req.url); return { body: {} }; });
  claimPace.api.queueClaim(claimPace.api.state.quests.find((q) => q.id === 'k1'));
  claimPace.api.queueClaim(claimPace.api.state.quests.find((q) => q.id === 'k2'));
  await sleep(250);
  assert.equal(claims.length, 1, 'the first claim goes out at once');
  for (let i = 0; i < 80 && claims.length < 2; i += 1) await sleep(50);
  assert.equal(claims.length, 2, 'the second claim waits for the gap');
  assert.match(claims[0], /\/quests\/k1\/claim-reward$/, 'the first claim is the first quest');
  assert.match(claims[1], /\/quests\/k2\/claim-reward$/, 'the second claim is the next quest');

  const stopPace = loadPanel([fresh('s1', 'Stop one'), fresh('s2', 'Stop two')]);
  stopPace.context.Math = Object.assign(Object.create(Math), { random: () => 0 });
  stopPace.api.state.selected.add('s1');
  stopPace.api.state.selected.add('s2');
  const stopJoins = [];
  stopPace.api.setPost(async (req) => { stopJoins.push(req.url); return { body: {} }; });
  stopPace.api.queueJoin(stopPace.api.state.quests.find((q) => q.id === 's1'), stopPace.api.taskOf(stopPace.api.state.quests.find((q) => q.id === 's1')));
  stopPace.api.queueJoin(stopPace.api.state.quests.find((q) => q.id === 's2'), stopPace.api.taskOf(stopPace.api.state.quests.find((q) => q.id === 's2')));
  stopPace.context.__dqc.stop();
  await sleep(2800);
  assert.equal(stopJoins.length, 1, 'Stop clears the queued joins');

  // ---- doctor rows name the account limits --------------------------------
  const docPanel = loadPanel([]);
  const future = new Date(Date.now() + 3600000).toISOString();
  docPanel.api.state.mods = { questStore: { questEnrollmentBlockedUntil: future, questAccessSuspendedUntil: future } };
  docPanel.document.querySelector('#dqc-doctor-open').click();
  const docText = docPanel.document.querySelector('[data-doctor]').textContent;
  assert.match(docText, /Enrolment block/, 'the setup check has an enrolment block row');
  assert.match(docText, /blocked until/, 'the setup check shows the block date');
  assert.match(docText, /Quest access/, 'the setup check has a quest access row');
  assert.match(docText, /suspended until/, 'the setup check shows the suspension date');
  const clearPanel = loadPanel([]);
  clearPanel.document.querySelector('#dqc-doctor-open').click();
  const clearText = clearPanel.document.querySelector('[data-doctor]').textContent;
  assert.match(clearText, /Enrolment blocknone/, 'a clear account shows no block');
  assert.match(clearText, /Quest accessclear/, 'a clear account shows clear access');

  // ---- source and artifact pins -------------------------------------------
  const built = read('discord-quest-completer.js');
  const clientSrc = read('src/20-client.js');
  const workSrc = read('src/40-work.js');
  const lanesSrc = read('src/45-work-lanes.js');
  const mainSrc = read('src/50-lanes.js');
  for (const needle of ['function nitroOrbsOf(', 'function rewardInfo(', 'function rewardMeta(', 'function rewardText(', 'function claimByAt(', 'function claimedOrbsOf(', 'function taskNote(', 'function actionGapMs(', 'function queueJoin(', 'function queueClaim(', 'PLAY_ON_MOBILE', 'with Nitro', 'claim by ', 'one by one · a few seconds apart', 'Needs Go Live with a friend', 'Needs the mobile app', 'Credited by the app']) {
    assert.ok(built.includes(needle), 'the built script carries ' + needle);
  }
  assert.match(clientSrc, /function nitroOrbsOf\(quest\)/, 'nitroOrbsOf lives in the client helpers');
  assert.match(clientSrc, /function rewardInfo\(quest\)/, 'rewardInfo lives in the client helpers');
  assert.match(workSrc, /rewardMeta\(quest\)/, 'the card reads the reward line');
  assert.match(workSrc, /claimedOrbsOf\(quest\)/, 'the history reads the claimed Orbs');
  assert.match(lanesSrc, /function actionGapMs\(rand = Math\.random\)/, 'the action gap is a pure helper');
  assert.match(lanesSrc, /await sleep\(actionGapMs\(\)\)/, 'claim all waits between claims');
  assert.match(mainSrc, /joins\.sort\(/, 'joins go out in deadline order');
  assert.match(mainSrc, /actionQueue\.length = 0;/, 'Stop clears the action queue');
  assert.match(read('package.json'), /tools\/round436\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.51\.0/, 'the changelog names 4.51.0');
  assert.match(read('README.md'), /4\.51\.0/, 'the README names 4.51.0');
  assert.match(read('docs/VERIFY.md'), /4\.51\.0/, 'VERIFY has the 4.51.0 steps');
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND67.md')), 'the round 67 research doc exists');
  const lines = built.split('\n').length - 1;
  const left = BUDGET - lines;
  assert.ok(left >= 25, 'the paste build keeps at least 25 free lines, has ' + left);

  console.log('round436 ok');
})().catch((err) => { console.error(err); process.exit(1); });
