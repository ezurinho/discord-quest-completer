'use strict';

// Seven local days, oldest first. A repeated quest counts once, a bad date is
// ignored, and a completion after tonight's midnight does not enter the window.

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
const at = (day, hour = 10) => new Date(2026, 11, day, hour, 0, 0).toISOString();
const quest = (id, completedAt) => ({ id, userStatus: { completedAt } });

function run(quests) {
  return vm.runInNewContext(
    grab('weeklyQuestCounts') + '\n' + grab('weeklyQuestText')
      + '\n;({ counts: weeklyQuestCounts(quests, now), text: weeklyQuestText(quests, now) });',
    { quests, now },
  );
}

const same = (actual, expected) => assert.equal(JSON.stringify(actual), JSON.stringify(expected));
const empty = run([]);
same(empty.counts, [0, 0, 0, 0, 0, 0, 0]);
assert.equal(empty.text, 'Last 7 days: 0 completed · best 0 in a day');

const week = run([
  quest('a', at(6)),
  quest('b', at(7)),
  quest('c', at(12)),
  quest('d', at(12, 9)),
  quest('e', at(13, 1)),
]);
same(week.counts, [1, 1, 0, 0, 0, 0, 2]);
assert.equal(week.text, 'Last 7 days: 4 completed · best 2 in a day');

const dup = run([quest('a', at(12)), quest('a', at(12))]);
same(dup.counts, [0, 0, 0, 0, 0, 0, 1]);

const bad = run([quest('a', 'not a date'), { id: 'b' }]);
assert.equal(bad.text, 'Last 7 days: 0 completed · best 0 in a day');

const old = run([quest('a', at(5))]);
same(old.counts, [0, 0, 0, 0, 0, 0, 0]);

console.log('weekly-summary: 5/5 checks passed');
