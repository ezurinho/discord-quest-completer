'use strict';

// 4.52.0: redemption steps follow the code platform, the footer shows the
// Nitro total, unsupported quests say why, and a new quest note counts the rest.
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
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', claimedAt: '2026-01-02T00:00:00Z', progress: { WATCH_VIDEO: { value: 60 } } },
    ...extra,
  };
}

function orbQuest(id, reward, extra = {}) {
  return {
    id,
    config: {
      messages: { questName: 'Orb ' + id },
      rewards: [reward],
      expiresAt: new Date(Date.now() + 2 * HOUR).toISOString(),
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } },
    },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: { WATCH_VIDEO: { value: 0 } } },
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
      expiresAt: new Date(Date.now() + 2 * HOUR).toISOString(),
    },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: { WATCH_VIDEO: { value: 0 } } },
    ...extra,
  };
}

(async () => {
  assert.equal(version, '4.52.0', 'the package carries the new version');

  // ---- redemption steps follow the code platform ---------------------------
  const panel = loadPanel([]);
  const api = panel.api;
  const multi = rewardQuest('m1', {
    type: 1,
    messages: {
      name: 'Jetpack',
      redemption_instructions_by_platform: {
        '0': 'This code works on any platform.',
        '1': 'Redeem on your Xbox.',
        '2': 'Redeem on your PlayStation.',
      },
    },
  });
  assert.equal(api.redeemText(multi), 'redeem: This code works on any platform.', 'without a code platform the cross-platform steps win');
  api.state.codeMeta.set('m1', { platform: 1, tier: null });
  assert.equal(api.redeemText(multi), 'redeem: Redeem on your Xbox.', 'an Xbox code shows the Xbox steps');
  api.state.codeMeta.set('m1', { platform: 2, tier: null });
  assert.equal(api.redeemText(multi), 'redeem: Redeem on your PlayStation.', 'a PlayStation code shows the PlayStation steps');

  const wilds = rewardQuest('m2', {
    type: 1,
    messages: {
      name: 'Wilds',
      redemption_instructions_by_platform: {
        '1': 'Xbox steps',
        '2': 'PlayStation steps',
        '4': 'PC steps',
      },
    },
  }, { config: { messages: { questName: 'Monster Hunter Wilds' }, rewards: [{ type: 1, messages: { name: 'Wilds', redemption_instructions_by_platform: { '1': 'Xbox steps', '2': 'PlayStation steps', '4': 'PC steps' } } }], rewards_config: { platforms: [1, 2, 4] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(api.platformsText(wilds), 'redeem on Xbox, PlayStation, PC', 'the quest names the platforms it can be redeemed on');
  assert.equal(api.redeemText(wilds), 'redeem on Xbox, PlayStation, PC', 'without a code platform it lists the platforms instead of one wrong step');
  api.state.codeMeta.set('m2', { platform: 2, tier: null });
  assert.equal(api.redeemText(wilds), 'redeem: PlayStation steps', 'a PlayStation code shows the PlayStation steps');
  api.state.codeMeta.set('m2', { platform: 4, tier: null });
  assert.equal(api.redeemText(wilds), 'redeem: PC steps', 'a PC code shows the PC steps');
  api.state.codeMeta.set('m2', { platform: 3, tier: null });
  assert.equal(api.redeemText(wilds), 'redeem on Xbox, PlayStation, PC', 'a platform with no steps falls back to the platform list');

  const anyPlatform = rewardQuest('m3', { type: 1, messages: { name: 'Any', redemption_instructions_by_platform: { '0': 'Any steps' } } }, { config: { messages: { questName: 'Any' }, rewards: [{ type: 1, messages: { name: 'Any', redemption_instructions_by_platform: { '0': 'Any steps' } } }], rewards_config: { platforms: [0, 1, 2, 3, 4] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } });
  assert.equal(api.platformsText(anyPlatform), 'redeem on any platform', 'a list with cross-platform says any platform');
  assert.equal(api.platformsText(rewardQuest('m4', { type: 1, messages: { name: 'PC' } }, { config: { messages: { questName: 'PC' }, rewards: [{ type: 1, messages: { name: 'PC' } }], rewards_config: { platforms: [4] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } })), 'redeem on PC', 'a PC-only reward says PC');
  assert.equal(api.platformsText(rewardQuest('m5', { type: 1, messages: { name: 'Cross' } }, { config: { messages: { questName: 'Cross' }, rewards: [{ type: 1, messages: { name: 'Cross' } }], rewards_config: { platforms: [0] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } })), '', 'a cross-platform-only list adds no line');

  const single = rewardQuest('m6', { type: 1, messages: { name: 'One', redemption_instructions_by_platform: { '4': 'PC only steps' } } });
  assert.equal(api.redeemText(single), 'redeem: PC only steps', 'a single platform step is shown without a code platform');
  const placeholder = rewardQuest('m7', { type: 1, messages: { name: 'Place', redemption_instructions_by_platform: { '0': 'PLACEHOLDER', '1': 'Xbox steps' } } });
  api.state.codeMeta.set('m7', { platform: 1, tier: null });
  assert.equal(api.redeemText(placeholder), 'redeem: Xbox steps', 'a placeholder cross-platform step is skipped for the code platform');
  const italic = rewardQuest('m8', { type: 1, messages: { name: 'Italic', redemption_instructions_by_platform: { '0': '*Redeem* at **the site**' } } });
  assert.equal(api.redeemText(italic), 'redeem: Redeem at the site', 'single and double star marks are cleaned');
  const linked = rewardQuest('m9', { type: 1, messages: { name: 'Link', redemption_instructions_by_platform: { '1': 'Xbox steps' } }, redemption_link: 'https://example.test/redeem?code={reward_code}' });
  api.state.codeMeta.set('m9', { platform: 1, tier: null });
  api.state.codes.set('m9', 'ABC-123');
  assert.equal(api.redeemText(linked), 'redeem: Xbox steps · redeem at https://example.test/redeem?code=ABC-123', 'the code platform steps and the filled link show together');

  // ---- Nitro total ---------------------------------------------------------
  assert.equal(api.nitroTotalOf(orbQuest('n1', { orbQuantity: 200 })), 200, 'a base reward has the same Nitro total');
  assert.equal(api.nitroTotalOf(orbQuest('n2', { orbQuantity: 200, premiumOrbQuantity: 240 })), 240, 'a Nitro reward uses the premium amount');
  assert.equal(api.nitroTotalOf(orbQuest('n3', { orbQuantity: 200, premiumOrbQuantity: 240 }, { config: { messages: { questName: 'Two' }, rewards: [{ orbQuantity: 200, premiumOrbQuantity: 240 }, { orbQuantity: 100 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } })), 340, 'a mixed quest adds the premium and base rewards');
  assert.equal(api.nitroTotalOf(orbQuest('n4', { orbQuantity: 100, premiumOrbQuantity: 120 }, { config: { messages: { questName: 'Tiered' }, rewards: [{ orbQuantity: 100, premiumOrbQuantity: 120 }, { orbQuantity: 200, premiumOrbQuantity: 240 }], rewards_config: { assignment_method: 2 }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } } })), 240, 'a tiered quest uses the top Nitro tier');

  const nitroPanel = loadPanel([orbQuest('n1', { orbQuantity: 200, premiumOrbQuantity: 240 }), orbQuest('n2', { orbQuantity: 100 })]);
  const countText = nitroPanel.document.querySelector('[data-count]').textContent;
  assert.match(countText, /300 Orbs · 340 with Nitro/, 'the footer shows the base and Nitro totals');
  const orbText = nitroPanel.document.querySelector('[data-orb-keyline]').textContent;
  assert.match(orbText, /^Orbs 300 · .* · 340 with Nitro/, 'the Orbs bar shows the Nitro total');
  const basePanel = loadPanel([orbQuest('n3', { orbQuantity: 100 })]);
  assert.doesNotMatch(basePanel.document.querySelector('[data-count]').textContent, /with Nitro/, 'a base-only list adds no Nitro total');

  // ---- unsupported quests say why ------------------------------------------
  const noApp = {
    id: 'g1',
    config: { messages: { questName: 'No App Game' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 900 } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: { PLAY_ON_DESKTOP: { value: 0 } } },
  };
  const noAppTask = api.taskOf(noApp);
  assert.equal(api.taskNote(noApp, noAppTask), 'no app id · finish by hand', 'a game without an app id says why it is manual');
  assert.match(api.questDetails(noApp), /no app id · finish by hand/, 'details show the missing app id note');
  assert.match(api.cardFor(noApp).outerHTML, /title="No app id · finish by hand"/, 'the pill title names the missing app id');
  const noVoice = {
    id: 'a1',
    config: { messages: { questName: 'Voice Activity' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { PLAY_ACTIVITY: { target: 60, applications: [{ id: '123' }] } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: { PLAY_ACTIVITY: { value: 0 } } },
  };
  const noVoiceTask = api.taskOf(noVoice);
  assert.equal(api.taskNote(noVoice, noVoiceTask), 'join a voice channel first', 'an activity without a voice key says why it is manual');
  assert.match(api.questDetails(noVoice), /join a voice channel first/, 'details show the voice channel note');

  // ---- a new quest note counts the rest ------------------------------------
  const notePanel = loadPanel([videoQuest('q1')]);
  const noteApi = notePanel.api;
  const notes = [];
  function FakeNote(title, opts) { notes.push({ title, ...opts }); this.onclick = null; }
  FakeNote.permission = 'granted';
  notePanel.context.Notification = FakeNote;
  notePanel.context.localStorage.setItem('dqc-notify', '1');
  const newNotes = () => notes.filter((note) => String(note.tag || '').startsWith('dqc-new-'));
  noteApi.render();
  assert.equal(newNotes().length, 0, 'the first list sends no new quest note');
  noteApi.setQuests([videoQuest('q1'), videoQuest('q2'), videoQuest('q3')]);
  assert.equal(newNotes().length, 1, 'two new quests send one note');
  assert.equal(newNotes()[0].title, '2 new quests', 'the note counts the new quests');
  assert.match(newNotes()[0].body, /Watch q2 · 10 Orbs · ends in 2h · \+1 more/, 'the note names the first quest and counts the rest');
  noteApi.state.hidden.add('q4');
  noteApi.setQuests([videoQuest('q1'), videoQuest('q2'), videoQuest('q3'), videoQuest('q4')]);
  assert.equal(newNotes().length, 1, 'a hidden new quest sends no note');
  noteApi.state.optedOut.add('q5');
  noteApi.setQuests([videoQuest('q1'), videoQuest('q2'), videoQuest('q3'), videoQuest('q4'), videoQuest('q5')]);
  assert.equal(newNotes().length, 1, 'an opted-out new quest sends no note');

  // ---- source pins and line budget -----------------------------------------
  const source = read('discord-quest-completer.js');
  for (const needle of ['function platformsText', 'function nitroTotalOf', 'no app id · finish by hand', 'join a voice channel first', "' more'", 'redeem on any platform']) {
    assert.ok(source.includes(needle), 'the built script carries: ' + needle);
  }
  const clientSrc = read('src/20-client.js');
  assert.match(clientSrc, /function platformsText\(quest\)/, 'the platform list helper lives in the client helpers');
  assert.match(clientSrc, /function nitroTotalOf\(quest\)/, 'the Nitro total helper lives in the client helpers');
  const workSrc = read('src/40-work.js');
  assert.match(workSrc, /nitroTotalOf\(quest\)/, 'the footer uses the Nitro total');
  assert.match(workSrc, /no app id · finish by hand/, 'details explain a game without an app id');
  assert.match(workSrc, /join a voice channel first/, 'details explain an activity without a voice key');
  assert.match(read('package.json'), /tools\/round447\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.52\.0/, 'the changelog names 4.52.0');
  assert.match(read('README.md'), /4\.52\.0/, 'the README names 4.52.0');
  assert.match(read('docs/VERIFY.md'), /4\.52\.0/, 'VERIFY has the 4.52.0 steps');
  const lines = source.split('\n').length - 1;
  assert.ok(BUDGET - lines >= 25, 'the paste build keeps 25 free lines: ' + lines);

  console.log('round447: platform steps, Nitro total, manual reasons and new quest count pass');
})().catch((err) => { console.error(err); process.exit(1); });
