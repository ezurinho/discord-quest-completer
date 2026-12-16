'use strict';

// The type filter cycles all, video, game and other, narrows the rendered
// cards together with the state filter and the name box, keeps the state
// counts on the full list, and saves the choice per account.
const assert = require('node:assert/strict');
const { loadPanel, QUESTS } = require('./panel-harness');

const panel = loadPanel();
const { document, api, context } = panel;
const order = () => [...document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest).sort();
const button = document.querySelector('[data-type-filter]');
const stateLine = () => document.querySelector('[data-filter-state]').textContent;

assert.ok(button, 'the type filter control is mounted');
assert.equal(button.textContent, 'type all');
assert.equal(button.getAttribute('aria-pressed'), 'false');
assert.equal(button.getAttribute('aria-label'), 'Type filter off. Activate to show video quests only.');
assert.equal(button.title, 'Show video quests only');
assert.equal(order().length, QUESTS.length, 'the default shows every quest');
assert.equal(stateLine(), 'Showing all \u00b7 5');

button.click();
assert.equal(button.textContent, 'type video');
assert.equal(button.getAttribute('aria-pressed'), 'true');
assert.equal(context.localStorage.getItem('dqc-type'), 'video');
assert.equal(button.getAttribute('aria-label'), 'Type filter video. Activate to show game quests only.');
assert.equal(button.title, 'Show game quests only');
assert.deepEqual(order(), ['claim', 'done', 'watch'], 'only video quests stay in the list');
assert.equal(stateLine(), 'Showing all \u00b7 video \u00b7 3 of 5');
assert.equal(document.querySelector('[data-filter="done"] b').textContent, '1', 'state counts stay on the full list');
assert.equal(document.querySelector('[data-chart-total]').textContent, '1 / 5 claimed');

button.click();
assert.equal(button.textContent, 'type game');
assert.equal(button.getAttribute('aria-label'), 'Type filter game. Activate to show other quests only.');
assert.deepEqual(order(), ['play']);
assert.equal(stateLine(), 'Showing all \u00b7 game \u00b7 1 of 5');

button.click();
assert.equal(button.textContent, 'type other');
assert.equal(button.getAttribute('aria-label'), 'Type filter other. Activate to show every quest type.');
assert.equal(button.title, 'Show every quest type');
assert.deepEqual(order(), ['voice'], 'an activity counts as other, like the quest mix');
assert.equal(stateLine(), 'Showing all \u00b7 other \u00b7 1 of 5');

button.click();
assert.equal(button.textContent, 'type all');
assert.equal(button.getAttribute('aria-pressed'), 'false');
assert.equal(context.localStorage.getItem('dqc-type'), 'all');
assert.equal(order().length, 5);

// The type filter stacks with a state filter and the name box.
button.click();
assert.equal(button.textContent, 'type video');
document.querySelector('[data-filter="ready"]').click();
assert.deepEqual(order(), ['claim']);
assert.equal(stateLine(), 'Showing ready \u00b7 video \u00b7 1 of 1');
document.querySelector('[data-name-filter]').input('play');
assert.deepEqual(order(), [], 'the name box still narrows the typed list');
assert.match(document.querySelector('#dqc-body').textContent, /No ready quests match/);
assert.match(document.querySelector('#dqc-body').textContent, /Nothing matches "play"\./);
document.querySelector('[data-name-filter]').input('');
document.querySelector('[data-filter="all"]').click();
assert.deepEqual(order(), ['claim', 'done', 'watch']);

// An empty type view names the type and offers a one-click way back.
document.querySelector('[data-filter="done"]').click();
api.setQuestType('game');
assert.deepEqual(order(), []);
assert.match(document.querySelector('#dqc-body').textContent, /No game quests/);
assert.match(document.querySelector('#dqc-body').textContent, /The type filter hides the rest\./);
document.querySelector('[data-empty-type]').click();
assert.equal(api.questType(), 'all');
assert.deepEqual(order(), ['done'], 'the state filter stays after the type filter is cleared');
document.querySelector('[data-filter="all"]').click();

// A hand-edited value falls back to all, and an unknown type is ignored.
api.setQuestType('garbage');
assert.equal(api.questType(), 'all', 'an unknown type is ignored');
context.localStorage.setItem('dqc-type', 'garbage');
api.render();
assert.equal(api.questType(), 'all');
assert.equal(button.textContent, 'type all');
assert.equal(context.localStorage.getItem('dqc-type'), 'garbage', 'the saved garbage stays as found');

// The choice follows the account, like the other panel preferences.
context.localStorage.removeItem('dqc-type');
api.state.mods = { userStore: { getCurrentUser: () => ({ id: 't1' }) } };
button.click();
assert.equal(context.localStorage.getItem('dqc-type:t1'), 'video');
api.state.mods = { userStore: { getCurrentUser: () => ({ id: 't2' }) } };
api.render();
assert.equal(button.textContent, 'type all', 'a second account starts from all');
button.click();
button.click();
assert.equal(context.localStorage.getItem('dqc-type:t2'), 'game');
api.state.mods = { userStore: { getCurrentUser: () => ({ id: 't1' }) } };
api.render();
assert.equal(button.textContent, 'type video', 'the first account choice returns');

console.log('type filter: all, video, game and other cycle, combine, clear and save per account');
