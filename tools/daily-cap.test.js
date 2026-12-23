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
    grab('dailyDoneTimes') + '\n' + grab('dailyQuestCount') + '\n' + grab('dailyCapWindow') + '\n' + grab('dailyCapResetAt') + '\n' + grab('dailyCapText') + '\n;({ count: dailyQuestCount(quests, now), text: dailyCapText(quests, now), reset: dailyCapResetAt(quests, now) });',
    { quests, now },
  );
}

const quest = (id, completedAt) => ({ id, userStatus: { completedAt } });
const empty = run([]);
assert.equal(empty.count, 0);
assert.equal(empty.text, 'Daily 0 completed · cap 3 (13-17) · 3 left');

const one = run([quest('a', today)]);
assert.equal(one.count, 1);
assert.equal(one.text, 'Daily 1 completed · cap 3 (13-17) · 2 left');

const old = run([quest('a', yesterday), quest('b', today)]);
assert.equal(old.count, 1, 'yesterday does not count');

const dup = run([quest('a', today), quest('a', today)]);
assert.equal(dup.count, 1, 'one quest counts once');

const three = run([quest('a', today), quest('b', today), quest('c', today)]);
assert.equal(three.count, 3);
assert.match(three.text, /cap reached/);
assert.match(three.text, /resets in 21h 30m/);
assert.match(three.text, /· at 09:30 tomorrow/, 'the reset names its clock time');
assert.equal(three.reset, new Date(2026, 11, 13, 9, 30, 0).getTime());

const staggered = [
  quest('a', new Date(2026, 11, 12, 10, 0, 0).toISOString()),
  quest('b', new Date(2026, 11, 12, 11, 0, 0).toISOString()),
  quest('c', new Date(2026, 11, 12, 12, 0, 0).toISOString()),
];
const later = vm.runInNewContext(
  grab('dailyDoneTimes') + '\n' + grab('dailyQuestCount') + '\n' + grab('dailyCapWindow') + '\n' + grab('dailyCapResetAt') + '\n' + grab('dailyCapText')
    + '\n;({ text: dailyCapText(quests, laterNow), reset: dailyCapResetAt(quests, laterNow) });',
  { quests: staggered, laterNow: new Date(2026, 11, 12, 13, 0, 0).getTime() },
);
assert.equal(later.reset, new Date(2026, 11, 13, 12, 0, 0).getTime());
assert.match(later.text, /resets in 23h 0m/);

const bad = run([quest('a', 'not a date'), { id: 'b' }]);
assert.equal(bad.count, 0, 'missing or bad dates are ignored');

// Discord starts the 24 h timer when the third quest closes, not at midnight:
// at 00:30 the calendar count is zero but the account is still capped.
const night = [
  quest('a', new Date(2026, 11, 12, 22, 20, 0).toISOString()),
  quest('b', new Date(2026, 11, 12, 22, 40, 0).toISOString()),
  quest('c', new Date(2026, 11, 12, 23, 0, 0).toISOString()),
];
const afterMidnight = vm.runInNewContext(
  grab('dailyDoneTimes') + '\n' + grab('dailyQuestCount') + '\n' + grab('dailyCapWindow') + '\n' + grab('dailyCapResetAt') + '\n' + grab('dailyCapText')
    + '\n;({ count: dailyQuestCount(night, nextDay), text: dailyCapText(night, nextDay), reset: dailyCapResetAt(night, nextDay) });',
  { night, nextDay: new Date(2026, 11, 13, 0, 30, 0).getTime() },
);
assert.equal(afterMidnight.count, 0, 'the daily count is a calendar day');
assert.equal(afterMidnight.reset, new Date(2026, 11, 13, 23, 0, 0).getTime());
assert.match(afterMidnight.text, /^Daily 3 completed/, 'the text counts the active 24 h window, not the calendar day');
assert.match(afterMidnight.text, /cap reached/);
assert.match(afterMidnight.text, /resets in 22h 30m/);
assert.match(afterMidnight.text, /· at 23:00$/, 'same-day reset needs no tomorrow');

// The next three completions after the first window lifts open a new one.
const cycles = night.concat([
  quest('d', new Date(2026, 11, 13, 23, 30, 0).toISOString()),
  quest('e', new Date(2026, 11, 14, 0, 10, 0).toISOString()),
  quest('f', new Date(2026, 11, 14, 0, 40, 0).toISOString()),
]);
const secondCycle = vm.runInNewContext(
  grab('dailyDoneTimes') + '\n' + grab('dailyCapWindow') + '\n' + grab('dailyCapResetAt') + '\n;dailyCapResetAt(cycles, later2);',
  { cycles, later2: new Date(2026, 11, 14, 1, 0, 0).getTime() },
);
assert.equal(secondCycle, new Date(2026, 11, 15, 0, 40, 0).getTime());

// 5 h 59 min 30 s left rounds up to 6 h 0 min, never "5 h 60 min".
const windowAtNoon = [
  quest('a', new Date(2026, 11, 12, 12, 0, 0).toISOString()),
  quest('b', new Date(2026, 11, 12, 12, 0, 0).toISOString()),
  quest('c', new Date(2026, 11, 12, 12, 0, 0).toISOString()),
];
const nearReset = vm.runInNewContext(
  grab('dailyDoneTimes') + '\n' + grab('dailyQuestCount') + '\n' + grab('dailyCapWindow') + '\n' + grab('dailyCapResetAt') + '\n' + grab('dailyCapText')
    + '\n;dailyCapText(quests, laterNow);',
  { quests: windowAtNoon, laterNow: new Date(2026, 11, 13, 6, 0, 30).getTime() },
);
assert.match(nearReset, /resets in 6h 0m/);
assert.match(nearReset, /· at 12:00$/, 'the last minute does not push the clock label');

// A claimed quest leaves Discord's store. The saved journal keeps the cap
// visible after a reload, and a quest present in both places counts once.
const journalRows = [
  { id: 'a', at: new Date(2026, 11, 12, 9, 0, 0).getTime() },
  { id: 'b', at: new Date(2026, 11, 12, 10, 0, 0).getTime() },
  { id: 'c', at: new Date(2026, 11, 12, 11, 0, 0).getTime() },
];
const fromJournal = vm.runInNewContext(
  grab('dailyDoneTimes') + '\n' + grab('dailyQuestCount') + '\n' + grab('dailyCapWindow') + '\n' + grab('dailyCapResetAt') + '\n' + grab('dailyCapText')
    + '\n;({ count: dailyQuestCount([], now, rows), text: dailyCapText([], now, rows), reset: dailyCapResetAt([], now, rows) });',
  { rows: journalRows, now },
);
assert.equal(fromJournal.count, 3);
assert.equal(fromJournal.reset, new Date(2026, 11, 13, 11, 0, 0).getTime());
assert.match(fromJournal.text, /^Daily 3 completed/);
assert.match(fromJournal.text, /cap reached/);
const both = vm.runInNewContext(
  grab('dailyDoneTimes') + '\n' + grab('dailyQuestCount') + '\n;dailyQuestCount([quests[0]], now, rows);',
  { quests: [quest('a', today)], rows: journalRows, now },
);
assert.equal(both, 3, 'the same quest in the store and the journal counts once');

console.log('daily-cap: 27/27 checks passed');
