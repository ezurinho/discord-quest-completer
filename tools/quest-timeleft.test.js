'use strict';

/*
 * The total time left line adds the remaining time of every active quest:
 * `time left 1d 4h · 3 quests`. A completed or expired quest does not count,
 * and an empty list reads `time left —`.
 *
 *   node tools/quest-timeleft.test.js
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'discord-quest-completer.js'), 'utf8');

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

const { questTimeTotal } = vm.runInNewContext(
  grab('questTimeTotal') + '\n;({ questTimeTotal });',
  {},
);

const NOW = Date.parse('2026-12-18T12:00:00.000Z');
const HOUR = 36e5;
const at = (hours) => ({ config: { expiresAt: new Date(NOW + hours * HOUR).toISOString() } });
const done = (hours) => ({ config: { expiresAt: new Date(NOW + hours * HOUR).toISOString() }, userStatus: { completedAt: '2026-12-18T09:00:00.000Z' } });

const empty = questTimeTotal([], NOW);
assert.equal(empty.count, 0, 'no quests, no count');
assert.equal(empty.ms, 0, 'no quests, no time');
assert.equal(empty.text, 'time left —', 'no quests, empty line');
assert.equal(questTimeTotal(null, NOW).text, 'time left —', 'a null list reads empty');
assert.equal(questTimeTotal(undefined, NOW).text, 'time left —', 'an undefined list reads empty');
assert.equal(questTimeTotal('nope', NOW).text, 'time left —', 'a string list reads empty');

const one = questTimeTotal([at(5)], NOW);
assert.equal(one.count, 1, 'one active quest');
assert.equal(one.text, 'time left 5h 0m · 1 quest', 'one quest uses the singular');

const three = questTimeTotal([at(2), at(8), at(18)], NOW);
assert.equal(three.count, 3, 'three active quests');
assert.equal(three.ms, 28 * HOUR, 'the times add up');
assert.equal(three.text, 'time left 1d 4h · 3 quests', 'a day and hours format and plural');

const minutes = questTimeTotal([at(0.5)], NOW);
assert.equal(minutes.text, 'time left 30m · 1 quest', 'under an hour shows minutes');

const skipped = questTimeTotal([at(3), done(9), at(-2), { config: {} }], NOW);
assert.equal(skipped.count, 1, 'completed, expired and undated quests stay out');
assert.equal(skipped.text, 'time left 3h 0m · 1 quest', 'only the active quest counts');

const panel = fs.readFileSync(path.join(root, 'src', '30-panel.js'), 'utf8');
assert.match(panel, /data-timeleft role="status"/, 'the footer carries the time left span');
assert.match(panel, /:not\(\[data-split\]\):not\(\[data-timeleft\]\):not\(\[data-history\]\):not\(\[data-orbtoday\]\):not\(\[data-streak\]\):not\(\[data-orbsleft\]\):not\(\[data-helpline\]\):not\(\[data-ready\]\):not\(\[data-balance\]\)\{display:none\}/, 'Simple mode keeps the time left span');
const work = fs.readFileSync(path.join(root, 'src', '40-work.js'), 'utf8');
assert.match(work, /querySelector\('\[data-timeleft\]'\)/, 'the paint writes the time left span');
assert.match(work, /questTimeTotal\(state\.quests, Date\.now\(\)\)/, 'the paint calls the helper');

console.log('quest-timeleft ok');
