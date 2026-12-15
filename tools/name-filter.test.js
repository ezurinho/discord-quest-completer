'use strict';

// The name filter box filters the rendered quest cards by name, keeps the
// state counts on the full list and offers a one-click clear when nothing
// matches. It runs the real mount(), render() and tally() against the stub DOM.
const assert = require('node:assert/strict');
const { loadPanel } = require('./panel-harness');

const panel = loadPanel();
const { document } = panel;
const order = () => [...document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest);
const box = document.querySelector('[data-name-filter]');

assert.ok(box, 'the name filter box is mounted');
assert.equal(box.getAttribute('type'), 'search');
assert.equal(box.getAttribute('placeholder'), 'filter quests');
assert.equal(box.getAttribute('aria-label'), 'Filter quests by name');
assert.equal(box.getAttribute('autocomplete'), 'off');
assert.equal(document.querySelector('[data-filter-state]').textContent, 'Showing all · 5');

box.input('VOICE');
assert.deepEqual(order(), ['voice'], 'the filter is case-insensitive and keeps only matching names');
assert.equal(document.querySelector('[data-filter-state]').textContent, 'Showing all · 1 of 5', 'the count names matches of total');
assert.equal(document.querySelector('[data-filter="done"] b').textContent, '1', 'state counts stay on the full list');
assert.equal(document.querySelector('[data-chart-total]').textContent, '1 / 5 claimed', 'the header total stays on the full list');

box.input('watch');
assert.deepEqual(order().sort(), ['claim', 'watch'], 'two quests share the word watch');
assert.equal(document.querySelector('[data-filter-state]').textContent, 'Showing all · 2 of 5');

box.input('');
assert.equal(order().length, 5, 'an empty box shows every quest');
assert.equal(document.querySelector('[data-filter-state]').textContent, 'Showing all · 5');

document.querySelector('[data-filter="waiting"]').click();
assert.deepEqual(order().sort(), ['play', 'voice'], 'the state filter still works on its own');
box.input('play');
assert.deepEqual(order(), ['play'], 'the name filter applies together with the state filter');
assert.equal(document.querySelector('[data-filter-state]').textContent, 'Showing waiting · 1 of 2');

box.input('zzz');
assert.deepEqual(order(), [], 'no match leaves no cards');
assert.match(document.querySelector('#dqc-body').textContent, /No waiting quests match/);
assert.match(document.querySelector('#dqc-body').textContent, /Nothing matches "zzz"\./);
document.querySelector('[data-empty-clear]').click();
assert.equal(box.value, '', 'clear filter empties the box');
assert.equal(document.querySelector('[data-filter-state]').textContent, 'Showing waiting · 2', 'the state filter stays after clearing the name');
assert.deepEqual(order().sort(), ['play', 'voice']);

document.querySelector('[data-filter="all"]').click();
assert.equal(document.querySelector('[data-filter-state]').textContent, 'Showing all · 5');
assert.equal(order().length, 5);

// A query with markup characters is printed as text, never as HTML.
box.input('<b>x');
assert.match(document.querySelector('#dqc-body').textContent, /Nothing matches "<b>x"\./);

console.log('name filter: box, matches across states, counts, empty clear and escaping pass');
