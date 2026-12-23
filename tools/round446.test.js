'use strict';

// 4.48.0: rewards show how to redeem them and the code platform, a new quest
// sends a notification, and a game with no listed exe says so.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel } = require('./panel-harness');
const { version } = require('../package.json');
const BUDGET = require('./budget');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const HOUR = 3600000;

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

function rewardQuest(id, reward, extra = {}) {
  return {
    id,
    config: { messages: { questName: 'Reward ' + id }, rewards: [reward], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', claimedAt: '2026-01-02T00:00:00Z', progress: { WATCH_VIDEO: { value: 60 } } },
    ...extra,
  };
}

function gameQuest(id, appId, name) {
  return {
    id,
    config: { messages: { questName: name }, taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 900, applications: [{ id: appId }] } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: { PLAY_ON_DESKTOP: { value: 0 } } },
  };
}

(async () => {
  assert.equal(version, '4.48.0', 'the package carries the new version');

  // ---- redemption instructions and links -----------------------------------
  const redeemPanel = loadPanel([]);
  const redeemApi = redeemPanel.api;
  const markdown = rewardQuest('r1', { type: 1, messages: { name: 'Jetpack', redemption_instructions_by_platform: { '0': '**Redeem at [the site](https://example.test/redeem)**', '1': 'Xbox only' } } });
  assert.equal(redeemApi.redeemText(markdown), 'redeem: Redeem at the site (https://example.test/redeem)', 'the instruction is cleaned and the cross-platform one wins');
  assert.match(redeemApi.questDetails(markdown), /redeem: Redeem at the site \(https:\/\/example\.test\/redeem\)/, 'details show how to redeem the reward');

  const placeholder = rewardQuest('r2', { type: 1, messages: { name: 'Jetpack', redemption_instructions_by_platform: { '0': 'PLACEHOLDER', '1': 'Redeem on Xbox.' } } });
  assert.equal(redeemApi.redeemText(placeholder), 'redeem: Redeem on Xbox.', 'a placeholder is skipped for the next platform');
  const defaultText = rewardQuest('r3', { type: 1, messages: { name: 'Jetpack', redemption_instructions_by_platform: { '0': 'Default' } } });
  assert.equal(redeemApi.redeemText(defaultText), '', 'a default placeholder adds no line');
  const mapText = rewardQuest('r4', { type: 1, messages: { name: 'Jetpack', redemption_instructions_by_platform: new Map([['0', 'Redeem in the app.']]) } });
  assert.equal(redeemApi.redeemText(mapText), 'redeem: Redeem in the app.', 'a Map-shaped instruction map is read');

  const linked = rewardQuest('r5', { type: 1, messages: { name: 'Jetpack' }, redemption_link: 'https://example.test/redeem?code={reward_code}' });
  assert.equal(redeemApi.redeemText(linked), '', 'a link with a code placeholder waits for the code');
  redeemApi.state.codes.set('r5', 'ABC-123');
  assert.equal(redeemApi.redeemText(linked), 'redeem at https://example.test/redeem?code=ABC-123', 'the link takes the reward code');
  assert.match(redeemApi.questDetails(linked), /code ABC-123 · redeem at https:\/\/example\.test\/redeem\?code=ABC-123/, 'details show the code and the redeem link');

  const longText = rewardQuest('r6', { type: 1, messages: { name: 'Jetpack', redemption_instructions_by_platform: { '0': 'x'.repeat(200) } } });
  const longRedeem = redeemApi.redeemText(longText);
  assert.ok(longRedeem.length <= 150, 'a long instruction is cut');
  assert.ok(longRedeem.endsWith('…'), 'a cut instruction ends with an ellipsis');
  const plainQuest = rewardQuest('r7', { type: 1, messages: { name: 'Jetpack' } });
  assert.equal(redeemApi.redeemText(plainQuest), '', 'no instruction adds no line');
  assert.ok(!redeemApi.questDetails(plainQuest).includes('redeem'), 'details stay clean with no instruction');

  // ---- reward code platform and tier ---------------------------------------
  const codePanel = loadPanel([rewardQuest('c1', { type: 1, messages: { name: 'Jetpack' } })]);
  const codeApi = codePanel.api;
  codeApi.state.mods = { api: { get: async () => ({ body: { code: '111-1111111', platform: 1, tier: 2 } }) } };
  await codeApi.fetchRewardCode(codeApi.state.quests[0], true);
  assert.equal(codeApi.state.codes.get('c1'), '111-1111111', 'the code is stored');
  assert.equal(codeApi.codeMetaText(codeApi.state.quests[0]), 'Xbox · tier 2', 'the code platform and tier are kept');
  assert.match(codeApi.questDetails(codeApi.state.quests[0]), /code 111-1111111 · Xbox · tier 2/, 'details show the code platform and tier');
  assert.deepEqual(JSON.parse(JSON.stringify(codeApi.codeMetaOf({ body: { platform: 2, tier: null } }))), { platform: 2, tier: null }, 'a null tier stays null');
  assert.deepEqual(JSON.parse(JSON.stringify(codeApi.codeMetaOf({ body: { platform: 0 } }))), { platform: 0, tier: null }, 'a missing tier stays null');
  const pcQuest = rewardQuest('c2', { type: 1, messages: { name: 'Jetpack' } });
  codeApi.state.codeMeta.set('c2', { platform: 4, tier: null });
  assert.equal(codeApi.codeMetaText(pcQuest), 'PC', 'a PC code names the platform');
  const crossQuest = rewardQuest('c3', { type: 1, messages: { name: 'Jetpack' } });
  codeApi.state.codeMeta.set('c3', { platform: 0, tier: null });
  assert.equal(codeApi.codeMetaText(crossQuest), '', 'a cross-platform code adds no platform');

  // An account switch clears the code and its platform.
  codeApi.state.account = 'a1';
  codeApi.state.mods = { userStore: { getCurrentUser: () => ({ id: 'a2' }) } };
  codeApi.toggleHidden('c1');
  assert.equal(codeApi.state.codeMeta.size, 0, 'an account switch clears the code platform');
  assert.equal(codeApi.state.codes.size, 0, 'an account switch clears the codes');

  // ---- a new quest sends a notification ------------------------------------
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
  noteApi.setQuests([videoQuest('q1'), videoQuest('q2')]);
  assert.equal(newNotes().length, 1, 'a new quest sends one note');
  assert.equal(newNotes()[0].title, 'New quest', 'the note names one new quest');
  assert.match(newNotes()[0].body, /Watch q2 · 10 Orbs · ends in 2h/, 'the note names the quest, reward and end time');
  assert.equal(newNotes()[0].tag, 'dqc-new-q2', 'the note tag names the quest');
  noteApi.setQuests([videoQuest('q1'), videoQuest('q2'), videoQuest('q3', { userStatus: { claimedAt: '2026-01-02T00:00:00Z' } })]);
  assert.equal(newNotes().length, 1, 'a claimed quest sends no new quest note');
  noteApi.setQuests([videoQuest('q1'), videoQuest('q2'), videoQuest('q4'), videoQuest('q5')]);
  assert.equal(newNotes().length, 2, 'two new quests send one note');
  assert.equal(newNotes()[1].title, '2 new quests', 'the note counts the new quests');
  assert.equal(newNotes()[1].tag, 'dqc-new-q4', 'the note tag names the first new quest');

  // An account switch takes a fresh baseline without a note.
  noteApi.state.account = 'a1';
  noteApi.state.mods = { userStore: { getCurrentUser: () => ({ id: 'a2' }) } };
  noteApi.toggleHidden('q1');
  noteApi.setQuests([videoQuest('q1')]);
  assert.equal(newNotes().length, 2, 'the new account baseline sends no note');
  noteApi.setQuests([videoQuest('q1'), videoQuest('q6')]);
  assert.equal(newNotes().length, 3, 'a new quest after the switch sends a note');
  assert.equal(newNotes()[2].tag, 'dqc-new-q6', 'the note names the new quest after the switch');

  // With notifications off the baseline still moves, so turning them on later does not replay old quests.
  notePanel.context.localStorage.removeItem('dqc-notify');
  noteApi.setQuests([videoQuest('q1'), videoQuest('q6'), videoQuest('q7')]);
  assert.equal(newNotes().length, 3, 'notifications off sends no note');
  notePanel.context.localStorage.setItem('dqc-notify', '1');
  noteApi.setQuests([videoQuest('q1'), videoQuest('q6'), videoQuest('q7'), videoQuest('q8')]);
  assert.equal(newNotes().length, 4, 'turning notifications on does not replay old quests');
  assert.equal(newNotes()[3].tag, 'dqc-new-q8', 'only the newest quest is named');

  // ---- a game with no listed exe says so -----------------------------------
  const exePanel = loadPanel([]);
  const exeApi = exePanel.api;
  const noExe = exeApi.gameDataFrom({ name: 'No Exe Game', executables: [] }, 'Fallback');
  assert.equal(noExe.known, false, 'a game with no Windows exe is marked unknown');
  assert.equal(noExe.exeName, 'NoExeGame.exe', 'the fallback exe stays');
  const withExe = exeApi.gameDataFrom({ name: 'Marvel Rivals', executables: [{ os: 'win32', name: 'marvel.exe' }] }, 'Fallback');
  assert.equal(withExe.known, true, 'a game with a Windows exe is known');
  const exeMods = { api: { get: async () => ({ body: [{ name: 'No Exe Game', executables: [] }] }) } };
  const exeData = await exeApi.loadGameData(exeMods, '999', 'Fallback');
  assert.equal(exeData.known, false, 'the loaded game data keeps the unknown flag');
  assert.ok(exeApi.state.lines.some((line) => line.text === 'no exe listed for No Exe Game · Discord may need the real game'), 'the log names the missing exe');
  const exeQuest = gameQuest('g1', '999', 'No Exe Game');
  assert.equal(exeApi.gameDataNote(exeQuest), 'no exe listed · Discord may need the real game', 'the game note names the missing exe');
  assert.match(exeApi.questDetails(exeQuest), /no exe listed · Discord may need the real game/, 'details show the missing exe note');
  const knownQuest = gameQuest('g2', '300', 'Marvel Rivals');
  await exeApi.loadGameData({ api: { get: async () => ({ body: [{ name: 'Marvel Rivals', executables: [{ os: 'win32', name: 'marvel.exe' }] }] }) } }, '300', 'Fallback');
  assert.equal(exeApi.gameDataNote(knownQuest), '', 'a known game adds no missing exe note');

  // ---- source pins and line budget -----------------------------------------
  const source = read('discord-quest-completer.js');
  for (const needle of ['function redeemText', 'function codeMetaText', 'function codeMetaOf', 'function gameDataNote', 'no exe listed · Discord may need the real game', "'dqc-new-'", 'redemption_instructions_by_platform', 'state.codeMeta.clear()', 'state.lastIds = null']) {
    assert.ok(source.includes(needle), 'the built script carries: ' + needle);
  }
  const clientSrc = read('src/20-client.js');
  assert.match(clientSrc, /function redeemText\(quest\)/, 'the redemption text helper lives in the client helpers');
  assert.match(clientSrc, /function codeMetaText\(quest\)/, 'the code platform helper lives in the client helpers');
  const workSrc = read('src/40-work.js');
  assert.match(workSrc, /redeemText\(quest\)/, 'details show the redemption text');
  assert.match(workSrc, /codeMetaText\(quest\)/, 'details show the code platform');
  assert.match(workSrc, /gameDataNote\(quest\)/, 'details show the missing exe note');
  assert.match(workSrc, /'dqc-new-'/, 'a new quest sends a notification');
  const lanesSrc = read('src/45-work-lanes.js');
  assert.match(lanesSrc, /function codeMetaOf\(res\)/, 'the reward code reply keeps its platform');
  assert.match(lanesSrc, /function gameDataNote\(quest\)/, 'the missing exe note helper lives in the lanes');
  assert.match(lanesSrc, /no exe listed for /, 'the log names a game with no listed exe');
  assert.match(read('package.json'), /tools\/round446\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.48\.0/, 'the changelog names 4.48.0');
  assert.match(read('README.md'), /4\.48\.0/, 'the README names 4.48.0');
  assert.match(read('docs/VERIFY.md'), /4\.48\.0/, 'VERIFY has the 4.48.0 steps');
  const lines = source.split('\n').length - 1;
  assert.ok(BUDGET - lines >= 25, 'the paste build keeps 25 free lines: ' + lines);

  console.log('round446: redemption text, code platform, new quest note and missing exe note pass');
})().catch((err) => { console.error(err); process.exit(1); });
