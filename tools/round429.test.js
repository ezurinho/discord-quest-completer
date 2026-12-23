'use strict';

// 4.30.3: claim streak — the footer names the local days in a row with at
// least one claimed quest, from the local claim history only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPanel, QUESTS } = require('./panel-harness');
const { version } = require('../package.json');

const client = fs.readFileSync(path.join(__dirname, '..', 'src', '20-client.js'), 'utf8');
const grab = (name) => {
  const at = client.indexOf('function ' + name + '(');
  assert.ok(at >= 0, name + ' exists');
  let depth = 0, i = client.indexOf('{', at);
  for (; i < client.length; i += 1) {
    if (client[i] === '{') depth += 1;
    else if (client[i] === '}') { depth -= 1; if (depth === 0) break; }
  }
  return client.slice(at, i + 1);
};
const { claimStreak } = vm.runInNewContext(grab('claimStreak') + '\n;({ claimStreak });', {});

const day = (d, h = 12) => new Date(2026, 11, d, h, 0, 0).getTime();
const now = day(21, 15);
const entry = (d, id, h = 12) => ({ id, name: 'Quest ' + id, orbs: 10, at: day(d, h) });

assert.equal(claimStreak([]).text, 'no claim streak', 'empty history');
assert.equal(claimStreak([]).days, 0, 'empty history has no days');
assert.equal(claimStreak(null, now).text, 'no claim streak', 'null history');
assert.equal(claimStreak([entry(21, 'a'), entry(20, 'a2'), entry(19, 'a3')], now).text, 'streak 3 days', 'three days in a row');
assert.equal(claimStreak([entry(21, 'a')], now).text, 'streak 1 day', 'a single day is singular');
assert.equal(claimStreak([entry(20, 'a'), entry(19, 'b')], now).text, 'streak 2 days', 'yesterday starts the count');
assert.equal(claimStreak([entry(21, 'a'), entry(19, 'b')], now).text, 'streak 1 day', 'a gap breaks the streak');
assert.equal(claimStreak([entry(18, 'a')], now).text, 'no claim streak', 'older than yesterday is not a streak');
assert.equal(claimStreak([entry(21, 'a'), entry(21, 'b'), entry(20, 'c')], now).days, 2, 'two quests on one day count once');
assert.equal(claimStreak([{ id: 'x', name: 'Bad', at: 'nope' }, { id: 'y', orbs: 5, at: now }], now).text, 'no claim streak', 'junk entries are ignored');
assert.equal(claimStreak([entry(31, 'a'), { id: 'f', name: 'Future', at: new Date(2027, 0, 1, 18).getTime() }], new Date(2027, 0, 1, 9, 0, 0).getTime()).text, 'streak 1 day', 'the future is not counted');
assert.equal(
  claimStreak(
    [{ id: 'm', name: 'Month edge', orbs: 5, at: new Date(2026, 11, 1, 9).getTime() }, { id: 'n', name: 'Last of Nov', orbs: 5, at: new Date(2026, 10, 30, 9).getTime() }],
    new Date(2026, 11, 1, 12).getTime()
  ).text,
  'streak 2 days',
  'a month edge keeps the streak'
);

const panel = loadPanel(QUESTS);
const box = panel.document.querySelector('[data-streak]');
assert.ok(box, 'the footer has the streak span');
assert.equal(box.getAttribute('role'), 'status');
assert.equal(box.getAttribute('aria-live'), 'polite');
assert.match(box.getAttribute('title'), /streak|days in a row/i);
assert.equal(box.textContent, 'no claim streak');
const cssText = panel.document.head.children.find((node) => node.tagName === 'STYLE').textContent;
assert.ok(cssText.includes('#dqc-panel[data-mode=simple] #dqc-foot [data-streak]'), 'simple mode hides the streak span');
const work = fs.readFileSync(path.join(__dirname, '..', 'src', '40-work.js'), 'utf8');
assert.ok(work.includes("state.ui.querySelector('[data-streak]')"), 'the render paints the span');
assert.ok(work.includes('claimStreak(histLoad(), Date.now())'), 'the paint reads the local history');

const source = fs.readFileSync(path.join(__dirname, '..', 'discord-quest-completer.js'), 'utf8');
assert.match(source, /data-streak role="status"/);
assert.ok(source.includes('function claimStreak('));
assert.ok(source.includes("querySelector('[data-streak]')"));
assert.ok(!/token|cookie|Authorization/i.test(grab('claimStreak')), 'the helper reads history only');
assert.equal(version, '4.39.0');

console.log('round429 ok');
