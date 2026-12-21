'use strict';

// 4.25.0: a session summary — what the run claimed, its Orbs, failed claims and
// how long it ran — is logged when the run stops and kept for copy summary.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'discord-quest-completer.js'), 'utf8');
const lanes = fs.readFileSync(path.join(root, 'src', '50-lanes.js'), 'utf8');
const setup = fs.readFileSync(path.join(root, 'src', '10-setup.js'), 'utf8');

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

const ctx = { Date, Math, Number, String, Array, Map, Object, Boolean, JSON };
vm.createContext(ctx);
vm.runInContext([grab('budgetDur'), grab('sessionSummary')].join('\n'), ctx);
const sum = ctx.sessionSummary;
const T = 1700000000000;

// Claims inside the window count; older, future, skipped entries do not.
const claims = [
  { id: 'a', orbs: 10, at: T + 1000 },
  { id: 'b', orbs: 5, at: T + 31000 },
  { id: 'old', orbs: 100, at: T - 5000 },
  { id: 'late', orbs: 50, at: T + 999000 },
];
const journal = new Map([
  ['f1', { state: 'failed', at: T + 20000 }],
  ['s1', { state: 'skipped', at: T + 30000 }],
  ['f2', { state: 'failed', at: T - 100 }],
  ['d1', { state: 'done', at: T + 40000 }],
]);
assert.equal(sum(T, T + 240000, claims, journal), 'session · 2 claimed · 15 Orbs · 1 failed · 4m');
assert.equal(sum(T, T + 45000, claims, new Map()), 'session · 2 claimed · 15 Orbs · 45s');
assert.equal(sum(T, T + 125000, [{ id: 'x', orbs: 0, at: T + 1 }], []), 'session · 1 claimed · 3m');
assert.equal(sum(T, T + 45000, [claims[0]], new Map()), 'session · 1 claimed · 10 Orbs · 45s', 'a claim after the stop is not counted');
assert.equal(sum(T, T + 30000, [], new Map([['f', { state: 'failed', at: T + 1000 }]])), 'session · nothing claimed · 1 failed · 30s');
assert.equal(sum(T, T + 5000, [{ id: 'big', orbs: 2400, at: T }], {}), 'session · 1 claimed · 2,400 Orbs · 5s');
assert.equal(sum(T, T + 5000, [], { x: { state: 'failed', at: T + 1 } }), 'session · nothing claimed · 1 failed · 5s', 'a saved plain-object journal counts too');
assert.equal(sum(T, T + 30000, [], new Map()), '', 'nothing claimed and nothing failed: no summary line');
assert.equal(sum(0, T, claims, journal), '', 'no start stamp: no summary');
assert.equal(sum(T + 10, T, claims, journal), '', 'a clock that went backwards gives no summary');
assert.equal(sum(undefined, T, claims, journal), '');
assert.equal(sum(T, T + 5000, null, null), '');

// Wiring: the run start stamps the clock and clears the last summary; stop logs it once.
const startAt = lanes.indexOf('async function runOnce()');
const startFn = lanes.slice(startAt, lanes.indexOf('const panel = mount();', startAt));
assert.ok(startFn.includes("if (state.running) return; state.runAt = Date.now(); state.lastSession = '';"), 'runOnce stamps runAt and clears lastSession');
const stopFn = lanes.slice(lanes.indexOf('function stop()'), lanes.indexOf("window.addEventListener('unhandledrejection'"));
assert.ok(stopFn.includes('const startedAt = state.runAt; state.runAt = 0;'), 'stop reads and clears runAt');
assert.ok(stopFn.includes('sessionSummary(startedAt, Date.now(), histLoad(), state.journal)'), 'stop reads live claims and journal');
assert.ok(stopFn.includes("state.lastSession = line; log(line, 'ok');"), 'stop keeps and logs the session line');
assert.ok(source.includes('function sessionSummary('), 'the artifact carries sessionSummary');
assert.ok(!/\n/.test(grab('sessionSummary')), 'single dense line keeps the paste budget');
assert.ok(/runAt: 0, lastSession: ''/.test(setup), 'state starts with no session');

// Harness: copy summary adds the last session line only when a run finished something.
const { loadPanel, QUESTS } = require('./panel-harness');
const panel = loadPanel(QUESTS);
assert.ok(!panel.api.summaryText().includes('last session'), 'no last session line before any run');
panel.api.state.lastSession = 'session · 2 claimed · 15 Orbs · 4m';
assert.match(panel.api.summaryText(), /^last session · 2 claimed · 15 Orbs · 4m$/m, 'copy summary shows the last session');
assert.match(panel.api.summaryText(), /^status: 1 claimed/m, 'the existing summary lines stay');

console.log('round425 ok');
