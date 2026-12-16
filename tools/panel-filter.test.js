'use strict';

// The state counts are controls. These checks use the real mount(), render()
// and tally() against the stub DOM, not a copy of the panel.
const assert = require('node:assert/strict');
const { loadPanel, QUESTS } = require('./panel-harness');

const { document, context } = loadPanel();
assert.equal(document.querySelectorAll('[data-filter]').length, 7, 'four states, All, the hidden chip and the pinned chip');
assert.equal(document.querySelectorAll('.dqc-filter').length, 4);
assert.equal(document.querySelector('[data-filter="hidden"]').hidden, true, 'the hidden chip waits until a quest is hidden');
assert.equal(document.querySelector('[data-filter="pinned"]').hidden, true, 'the pinned chip waits until a quest is pinned');
assert.equal(document.querySelector('[data-filter="all"]').getAttribute('aria-pressed'), 'true');
assert.equal(document.querySelector('[data-filter-state]').textContent, 'Showing all · 5');
assert.equal(document.querySelectorAll('.dqc-card').length, 5);
const readyOrbs = document.querySelector('[data-ready-orbs]');
assert.match(readyOrbs.textContent, /^\d+ Orbs ready$/);
assert.equal(readyOrbs.getAttribute('data-state'), 'ready');
assert.match(readyOrbs.getAttribute('aria-label'), /ready to claim/);

document.querySelector('[data-filter="done"]').click();
assert.equal(context.localStorage.getItem('dqc-filter'), 'done');
assert.equal(document.querySelector('[data-filter="done"]').getAttribute('aria-pressed'), 'true');
assert.equal(document.querySelector('[data-filter-state]').textContent, 'Showing claimed · 1');
assert.deepEqual([...document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest), ['done']);

document.querySelector('[data-filter="ready"]').click();
assert.equal(document.querySelector('[data-filter="ready"]').getAttribute('aria-pressed'), 'true');
assert.equal(document.querySelector('[data-filter-state]').textContent, 'Showing ready · 1');
assert.deepEqual([...document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest), ['claim']);

document.querySelector('[data-filter="waiting"]').click();
const waiting = [...document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest);
assert.ok(waiting.includes('play'));
assert.ok(!waiting.includes('done'));

document.querySelector('[data-filter="all"]').click();
assert.equal(context.localStorage.getItem('dqc-filter'), 'all');
assert.equal(document.querySelectorAll('.dqc-card').length, 5);

const noQuests = loadPanel([]);
assert.match(noQuests.document.querySelector('#dqc-body').textContent, /No quests yet/);
const empty = loadPanel([QUESTS[3]]);
empty.document.querySelector('[data-filter="ready"]').click();
assert.equal(empty.document.querySelector('[data-filter-state]').textContent, 'Showing ready · 0');
assert.match(empty.document.querySelector('#dqc-body').textContent, /No ready quests/);
assert.match(empty.document.querySelector('#dqc-body').textContent, /Choose All to see every quest/);
empty.document.querySelector('[data-empty-all]').click();
assert.equal(empty.context.localStorage.getItem('dqc-filter'), 'all');
assert.equal(empty.document.querySelectorAll('.dqc-card').length, 1);

const reset = loadPanel();
reset.document.querySelector('[data-filter="ready"]').click();
const go = reset.document.querySelector('[data-focus-go]');
assert.equal(go.hidden, false);
go.click();
assert.equal(reset.context.localStorage.getItem('dqc-filter'), 'all');
assert.ok(reset.document.querySelector('.dqc-card[data-quest="watch"]'));

const strip = loadPanel();
strip.document.querySelector('[data-ready-orbs]').click();
assert.equal(strip.context.localStorage.getItem('dqc-filter'), 'ready');
assert.equal(strip.document.querySelector('[data-filter-state]').textContent, 'Showing ready · 1');
assert.deepEqual([...strip.document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest), ['claim']);

console.log('panel filter: counts, ready Orbs, empty reset and Focus pass');
