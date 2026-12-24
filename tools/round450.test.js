'use strict';

// 4.52.0: a manual quest has a link chip that copies its CTA link, a quest
// brand dot shows the quest color, a Nitro amount equal to the base amount
// adds no suffix, and an already-claimed error code is read from err.code too.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel } = require('./panel-harness');
const { version } = require('../package.json');
const BUDGET = require('./budget');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

function doneQuest(id, name, rewards) {
  return {
    id,
    config: {
      messages: { questName: name },
      rewards_config: { assignment_method: 1, platforms: [0], rewards },
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } },
    },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', completedAt: '2026-01-02T00:00:00Z', progress: { WATCH_VIDEO: { value: 60 } } },
  };
}

(async () => {
  assert.equal(version, '4.52.0', 'the package carries the new version');

  const panel = loadPanel([]);
  const api = panel.api;

  // ---- CTA link helper and link chip ---------------------------------------
  const manual = manualQuest('m1', { link: 'https://example.test/tickets', button_label: 'Get Tickets', subtitle: 'In Theatres Christmas Day' });
  assert.equal(api.ctaLink(manual), 'https://example.test/tickets', 'a manual quest has a CTA link');
  assert.equal(api.ctaLink(videoQuest('v1', { config: { messages: { questName: 'Watch v1' }, rewards: [{ orbQuantity: 10 }], cta_config: { link: 'https://example.test/ad', button_label: 'Learn More' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } })), '', 'a supported quest has no CTA link');
  const oldLink = { id: 'old1', config: { messages: { quest_name: 'V2.2' }, get_game_link: 'https://hsr.hoyoverse.com/gift', rewards_config: { rewards: [{ tag: 1, messages: { name: 'V2.2 Bundle' } }] } } };
  assert.equal(api.ctaLink(oldLink), 'https://hsr.hoyoverse.com/gift', 'an old quest falls back to get_game_link');

  const manualCard = api.cardFor(manual).outerHTML;
  assert.match(manualCard, /class="dqc-card-link"/, 'a manual quest card has a link chip');
  assert.match(manualCard, />link<\/button>/, 'the link chip says link');
  assert.match(manualCard, /Copy the CTA link for Manual m1/, 'the link chip has a clear label');
  const supportedCard = api.cardFor(videoQuest('v2', { config: { messages: { questName: 'Watch v2' }, rewards: [{ orbQuantity: 10 }], cta_config: { link: 'https://example.test/ad', button_label: 'Learn More' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } })).outerHTML;
  assert.doesNotMatch(supportedCard, /dqc-card-link/, 'a supported quest card has no link chip');
  assert.match(api.cardFor(oldLink).outerHTML, /dqc-card-link/, 'an old quest card has a link chip');

  const clickPanel = loadPanel([manual]);
  const clickApi = clickPanel.api;
  clickApi.state.selected.add('m1');
  clickApi.render();
  const linkButton = clickPanel.document.querySelector('.dqc-card-link[data-id="m1"]');
  assert.ok(linkButton, 'the link chip is in the rendered card');
  const list = clickPanel.document.querySelector('[data-list]');
  for (const handler of list.listeners.get('click') || []) handler({ target: linkButton, preventDefault() {} });
  await sleep(30);
  assert.deepEqual(clickPanel.clipboard, ['https://example.test/tickets'], 'the link chip copies the CTA link');
  assert.ok(clickApi.state.lines.some((line) => line.text === 'cta link copied for Manual m1'), 'the log says the CTA link was copied');
  const noLinkPanel = loadPanel([videoQuest('v3')]);
  noLinkPanel.api.state.selected.add('v3');
  noLinkPanel.api.render();
  assert.equal(noLinkPanel.document.querySelector('.dqc-card-link'), null, 'a quest with no CTA link has no link chip');

  // ---- quest brand dot ------------------------------------------------------
  assert.equal(api.brandColor(manualQuest('b1', { link: 'https://example.test' }, { config: { messages: { questName: 'Brand' }, rewards: [{ orbQuantity: 10 }], colors: { primary: '#FF4655' }, cta_config: { link: 'https://example.test' }, taskConfigV2: { tasks: { ACHIEVEMENT_IN_ACTIVITY: { target: 1 } } } } })), '#FF4655', 'a valid quest color is read');
  assert.equal(api.brandColor(manualQuest('b2', { link: 'https://example.test' }, { config: { messages: { questName: 'Bad brand' }, rewards: [{ orbQuantity: 10 }], colors: { primary: 'red' }, cta_config: { link: 'https://example.test' }, taskConfigV2: { tasks: { ACHIEVEMENT_IN_ACTIVITY: { target: 1 } } } } })), '', 'an invalid quest color is skipped');
  assert.equal(api.brandColor(manualQuest('b3', { link: 'https://example.test' })), '', 'a quest with no color adds no dot');
  const brandCard = api.cardFor(manualQuest('b4', { link: 'https://example.test' }, { config: { messages: { questName: 'Brand card' }, rewards: [{ orbQuantity: 10 }], colors: { primary: '#FF4655' }, cta_config: { link: 'https://example.test' }, taskConfigV2: { tasks: { ACHIEVEMENT_IN_ACTIVITY: { target: 1 } } } } })).outerHTML;
  assert.match(brandCard, /class="dqc-brand" style="background:#FF4655"/, 'the card shows the quest brand dot');
  const noBrandCard = api.cardFor(manualQuest('b5', { link: 'https://example.test' })).outerHTML;
  assert.doesNotMatch(noBrandCard, /dqc-brand/, 'a quest with no color has no brand dot');

  // ---- equal Nitro amount adds no suffix ------------------------------------
  const equal = videoQuest('n1', { config: { messages: { questName: 'Equal' }, rewards_config: { assignment_method: 1, platforms: [0], rewards: [{ orbQuantity: 200, premiumOrbQuantity: 200 }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(api.rewardMeta(equal), ' · 200 Orbs', 'an equal Nitro amount adds no suffix to the card meta');
  assert.equal(api.rewardText(equal), '200 Orbs', 'an equal Nitro amount adds no suffix to details');
  const higher = videoQuest('n2', { config: { messages: { questName: 'Higher' }, rewards_config: { assignment_method: 1, platforms: [0], rewards: [{ orbQuantity: 200, premiumOrbQuantity: 240 }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(api.rewardMeta(higher), ' · 200 Orbs · 240 with Nitro', 'a higher Nitro amount keeps the suffix');
  assert.equal(api.rewardText(higher), '200 Orbs · 240 with Nitro', 'a higher Nitro amount keeps the details suffix');
  const premiumOnly = videoQuest('n3', { config: { messages: { questName: 'Premium only' }, rewards_config: { assignment_method: 2, platforms: [0], rewards: [{ orbQuantity: 0, tiers: [{ premiumOrbQuantity: 150 }] }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(api.rewardMeta(premiumOnly), ' · 150 Orbs', 'a premium-only tier list adds no equal Nitro suffix');
  assert.equal(api.rewardText(premiumOnly), '150 Orbs', 'a premium-only tier list adds no equal Nitro suffix to details');

  // ---- already claimed error code from err.code -----------------------------
  const alreadyPanel = loadPanel([doneQuest('a1', 'Already code', [{ orbQuantity: 10 }])]);
  const alreadyApi = alreadyPanel.api;
  alreadyApi.state.selected.add('a1');
  let alreadyPosts = 0;
  alreadyApi.setPost(async () => { alreadyPosts += 1; throw { status: 400, code: 260010, message: 'User has already claimed a reward for the given quest' }; });
  alreadyApi.queueClaim(alreadyApi.state.quests[0]);
  for (let i = 0; i < 80 && (alreadyApi.state.journal.get('a1') || {}).state !== 'done'; i += 1) await sleep(25);
  assert.equal(alreadyPosts, 1, 'an already claimed code on the error is not retried');
  assert.equal(alreadyApi.state.journal.get('a1').state, 'done', 'an already claimed code on the error is saved as done');
  assert.ok(alreadyApi.state.lines.some((line) => line.text === 'already claimed Already code'), 'the log says the reward was already claimed');
  assert.equal(alreadyPanel.document.querySelector('.dqc-card[data-quest="a1"] .dqc-pill').textContent, 'DONE', 'the already claimed card says DONE');

  // ---- source pins and line budget -----------------------------------------
  const source = read('discord-quest-completer.js');
  for (const needle of ['function ctaLink', 'function copyCta', 'function brandColor', 'dqc-card-link', 'dqc-brand', 'cta link copied for ', 'info.nitro > info.orbs', 'err.code']) {
    assert.ok(source.includes(needle), 'the built script carries: ' + needle);
  }
  const workSrc = read('src/40-work.js');
  assert.match(workSrc, /function ctaLink\(quest\)/, 'the CTA link helper lives with the work helpers');
  assert.match(workSrc, /function brandColor\(quest\)/, 'the brand color helper lives with the work helpers');
  const lanesSrc = read('src/45-work-lanes.js');
  assert.match(lanesSrc, /function copyCta\(quest\)/, 'the CTA copy helper lives with the lanes');
  const panelSrc = read('src/30-panel.js');
  assert.match(panelSrc, /\.dqc-card-link\{/, 'the link chip has a style');
  assert.match(panelSrc, /\.dqc-brand\{/, 'the brand dot has a style');
  assert.match(panelSrc, /\.dqc-card-link\[data-id\]/, 'the link chip handles keyboard activation');
  assert.match(read('package.json'), /tools\/round450\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.52\.0/, 'the changelog names 4.52.0');
  assert.match(read('README.md'), /4\.52\.0/, 'the README names 4.52.0');
  assert.match(read('docs/VERIFY.md'), /4\.52\.0/, 'VERIFY has the 4.52.0 steps');
  const lines = source.split('\n').length - 1;
  assert.ok(BUDGET - lines >= 25, 'the paste build keeps 25 free lines: ' + lines);

  console.log('round450: CTA link chip, brand dot, equal Nitro suffix and err.code already claimed pass');
})().catch((err) => { console.error(err); process.exit(1); });
