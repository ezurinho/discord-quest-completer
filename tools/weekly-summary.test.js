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
    grab('weeklyQuestCounts') + '\n' + grab('weeklyStreak') + '\n' + grab('weeklyQuestText')
      + '\n;({ counts: weeklyQuestCounts(quests, now), streak: weeklyStreak(weeklyQuestCounts(quests, now)), text: weeklyQuestText(quests, now) });',
    { quests, now },
  );
}

function runJournal(quests, journal) {
  return vm.runInNewContext(
    grab('weeklyQuestCounts') + '\n' + grab('weeklyStreak') + '\n' + grab('weeklyQuestText')
      + '\n;({ counts: weeklyQuestCounts(quests, now, journal), text: weeklyQuestText(quests, now, journal) });',
    { quests, now, journal },
  );
}

const same = (actual, expected) => assert.equal(JSON.stringify(actual), JSON.stringify(expected));
const empty = run([]);
same(empty.counts, [0, 0, 0, 0, 0, 0, 0]);
assert.equal(empty.text, 'Last 7 days: 0 completed · best 0 in a day · streak 0 days · avg 0/day');
assert.equal(empty.streak, 0);

const week = run([
  quest('a', at(6)),
  quest('b', at(7)),
  quest('c', at(12)),
  quest('d', at(12, 9)),
  quest('e', at(13, 1)),
]);
same(week.counts, [1, 1, 0, 0, 0, 0, 2]);
assert.equal(week.streak, 1, 'today breaks the run after a gap');
assert.equal(week.text, 'Last 7 days: 4 completed · best 2 in a day · streak 1 day · avg 1/day · top Sat');

const active = run([quest('a', at(6)), quest('b', at(6)), quest('c', at(12))]);
assert.equal(active.text, 'Last 7 days: 3 completed · best 2 in a day · streak 1 day · avg 2/day · top Sun');

const dup = run([quest('a', at(12)), quest('a', at(12))]);
same(dup.counts, [0, 0, 0, 0, 0, 0, 1]);

const bad = run([quest('a', 'not a date'), { id: 'b' }]);
assert.equal(bad.text, 'Last 7 days: 0 completed · best 0 in a day · streak 0 days · avg 0/day');

const old = run([quest('a', at(5))]);
same(old.counts, [0, 0, 0, 0, 0, 0, 0]);

const runOfDays = run([
  quest('a', at(9)),
  quest('b', at(10)),
  quest('c', at(11)),
  quest('d', at(12)),
]);
same(runOfDays.counts, [0, 0, 0, 1, 1, 1, 1]);
assert.equal(runOfDays.streak, 4);

const untilYesterday = run([quest('a', at(10)), quest('b', at(11))]);
assert.equal(untilYesterday.streak, 2, 'today may still be in progress');

const gapYesterday = run([quest('a', at(9)), quest('b', at(10)), quest('c', at(12))]);
assert.equal(gapYesterday.streak, 1);

const stale = run([quest('a', at(9)), quest('b', at(10))]);
assert.equal(stale.streak, 0, 'a run that ended two days ago is not current');

assert.equal(runOfDays.text.endsWith('· top Wed'), true, 'the first best day wins a tie');

// A claimed quest leaves the store; its saved completion still belongs to the week.
const saved = runJournal([], [{ id: 'gone', at: Date.parse(at(10)) }]);
same(saved.counts, [0, 0, 0, 0, 1, 0, 0]);
assert.match(saved.text, /^Last 7 days: 1 completed/);
const savedTwice = runJournal([quest('a', at(12))], [
  { id: 'a', at: Date.parse(at(12)) },
  { id: 'gone', at: Date.parse(at(12)) },
]);
same(savedTwice.counts, [0, 0, 0, 0, 0, 0, 2]);

console.log('weekly-summary: 12/12 checks passed');
