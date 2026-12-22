'use strict';

// 4.30.3: orbs open — the footer names the orbs still on the board: the rewards
// of every quest that has not been claimed yet, from the quest list only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadPanel, QUESTS } = require('./panel-harness');
const { version } = require('../package.json');

const client = fs.readFileSync(path.join(__dirname, '..', 'src', '20-client.js'), 'utf8');
const orbsLine = client.split('\n').find((line) => line.startsWith('  function orbsOf('));
assert.ok(orbsLine && orbsLine.includes('function openOrbs('), 'orbsOf and openOrbs share one line (paste budget)');
const grab = (name) => client.slice(client.indexOf('function ' + name + '(')).split('\n')[0];
const { openOrbs, orbsOf } = vm.runInNewContext(orbsLine + '\n;({ openOrbs, orbsOf });', {});
const q = (id, status, orbs) => ({ id, userStatus: status, config: { rewards: orbs ? [{ orbQuantity: orbs }] : [] } });

assert.equal(openOrbs([], orbsOf), 0, 'empty list');
assert.equal(openOrbs(null, orbsOf), 0, 'null list');
assert.equal(openOrbs([q('a', {}, 100), q('b', { claimedAt: '2026-12-21T10:00:00Z' }, 250), q('c', { completedAt: '2026-12-21T09:00:00Z' }, 50)], orbsOf), 150, 'unclaimed and completed-unclaimed remain');
assert.equal(openOrbs([q('a', { claimedAt: 'x' }, 100)], orbsOf), 0, 'all claimed');
assert.equal(openOrbs([{ id: 'j' }, null, q('r', {}, 'bad')], orbsOf), 0, 'junk never invents orbs');
assert.equal(openOrbs([{ id: 'm', config: { rewards: [{ orbQuantity: 40 }, { orbQuantity: 60 }] } }], orbsOf), 100, 'every orb reward counts');

const panel = loadPanel(QUESTS);
const box = panel.document.querySelector('[data-orbsleft]');
assert.ok(box, 'the footer has the orbs open span');
assert.equal(box.getAttribute('role'), 'status');
assert.equal(box.getAttribute('aria-live'), 'polite');
assert.match(box.getAttribute('title'), /not claimed/i);
const cssText = panel.document.head.children.find((node) => node.tagName === 'STYLE').textContent;
assert.ok(cssText.includes(':not([data-orbtoday]):not([data-streak]):not([data-orbsleft])'), 'simple mode keeps the span visible');
const work = fs.readFileSync(path.join(__dirname, '..', 'src', '40-work.js'), 'utf8');
assert.ok(work.includes("state.ui.querySelector('[data-orbsleft]')"), 'the render paints the span');
assert.ok(work.includes('openOrbs(state.quests, orbsOf)'), 'the paint sums the open quests');

const source = fs.readFileSync(path.join(__dirname, '..', 'discord-quest-completer.js'), 'utf8');
assert.match(source, /data-orbsleft role="status"/);
assert.ok(source.includes('function openOrbs('));
assert.ok(source.includes("querySelector('[data-orbsleft]')"));
assert.ok(!/token|cookie|Authorization/i.test(grab('openOrbs')), 'the helper reads the quest list only');
assert.equal(version, '4.35.0');

console.log('round430 ok');
