'use strict';

// 4.27.0: orbs today — the footer names the quests claimed today (local day)
// and the orbs they paid, from the local claim history only.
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
const { todayOrbs } = vm.runInNewContext(grab('todayOrbs') + '\n;({ todayOrbs });', {});

const now = new Date(2026, 11, 21, 15, 0, 0).getTime();
const early = new Date(2026, 11, 21, 0, 5, 0).getTime();
const yesterday = new Date(2026, 11, 20, 23, 55, 0).getTime();
assert.equal(todayOrbs([]).text, 'today: 0 orbs');
assert.equal(todayOrbs(null, now).text, 'today: 0 orbs');
assert.equal(todayOrbs([{ id: 'a', name: 'One', orbs: 10, at: yesterday }], now).text, 'today: 0 orbs', 'yesterday does not count');
assert.deepEqual(
  (({ count, orbs, text }) => ({ count, orbs, text }))(todayOrbs([{ id: 'a', name: 'One', orbs: 1500, at: early }, { id: 'b', name: 'Two', orbs: 0, at: now }], now)),
  { count: 2, orbs: 1500, text: 'today 2 quests · 1,500 orbs' }
);
assert.equal(todayOrbs([{ id: 'c', name: 'Three', orbs: 25, at: now }], now).text, 'today 1 quest · 25 orbs', 'one quest is singular');
assert.equal(todayOrbs([{ id: 'd', orbs: 99, at: now }, { id: 'e', name: 'Bad', orbs: 'x', at: 'nope' }], now).text, 'today: 0 orbs', 'junk entries are ignored');

const panel = loadPanel(QUESTS);
const box = panel.document.querySelector('[data-orbtoday]');
assert.ok(box, 'the footer has the orbs today span');
assert.equal(box.getAttribute('role'), 'status');
assert.equal(box.getAttribute('aria-live'), 'polite');
assert.match(box.getAttribute('title'), /today/i);
const cssText = panel.document.head.children.find((node) => node.tagName === 'STYLE').textContent;
assert.ok(cssText.includes('#dqc-panel[data-mode=simple] #dqc-foot [data-orbtoday]'), 'simple mode hides the orbs today span');
const work = fs.readFileSync(path.join(__dirname, '..', 'src', '40-work.js'), 'utf8');
assert.ok(work.includes("state.ui.querySelector('[data-orbtoday]')"), 'the render paints the span');
assert.ok(work.includes('todayOrbs(histLoad(), Date.now())'), 'the paint reads the local history');

const source = fs.readFileSync(path.join(__dirname, '..', 'discord-quest-completer.js'), 'utf8');
assert.match(source, /data-orbtoday role="status"/);
assert.ok(source.includes('function todayOrbs('));
assert.ok(source.includes("querySelector('[data-orbtoday]')"));
assert.ok(source.includes("'today ' + items.length + (items.length === 1 ? ' quest' : ' quests')"));
assert.ok(!/token|cookie|Authorization/i.test(grab('todayOrbs')), 'the helper reads history only');
assert.equal(version, '4.52.0');

console.log('round427 ok');
