'use strict';

// The list can be ordered by the reward left against the time it costs. The
// test uses the real mount(), render() and doctor, so the order, the label,
// the saved choice and the card rate come from the shipped code.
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

const slow = quest('slow', 'Slow reward', 50, 3600);
const quick = quest('quick', 'Quick reward', 5, 60);
const rich = quest('rich', 'Big fast reward', 12, 60);
const claimed = quest('claimed', 'Already claimed', 100, 60, {
  completedAt: new Date().toISOString(),
  claimedAt: new Date().toISOString(),
  progress: { WATCH_VIDEO: { value: 60 } },
});
const ready = quest('ready', 'Ready to claim', 15, 60, {
  completedAt: new Date().toISOString(),
  progress: { WATCH_VIDEO: { value: 60 } },
});

const panel = loadPanel([slow, quick, rich, claimed, ready]);
const { document, api, context } = panel;
const order = () => [...document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest);
const meta = (id) => document.querySelector(`.dqc-card[data-quest="${id}"] .dqc-meta`).textContent;

assert.deepEqual(order(), ['slow', 'quick', 'rich', 'claimed', 'ready'], 'progress order keeps the source order');
assert.equal(document.querySelector('[data-sort]').textContent, 'By progress');
assert.equal(document.querySelector('[data-sort]').getAttribute('aria-pressed'), 'false');
assert.doesNotMatch(meta('slow'), /Orbs\/min/, 'the rate is not noise in progress order');

const button = document.querySelector('[data-sort]');
button.click();
assert.equal(context.localStorage.getItem('dqc-sort'), 'value', 'the choice is saved for the next paste');
assert.equal(button.textContent, 'By value');
assert.equal(button.getAttribute('aria-pressed'), 'true');
assert.equal(button.getAttribute('aria-label'), 'Ordered by Orbs per minute. Activate to order by progress.');
assert.deepEqual(order(), ['ready', 'rich', 'quick', 'slow', 'claimed'], 'a ready reward first, then the best rate, then the finished');
assert.match(meta('quick'), /· 5 Orbs · 5\.0 Orbs\/min$/);
assert.match(meta('rich'), /· 12 Orbs · 12 Orbs\/min$/, 'a rate of ten or more drops the decimal');
assert.doesNotMatch(meta('claimed'), /Orbs\/min/, 'a claimed quest has no rate left');

const rows = api.openDoctor();
assert.equal(rows, undefined);
const doctor = document.querySelector('[data-doctor]').textContent;
assert.match(doctor, /Best value12 Orbs\/min · Big fast reward/, 'the setup check repeats the best rate');
assert.match(doctor, /Ready Orbs15 ready to claim · top 100/, 'the ready row still counts the claimable Orbs');

button.click();
assert.equal(context.localStorage.getItem('dqc-sort'), 'progress', 'a second click returns to progress order');
assert.equal(button.textContent, 'By progress');
assert.deepEqual(order().slice(0, 3).sort(), ['quick', 'rich', 'slow'], 'the work comes first again');
assert.deepEqual(order().slice(3).sort(), ['claimed', 'ready'], 'the finished quests stay last');
assert.doesNotMatch(meta('quick'), /Orbs\/min/);

const empty = loadPanel([]);
empty.api.openDoctor();
assert.match(empty.document.querySelector('[data-doctor]').textContent, /Best valuenone/, 'no quest means no rate');
assert.equal(empty.document.querySelector('[data-sort]').textContent, 'By progress');

console.log('sort value: order, rate text, saved choice and the doctor row pass');
