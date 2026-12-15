'use strict';

/*
 * The header names the next deadline. A quest that ends in forty minutes is
 * the one thing a user must see before pressing Start, so the countdown sits
 * next to the version and turns amber under one hour. These checks pin the
 * formatter and the markup that shows it.
 *
 *   node tools/deadline.test.js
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

const { deadlineText } = vm.runInNewContext(
  grab('deadlineText') + '\n;({ deadlineText });',
  { Date, Math },
);

const HOUR = 36e5;
const now = 1_800_000_000_000;

assert.equal(deadlineText([], now), null, 'no dated quest shows nothing');
assert.equal(deadlineText(null, now), null, 'a missing list shows nothing');

const long = deadlineText([{ at: now + 2 * HOUR + 14 * 60000 }], now);
assert.equal(long.text, '2h 14m', 'hours and minutes');
assert.equal(long.soon, false, 'two hours is calm');
assert.equal(long.due, 1, 'one quest due in the window');

const short = deadlineText([{ at: now + 40 * 60000 }], now);
assert.equal(short.text, '40m', 'minutes only under one hour');
assert.equal(short.soon, true, 'under one hour turns amber');

const edge = deadlineText([{ at: now + HOUR }], now);
assert.equal(edge.text, '1h 0m', 'one hour reads as an hour');
assert.equal(edge.soon, false, 'one hour is not yet soon');

const bunch = deadlineText([{ at: now + 20 * 60000 }, { at: now + 24 * 60000 }, { at: now + 50 * 60000 }], now);
assert.equal(bunch.text, '20m', 'the soonest deadline leads');
assert.equal(bunch.due, 2, 'two quests end inside the ten-minute window');

const past = deadlineText([{ at: now - 5 * 60000 }], now);
assert.equal(past.text, '0m', 'a passed deadline floors at zero');
assert.equal(past.soon, true, 'a passed deadline is still urgent');

assert.match(source, /id="dqc-deadline" data-deadline hidden/, 'the header carries the countdown');
assert.ok(source.includes('#dqc-deadline[data-soon=') && source.includes('{color:#e0a54a}'), 'the soon state is amber');
assert.match(source, /text-transform:lowercase/, 'the countdown label stays lowercase');
assert.ok(source.includes("'next deadline ' + next.text"), 'the render writes the countdown');
assert.ok(source.includes("' · ' + next.due + ' due'"), 'the render names the quests due together');
assert.ok(source.includes("' quests due'") && source.includes('aria-label'), 'the aria label names the count too');
assert.ok(source.includes('row.at - Date.now() < 36e5'), 'a deadline under an hour refreshes on its own');

console.log('deadline: 19/19 checks passed');
