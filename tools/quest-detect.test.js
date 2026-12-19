'use strict';

// 4.12.0: quest detection has three layers. The store is tried first, the page
// cards are the second layer and the same-origin quests endpoint is the last.
// This loads the real client fragment with a fake document and a fake fetch.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'src', '20-client.js'), 'utf8');

const card = (id, title) => ({
  getAttribute: (name) => (name === 'href' ? '/quests/' + id : null),
  querySelector: () => ({ textContent: title }),
  textContent: title
});
let nodes = [card('q-dom-1', 'Watch a video'), card('q-dom-2', 'Play a game'), card('q-dom-1', 'Watch a video')];
const document = { querySelectorAll: () => nodes };
const sandbox = {
  window: { webpackChunkdiscord_app: null },
  document,
  fetch: null,
  console, Map, Date, Object, Array, Number, String, Error, RegExp
};
vm.createContext(sandbox);
vm.runInContext(`${source}\nthis.__domQuests = domQuests; this.__apiQuests = apiQuests; this.__loadQuests = loadQuests; this.__refreshQuests = refreshQuests;`, sandbox);
const domQuests = sandbox.__domQuests;
const apiQuests = sandbox.__apiQuests;
const loadQuests = sandbox.__loadQuests;
const refreshQuests = sandbox.__refreshQuests;

// DOM layer: one entry per quest id, duplicates collapse, title kept.
const fromDom = domQuests();
assert.equal(fromDom.length, 2, 'two cards, one duplicate');
assert.equal(fromDom[0].id, 'q-dom-1');
assert.equal(fromDom[0].config.messages.questName, 'Watch a video');
assert.equal(fromDom[0].fromDom, true);

// Store layer wins over DOM when both have the same id.
const storeQuest = { id: 'q-dom-1', config: { messages: { questName: 'Store copy' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 5 } } } }, userStatus: {} };
const refreshed = refreshQuests({ questStore: { quests: [storeQuest] } });
assert.equal(refreshed.length, 2);
assert.equal(refreshed[0].config.messages.questName, 'Store copy');

// API layer: the api module's get() is used first.
(async () => {
  const api = { get: async ({ url }) => ({ body: { quests: [{ id: 'q-api-1', config: { messages: { questName: 'From api' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 5 } } } } }] } }) };
  const viaApi = await apiQuests({ api });
  assert.equal(viaApi.length, 1);
  assert.equal(viaApi[0].id, 'q-api-1');

  // fetch fallback when there is no api module.
  sandbox.fetch = async (url, opts) => {
    assert.match(url, /\/api\/v9\/quests\/@me$/);
    assert.equal(opts.credentials, 'include');
    return { ok: true, json: async () => ({ quests: [{ id: 'q-fetch-1', config: { messages: { questName: 'From fetch' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 5 } } } } }] }) };
  };
  const viaFetch = await apiQuests({});
  assert.equal(viaFetch.length, 1);
  assert.equal(viaFetch[0].id, 'q-fetch-1');

  // loadQuests: the endpoint is always asked (the store and the cards lack userStatus), page extras stay.
  const withStore = await loadQuests({ questStore: { quests: [storeQuest] } });
  assert.equal(withStore.length, 3, 'store, DOM and endpoint quests merge');
  assert.equal(withStore[0].config.messages.questName, 'From fetch', 'endpoint quests win over the store copy');
  assert.equal(typeof withStore[0].userStatus, 'object', 'endpoint quests carry a normalized userStatus');
  assert.ok(withStore.some((q) => q.id === 'q-dom-2'), 'page-only quests stay in the list');
  nodes = [];
  const onlyApi = await loadQuests({});
  assert.ok(onlyApi.some((q) => q.id === 'q-fetch-1'), 'the API layer fills in when the page has no cards');
  nodes = [card('q-dom-1', 'Watch a video'), card('q-dom-2', 'Play a game'), card('q-dom-1', 'Watch a video')];

  // A failing fetch never throws: it returns an empty list.
  sandbox.fetch = async () => { throw new Error('offline'); };
  assert.equal((await apiQuests({})).length, 0);

  console.log('quest detect: store, DOM and API layers merge without throwing');
})().catch((err) => { console.error(err); process.exit(1); });
