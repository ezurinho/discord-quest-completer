'use strict';

// The Orb goal is a saved device setting, not account data. The bar reads the
// claimed Orbs already on the panel, so the number cannot drift from the chart.
const assert = require('node:assert/strict');
const { loadPanel, QUESTS } = require('./panel-harness');

const panel = loadPanel();
const goal = panel.document.querySelector('[data-orb-goal]');
assert.equal(goal.tagName, 'BUTTON', 'the goal is a real button');
assert.equal(goal.textContent, 'Orb goal 1000 · 25 / 1000 · 3%');
assert.match(goal.getAttribute('aria-label'), /Orb goal 1000\. 25 Orbs claimed, 3 percent/);
assert.match(goal.getAttribute('title'), /Orb goal/i);

goal.click();
assert.equal(panel.context.localStorage.getItem('dqc-orb-goal'), '2000');
assert.equal(goal.textContent, 'Orb goal 2000 · 25 / 2000 · 1%');

// 2000 -> 2800 -> 5000 -> 10000 -> off -> 500. The last step wraps, so one control sets every goal.
goal.click();
assert.equal(goal.textContent, 'Orb goal 2800 · 25 / 2800 · 1% · Nitro credit');
assert.match(goal.getAttribute('aria-label'), /Orb goal 2800 \(Nitro credit\)/);
assert.equal(goal.getAttribute('title'), 'Nitro credit costs 2,800 Orbs');
for (let i = 0; i < 3; i += 1) goal.click();
assert.match(goal.textContent, /^Orb goal off · 25 claimed · click to set$/);
assert.match(goal.getAttribute('aria-label'), /No Orb goal/);
goal.click();
assert.equal(goal.textContent, 'Orb goal 500 · 25 / 500 · 5%');

// A hand-edited or old value does not break the bar: an unknown goal falls back to 1000.
panel.context.localStorage.setItem('dqc-orb-goal', '999');
panel.api.render();
assert.equal(goal.textContent, 'Orb goal 1000 · 25 / 1000 · 3%');
panel.context.localStorage.setItem('dqc-orb-goal', 'many');
assert.equal(panel.api.orbGoal(), 1000, 'a non-number goal falls back to 1000');

// The task parse is cached per config object. A replaced config is parsed again,
// which is the case a Discord store update can produce.
const quest = QUESTS[0];
const first = panel.api.taskOf(quest);
assert.equal(panel.api.taskOf(quest), first, 'the same config returns the cached task');
quest.config = JSON.parse(JSON.stringify(quest.config));
assert.notEqual(panel.api.taskOf(quest), first, 'a new config is parsed again');
assert.equal(panel.api.taskOf(quest).name, first.name);
assert.equal(panel.api.taskOf(quest).type, first.type);

console.log('orb goal: goal cycle, saved value, fallback and task cache pass');
