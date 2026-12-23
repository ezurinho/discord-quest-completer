'use strict';

// 4.38.0: the voice stream key follows the voice channel the user is in, the
// REST client is found by its real shape (get, post, put, patch, del), quest
// ids with quotes or slashes never enter the list, the prefs snapshot has no
// account id, and the paste build keeps free room under the line wall.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPanel, QUESTS } = require('./panel-harness');
const { version } = require('../package.json');
const BUDGET = require('./budget');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');

(async () => {
  assert.equal(version, '4.38.0', 'the package carries the new version');

  // ---- streamKey: the voice channel the user is in wins over a DM --------
  const panel = loadPanel(QUESTS);
  const { api } = panel;
  const userStore = { getCurrentUser: () => ({ id: 'u1' }) };
  const guilds = { getAllGuilds: () => ({ g1: { VOCAL: [{ channel: { id: 'vc1', guild_id: 'g1' } }] } }) };
  const dmStore = { getSortedPrivateChannels: () => [{ id: 'dm1' }], getChannel: (id) => (id === 'vc1' ? { id: 'vc1', guild_id: 'g1' } : null) };

  assert.equal(api.streamKey({ userStore, selectedChanStore: { getVoiceChannelId: () => 'vc1' }, chanStore: dmStore, guildChanStore: guilds }), 'guild:g1:vc1:u1', 'the voice channel the user is in wins over a DM');
  assert.equal(api.streamKey({ userStore, selectedChanStore: { getVoiceChannelId: () => 'dm2' }, chanStore: { getSortedPrivateChannels: () => [{ id: 'dm1' }], getChannel: () => null }, guildChanStore: guilds }), 'call:dm2:u1', 'a DM call uses the call key');
  assert.equal(api.streamKey({ userStore, selectedChanStore: { getVoiceChannelId: () => 'vc1' }, chanStore: { getSortedPrivateChannels: () => [{ id: 'dm1' }] }, guildChanStore: guilds }), 'guild:g1:vc1:u1', 'the guild list fills the guild id when getChannel is missing');
  assert.equal(api.streamKey({ userStore, chanStore: dmStore, guildChanStore: guilds }), 'call:dm1:u1', 'without a selected store the first DM is the fallback');
  assert.equal(api.streamKey({ userStore, chanStore: { getSortedPrivateChannels: () => [] }, guildChanStore: guilds }), 'guild:g1:vc1:u1', 'without a DM the first guild voice channel is the fallback');
  assert.equal(api.streamKey({ userStore, selectedChanStore: { getVoiceChannelId: () => { throw new Error('gone'); } }, chanStore: dmStore, guildChanStore: guilds }), 'call:dm1:u1', 'a throwing selected store falls back to the DM');
  assert.equal(api.streamKey({ chanStore: dmStore, guildChanStore: guilds }), null, 'no signed-in user means no key');

  // ---- beat uses the guild key when the user is in a guild voice channel --
  const beatPanel = loadPanel([]);
  const calls = [];
  beatPanel.api.setPost(async (opts) => { calls.push(opts); return { body: { progress: { PLAY_ACTIVITY: { value: 100 } } } }; });
  beatPanel.api.state.mods = { userStore, selectedChanStore: { getVoiceChannelId: () => 'vc1' }, chanStore: dmStore, guildChanStore: guilds };
  const quest = { id: 'q-act', config: { taskConfigV2: { tasks: { PLAY_ACTIVITY: { target: 100, applications: [{ id: '777' }] } } } }, userStatus: { enrolledAt: new Date().toISOString(), progress: {} } };
  beatPanel.api.state.selected.add(quest.id);
  await beatPanel.api.beat(quest);
  assert.equal(calls.length, 2, 'one progress beat and one terminal beat');
  assert.ok(calls.every((call) => call.body && call.body.stream_key === 'guild:g1:vc1:u1'), 'the heartbeat carries the guild voice key');
  assert.equal(calls[0].body.terminal, false);
  assert.equal(calls[1].body.terminal, true);

  // ---- apiIn: the real REST client has del; a get/post decoy is ignored ---
  const rest = { get() {}, post() {}, put() {}, patch() {}, del() {} };
  const decoy = { get() {}, post() {}, put() {}, patch() {}, delete() {} };
  assert.equal(api.apiIn({ A: decoy }), null, 'a get/post/put/patch/delete module is not the REST client');
  assert.equal(api.apiIn({ A: rest }), rest, 'the module with del is the REST client');
  assert.equal(api.apiIn(rest), rest, 'a direct REST export is found');
  assert.equal(api.apiIn({ Bo: { get() {}, post() {} } }).get !== undefined, true, 'the known Bo key still wins');

  // modules() finds the selected channel store and the real api next to a decoy.
  const fakeWindow = { webpackChunkdiscord_app: null };
  const mods = {
    userStore,
    selectedStore: { getVoiceChannelId: () => 'vc1' },
    chanStore: dmStore,
    guildStore: guilds,
    questStore: { getQuest: () => null, quests: [] },
    rest,
    decoy,
  };
  const req = { c: {
    1: { exports: { A: mods.questStore } },
    2: { exports: { A: mods.userStore } },
    3: { exports: { A: mods.selectedStore } },
    4: { exports: { A: mods.chanStore } },
    5: { exports: { A: mods.guildStore } },
    6: { exports: { A: mods.decoy } },
    7: { exports: { A: mods.rest } },
  } };
  fakeWindow.webpackChunkdiscord_app = { push: (arr) => { arr[2](req); return req; }, pop: () => ({}) };
  const sandbox = { window: fakeWindow, console, Map, Set, Date, Object, Array, Number, String, Boolean, Error, RegExp, Symbol };
  vm.createContext(sandbox);
  vm.runInContext(read('src/20-client.js') + '\nthis.__modules = modules; this.__apiIn = apiIn; this.__questList = questList; this.__domQuests = domQuests;', sandbox);
  const found = sandbox.__modules();
  assert.equal(found.api, rest, 'modules picks the REST client, not the decoy');
  assert.equal(found.selectedChanStore, mods.selectedStore, 'modules finds the selected channel store by shape');
  assert.equal(found.chanStore, mods.chanStore, 'modules finds the channel store');
  assert.equal(sandbox.__apiIn({ A: mods.decoy }), null, 'the decoy is rejected by apiIn');

  // ---- quest id validation: quotes, slashes and spaces never enter the list --
  const goodQuest = (id) => ({ id, config: { taskConfigV2: { tasks: { WATCH_VIDEO: { target: 5 } } } }, userStatus: {} });
  assert.equal(sandbox.__questList([goodQuest('123456789012345678')]).length, 1, 'a snowflake id passes');
  assert.equal(sandbox.__questList([goodQuest('q-1')]).length, 1, 'a test id passes');
  assert.equal(sandbox.__questList([goodQuest('x" onmouseover="alert(1)')]).length, 0, 'a quote id is rejected');
  assert.equal(sandbox.__questList([goodQuest('a/b')]).length, 0, 'a slash id is rejected');
  assert.equal(sandbox.__questList([goodQuest('a b')]).length, 0, 'a space id is rejected');
  const domCard = (href) => ({ getAttribute: (name) => (name === 'href' ? href : null), querySelector: () => ({ textContent: 'Quest' }), textContent: 'Quest' });
  sandbox.document = { querySelectorAll: () => [domCard('/quests/123456789012345678'), domCard('/quests/&#34;onmouseover=1'), domCard('/quests/a b')] };
  const dom = sandbox.__domQuests();
  assert.equal(dom.length, 1, 'only the clean DOM id is kept');
  assert.equal(dom[0].id, '123456789012345678');

  // ---- prefs export carries no account id ---------------------------------
  const prefs = loadPanel(QUESTS);
  prefs.api.state.mods = { userStore: { getCurrentUser: () => ({ id: '123' }) } };
  const data = prefs.api.prefsData();
  assert.equal('account' in data, false, 'the prefs snapshot has no account id');
  assert.equal(data.schema, 'dqc-prefs');
  assert.equal(data.version, 1);

  // ---- paste budget keeps room for the next feature -----------------------
  const lines = read('discord-quest-completer.js').split('\n').length - 1;
  const left = BUDGET - lines;
  assert.ok(left >= 25, 'the paste build keeps at least 25 free lines, has ' + left);

  // ---- source and artifact pins -------------------------------------------
  const built = read('discord-quest-completer.js');
  const clientSrc = read('src/20-client.js');
  const lanesSrc = read('src/45-work-lanes.js');
  const panelSrc = read('src/30-panel.js');
  for (const needle of ['function selectedIn(', 'function isApi(', 'selectedChanStore', 'function guildVoiceKey(', 'getVoiceChannelId', '/^[A-Za-z0-9_-]{1,64}$/']) {
    assert.ok(built.includes(needle), 'the built script carries ' + needle);
  }
  assert.match(clientSrc, /typeof v\.del === 'function'/, 'the REST client check requires del');
  assert.match(lanesSrc, /mods\.selectedChanStore\.getVoiceChannelId/, 'the stream key reads the selected voice channel');
  assert.ok(!panelSrc.includes('account: resolveAccount()'), 'the prefs export drops the account id');
  assert.match(read('package.json'), /tools\/round434\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.38\.0/, 'the changelog names 4.38.0');
  assert.match(read('README.md'), /4\.38\.0/, 'the README names 4.38.0');
  assert.match(read('docs/VERIFY.md'), /4\.38\.0/, 'VERIFY has the 4.38.0 steps');

  console.log('round434 ok');
})().catch((err) => { console.error(err); process.exit(1); });
