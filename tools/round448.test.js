'use strict';

// 4.53.0: reward expiry notes the Nitro perk, manual quests show their CTA
// link, and an old reward with tag 1 reads as a reward code.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel } = require('./panel-harness');
const { version } = require('../package.json');
const BUDGET = require('./budget');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const HOUR = 3600000;

function rewardQuest(id, reward, extra = {}) {
  return {
    id,
    config: {
      messages: { questName: 'Reward ' + id },
      rewards: [reward],
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } },
    },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: { WATCH_VIDEO: { value: 0 } } },
    ...extra,
  };
}

function manualQuest(id, extra = {}) {
  return {
    id,
    config: {
      messages: { questName: 'Manual ' + id },
      rewards: [{ orbQuantity: 10 }],
      taskConfigV2: { tasks: { ACHIEVEMENT_IN_ACTIVITY: { target: 1 } } },
    },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: {} },
    ...extra,
  };
}

(async () => {
  assert.equal(version, '4.53.0', 'the package carries the new version');

  // ---- reward expiry notes the Nitro perk --------------------------------
  const panel = loadPanel([]);
  const api = panel.api;
  const expires = '2027-03-02T08:00:00Z';
  const normal = rewardQuest('e1', { type: 3, expires_at: expires, expiration_mode: 1, messages: { name: 'Badge' } });
  assert.match(api.rewardExpiryText(normal), /^reward expires /, 'a normal reward shows its expiry date');
  assert.doesNotMatch(api.rewardExpiryText(normal), /Nitro/, 'a normal reward adds no Nitro note');
  const permanent = rewardQuest('e2', { type: 3, expires_at: expires, expiration_mode: 3, messages: { name: 'Badge' } });
  assert.match(api.rewardExpiryText(permanent), /^reward expires .+ · Nitro keeps it$/, 'a premium permanent reward says Nitro keeps it');
  assert.match(api.questDetails(permanent), /reward expires .+ · Nitro keeps it/, 'details show the Nitro keeps it note');
  const extended = rewardQuest('e3', { type: 3, expires_at: expires, expires_at_premium: '2027-06-02T08:00:00Z', expiration_mode: 2, messages: { name: 'Badge' } });
  assert.match(api.rewardExpiryText(extended), /^reward expires .+ · Nitro until /, 'a premium extension reward shows the Nitro date');
  const longer = rewardQuest('e4', { type: 3, expires_at: expires, expiration_mode: 2, messages: { name: 'Badge' } });
  assert.match(api.rewardExpiryText(longer), /^reward expires .+ · Nitro lasts longer$/, 'a premium extension without a date says Nitro lasts longer');
  const onlyPermanent = rewardQuest('e5', { type: 3, expiration_mode: 3, messages: { name: 'Badge' } });
  assert.equal(api.rewardExpiryText(onlyPermanent), 'Nitro keeps it', 'a permanent reward without a date still says Nitro keeps it');
  const noExpiry = rewardQuest('e6', { type: 3, messages: { name: 'Badge' } });
  assert.equal(api.rewardExpiryText(noExpiry), '', 'a reward without a date adds no expiry line');
  const camel = rewardQuest('e7', { type: 3, expiresAt: expires, expiresAtPremium: '2027-06-02T08:00:00Z', expirationMode: 2, messages: { name: 'Badge' } });
  assert.match(api.rewardExpiryText(camel), /^reward expires .+ · Nitro until /, 'camelCase expiry fields are read');
  const two = rewardQuest('e8', { type: 3, expires_at: '2027-05-02T08:00:00Z', messages: { name: 'Late' } }, { config: { messages: { questName: 'Two' }, rewards: [{ type: 3, expires_at: '2027-05-02T08:00:00Z', messages: { name: 'Late' } }, { type: 3, expires_at: expires, messages: { name: 'Early' } }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.match(api.rewardExpiryText(two), /^reward expires /, 'two rewards keep the earliest expiry');
  assert.ok(api.rewardExpiryText(two).indexOf('2027') >= 0, 'the earliest expiry is a real date');

  // ---- an old reward with tag 1 reads as a reward code --------------------
  const tagged = rewardQuest('t1', { tag: 1, messages: { name: 'OG is Back Pack' } });
  assert.equal(api.rewardInfo(tagged).type, 1, 'tag 1 reads as a reward code');
  assert.equal(api.rewardText(tagged), 'reward code · OG is Back Pack', 'the tagged reward names the reward code');
  assert.match(api.questDetails(tagged), /reward code · OG is Back Pack/, 'details show the tagged reward code');

  // ---- manual quests show their CTA link ----------------------------------
  const cta = manualQuest('c1', { config: { messages: { questName: 'Movie Quest' }, rewards: [{ orbQuantity: 10 }], cta_config: { link: 'https://example.test/tickets', button_label: 'Get Tickets' }, taskConfigV2: { tasks: { ACHIEVEMENT_IN_ACTIVITY: { target: 1 } } } } });
  assert.match(api.questDetails(cta), /cta: Get Tickets · https:\/\/example\.test\/tickets$/, 'a manual quest shows its CTA label and link');
  const ctaLink = manualQuest('c2', { config: { messages: { questName: 'Movie Quest' }, rewards: [{ orbQuantity: 10 }], cta_config: { link: 'https://example.test/watch' }, taskConfigV2: { tasks: { ACHIEVEMENT_IN_ACTIVITY: { target: 1 } } } } });
  assert.match(api.questDetails(ctaLink), /cta: https:\/\/example\.test\/watch$/, 'a CTA without a label shows the link');
  const ctaCamel = manualQuest('c3', { config: { messages: { questName: 'Movie Quest' }, rewards: [{ orbQuantity: 10 }], ctaConfig: { link: 'https://example.test/play', buttonLabel: 'Play Now' }, taskConfigV2: { tasks: { ACHIEVEMENT_IN_ACTIVITY: { target: 1 } } } } });
  assert.match(api.questDetails(ctaCamel), /cta: Play Now · https:\/\/example\.test\/play$/, 'camelCase CTA fields are read');
  const supported = rewardQuest('c4', { orbQuantity: 10 }, { config: { messages: { questName: 'Video Quest' }, rewards: [{ orbQuantity: 10 }], cta_config: { link: 'https://example.test/play', button_label: 'Play Now' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.doesNotMatch(api.questDetails(supported), /cta:/, 'a supported quest adds no CTA link');
  const noCta = manualQuest('c5');
  assert.doesNotMatch(api.questDetails(noCta), /cta:/, 'a manual quest without a CTA adds no link');
  const soon = manualQuest('c6', { config: { messages: { questName: 'Soon Quest' }, rewards: [{ orbQuantity: 10 }], starts_at: new Date(Date.now() + 2 * HOUR).toISOString(), cta_config: { link: 'https://example.test/soon', button_label: 'Learn More' }, taskConfigV2: { tasks: { ACHIEVEMENT_IN_ACTIVITY: { target: 1 } } } } });
  assert.match(api.questDetails(soon), /cta: Learn More · https:\/\/example\.test\/soon$/, 'a quest that has not started yet shows its CTA link');

  // ---- source pins and line budget -----------------------------------------
  const source = read('discord-quest-completer.js');
  for (const needle of ['function rewardExpiryText', 'Nitro keeps it', 'Nitro until ', 'Nitro lasts longer', 'function ctaText', "cta: ' +", 'Number(first.tag) === 1']) {
    assert.ok(source.includes(needle), 'the built script carries: ' + needle);
  }
  const clientSrc = read('src/20-client.js');
  assert.match(clientSrc, /function rewardExpiryText\(quest\)/, 'the reward expiry helper lives in the client helpers');
  assert.match(clientSrc, /Number\(first\.tag\) === 1/, 'the old tag 1 reward reads as a reward code');
  const workSrc = read('src/40-work.js');
  assert.match(workSrc, /rewardExpiryText\(quest\)/, 'details show the reward expiry note');
  assert.match(workSrc, /function ctaText\(quest\)/, 'the CTA helper lives in the work helpers');
  assert.match(workSrc, /ctaText\(quest\)/, 'details show the CTA link');
  assert.match(read('package.json'), /tools\/round448\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.53\.0/, 'the changelog names 4.53.0');
  assert.match(read('README.md'), /4\.53\.0/, 'the README names 4.53.0');
  assert.match(read('docs/VERIFY.md'), /4\.53\.0/, 'VERIFY has the 4.53.0 steps');
  const lines = source.split('\n').length - 1;
  assert.ok(BUDGET - lines >= 25, 'the paste build keeps 25 free lines: ' + lines);

  console.log('round448: reward expiry Nitro note, manual CTA link and tag 1 reward code pass');
})().catch((err) => { console.error(err); process.exit(1); });
