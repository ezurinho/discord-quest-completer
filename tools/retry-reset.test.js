'use strict';

/*
 * Stop and Start is a new run: the retry counters, the countdown and the
 * history belong to the run that ended. Keeping them made the next join failure
 * give up at once ("join gave up after 2 retries") and showed a retry that no
 * timer would ever fire.
 *
 *   node tools/retry-reset.test.js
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

const state = {
  retries: new Map([['q-1', 2]]),
  retryUntil: new Map([['q-1', Date.now() + 15000]]),
  retryLog: [{ name: 'video', tries: 2, at: Date.now() }],
};
vm.runInNewContext(grab('resetRetryState') + '\n;resetRetryState();', { state });
assert.equal(state.retries.size, 0, 'the old retry counters are gone');
assert.equal(state.retryUntil.size, 0, 'the old countdown is gone');
assert.equal(state.retryLog.length, 0, 'the old retry history is gone');

assert.ok(grab('runOnce').indexOf('resetRetryState()') >= 0,
  'the start of a run clears the state, not a user gesture');

console.log('retry reset  ok    3/3 checks passed');
