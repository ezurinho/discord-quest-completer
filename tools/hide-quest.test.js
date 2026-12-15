'use strict';

// Hide keeps a quest out of the list, the queue and the time left without
// touching the full-list counts. The hidden filter shows what is hidden, the
// header reset brings it back, and the set is saved per account.
const assert = require('node:assert/strict');
const { loadPanel, QUESTS } = require('./panel-harness');

const panel = loadPanel();
const { document, api } = panel;
const listNode = document.querySelector('[data-list]');
// The card controls are delegated on the list; the stub DOM has no bubbling,
// so fire the list click handler with the button as the target, as a browser would.
const clickInList = (node) => { for (const handler of listNode.listeners.get('click') || []) handler({ target: node, preventDefault() {} }); };
const order = () => [...document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest);
assert.equal(order().length, QUESTS.length);
assert.equal(document.querySelector('[data-claim-all]').hidden, true, 'no ready reward yet');
assert.equal(document.querySelector('[data-filter="hidden"]').hidden, true);

const timeBefore = api.totalLeftSeconds();
const hideButton = document.querySelector('.dqc-card[data-quest="watch"] .dqc-card-hide');
assert.equal(hideButton.textContent, 'hide');
assert.equal(hideButton.getAttribute('aria-label'), 'Hide Watch 15 minutes of a partnered streamer broadcast');
clickInList(hideButton);

assert.equal(order().includes('watch'), false, 'the hidden card leaves the list');
assert.equal(api.state.hidden.has('watch'), true);
assert.ok(api.totalLeftSeconds() < timeBefore, 'hidden work does not count in the time left');
assert.equal(document.querySelector('[data-filter-state]').textContent, 'Showing all · 5', 'the filter line counts the full list');
assert.equal(document.querySelector('[data-chart-total]').textContent, '1 / 5 claimed', 'the header total stays on the full list');
assert.equal(document.querySelector('[data-filter="hidden"]').hidden, false);
assert.equal(document.querySelector('[data-filter="hidden"]').textContent, 'hidden (1)');
const reset = document.querySelector('[data-show-hidden]');
assert.equal(reset.hidden, false);
assert.equal(reset.textContent, '1 hidden · show');
assert.equal(reset.getAttribute('aria-label'), 'Show 1 hidden quest');
assert.doesNotMatch(document.querySelector('[data-queue]').textContent, /Watch 15 minutes/, 'the queue drops the hidden quest');
assert.match(document.querySelector('[data-focus-name]').textContent, /^(?!Watch 15)/, 'next up skips the hidden quest');

document.querySelector('[data-filter="hidden"]').click();
assert.deepEqual(order(), ['watch']);
assert.equal(document.querySelector('[data-filter-state]').textContent, 'Showing hidden · 1');
const showInFilter = document.querySelector('.dqc-card[data-quest="watch"] .dqc-card-hide');
assert.equal(showInFilter.textContent, 'show');
assert.equal(showInFilter.getAttribute('aria-label'), 'Show Watch 15 minutes of a partnered streamer broadcast');
clickInList(showInFilter);
assert.equal(api.state.hidden.size, 0);
assert.match(document.querySelector('#dqc-body').textContent, /No hidden quests/);
document.querySelector('[data-empty-all]').click();
assert.equal(order().length, 5);

clickInList(document.querySelector('.dqc-card[data-quest="play"] .dqc-card-hide'));
document.querySelector('[data-show-hidden]').click();
assert.equal(api.state.hidden.size, 0);
assert.equal(order().length, 5);
assert.equal(document.querySelector('[data-show-hidden]').hidden, true);

for (const quest of QUESTS) api.toggleHidden(quest.id);
assert.equal(order().length, 0);
assert.match(document.querySelector('#dqc-body').textContent, /5 hidden quests/);
document.querySelector('[data-empty-show]').click();
assert.equal(order().length, 5);
assert.equal(api.state.hidden.size, 0);

const persisted = loadPanel(QUESTS, { store: { 'dqc-hidden:u7': '["play"]' } });
persisted.api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u7' }) } };
persisted.api.toggleHidden('voice');
assert.deepEqual([...persisted.api.state.hidden].sort(), ['play', 'voice'], 'saved hidden ids load for that account');
assert.deepEqual(JSON.parse(persisted.context.localStorage.getItem('dqc-hidden:u7')).sort(), ['play', 'voice']);
const persistedOrder = [...persisted.document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest);
assert.equal(persistedOrder.includes('play'), false);
assert.equal(persistedOrder.includes('voice'), false);

persisted.api.clearHidden();
assert.equal(persisted.context.localStorage.getItem('dqc-hidden:u7'), '[]');
persisted.api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u8' }) } };
persisted.api.toggleHidden('watch');
assert.deepEqual([...persisted.api.state.hidden], ['watch'], 'a second account inherits no hidden ids');
assert.equal(JSON.parse(persisted.context.localStorage.getItem('dqc-hidden:u8')).join(','), 'watch');


console.log('hide quest: card toggle, hidden filter, header reset, empty state, per-account storage');
