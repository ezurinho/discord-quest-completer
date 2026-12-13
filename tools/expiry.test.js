'use strict';

/*
 * A quest card has to say when the quest ends, not only how far it is. Discord
 * drops an expired quest from the store, so the countdown is the only warning
 * a user gets. These checks pin the two helpers that read `expiresAt`.
 *
 *   node tools/expiry.test.js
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

const { expiresIn, endsIn } = vm.runInNewContext(
  grab('expiresIn') + '\n' + grab('endsIn') + '\n;({ expiresIn, endsIn });',
  { Date },
);

const soon = (ms) => new Date(Date.now() + ms).toISOString();
const HOUR = 36e5;

const two = expiresIn({ config: { expiresAt: soon(2 * HOUR) } });
assert.ok(two > 1.9 * HOUR && two <= 2 * HOUR, 'two hours away is two hours');
assert.equal(endsIn({ config: { expiresAt: soon(2 * HOUR) } }), ' · ends in 2h');

const half = expiresIn({ config: { expiresAt: soon(0.5 * HOUR) } });
assert.ok(half > 0.4 * HOUR && half <= 0.5 * HOUR, 'thirty minutes away is half an hour');
assert.equal(endsIn({ config: { expiresAt: soon(0.5 * HOUR) } }), ' · ends in 30m');

assert.equal(endsIn({ config: { expiresAt: soon(72 * HOUR) } }), ' · ends in 3d', 'a long quest counts days');
assert.equal(expiresIn({ config: { expiresAt: soon(-HOUR) } }), 0, 'an expired quest has no countdown');
assert.equal(endsIn({ config: { expiresAt: soon(-HOUR) } }), '', 'an expired quest adds no text');
assert.equal(expiresIn({ userStatus: {} }), 0, 'no expiry field, no countdown');
assert.equal(endsIn({}), '', 'no expiry field, no text');
assert.equal(expiresIn({ config: { expiresAt: 'not a date' } }), 0, 'a bad date is ignored');
assert.ok(expiresIn({ expiresAt: soon(3 * HOUR) }) > 2.9 * HOUR, 'the top-level field is read too');

console.log('expiry: 12/12 checks passed');
