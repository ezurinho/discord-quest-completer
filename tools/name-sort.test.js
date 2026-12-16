'use strict';

// The sixth sort mode orders the list by quest name, ready and active work
// first, the finished quests last, a pinned quest above every mode. Case does
// not split an alphabet: Bravo and bravo sit together. The cycle is progress ->
// value -> deadline -> orbs -> shortest -> name -> progress and the choice is
// saved per account.
const assert = require('node:assert/strict');
const { loadPanel } = require('./panel-harness');

function video(id, name, value, status) {
  return {
    id,
    config: {
      messages: { questName: name },
      rewards: [{ orbQuantity: 10 }],
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 600, applications: [{ id: '1' }] } } },
    },
    userStatus: status || { enrolledAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value } } },
  };
}

const bravo = video('bravo', 'bravo watch', 0);
const charlie = video('charlie', 'Charlie ready', 600, { completedAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 600 } } });
const alpha = video('alpha', 'Alpha ready', 600, { completedAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 600 } } });
const zulu = video('zulu', 'Zulu watch', 0);
const mike = video('mike', 'Mike claimed', 600, { completedAt: new Date().toISOString(), claimedAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 600 } } });
const rows = [zulu, mike, bravo, charlie, alpha];

const panel = loadPanel(rows);
const { document, api, context } = panel;
const order = () => [...document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest);
const sort = document.querySelector('[data-sort]');

assert.equal(sort.getAttribute('title'), 'Order the list: progress, value, deadline, orbs, shortest or name');
assert.equal(api.sortLabel('name'), 'name');

// Five clicks reach the name mode: progress -> value -> deadline -> orbs -> shortest -> name.
for (const expected of ['value', 'deadline', 'orbs', 'shortest', 'name']) {
  sort.click();
  assert.equal(context.localStorage.getItem('dqc-sort'), expected);
}
assert.equal(sort.textContent, 'By name');
assert.equal(sort.getAttribute('aria-pressed'), 'true');
assert.equal(sort.getAttribute('aria-label'), 'Ordered by name. Activate to order by progress.');
assert.deepEqual(
  order(),
  ['alpha', 'charlie', 'bravo', 'zulu', 'mike'],
  'ready quests first by name, then the waiting ones, the claimed quest last',
);

sort.click();
assert.equal(context.localStorage.getItem('dqc-sort'), 'progress', 'a sixth click returns to progress');
assert.equal(sort.textContent, 'By progress');
assert.equal(sort.getAttribute('aria-label'), 'Ordered by progress. Activate to order by Orbs per minute.');

// A pinned quest stays above the name order, like every other mode.
const pinned = loadPanel(rows);
pinned.context.localStorage.setItem('dqc-sort', 'name');
pinned.api.setQuests(rows);
pinned.api.togglePinned('zulu');
assert.deepEqual(
  [...pinned.document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest),
  ['zulu', 'alpha', 'charlie', 'bravo', 'mike'],
  'the pinned quest is first and the rest keep the name order',
);
assert.equal(pinned.document.querySelector('[data-sort]').textContent, 'By name');

// A saved name choice paints the same order on a fresh paste.
const saved = loadPanel(rows);
saved.context.localStorage.setItem('dqc-sort', 'name');
saved.api.setQuests(rows);
assert.equal(saved.document.querySelector('[data-sort]').textContent, 'By name');
assert.deepEqual(
  [...saved.document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest),
  ['alpha', 'charlie', 'bravo', 'zulu', 'mike'],
  'a saved name sort paints the name order',
);

// A hand-edited value falls back to progress and stays as found.
const fresh = loadPanel(rows);
fresh.context.localStorage.setItem('dqc-sort', 'garbage');
fresh.api.setQuests(rows);
assert.equal(fresh.api.sortMode(), 'progress');
assert.equal(fresh.document.querySelector('[data-sort]').textContent, 'By progress');
assert.equal(fresh.context.localStorage.getItem('dqc-sort'), 'garbage');

console.log('name sort: six-mode cycle, name order, pinned first and saved choice pass');
