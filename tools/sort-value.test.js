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
assert.equal(button.getAttribute('aria-label'), 'Ordered by Orbs per minute. Activate to order by deadline.');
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
assert.equal(context.localStorage.getItem('dqc-sort'), 'deadline', 'a second click orders by deadline');
assert.equal(button.textContent, 'By deadline');
assert.equal(button.getAttribute('aria-pressed'), 'true');
assert.equal(button.getAttribute('aria-label'), 'Ordered by deadline. Activate to order by Orbs reward.');
assert.equal(order()[0], 'ready', 'deadline order keeps the work first');
assert.equal(order()[order().length - 1], 'claimed', 'deadline order keeps the finished last');
assert.doesNotMatch(meta('quick'), /Orbs\/min/);

button.click();
assert.equal(context.localStorage.getItem('dqc-sort'), 'orbs', 'a third click orders by Orbs reward');
assert.equal(button.textContent, 'By orbs');
assert.equal(button.getAttribute('aria-pressed'), 'true');
assert.equal(button.getAttribute('aria-label'), 'Ordered by Orbs reward. Activate to order by shortest time.');
assert.deepEqual(order(), ['ready', 'slow', 'rich', 'quick', 'claimed'], 'work first by reward, finished last');
assert.doesNotMatch(meta('quick'), /Orbs\/min/);

button.click();
assert.equal(context.localStorage.getItem('dqc-sort'), 'shortest', 'a fourth click orders by shortest time');
assert.equal(button.textContent, 'By shortest');
assert.equal(button.getAttribute('aria-label'), 'Ordered by shortest time. Activate to order by name.');

button.click();
assert.equal(context.localStorage.getItem('dqc-sort'), 'name', 'a fifth click orders by name');
assert.equal(button.textContent, 'By name');
assert.equal(button.getAttribute('aria-label'), 'Ordered by name. Activate to order by progress.');

button.click();
assert.equal(context.localStorage.getItem('dqc-sort'), 'progress', 'a sixth click returns to progress order');
assert.equal(button.textContent, 'By progress');
assert.equal(button.getAttribute('aria-pressed'), 'false');
assert.equal(button.getAttribute('aria-label'), 'Ordered by progress. Activate to order by Orbs per minute.');
assert.deepEqual(order().slice(0, 3).sort(), ['quick', 'rich', 'slow'], 'the work comes first again');
assert.deepEqual(order().slice(3).sort(), ['claimed', 'ready'], 'the finished quests stay last');
assert.doesNotMatch(meta('quick'), /Orbs\/min/);

const empty = loadPanel([]);
empty.api.openDoctor();
assert.match(empty.document.querySelector('[data-doctor]').textContent, /Best valuenone/, 'no quest means no rate');
assert.equal(empty.document.querySelector('[data-sort]').textContent, 'By progress');

// A count target is not seconds: one game or one achievement carries no
// Orbs/min rate and no "s" suffix, so the sort cannot call it fast work.
const voice = {
  id: 'voice',
  config: {
    messages: { questName: 'Join the voice activity' },
    rewards: [{ orbQuantity: 20 }],
    taskConfigV2: { tasks: { PLAY_ACTIVITY: { target: 1, applications: [{ id: '7' }] } } },
  },
  userStatus: { enrolledAt: new Date().toISOString(), progress: { PLAY_ACTIVITY: { value: 0 } } },
};
const voicePanel = loadPanel([quick, voice]);
voicePanel.document.querySelector('[data-sort]').click();
const voiceMeta = voicePanel.document.querySelector('.dqc-card[data-quest="voice"] .dqc-meta').textContent;
assert.doesNotMatch(voiceMeta, /Orbs\/min/, 'a count target has no rate');
assert.ok(voiceMeta.startsWith('0 / 1 ·'), 'a count target has no seconds suffix: ' + voiceMeta);
assert.deepEqual(
  [...voicePanel.document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest),
  ['quick', 'voice'],
  'a count target sorts as no rate',
);

console.log('sort value: progress, value then deadline cycle, rate text, count target, saved choice and the doctor row pass');
