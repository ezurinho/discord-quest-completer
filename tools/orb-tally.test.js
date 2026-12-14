'use strict';

// The Orbs bar adds rewards by state. The math is a pure function, and the
// markup under test comes from the real mount() and render().
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'discord-quest-completer.js'), 'utf8');
const start = source.indexOf('function orbBuckets(');
assert.ok(start >= 0, 'orbBuckets exists');
let depth = 0;
let end = source.indexOf('{', start);
for (; end < source.length; end += 1) {
  if (source[end] === '{') depth += 1;
  if (source[end] === '}') {
    depth -= 1;
    if (depth === 0) break;
  }
}
const sandbox = {};
vm.runInNewContext(source.slice(start, end + 1) + '\nthis.tally = orbBuckets;', sandbox);

const empty = sandbox.tally([]);
assert.equal(JSON.stringify(empty), JSON.stringify({ claimed: 0, ready: 0, running: 0, waiting: 0 }), 'empty input is all zero');
const full = sandbox.tally([
  { orbs: 25, state: 'claimed' },
  { orbs: 10, state: 'ready' },
  { orbs: 15, state: 'running' },
  { orbs: 50, state: 'waiting' },
]);
assert.equal(full.claimed + full.ready + full.running + full.waiting, 100, 'the states add up');
assert.equal(JSON.stringify(full), JSON.stringify({ claimed: 25, ready: 10, running: 15, waiting: 50 }), 'each state keeps its Orbs');
const odd = sandbox.tally([
  { orbs: -5, state: 'claimed' },
  { orbs: 'nope', state: 'ready' },
  { orbs: 7, state: 'unknown' },
  { orbs: 3.6, state: 'waiting' },
]);
assert.equal(JSON.stringify(odd), JSON.stringify({ claimed: 0, ready: 0, running: 0, waiting: 4 }), 'bad orbs and unknown states are ignored');

const { loadPanel } = require('./panel-harness');
const panel = loadPanel();
const doc = panel.document;
assert.equal(doc.querySelector('[data-orb-keyline]').textContent,
  'Orbs 100 · 25 claimed · 10 ready · 15 running · 50 waiting · top 30 Orbs', 'the key sums the reward states and names the top reward');
assert.match(doc.querySelector('[data-orb-keyline]').getAttribute('title'), /^Top reward: .+ · 30 Orbs$/, 'the title names the top quest');
assert.equal(doc.querySelectorAll('[data-orb-bar] [data-orbseg]').length, 4, 'four reward states');
const style = (key) => doc.querySelector('[data-orbseg="' + key + '"]').getAttribute('style');
assert.match(style('claimed'), /width:25%/, 'claimed share');
assert.match(style('ready'), /width:10%/, 'ready share');
assert.match(style('running'), /width:15%/, 'running share');
assert.match(style('waiting'), /width:50%/, 'waiting share');
assert.equal(doc.querySelector('[data-orb-bar]').getAttribute('aria-label'),
  'Orbs 100: 25 claimed · 10 ready · 15 running · 50 waiting · top 30 Orbs');
console.log('orb tally: 14/14 checks passed');
