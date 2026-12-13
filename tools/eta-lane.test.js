'use strict';

/*
 * The video lane is one cadence for the whole account: two selected video
 * quests take twice as long as one. A card used to show its own time left as
 * if it had the lane to itself, which contradicted the total in the queue
 * header. These checks pin the shared-lane count and the multiplier.
 *
 *   node tools/eta-lane.test.js
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'discord-quest-completer.js'), 'utf8');

function grab(name) {
  const at = source.indexOf('function ' + name + '(');
  assert.ok(at >= 0, 'missing ' + name);
  let depth = 0;
  for (let i = source.indexOf('{', at); i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(at, i + 1);
    }
  }
  throw new Error('unbalanced ' + name);
}

function lane(quests, selected, pausedIds = [], blockedIds = []) {
  return vm.runInNewContext(
    grab('videoLaneSize') + '\n;videoLaneSize();',
    {
      state: { quests, selected: new Set(selected) },
      paused: new Set(pausedIds),
      blocked: new Set(blockedIds),
      taskOf: (quest) => quest.task || null,
      questValue: (quest) => Number(quest.value) || 0,
      isSupported: (task) => task.supported !== false,
    },
  );
}

function eta(value, target, lanes) {
  const args = lanes === undefined ? value + ',' + target : value + ',' + target + ',' + lanes;
  return vm.runInNewContext(grab('etaText') + '\n;etaText(' + args + ');', { SPEED: 1 });
}

const quest = (id, extra = {}) => ({
  id,
  value: 10,
  task: { type: 'VIDEO', target: 100 },
  userStatus: {},
  ...extra,
});

const three = [quest('a'), quest('b'), quest('c')];
assert.equal(lane(three, ['a', 'b', 'c']), 3, 'three selected video quests share the lane');

assert.equal(lane(three, ['a', 'b', 'c'], ['b']), 2, 'a paused quest leaves the lane');
assert.equal(lane(three, ['a', 'b', 'c'], [], ['c']), 2, 'a blocked quest leaves the lane');
assert.equal(lane(three, ['a']), 1, 'an unselected quest does not count');
assert.equal(lane([quest('a', { userStatus: { completedAt: 'now' } })], ['a']), 0,
  'a completed quest does not count');
assert.equal(lane([quest('a', { value: 100 })], ['a']), 0,
  'a finished quest does not count');
assert.equal(lane([quest('a', { task: { type: 'GAME', target: 100 } })], ['a']), 0,
  'a game quest is not on the video lane');
assert.equal(lane([quest('a', { task: { type: 'VIDEO', target: 100, supported: false } })], ['a']), 0,
  'an unsupported quest does not count');
assert.equal(lane([], []), 0, 'no quests, no lane');

assert.equal(eta(0, 60), '· ~1 min left', 'alone, a minute is a minute');
assert.equal(eta(0, 60, 2), '· ~2 min left', 'two quests share the lane');
assert.equal(eta(0, 60, 3), '· ~3 min left', 'three quests share the lane');
assert.equal(eta(50, 60, 3), '· ~30s left', 'the multiplier applies to the remainder');
assert.equal(eta(60, 60, 3), '', 'nothing left, no estimate');

console.log('eta-lane: 13/13 checks passed');
