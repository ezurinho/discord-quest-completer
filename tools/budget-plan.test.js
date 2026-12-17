'use strict';

// The time budget planner turns the visible supported quests into a session
// plan: which quests fit inside the budget, which do not, and which would miss
// their deadline. It is the same real panel and render path as the app.
const assert = require('node:assert/strict');
const { loadPanel, QUESTS } = require('./panel-harness');

const press = (button, key) => {
  for (const handler of button.listeners.get('keydown') || []) handler({ key, preventDefault() {} });
};

// Off by default: the button names the cycle and the plan card stays hidden.
const off = loadPanel(QUESTS);
const offDoc = off.document;
const offButton = offDoc.querySelector('[data-budget]');
const offBox = offDoc.querySelector('[data-budget-plan]');
assert.equal(offButton.textContent, 'budget off');
assert.equal(offButton.getAttribute('aria-pressed'), 'false');
assert.match(offButton.getAttribute('aria-label'), /Time budget off/);
assert.equal(offBox.hidden, true);
assert.equal(offBox.getAttribute('aria-label'), 'Time budget off');
assert.equal(off.api.budgetMinutes(), 0);
assert.equal(off.api.budgetNext(), 15);
assert.equal(off.api.budgetLabel(), 'off');
assert.equal(off.api.budgetLabel(15), '15m');
assert.equal(off.api.budgetLabel(60), '1h');
assert.equal(off.api.budgetLabel(240), '4h');

// Enter and Space cycle the footer control, and it walks the full ladder.
press(offButton, 'Enter');
assert.equal(off.api.budgetMinutes(), 15);
assert.equal(offButton.textContent, 'budget 15m');
assert.equal(offButton.getAttribute('aria-pressed'), 'true');
assert.match(offButton.getAttribute('aria-label'), /Time budget 15m/);
assert.equal(offBox.hidden, false);
press(offButton, ' ');
const ladder = [];
for (let i = 0; i < 4; i += 1) { offButton.click(); ladder.push(off.api.budgetMinutes()); }
assert.deepEqual(ladder, [60, 120, 240, 0]);
assert.equal(offButton.textContent, 'budget off');
assert.equal(offBox.hidden, true);

// An invalid saved value falls back to off instead of inventing a budget.
const invalid = loadPanel(QUESTS, { store: { 'dqc-budget': '999' } });
assert.equal(invalid.api.budgetMinutes(), 0);
assert.equal(invalid.document.querySelector('[data-budget]').textContent, 'budget off');

// 30 minutes: the 9 minute video fits, the 30 minute game does not.
const thirty = loadPanel(QUESTS, { store: { 'dqc-budget': '30' } });
const thirtyDoc = thirty.document;
const box = thirtyDoc.querySelector('[data-budget-plan]');
const plan = thirty.api.budgetPlan();
assert.equal(plan.minutes, 30);
assert.equal(plan.limit, 1800);
assert.equal(plan.rows.length, 2);
assert.equal(plan.fit, 1);
assert.equal(plan.over, 1);
assert.equal(plan.late, 0);
assert.equal(plan.untimed, 0);
assert.equal(plan.totalWork, 2340);
assert.equal(plan.fitWork, 540);
assert.equal(plan.rows[0].fits, true);
assert.equal(plan.rows[1].fits, false);
assert.equal(thirtyDoc.querySelector('[data-budget]').textContent, 'budget 30m');
assert.equal(box.hidden, false);
assert.equal(box.getAttribute('data-late'), '0');
assert.equal(thirtyDoc.querySelector('[data-budget-count]').textContent, '30m');
assert.equal(thirtyDoc.querySelector('[data-budget-line]').textContent, '1 fit · 1 over · 0 late · 9m of 39m · enter applies the 1 that fit');
assert.equal(thirtyDoc.querySelector('[data-budget-seg="fit"]').getAttribute('style'), 'width:23%');
assert.equal(thirtyDoc.querySelector('[data-budget-seg="over"]').getAttribute('style'), 'width:77%');
assert.match(thirtyDoc.querySelector('[data-budget-bar]').getAttribute('aria-label'), /Time budget 30 minutes: 1 fit, 1 over, 0 late\. 9m of 39m of work fits\./);

// 60 minutes fits both quests, and the bar has no over segment.
const sixty = loadPanel(QUESTS, { store: { 'dqc-budget': '60' } });
assert.equal(sixty.api.budgetPlan().fit, 2);
assert.equal(sixty.api.budgetPlan().over, 0);
assert.equal(sixty.document.querySelector('[data-budget-line]').textContent, '2 fit · 0 over · 0 late · 39m of 39m · enter applies the 2 that fit');
assert.equal(sixty.document.querySelector('[data-budget-seg="fit"]').getAttribute('style'), 'width:100%');
assert.equal(sixty.document.querySelector('[data-budget-seg="over"]').getAttribute('style'), 'width:0%');

// A tight deadline is late, and an activity is untimed instead of guessed.
const now = Date.now();
const custom = [
  {
    id: 'tight',
    config: {
      messages: { questName: 'Tight deadline video' },
      rewards: [{ orbQuantity: 5 }],
      expiresAt: new Date(now + 2 * 3600000).toISOString(),
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 10800, applications: [{ id: '1' }] } } },
    },
    userStatus: { progress: {} },
  },
  {
    id: 'untimed',
    config: {
      messages: { questName: 'Voice activity without seconds' },
      rewards: [{ orbQuantity: 5 }],
      taskConfigV2: { tasks: { PLAY_ACTIVITY: { target: 1, applications: [{ id: '2' }] } } },
    },
    userStatus: { progress: {} },
  },
  {
    id: 'complete',
    config: {
      messages: { questName: 'Already complete' },
      rewards: [{ orbQuantity: 5 }],
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60, applications: [{ id: '3' }] } } },
    },
    userStatus: { completedAt: new Date().toISOString(), progress: {} },
  },
];
const late = loadPanel(custom, { store: { 'dqc-budget': '240' } });
late.api.state.key = 'voice-key';
late.api.render();
const latePlan = late.api.budgetPlan();
assert.equal(latePlan.rows.length, 1);
assert.equal(latePlan.fit, 1);
assert.equal(latePlan.over, 0);
assert.equal(latePlan.late, 1);
assert.equal(latePlan.untimed, 1);
assert.equal(late.document.querySelector('[data-budget-plan]').getAttribute('data-late'), '1');
assert.equal(late.document.querySelector('[data-budget-line]').textContent, '1 fit · 0 over · 1 late · 3h of 3h · 1 untimed · enter applies the 1 that fit');
assert.match(late.document.querySelector('[data-budget-plan]').getAttribute('aria-label'), /1 late/);

// No timed quest in view still names the budget instead of painting a fake plan.
const onlyUntimed = loadPanel([custom[1]], { store: { 'dqc-budget': '30' } });
onlyUntimed.api.state.key = 'voice-key';
onlyUntimed.api.render();
assert.equal(onlyUntimed.api.budgetPlan().fit, 0);
assert.equal(onlyUntimed.document.querySelector('[data-budget-line]').textContent, 'no timed work in view · 1 untimed');
assert.match(onlyUntimed.document.querySelector('[data-budget-plan]').getAttribute('aria-label'), /no timed work in view/);

// Hiding a visible quest removes it from the plan, and clearing restores it.
const hiding = loadPanel(QUESTS, { store: { 'dqc-budget': '60' } });
hiding.api.toggleHidden('watch');
assert.equal(hiding.api.budgetPlan().rows.length, 1);
assert.equal(hiding.api.budgetPlan().fit, 1);
assert.match(hiding.document.querySelector('[data-budget-line]').textContent, /^1 fit · 0 over/);

// Short durations keep seconds, and a multi-hour remainder is formatted in hours.
const short = loadPanel([{
  id: 'short',
  config: {
    messages: { questName: 'Short video' },
    rewards: [],
    taskConfigV2: { tasks: { WATCH_VIDEO: { target: 30, applications: [{ id: '9' }] } } },
  },
  userStatus: { progress: {} },
}], { store: { 'dqc-budget': '30' } });
assert.equal(short.document.querySelector('[data-budget-line]').textContent, '1 fit · 0 over · 0 late · 30s of 30s · enter applies the 1 that fit');

console.log('budget plan: cycle ladder, saved value, fit/over/late counts, untimed work and hidden quests');
