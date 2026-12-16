'use strict';

// The fourth sort mode orders work by reward size: ready and active quests
// first, richest Orbs reward first, finished quests last. A saved mode cycles
// progress -> value -> deadline -> orbs and names the next mode in its label.
const assert = require('node:assert/strict');
const { loadPanel } = require('./panel-harness');

function quest(id, name, orbs, target, status) {
  return {
    id,
    config: {
      messages: { questName: name },
      rewards: [{ orbQuantity: orbs }],
      taskConfigV2: { tasks: { WATCH_VIDEO: { target, applications: [{ id: '1' }] } } },
    },
    userStatus: status || { enrolledAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 0 } } },
  };
}

const small = quest('small', 'Small reward', 5, 600);
const big = quest('big', 'Big reward', 50, 600);
const mid = quest('mid', 'Mid reward', 20, 300);
const ready = quest('ready', 'Ready reward', 10, 60, {
  completedAt: new Date().toISOString(),
  progress: { WATCH_VIDEO: { value: 60 } },
});
const done = quest('done', 'Done reward', 100, 60, {
  completedAt: new Date().toISOString(),
  claimedAt: new Date().toISOString(),
  progress: { WATCH_VIDEO: { value: 60 } },
});

const panel = loadPanel([]);
const { document, api, context } = panel;
api.setQuests([small, done, big, ready, mid]);
const sort = document.querySelector('[data-sort]');
const order = () => [...document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest);

assert.equal(sort.getAttribute('title'), 'Order the list: progress, value, deadline, orbs, shortest or name');
sort.click();
assert.equal(context.localStorage.getItem('dqc-sort'), 'value');
sort.click();
assert.equal(context.localStorage.getItem('dqc-sort'), 'deadline');
sort.click();
assert.equal(context.localStorage.getItem('dqc-sort'), 'orbs', 'a third click selects the reward order');
assert.equal(sort.textContent, 'By orbs');
assert.equal(sort.getAttribute('aria-pressed'), 'true');
assert.equal(sort.getAttribute('aria-label'), 'Ordered by Orbs reward. Activate to order by shortest time.');
assert.deepEqual(order(), ['ready', 'big', 'mid', 'small', 'done'], 'work first by reward, finished last');

sort.click();
assert.equal(context.localStorage.getItem('dqc-sort'), 'shortest', 'a fourth click orders by shortest time');
assert.equal(sort.textContent, 'By shortest');
assert.equal(sort.getAttribute('aria-label'), 'Ordered by shortest time. Activate to order by name.');

sort.click();
assert.equal(context.localStorage.getItem('dqc-sort'), 'name', 'a fifth click orders by name');
assert.equal(sort.textContent, 'By name');
assert.equal(sort.getAttribute('aria-label'), 'Ordered by name. Activate to order by progress.');

sort.click();
assert.equal(context.localStorage.getItem('dqc-sort'), 'progress', 'a sixth click returns to progress');
assert.equal(sort.textContent, 'By progress');
assert.equal(sort.getAttribute('aria-label'), 'Ordered by progress. Activate to order by Orbs per minute.');

// The mode is read from storage on a fresh paste.
const saved = loadPanel([small, big, mid, ready, done]);
saved.context.localStorage.setItem('dqc-sort', 'orbs');
saved.api.setQuests([small, big, mid, ready, done]);
assert.equal(saved.document.querySelector('[data-sort]').textContent, 'By orbs');
assert.deepEqual(
  [...saved.document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest),
  ['ready', 'big', 'mid', 'small', 'done'],
  'a saved orbs sort paints the reward order',
);

console.log('orbs sort: six-mode cycle, reward order, saved choice and labels pass');
