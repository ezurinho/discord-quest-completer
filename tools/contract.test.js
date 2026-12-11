'use strict';

/*
 * The console script reads Discord's internal QuestStore. That payload is not
 * a public API: a Discord build can rename or drop fields. This test loads the
 * real client fragment and checks the shape the script expects.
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
vm.runInContext(`${source}\nthis.__allQuests = allQuests;`, sandbox);
const allQuests = sandbox.__allQuests;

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

assert.equal(allQuests(store(new Map([['q-1', realQuest]]))).length, 1);

const drifted = {
  id: 'q-2',
  config: { messages: { questName: 'Changed shape' } },
  userStatus: {}
};
assert.throws(() => allQuests(store({ 'q-2': drifted })),
  /Discord Quest API changed: .*id, config, userStatus and tasks/);

assert.throws(() => allQuests({}),
  /Discord Quest API changed: questStore or quests is missing/);
assert.throws(() => allQuests({ questStore: {} }),
  /Discord Quest API changed: questStore or quests is missing/);

// One changed quest must stop the read. A partial shape change is still a
// contract change, and silently dropping the quest hides unfinished work.
assert.throws(() => allQuests(store({ 'q-1': realQuest, 'q-2': drifted })),
  /Discord Quest API changed: a quest does not carry id, config, userStatus and tasks/);

// A missing user status is a shape change, not a quest with no progress.
assert.throws(() => allQuests(store({ 'q-3': { ...realQuest, id: 'q-3', userStatus: undefined } })),
  /Discord Quest API changed/);

console.log('contract  ok    real quest payload and shape-change error');
