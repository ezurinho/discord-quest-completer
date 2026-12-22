'use strict';

/*
 * The pending vs claimed line counts the quests still to claim and the ones
 * already claimed: `3 pending · 2 claimed`. A quest with a claimedAt stamp
 * counts as claimed; a completed but unclaimed quest stays pending. An empty
 * list reads `0 pending · 0 claimed`.
 *
 *   node tools/quest-split.test.js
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

const { questSplit } = vm.runInNewContext(
  grab('questSplit') + '\n;({ questSplit });',
  {},
);

const claimedQuest = (id) => ({ id, userStatus: { claimedAt: '2026-12-18T08:00:00.000Z' } });
const doneQuest = (id) => ({ id, userStatus: { completedAt: '2026-12-18T09:00:00.000Z' } });
const openQuest = (id) => ({ id, userStatus: { claimedAt: null, completedAt: null } });

const empty = questSplit([]);
assert.equal(empty.pending, 0, 'no quests, no pending');
assert.equal(empty.claimed, 0, 'no quests, no claimed');
assert.equal(empty.text, '0 pending · 0 claimed', 'no quests, zero line');
assert.equal(questSplit(null).text, '0 pending · 0 claimed', 'a null list reads zero');
assert.equal(questSplit(undefined).text, '0 pending · 0 claimed', 'an undefined list reads zero');
assert.equal(questSplit('nope').text, '0 pending · 0 claimed', 'a string list reads zero');

const mixed = questSplit([claimedQuest('a'), openQuest('b'), doneQuest('c'), claimedQuest('d')]);
assert.equal(mixed.claimed, 2, 'only claimedAt counts as claimed');
assert.equal(mixed.pending, 2, 'open and completed-but-unclaimed stay pending');
assert.equal(mixed.text, '2 pending · 2 claimed', 'mixed list reads both counts');

const allClaimed = questSplit([claimedQuest('a'), claimedQuest('b')]);
assert.equal(allClaimed.text, '0 pending · 2 claimed', 'all claimed shows zero pending');

const noneClaimed = questSplit([openQuest('a'), openQuest('b'), openQuest('c')]);
assert.equal(noneClaimed.text, '3 pending · 0 claimed', 'none claimed shows zero claimed');

const holes = questSplit([openQuest('a'), null, undefined, { id: 'no-status' }]);
assert.equal(holes.pending, 2, 'missing entries and missing userStatus stay safe');
assert.equal(holes.text, '2 pending · 0 claimed', 'missing userStatus counts as pending');

assert.match(source, /<span class="dqc-next" data-split role="status" aria-live="polite" data-pending="0" data-claimed="0"/, 'the panel has the split line in the footer');
assert.match(source, /:not\(\[data-closing\]\):not\(\[data-split\]\):not\(\[data-timeleft\]\):not\(\[data-history\]\):not\(\[data-orbtoday\]\):not\(\[data-streak\]\):not\(\[data-orbsleft\]\):not\(\[data-helpline\]\):not\(\[data-ready\]\):not\(\[data-balance\]\)\{display:none\}/, 'Simple mode keeps the split and time left lines in the footer');
assert.match(source, /splitBox\.textContent = split\.text;/, 'the render writes the split text');
assert.match(source, /splitBox\.setAttribute\('data-pending', String\(split\.pending\)\);/, 'the render marks the pending count');
assert.match(source, /splitBox\.setAttribute\('data-claimed', String\(split\.claimed\)\);/, 'the render marks the claimed count');

console.log('quest-split: 21/21 checks passed');
