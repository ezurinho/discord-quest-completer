'use strict';

/*
 * The queue header adds one number: the time left for every selected quest
 * that can still move. A paused, finished, unselected or unsupported quest
 * must not inflate it.
 *
 *   node tools/total-eta.test.js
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

function run(quests, selected, pausedIds = []) {
  const context = {
    SPEED: 1,
    state: { quests, selected: new Set(selected) },
    paused: new Set(pausedIds),
    taskOf: (quest) => quest.task || null,
    questValue: (quest) => Number(quest.value) || 0,
    isSupported: (task) => task.supported !== false,
  };
  return vm.runInNewContext(
    grab('etaText') + '\n' + grab('totalEtaText') + '\n;totalEtaText();',
    context,
  );
}

const quest = (id, value, target, extra = {}) => ({
  id,
  value,
  task: { target, ...extra },
});

assert.equal(
  run([quest('a', 100, 300), quest('b', 50, 170)], ['a', 'b']),
  '· ~6 min total',
  'two selected quests add their time left',
);

assert.equal(
  run([quest('a', 100, 300), quest('b', 50, 170)], ['a']),
  '· ~4 min total',
  'an unselected quest does not add time',
);

assert.equal(
  run([quest('a', 100, 300, { supported: false })], ['a']),
  '',
  'a quest the script cannot drive adds nothing',
);

assert.equal(
  run([quest('a', 10, 500), quest('b', 20, 500)], ['a', 'b'], ['b']),
  '· ~9 min total',
  'a paused quest is not counted',
);

assert.equal(
  run([{ id: 'a', value: 5, task: { target: 10 }, userStatus: { completedAt: 'now' } }], ['a']),
  '',
  'a completed quest is not counted',
);

assert.equal(
  run([quest('a', 25, 67)], ['a']),
  '· ~42s total',
  'under a minute stays in seconds',
);

assert.equal(
  run([quest('a', 300, 300)], ['a']),
  '',
  'a finished quest has no time left',
);

assert.equal(
  run([quest('bad', 1, 'NaN'), quest('a', 10, 70)], ['bad', 'a']),
  '· ~1 min total',
  'a bad target does not hide the other quests',
);

console.log('total-eta: 8/8 checks passed');
