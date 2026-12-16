'use strict';

// Pin keeps a quest at the top of every sort order, shows a pinned chip that
// filters the list, and saves the ids per account without hiding the quest.
const assert = require('node:assert/strict');
const { loadPanel, QUESTS } = require('./panel-harness');

const panel = loadPanel();
const { document, api, context } = panel;
const listNode = document.querySelector('[data-list]');
const clickInList = (node) => { for (const handler of listNode.listeners.get('click') || []) handler({ target: node, preventDefault() {} }); };
const order = () => [...document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest);

const account = (id) => { api.state.mods = { userStore: { getCurrentUser: () => ({ id }) } }; };
account('u1');
api.render();
const chip = document.querySelector('[data-filter="pinned"]');
assert.equal(chip.hidden, true, 'the pinned chip hides while no quest is pinned');
const pin = document.querySelector('.dqc-card[data-quest="voice"] .dqc-card-pin');
assert.equal(pin.textContent, 'pin');
assert.equal(pin.getAttribute('aria-label'), 'Pin Complete a quest in a voice channel');
clickInList(pin);
assert.equal(order()[0], 'voice', 'a pinned quest sorts to the top');
assert.equal(api.state.pinned.size, 1);
assert.equal(chip.hidden, false);
assert.equal(chip.textContent, 'pinned (1)');
assert.equal(JSON.parse(context.localStorage.getItem('dqc-pinned:u1')).join(','), 'voice');
const pinnedCard = document.querySelector('.dqc-card[data-quest="voice"]');
assert.match(pinnedCard.className, /pinned/);
assert.equal(pinnedCard.querySelector('.dqc-card-pin').textContent, 'unpin');
assert.equal(order().length, QUESTS.length, 'pinning keeps the quest in the list');

chip.click();
assert.equal(order().length, 1);
assert.equal(order()[0], 'voice');
assert.equal(document.querySelector('[data-filter-state]').textContent, 'Showing pinned · 1');
document.querySelector('[data-filter="all"]').click();
clickInList(document.querySelector('.dqc-card[data-quest="voice"] .dqc-card-pin'));
assert.equal(api.state.pinned.size, 0);
assert.equal(chip.hidden, true, 'unpinning the last quest hides the chip');
assert.equal(JSON.parse(context.localStorage.getItem('dqc-pinned:u1')).length, 0);

// A pinned quest stays first through every sort mode.
clickInList(document.querySelector('.dqc-card[data-quest="claim"] .dqc-card-pin'));
for (let i = 0; i < 6; i += 1) {
  document.querySelector('[data-sort]').click();
  assert.equal(order()[0], 'claim', 'pinned stays first in sort mode ' + document.querySelector('[data-sort]').textContent);
}

// Pinning a hidden quest does not bring it back, and the saved ids load per account.
const persisted = loadPanel(QUESTS, { store: { 'dqc-pinned:u7': '["play"]' } });
persisted.api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u7' }) } };
persisted.api.togglePinned('voice');
assert.deepEqual([...persisted.api.state.pinned].sort(), ['play', 'voice'], 'saved pinned ids load for that account');
const persistedOrder = [...persisted.document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest);
assert.ok(['play', 'voice'].includes(persistedOrder[0]), 'a saved pinned quest sorts to the top');
assert.equal(persisted.document.querySelector('[data-filter="pinned"]').textContent, 'pinned (2)');
assert.deepEqual(JSON.parse(persisted.context.localStorage.getItem('dqc-pinned:u7')).sort(), ['play', 'voice']);
persisted.api.toggleHidden('play');
persisted.api.render();
persisted.document.querySelector('[data-filter="pinned"]').click();
assert.deepEqual([...persisted.document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest), ['voice'], 'a hidden pinned quest stays out of the pinned filter');
persisted.document.querySelector('[data-filter="all"]').click();
persisted.api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u8' }) } };
persisted.api.togglePinned('watch');
assert.deepEqual([...persisted.api.state.pinned], ['watch'], 'a second account inherits no pinned ids');
assert.equal(JSON.parse(persisted.context.localStorage.getItem('dqc-pinned:u8')).join(','), 'watch');

console.log('pinned quests: pin/unpin, pinned-first sorting, pinned filter, per-account storage');
