'use strict';

// The state counts are controls. These checks use the real mount(), render()
// and tally() against the stub DOM, not a copy of the panel.
const assert = require('node:assert/strict');
const { loadPanel, QUESTS } = require('./panel-harness');

const { document, context } = loadPanel();
assert.equal(document.querySelectorAll('[data-filter]').length, 5);
assert.equal(document.querySelectorAll('.dqc-filter').length, 4);
assert.equal(document.querySelector('[data-filter="all"]').getAttribute('aria-pressed'), 'true');
assert.equal(document.querySelector('[data-filter-state]').textContent, 'Showing all · 5');
assert.equal(document.querySelectorAll('.dqc-card').length, 5);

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

const reset = loadPanel();
reset.document.querySelector('[data-filter="ready"]').click();
const go = reset.document.querySelector('[data-focus-go]');
assert.equal(go.hidden, false);
go.click();
assert.equal(reset.context.localStorage.getItem('dqc-filter'), 'all');
assert.ok(reset.document.querySelector('.dqc-card[data-quest="watch"]'));

console.log('panel filter: counts, saved state, empty view and Focus reset pass');
