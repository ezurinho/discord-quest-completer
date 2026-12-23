'use strict';

// 4.44.0: claimed quests from Discord sync into the local history, the API
// suspension and excluded quests are read, a quest that starts later shows
// its start date, a shared game says so in the log, and the daily cap names
// the ages 13 to 17.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel } = require('./panel-harness');
const { version } = require('../package.json');
const BUDGET = require('./budget');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const plain = (value) => JSON.parse(JSON.stringify(value));

function gameQuest(id, appId, appName) {
  return {
    id,
    config: {
      messages: { questName: 'Play ' + appName + ' for 30 minutes' },
      rewards: [{ orbQuantity: 30 }],
      application: { id: appId, name: appName },
      taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 1800, applications: [{ id: appId }] } } },
    },
    userStatus: { enrolledAt: new Date(Date.now() - 60000).toISOString(), progress: {} },
  };
}

(async () => {
  assert.equal(version, '4.44.0', 'the package carries the new version');

  const panel = loadPanel([]);
  const { api, document } = panel;

  // ---- claimedQuests: read GET /quests/@me/claimed ------------------------
  const claimedBody = {
    quests: [
      { id: 'c1', config: { messages: { quest_name: 'Watch one' }, rewards: [{ type: 4, orb_quantity: 200 }, { type: 2, orb_quantity: 0 }] }, user_status: { claimed_at: '2026-01-02T03:04:05Z' } },
      { id: 'c2', config: { messages: { questName: 'Play two' }, rewards: [{ orbQuantity: 50 }] }, userStatus: { claimedAt: '2026-01-03T00:00:00Z' } },
      { id: 'bad id!', config: {} },
      null,
    ],
  };
  const claimedCalls = [];
  const claimedMods = { api: { get: async (opts) => { claimedCalls.push(opts.url); return { body: claimedBody }; } } };
  const rows = await api.claimedQuests(claimedMods);
  assert.equal(claimedCalls[0], '/quests/@me/claimed', 'the claimed list is read');
  assert.equal(rows.length, 2, 'bad rows are skipped');
  assert.deepEqual(plain(rows[0]), { id: 'c1', name: 'Watch one', orbs: 200, at: Date.parse('2026-01-02T03:04:05Z') }, 'a claimed quest keeps its name, Orbs and time');
  assert.deepEqual(plain(rows[1]), { id: 'c2', name: 'Play two', orbs: 50, at: Date.parse('2026-01-03T00:00:00Z') }, 'camelCase claimed quests are read');
  const bare = await api.claimedQuests({ api: { get: async () => ({ body: [{ id: 'c3', config: { messages: { questName: 'Bare' }, rewards: [{ orb_quantity: 10 }] }, user_status: { claimed_at: '2026-01-04T00:00:00Z' } }] }) } });
  assert.equal(bare.length, 1, 'a bare array body is read');
  assert.equal(bare[0].name, 'Bare');
  assert.equal(bare[0].orbs, 10);
  assert.equal((await api.claimedQuests({})).length, 0, 'no client API reads no claimed quests');
  assert.equal((await api.claimedQuests({ api: { get: async () => ({ ok: false }) } })).length, 0, 'a failed read is empty');
  assert.equal((await api.claimedQuests({ api: { get: async () => { throw new Error('offline'); } } })).length, 0, 'a broken read is empty');
  assert.equal((await api.claimedQuests({ api: { get: async () => ({ body: { nope: 1 } }) } })).length, 0, 'a body without quests is empty');

  // ---- syncClaimed: add missing claimed quests to the local history -------
  const syncPanel = loadPanel([]);
  const syncApi = syncPanel.api;
  syncApi.state.account = 'u1';
  const syncMods = { api: { get: async () => ({ body: claimedBody }) } };
  const first = await syncApi.syncClaimed(syncMods);
  assert.deepEqual(plain(first), { total: 2, added: 2 }, 'the first sync adds both claimed quests');
  const saved = JSON.parse(syncPanel.context.localStorage.getItem('dqc-history:u1') || '[]');
  assert.equal(saved.length, 2, 'both claimed quests are saved in history');
  assert.equal(saved[0].id, 'c1');
  assert.equal(saved[0].name, 'Watch one');
  assert.equal(saved[0].orbs, 200, 'the claimed Orbs are saved');
  assert.equal(saved[0].at, Date.parse('2026-01-02T03:04:05Z'), 'the claimed time is saved');
  assert.equal(saved[1].at, Date.parse('2026-01-03T00:00:00Z'), 'the second claimed time is saved');
  assert.ok(syncApi.state.lines.some((line) => line.text === 'history synced: 2 claimed on Discord · 2 new'), 'the sync is logged');
  const second = await syncApi.syncClaimed(syncMods);
  assert.deepEqual(plain(second), { total: 2, added: 0 }, 'a second sync adds nothing');
  assert.equal(JSON.parse(syncPanel.context.localStorage.getItem('dqc-history:u1') || '[]').length, 2, 'history keeps two entries');
  assert.equal(syncApi.state.lines.filter((line) => line.text.startsWith('history synced:')).length, 1, 'a sync with nothing new logs nothing');
  syncPanel.context.localStorage.setItem('dqc-history:u1', JSON.stringify([{ id: 'c1', name: 'Old name', orbs: 1, at: 1 }]));
  const third = await syncApi.syncClaimed(syncMods);
  assert.deepEqual(plain(third), { total: 2, added: 1 }, 'only the missing claimed quest is added');
  const merged = JSON.parse(syncPanel.context.localStorage.getItem('dqc-history:u1') || '[]');
  assert.equal(merged.length, 2, 'the old entry stays');
  assert.equal(merged[0].name, 'Old name', 'an old entry is not overwritten');
  assert.equal(merged[1].id, 'c2', 'the missing quest is added');

  // ---- API suspension and excluded quests ---------------------------------
  const future = new Date(Date.now() + 3600000).toISOString();
  const later = new Date(Date.now() + 7200000).toISOString();
  const susPanel = loadPanel([]);
  const susApi = susPanel.api;
  const susMods = { questStore: {}, api: { get: async () => ({ body: { quests: [], excluded_quests: [{ id: 'x' }, { id: 'y' }], quest_access_suspended_until: future } }) } };
  const readRes = await susApi.apiQuestsState(susMods);
  assert.equal(readRes.ok, true, 'the quest list read works');
  assert.equal(susApi.suspendedUntil({}).getTime(), Date.parse(future), 'the API suspension date is read');
  assert.equal(susApi.suspendedUntil({ questStore: { questAccessSuspendedUntil: later } }).getTime(), Date.parse(later), 'the later suspension date wins');
  const storePanel = loadPanel([]);
  assert.equal(storePanel.api.suspendedUntil({ questStore: { questAccessSuspendedUntil: future } }).getTime(), Date.parse(future), 'the store suspension date is read');
  assert.equal(storePanel.api.suspendedUntil({ questStore: { isQuestAccessSuspended: true } }).getTime(), 0, 'the store flag reads suspended');
  assert.equal(storePanel.api.suspendedUntil({ questStore: { questAccessSuspendedUntil: new Date(Date.now() - 3600000).toISOString() } }), null, 'a past suspension date reads clear');
  susApi.state.mods = susMods;
  susApi.state.running = true;
  susApi.state.lines.length = 0;
  assert.equal(susApi.suspendedStop({}), true, 'the API suspension stops the run');
  assert.equal(susApi.state.running, false, 'the run stops');
  assert.ok(susApi.state.lines.some((line) => line.text.startsWith('Discord suspended quest access until ')), 'the stop is logged');
  susPanel.document.querySelector('#dqc-doctor-open').click();
  const susDoc = susPanel.document.querySelector('[data-doctor]').textContent;
  assert.match(susDoc, /Excluded quests2/, 'the setup check shows the excluded count');
  assert.match(susDoc, /suspended until/, 'the setup check shows the API suspension');
  susApi.state.lines.length = 0;
  susPanel.document.querySelector('#dqc-diag').click();
  assert.ok(susApi.state.lines.some((line) => line.text === 'diagnose: 2 quest(s) excluded on this account'), 'diagnose names the excluded quests');

  const flagPanel = loadPanel([]);
  const flagMods = { api: { get: async () => ({ body: { quests: [], is_quest_access_suspended: true } }) } };
  await flagPanel.api.apiQuestsState(flagMods);
  assert.equal(flagPanel.api.suspendedUntil({}).getTime(), 0, 'the API flag reads suspended');
  flagPanel.api.state.mods = flagMods;
  flagPanel.document.querySelector('#dqc-doctor-open').click();
  assert.match(flagPanel.document.querySelector('[data-doctor]').textContent, /Quest accesssuspended/, 'the setup check shows the API flag');

  const clearPanel = loadPanel([]);
  await clearPanel.api.apiQuestsState({ api: { get: async () => ({ body: { quests: [], excluded_quests: [], is_quest_access_suspended: false, quest_access_suspended_until: null } }) } });
  assert.equal(clearPanel.api.suspendedUntil({}), null, 'a clear API reads no suspension');
  clearPanel.document.querySelector('#dqc-doctor-open').click();
  const clearDoc = clearPanel.document.querySelector('[data-doctor]').textContent;
  assert.match(clearDoc, /Excluded questsnone/, 'a clear account shows no excluded quests');
  assert.match(clearDoc, /Quest accessclear/, 'a clear account shows clear access');

  // ---- starts date in details and on the SOON pill ------------------------
  const soonQuest = { id: 'soon', config: { messages: { questName: 'Starts later' }, rewards: [{ orbQuantity: 25 }], startsAt: new Date(Date.now() + 5400000).toISOString(), taskConfigV2: { tasks: { WATCH_VIDEO: { target: 600, applications: [{ id: '5' }] } } } }, userStatus: {} };
  assert.match(api.questDetails(soonQuest), /starts .+ · no end date/, 'details show the start date');
  const soonCard = api.cardFor(soonQuest);
  const soonPill = soonCard.querySelector('.dqc-pill');
  assert.equal(soonPill.textContent, 'SOON', 'a quest that starts later is SOON');
  assert.match(soonPill.getAttribute('title'), /^Starts /, 'the SOON pill names the start date');
  const nowQuest = { id: 'now', config: { messages: { questName: 'Now' }, rewards: [{ orbQuantity: 10 }], taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } }, userStatus: {} };
  assert.ok(!api.questDetails(nowQuest).includes('starts '), 'a quest that already started shows no start date');

  // ---- shared game log ----------------------------------------------------
  const sharePanel = loadPanel([]);
  const shareApi = sharePanel.api;
  shareApi.state.account = 'u1';
  const shareEvents = [];
  const shareMods = { questStore: {}, runStore: { getRunningGames: () => [] }, dispatcher: { dispatch: (payload) => shareEvents.push(payload) }, userStore: { getCurrentUser: () => ({ id: 'u1' }) }, chanStore: { getSortedPrivateChannels: () => [{ id: 'dm1' }] } };
  const shareOne = gameQuest('g1', '400', 'Shared Game');
  const shareTwo = gameQuest('g2', '400', 'Shared Game');
  shareApi.state.selected.add('g1');
  shareApi.state.selected.add('g2');
  shareApi.state.mods = shareMods;
  shareApi.state.running = true;
  shareApi.state.lines.length = 0;
  shareApi.setQuests([shareOne, shareTwo]);
  shareApi.setGameLimit(1);
  assert.ok(shareApi.state.lines.some((line) => line.text === 'same game: Play Shared Game for 30 minutes · 2 quests on one stand-in'), 'the log says two quests share one stand-in');
  assert.equal(shareEvents.filter((event) => event.type === 'RUNNING_GAMES_CHANGE' && event.added && event.added.length).length, 1, 'one stand-in is announced');

  // ---- daily cap names the ages 13 to 17 ----------------------------------
  const capPanel = loadPanel([]);
  assert.match(capPanel.document.querySelector('[data-daily]').textContent, /cap 3 \(13-17\)/, 'the daily cap names the ages 13 to 17');

  // ---- source and artifact pins -------------------------------------------
  const built = read('discord-quest-completer.js');
  const clientSrc = read('src/20-client.js');
  const workSrc = read('src/40-work.js');
  const lanesSrc = read('src/45-work-lanes.js');
  const mainSrc = read('src/50-lanes.js');
  for (const needle of ['function claimedQuests(', 'function syncClaimed(', '/quests/@me/claimed', 'quest_access_suspended_until', 'excluded_quests', 'history synced:', 'same game: ', 'starts ', 'cap 3 (13-17)', 'Excluded quests']) {
    assert.ok(built.includes(needle), 'the built script carries ' + needle);
  }
  assert.match(clientSrc, /\/quests\/@me\/claimed/, 'the claimed list endpoint lives in the client helpers');
  assert.match(clientSrc, /quest_access_suspended_until/, 'the client reads the API suspension date');
  assert.match(clientSrc, /excluded_quests/, 'the client reads the excluded quest count');
  assert.match(lanesSrc, /function syncClaimed\(mods\)/, 'the history sync lives in the work helpers');
  assert.match(lanesSrc, /history synced:/, 'the history sync is logged');
  assert.match(workSrc, /'starts ' \+ starts/, 'details show the start date');
  assert.match(workSrc, /cap 3 \(13-17\)/, 'the daily cap names the ages 13 to 17');
  assert.match(mainSrc, /await syncClaimed\(mods\);/, 'Start syncs the claimed history');
  assert.match(mainSrc, /if \(suspendedStop\(mods\)\) return;/, 'Start stops when the API says suspended');
  assert.match(mainSrc, /same game: /, 'a shared game is logged');
  assert.match(read('package.json'), /tools\/round438\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.44\.0/, 'the changelog names 4.44.0');
  assert.match(read('README.md'), /4\.44\.0/, 'the README names 4.44.0');
  assert.match(read('docs/VERIFY.md'), /4\.44\.0/, 'VERIFY has the 4.44.0 steps');
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND69.md')), 'the round 69 research doc exists');
  const lines = built.split('\n').length - 1;
  const left = BUDGET - lines;
  assert.ok(left >= 25, 'the paste build keeps at least 25 free lines, has ' + left);

  console.log('round438 ok');
})().catch((err) => { console.error(err); process.exit(1); });
