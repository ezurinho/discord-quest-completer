'use strict';

// Panel preferences belong to the account: the state filter, sort mode, Orb
// goal, game lane limit and video pace save under the account key. An old bare
// key is adopted once, the bare key stays the fallback without an account, and
// a switch reloads that account's pause set. The real mount(), render() and
// tally() run against the stub DOM.
const assert = require('node:assert/strict');
const { loadPanel, QUESTS } = require('./panel-harness');

const panel = loadPanel();
const { document, api, context } = panel;
const order = () => [...document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest);
const account = (id) => { api.state.mods = { userStore: { getCurrentUser: () => ({ id }) } }; };

// Without an account the bare keys keep working, as before.
document.querySelector('[data-filter="done"]').click();
assert.equal(context.localStorage.getItem('dqc-filter'), 'done');
document.querySelector('[data-sort]').click();
assert.equal(context.localStorage.getItem('dqc-sort'), 'value');

// First read with an account adopts the bare value into the scoped key.
account('u1');
api.render();
assert.equal(context.localStorage.getItem('dqc-filter:u1'), 'done', 'the old filter is adopted once');
assert.equal(context.localStorage.getItem('dqc-sort:u1'), 'value', 'the old sort is adopted once');
assert.deepEqual(order(), ['done'], 'the adopted filter paints the same list');
document.querySelector('[data-filter="ready"]').click();
assert.equal(context.localStorage.getItem('dqc-filter:u1'), 'ready');
assert.equal(context.localStorage.getItem('dqc-filter'), 'done', 'the bare key is left alone');
document.querySelector('[data-sort]').click();
assert.equal(context.localStorage.getItem('dqc-sort:u1'), 'deadline');
document.querySelector('[data-orb-goal]').click();
assert.equal(context.localStorage.getItem('dqc-orb-goal:u1'), '2000');
document.querySelector('[data-lanes]').click();
assert.equal(context.localStorage.getItem('dqc-game-limit:u1'), '2');
document.querySelector('[data-pace]').click();
assert.equal(context.localStorage.getItem('dqc-pace:u1'), 'slow');

// A second account keeps its own values.
account('u2');
api.render();
assert.equal(document.querySelector('[data-filter-state]').textContent, 'Showing claimed · 1', 'the second account adopts the bare filter, not the first account value');
assert.equal(document.querySelector('[data-sort]').textContent, 'By value', 'the second account adopts the bare sort, not the first account value');
assert.match(document.querySelector('[data-orb-goal]').textContent, /^Orb goal 1000 · /);
assert.equal(document.querySelector('[data-lanes]').textContent, 'Video 0/1 · Game 0/1');
assert.equal(document.querySelector('[data-pace]').textContent, 'pace normal');
document.querySelector('[data-filter="all"]').click();
assert.equal(context.localStorage.getItem('dqc-filter:u2'), 'all');
assert.equal(context.localStorage.getItem('dqc-filter:u1'), 'ready', 'the first account filter stays saved');
document.querySelector('[data-orb-goal]').click();
assert.equal(context.localStorage.getItem('dqc-orb-goal:u2'), '2000');

// Back to the first account: its saved choices return.
account('u1');
api.render();
assert.equal(document.querySelector('[data-filter-state]').textContent, 'Showing ready · 1');
assert.equal(document.querySelector('[data-sort]').textContent, 'By deadline');
assert.match(document.querySelector('[data-orb-goal]').textContent, /^Orb goal 2000 · /);
assert.equal(document.querySelector('[data-lanes]').textContent, 'Video 0/1 · Game 0/2');
assert.equal(document.querySelector('[data-pace]').textContent, 'pace slow');

// A pause saved on one account does not show on the other account's cards.
account('u1');
document.querySelector('[data-filter="all"]').click();
api.togglePause('watch');
assert.equal(document.querySelector('.dqc-card[data-quest="watch"] .dqc-pill').textContent, 'PAUSED');
assert.ok(context.localStorage.getItem('dqc-paused:u1'), 'the pause is saved for the first account');
account('u2');
api.toggleHidden('claim');
assert.equal(document.querySelector('.dqc-card[data-quest="watch"] .dqc-pill').textContent, 'QUEUE', 'the second account inherits no pause');
account('u1');
api.clearHidden();
api.render();
assert.equal(document.querySelector('.dqc-card[data-quest="watch"] .dqc-pill').textContent, 'PAUSED', 'the first account pause is reloaded on the switch back');

// A hand-edited scoped value does not break the panel: an unknown goal and sort fall back.
context.localStorage.setItem('dqc-orb-goal:u1', '999');
context.localStorage.setItem('dqc-sort:u1', 'garbage');
context.localStorage.setItem('dqc-game-limit:u1', '9');
assert.equal(api.orbGoal(), 1000);
assert.equal(api.gameLimit(), 3, 'the lane limit is repaired to the nearest valid value');
assert.equal(context.localStorage.getItem('dqc-game-limit:u1'), '3', 'the repaired limit goes back to the scoped key');
api.render();
assert.equal(document.querySelector('[data-sort]').textContent, 'By progress');
assert.equal(QUESTS.length, 5);

console.log('account prefs: filter, sort, goal, lanes and pace follow the account; pauses reload on a switch');
