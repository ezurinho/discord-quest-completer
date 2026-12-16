'use strict';

// The fifth sort mode orders work by the seconds left on the task: the quest
// that finishes soonest comes first, untimed or count targets after the timed
// work, finished quests last. It cycles progress -> value -> deadline -> orbs
// -> shortest -> progress and the choice is saved per account.
const assert = require('node:assert/strict');
const { loadPanel } = require('./panel-harness');

function video(id, name, target, value, status) {
  return {
    id,
    config: {
      messages: { questName: name },
      rewards: [{ orbQuantity: 10 }],
      taskConfigV2: { tasks: { WATCH_VIDEO: { target, applications: [{ id: '1' }] } } },
    },
    userStatus: status || { enrolledAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value } } },
  };
}

const near = video('near', 'Almost done', 600, 570);
const short = video('short', 'Short watch', 120, 0);
const mid = video('mid', 'Mid watch', 600, 0);
const long = video('long', 'Long watch', 1800, 0);
const active = video('active', 'Running watch', 900, 0);
const ready = video('ready', 'Ready reward', 600, 600, {
  completedAt: new Date().toISOString(),
  progress: { WATCH_VIDEO: { value: 600 } },
});
const done = video('done', 'Claimed watch', 600, 600, {
  completedAt: new Date().toISOString(),
  claimedAt: new Date().toISOString(),
  progress: { WATCH_VIDEO: { value: 600 } },
});
const untimed = {
  id: 'untimed',
  config: {
    messages: { questName: 'Complete a quest in a voice channel' },
    rewards: [{ orbQuantity: 20 }],
    taskConfigV2: { tasks: { PLAY_ACTIVITY: { target: 1, applications: [{ id: '300' }] } } },
  },
  userStatus: { progress: {} },
};

const rows = [ready, done, long, near, untimed, mid, short, active];
const panel = loadPanel([]);
const { document, api, context } = panel;
api.setQuests(rows);
api.state.selected.add('active');
api.render();
const sort = document.querySelector('[data-sort]');
const order = () => [...document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest);

assert.equal(sort.getAttribute('title'), 'Order the list: progress, value, deadline, orbs, shortest or name');
sort.click();
assert.equal(context.localStorage.getItem('dqc-sort'), 'value');
sort.click();
assert.equal(context.localStorage.getItem('dqc-sort'), 'deadline');
sort.click();
assert.equal(context.localStorage.getItem('dqc-sort'), 'orbs');
sort.click();
assert.equal(context.localStorage.getItem('dqc-sort'), 'shortest', 'a fourth click selects the shortest-time order');
assert.equal(sort.textContent, 'By shortest');
assert.equal(sort.getAttribute('aria-pressed'), 'true');
assert.equal(sort.getAttribute('aria-label'), 'Ordered by shortest time. Activate to order by name.');
assert.deepEqual(
  order(),
  ['ready', 'active', 'near', 'short', 'mid', 'long', 'untimed', 'done'],
  'ready, running, then timed work by seconds left, untimed after it, finished last',
);

assert.equal(api.workLeft(near), 30, 'work left is the target minus the current value');
assert.equal(api.workLeft(untimed), Infinity, 'a count target is never read as seconds');
assert.equal(api.workLeft(done), 0, 'a completed task has no work left');

sort.click();
assert.equal(context.localStorage.getItem('dqc-sort'), 'name', 'a fifth click orders by name');
assert.equal(sort.textContent, 'By name');
assert.equal(sort.getAttribute('aria-label'), 'Ordered by name. Activate to order by progress.');

sort.click();
assert.equal(context.localStorage.getItem('dqc-sort'), 'progress', 'a sixth click returns to progress');
assert.equal(sort.textContent, 'By progress');
assert.equal(sort.getAttribute('aria-label'), 'Ordered by progress. Activate to order by Orbs per minute.');

// A saved shortest choice paints the same order on a fresh paste.
const saved = loadPanel(rows);
saved.context.localStorage.setItem('dqc-sort', 'shortest');
saved.api.setQuests(rows);
saved.api.state.selected.add('active');
saved.api.render();
assert.equal(saved.document.querySelector('[data-sort]').textContent, 'By shortest');
assert.deepEqual(
  [...saved.document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest),
  ['ready', 'active', 'near', 'short', 'mid', 'long', 'untimed', 'done'],
  'a saved shortest sort paints the shortest-time order',
);

// A hand-edited value falls back to progress and stays as found.
const fresh = loadPanel(rows);
fresh.context.localStorage.setItem('dqc-sort', 'garbage');
fresh.api.setQuests(rows);
assert.equal(fresh.api.sortMode(), 'progress');
assert.equal(fresh.document.querySelector('[data-sort]').textContent, 'By progress');
assert.equal(fresh.context.localStorage.getItem('dqc-sort'), 'garbage');

console.log('shortest sort: six-mode cycle, seconds-left order, untimed fallback and saved choice pass');
