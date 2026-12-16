'use strict';

// The third sort mode orders work by its nearest deadline. Ready and active
// quests come before finished ones, and a quest with no deadline goes last
// inside its group. The order comes from the shipped render().
const assert = require('node:assert/strict');
const { loadPanel } = require('./panel-harness');

function quest(id, name, orbs, target, hours, status) {
  const config = {
    messages: { questName: name },
    rewards: [{ orbQuantity: orbs }],
    taskConfigV2: { tasks: { WATCH_VIDEO: { target, applications: [{ id: '1' }] } } },
  };
  if (hours !== null) config.expiresAt = new Date(Date.now() + hours * 3600000).toISOString();
  return {
    id,
    config,
    userStatus: status || { enrolledAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 0 } } },
  };
}

const noDeadline = quest('nodl', 'No deadline', 10, 600, null);
const soon = quest('soon', 'Soon quest', 10, 600, 2);
const later = quest('later', 'Later quest', 10, 600, 10);
const ready = quest('ready', 'Ready quest', 15, 60, 5, {
  completedAt: new Date().toISOString(),
  progress: { WATCH_VIDEO: { value: 60 } },
});
const done = quest('done', 'Done quest', 100, 60, 1, {
  completedAt: new Date().toISOString(),
  claimedAt: new Date().toISOString(),
  progress: { WATCH_VIDEO: { value: 60 } },
});

const panel = loadPanel([]);
const { document, context, api } = panel;
context.localStorage.setItem('dqc-sort', 'deadline');
api.setQuests([noDeadline, done, later, ready, soon]);

const order = () => [...document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest);
const sort = document.querySelector('[data-sort]');
assert.equal(sort.textContent, 'By deadline');
assert.equal(sort.getAttribute('aria-pressed'), 'true');
assert.equal(sort.getAttribute('aria-label'), 'Ordered by deadline. Activate to order by Orbs reward.');
assert.deepEqual(order(), ['ready', 'soon', 'later', 'nodl', 'done'], 'work first by nearest deadline, no deadline last, finished last');
assert.match(document.querySelector('.dqc-card[data-quest="soon"] .dqc-meta').textContent, /· ends in 2h$/, 'the card names its deadline');

// A saved value the panel does not know falls back to progress.
const fresh = loadPanel([later, soon]);
fresh.context.localStorage.setItem('dqc-sort', 'garbage');
fresh.api.setQuests([later, soon]);
assert.equal(fresh.document.querySelector('[data-sort]').textContent, 'By progress');
assert.equal(fresh.context.localStorage.getItem('dqc-sort'), 'garbage', 'the panel never rewrites a saved value it did not choose');

console.log('deadline sort: work first by nearest deadline, no deadline last, fallback pass');
