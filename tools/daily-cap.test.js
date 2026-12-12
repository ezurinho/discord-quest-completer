'use strict';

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

const now = new Date(2026, 11, 12, 12, 0, 0).getTime();
const today = new Date(2026, 11, 12, 9, 30, 0).toISOString();
const yesterday = new Date(2026, 11, 11, 23, 59, 0).toISOString();

function run(quests) {
  return vm.runInNewContext(
    grab('dailyQuestCount') + '\n' + grab('dailyCapText') + '\n;({ count: dailyQuestCount(quests, now), text: dailyCapText(quests, now) });',
    { quests, now },
  );
}

const quest = (id, completedAt) => ({ id, userStatus: { completedAt } });
const empty = run([]);
assert.equal(empty.count, 0);
assert.equal(empty.text, 'Daily 0 completed · teen cap 3');

const one = run([quest('a', today)]);
assert.equal(one.count, 1);
assert.equal(one.text, 'Daily 1 completed · teen cap 3');

const old = run([quest('a', yesterday), quest('b', today)]);
assert.equal(old.count, 1, 'yesterday does not count');

const dup = run([quest('a', today), quest('a', today)]);
assert.equal(dup.count, 1, 'one quest counts once');

const three = run([quest('a', today), quest('b', today), quest('c', today)]);
assert.equal(three.count, 3);
assert.match(three.text, /cap reached/);

const bad = run([quest('a', 'not a date'), { id: 'b' }]);
assert.equal(bad.count, 0, 'missing or bad dates are ignored');

console.log('daily-cap: 7/7 checks passed');
