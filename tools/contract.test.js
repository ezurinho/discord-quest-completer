'use strict';

/*
 * The console script reads Discord's internal QuestStore. That payload is not
 * a public API: a Discord build can rename or drop fields. Since 4.12.0 the
 * read is lenient: a quest that misses a field is skipped, not fatal, and the
 * page DOM and the quests endpoint are the fallbacks when the store is gone.
 */

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'src', '20-client.js'), 'utf8');
const sandbox = {
  window: { webpackChunkdiscord_app: null },
  console, Map, Date, Object, Array, Number, String, Error, RegExp
};
vm.createContext(sandbox);
vm.runInContext(`${source}\nthis.__allQuests = allQuests; this.__questList = questList; this.__mergeQuests = mergeQuests;`, sandbox);
const allQuests = sandbox.__allQuests;
const questList = sandbox.__questList;
const mergeQuests = sandbox.__mergeQuests;

const realQuest = {
  id: 'q-1',
  config: {
    messages: { questName: 'Play a game' },
    rewards: { rewards: [{ orbQuantity: 700 }] },
    taskConfigV2: {
      tasks: {
        PLAY_ON_DESKTOP: { target: 15, applications: [{ id: '123456789' }] }
      }
    }
  },
  userStatus: {
    enrolledAt: '2026-12-01T00:00:00Z',
    progress: { PLAY_ON_DESKTOP: { value: 3 } }
  }
};
const store = (quests) => ({ questStore: { quests } });

// A real payload still reads as one quest, from a Map or a plain object.
assert.equal(allQuests(store(new Map([['q-1', realQuest]]))).length, 1);
assert.equal(allQuests(store({ 'q-1': realQuest })).length, 1);

// A drifted quest is skipped, not fatal: the rest of the list still shows.
const drifted = {
  id: 'q-2',
  config: { messages: { questName: 'Changed shape' } },
  userStatus: {}
};
assert.equal(allQuests(store({ 'q-2': drifted })).length, 0, 'a quest without tasks is skipped');
assert.equal(allQuests(store({ 'q-1': realQuest, 'q-2': drifted })).length, 1, 'one odd quest does not hide the others');

// A missing store or a missing quests field is an empty list, not a throw.
assert.equal(allQuests({}).length, 0);
assert.equal(allQuests({ questStore: {} }).length, 0);
assert.equal(allQuests({ questStore: { quests: null } }).length, 0);

// A missing user status is tolerated: the panel guards every read of it.
assert.equal(allQuests(store({ 'q-3': { ...realQuest, id: 'q-3', userStatus: undefined } })).length, 1);

// A store that exposes getQuests() instead of a quests field is read too.
assert.equal(allQuests({ questStore: { getQuests: () => [realQuest] } }).length, 1);

// Entries wrapped as { quest: ... } are unwrapped; entries without id or config are dropped.
assert.equal(questList([{ quest: realQuest }, { id: 'no-config' }, null, 7]).length, 1);

// Merging keeps the first copy of each id, so a store quest wins over a DOM card.
const merged = mergeQuests([realQuest], [{ id: 'q-1', config: { messages: { questName: 'card' } }, fromDom: true }, { id: 'q-9', config: {}, fromDom: true }]);
assert.equal(merged.length, 2);
assert.equal(merged[0].config.messages.questName, 'Play a game');

console.log('contract  ok    real quest payload, lenient read, merge by id');
