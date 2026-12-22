'use strict';

/*
 * The closing-soon line counts the active quests that end inside the next
 * 24 hours and names when the first one goes. A quest that ends in forty
 * minutes marks the line as soon; a quest days away does not count.
 *
 *   node tools/closing-soon.test.js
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

const { closingSoon } = vm.runInNewContext(
  grab('expiryRows') + '\n' + grab('closingSoon') + '\n;({ closingSoon });',
  { Date, Math },
);

const HOUR = 36e5;
const now = 1_800_000_000_000;
const quest = (ms, extra) => Object.assign({ id: 'q' + ms, config: { expiresAt: new Date(now + ms).toISOString() } }, extra || {});

const none = closingSoon([], now);
assert.equal(none.count, 0, 'no quests, no count');
assert.equal(none.text, 'closing soon: none', 'no quests, no closing line');
assert.equal(none.soon, false, 'no quests, not soon');
assert.equal(closingSoon([quest(48 * HOUR)], now).text, 'closing soon: none', 'a quest two days away does not close soon');

const one = closingSoon([quest(6 * HOUR + 10 * 60000)], now);
assert.equal(one.count, 1);
assert.equal(one.text, 'closing soon: 1 ends in 6h 10m', 'one quest counts hours and minutes');
assert.equal(one.soon, false, 'six hours is not urgent');

const two = closingSoon([quest(48 * HOUR), quest(6 * HOUR), quest(12 * HOUR)], now);
assert.equal(two.count, 2, 'only quests inside 24 hours count');
assert.equal(two.text, 'closing soon: 2 end in 6h 0m', 'two quests read end, first one named');

const short = closingSoon([quest(40 * 60000)], now);
assert.equal(short.text, 'closing soon: 1 ends in 40m', 'minutes only under one hour');
assert.equal(short.soon, true, 'under one hour marks the line as soon');

const done = closingSoon([quest(2 * HOUR, { userStatus: { completedAt: new Date(now - 60000).toISOString() } })], now);
assert.equal(done.count, 0, 'a completed quest is not closing soon');

const past = closingSoon([quest(-2 * HOUR)], now);
assert.equal(past.count, 0, 'an expired quest is ignored');

const many = closingSoon([1, 2, 3, 4, 5, 6].map((n) => quest(n * HOUR)), now);
assert.equal(many.count, 6, 'every quest inside 24 hours counts, not only the first four');
assert.equal(many.text, 'closing soon: 6 end in 1h 0m', 'the count and the first deadline agree');

assert.match(source, /data-closing role="status"/, 'the panel has the closing line in the footer');
assert.match(source, /\.dqc-next\[data-soon=\\"1\\"\]\{color:#e0a54a\}/, 'the closing line turns amber under one hour');
assert.match(source, /closingBox\.textContent = closing\.text;/, 'the render writes the closing text');
assert.match(source, /closingBox\.setAttribute\('data-soon', closing\.soon \? '1' : '0'\);/, 'the render marks the soon state');

console.log('closing-soon: 17/17 checks passed');
