'use strict';

// Four rolling seven-day buckets, oldest first. Current quest completions and
// saved journal claims both count, once per quest. A bad or future date is
// ignored.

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
const at = (day) => new Date(2026, 11, day, 10, 0, 0).toISOString();
const quest = (id, completedAt) => ({ id, userStatus: { completedAt } });

function run(quests, journal) {
  return vm.runInNewContext(
    grab('monthlyQuestCounts') + '\n;monthlyQuestCounts(quests, journal, now);',
    { quests, journal, now },
  );
}

const same = (actual, expected) => assert.equal(JSON.stringify(actual), JSON.stringify(expected));

same(run([], []), [0, 0, 0, 0]);

const mixed = run(
  [quest('today', at(12)), quest('one-week', at(5)), quest('oldest', new Date(2026, 10, 15, 12).toISOString())],
  [{ id: 'journal', at: Date.parse(at(11)) }],
);
same(mixed, [1, 0, 1, 2]);

const duplicate = run(
  [quest('same', at(12))],
  [{ id: 'same', at: Date.parse(at(12)) }, { id: 'same', at: Date.parse(at(12)) }],
);
same(duplicate, [0, 0, 0, 1]);

const bad = run([quest('bad', 'not a date'), { id: 'missing' }, quest('future', at(13))], []);
same(bad, [0, 0, 0, 0]);

const edge = run([quest('old', new Date(2026, 10, 15, 0).toISOString()), quest('too-old', new Date(2026, 10, 14, 23).toISOString())], []);
same(edge, [1, 0, 0, 0]);

const weeks = run([
  quest('a', at(12)),
  quest('b', at(8)),
  quest('c', at(1)),
  quest('d', new Date(2026, 10, 24, 12).toISOString()),
  quest('e', new Date(2026, 10, 17, 12).toISOString()),
], []);
same(weeks, [1, 1, 1, 2]);

console.log('monthly-summary: 6/6 checks passed');
