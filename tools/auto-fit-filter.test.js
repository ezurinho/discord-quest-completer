'use strict';

// Two list pruners for a long quest list: `auto` hides the quests this script
// cannot drive (achievement, console, not-yet-started, voice activity without a
// key), and `fit` hides dated quests whose remaining work outruns the time left
// before they expire. Both are toggles, stack with every other filter and save
// per account.
const assert = require('node:assert/strict');
const { loadPanel } = require('./panel-harness');

function quest(id, name, tasks, extra = {}) {
  return {
    id,
    config: {
      messages: { questName: name },
      rewards: [{ orbQuantity: extra.orbs || 0 }],
      ...(extra.expiresAt ? { expiresAt: extra.expiresAt } : {}),
      ...(extra.startsAt ? { startsAt: extra.startsAt } : {}),
      taskConfigV2: { tasks },
    },
    userStatus: extra.userStatus || { enrolledAt: new Date().toISOString(), progress: {} },
  };
}

const minutes = (n) => new Date(Date.now() + n * 60000).toISOString();

const QUESTS = [
  // Drivable, no deadline: passes both pruners.
  quest('video', 'Watch a short video', { WATCH_VIDEO: { target: 300, applications: [{ id: '1' }] } }, { orbs: 15 }),
  // Drivable and finishes in time: 300 s of work against two hours left.
  quest('fits', 'Watch a video before the deadline', { WATCH_VIDEO: { target: 300, applications: [{ id: '2' }] } }, { orbs: 60, expiresAt: minutes(120) }),
  // Drivable but late: an hour of work against ten minutes left.
  quest('late', 'Long watch that expires soon', { WATCH_VIDEO: { target: 3600, applications: [{ id: '3' }] } }, { orbs: 40, expiresAt: minutes(10) }),
  // Not drivable: credited by the game.
  quest('achievement', 'Win a round for the achievement', { ACHIEVEMENT: { target: 1, applications: [{ id: '4' }] } }, { orbs: 20 }),
  // Not drivable yet: the quest has not started.
  quest('soon', 'Watch a video that starts later', { WATCH_VIDEO: { target: 600, applications: [{ id: '5' }] } }, { orbs: 25, startsAt: minutes(90) }),
  // Not drivable without a voice key.
  quest('voice', 'Join a voice channel', { PLAY_ACTIVITY: { target: 1, applications: [{ id: '6' }] } }, { orbs: 10 }),
  // Completed but unclaimed, and credited by the game: ready lane, still not drivable.
  quest('readyach', 'Completed achievement to claim', { ACHIEVEMENT: { target: 1, applications: [{ id: '8' }] } }, { orbs: 35, userStatus: { completedAt: new Date().toISOString(), progress: { ACHIEVEMENT: { value: 1 } } } }),
  // Claimed: history stays on screen even though the script cannot drive it.
  quest('claimed', 'Already claimed achievement', { ACHIEVEMENT: { target: 1, applications: [{ id: '7' }] } }, {
    orbs: 50,
    userStatus: { completedAt: new Date().toISOString(), claimedAt: new Date().toISOString(), progress: { ACHIEVEMENT: { value: 1 } } },
  }),
];

const panel = loadPanel(QUESTS);
const { document, api, context } = panel;
const order = () => [...document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest).sort();
const stateLine = () => document.querySelector('[data-filter-state]').textContent;
const autoBox = () => document.querySelector('[data-auto-filter]');
const fitBox = () => document.querySelector('[data-fit-filter]');

assert.ok(autoBox(), 'the auto toggler is mounted');
assert.ok(fitBox(), 'the fit toggler is mounted');
assert.equal(autoBox().textContent, 'auto off');
assert.equal(fitBox().textContent, 'fit off');
assert.equal(autoBox().getAttribute('aria-pressed'), 'false');
assert.equal(fitBox().getAttribute('aria-pressed'), 'false');
assert.equal(autoBox().getAttribute('aria-label'), 'Auto filter off. Activate to hide the quests this script cannot drive.');
assert.equal(fitBox().getAttribute('aria-label'), 'Fit filter off. Activate to hide dated quests that cannot finish before they expire.');
assert.equal(order().length, QUESTS.length, 'the default hides nothing');
assert.equal(stateLine(), 'Showing all · 8');

// auto: keeps the drivable quests and the claimed history, drops the rest.
autoBox().click();
assert.equal(autoBox().textContent, 'auto on');
assert.equal(autoBox().getAttribute('aria-pressed'), 'true');
assert.equal(autoBox().getAttribute('aria-label'), 'Auto filter on: manual, console and not-yet-started quests are hidden. Activate to show every quest.');
assert.equal(autoBox().title, 'Hiding quests the script cannot drive');
assert.deepEqual(order(), ['claimed', 'fits', 'late', 'video'], 'achievement, ready achievement, soon and voice leave the list');
assert.equal(stateLine(), 'Showing all · auto · 4 of 8');
assert.equal(document.querySelector('[data-chart-total]').textContent, '1 / 8 claimed', 'the count stays on the full list');

// fit: on top of auto, drops the dated quest whose work outruns its deadline.
fitBox().click();
assert.equal(fitBox().textContent, 'fit on');
assert.equal(fitBox().getAttribute('aria-pressed'), 'true');
assert.equal(fitBox().getAttribute('aria-label'), 'Fit filter on: quests whose work outruns their deadline are hidden. Activate to show every quest.');
assert.equal(fitBox().title, 'Hiding quests that miss their deadline');
assert.deepEqual(order(), ['claimed', 'fits', 'video'], 'the late watch leaves the list');
assert.equal(stateLine(), 'Showing all · auto · fit · 3 of 8');

// The two toggles are independent: turning auto off leaves fit working.
autoBox().click();
assert.equal(autoBox().textContent, 'auto off');
assert.deepEqual(order(), ['achievement', 'claimed', 'fits', 'readyach', 'soon', 'video', 'voice'], 'only the late quest stays hidden');
assert.equal(stateLine(), 'Showing all · fit · 7 of 8');
fitBox().click();
assert.equal(fitBox().textContent, 'fit off');
assert.equal(order().length, 8, 'both off restores the full list');
assert.equal(stateLine(), 'Showing all · 8');

// Filters stack: state, type, reward, name box and the Orbs floor narrow the same list.
autoBox().click();
document.querySelector('[data-reward-filter]').click();
assert.equal(stateLine(), 'Showing all · orbs · auto · 4 of 8', 'the claimed achievement pays Orbs and stays as history');
document.querySelector('[data-type-filter]').click();
assert.equal(stateLine(), 'Showing all · video · orbs · auto · 3 of 8');
document.querySelector('[data-name-filter]').input('short');
assert.deepEqual(order(), ['video'], 'the name box still narrows the auto list');
document.querySelector('[data-name-filter]').input('');
api.setQuestReward('all');
for (let i = 0; i < 3; i += 1) document.querySelector('[data-type-filter]').click();
assert.equal(document.querySelector('[data-type-filter]').textContent, 'type all');
api.setMinOrbs(50);
assert.deepEqual(order(), ['claimed', 'fits'], 'the Orbs floor applies to the auto list');
api.setMinOrbs(0);

// select all follows the pruned list.
document.querySelector('[data-select-all]').click();
assert.match(document.querySelector('[data-select-all]').textContent, /^clear \(3\)$/, 'only the visible drivable quests are ticked');
document.querySelector('[data-select-all]').click();

api.toggleAuto();
assert.equal(api.autoOnly(), false);
assert.equal(api.fitOnly(), false);

// An empty view caused by a pruner names it and clears both in one click.
document.querySelector('[data-filter="ready"]').click();
assert.deepEqual(order(), ['readyach'], 'the only ready quest is the unsupported achievement');
api.toggleAuto();
assert.deepEqual(order(), [], 'auto hides the ready achievement');
assert.match(document.querySelector('#dqc-body').textContent, /No quest passes the auto filter/);
assert.match(document.querySelector('#dqc-body').textContent, /The auto filter hides the rest\./);
document.querySelector('[data-empty-only]').click();
assert.equal(api.autoOnly(), false);
assert.equal(api.fitOnly(), false);
assert.equal(document.querySelector('[data-filter="ready"]').getAttribute('aria-pressed'), 'true', 'the state filter stays after the pruners are cleared');
assert.deepEqual(order(), ['readyach'], 'the ready quest is back once the pruners are cleared');
document.querySelector('[data-filter="all"]').click();

// A hand-edited value is not a toggle: only the saved "1" turns a pruner on.
context.localStorage.setItem('dqc-auto', 'yes');
api.render();
assert.equal(autoBox().textContent, 'auto off');
assert.equal(api.autoOnly(), false);
context.localStorage.removeItem('dqc-auto');

// Both choices follow the account, like the other panel preferences.
api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'a1' }) } };
autoBox().click();
assert.equal(context.localStorage.getItem('dqc-auto:a1'), '1');
fitBox().click();
assert.equal(context.localStorage.getItem('dqc-fit:a1'), '1');
api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'a2' }) } };
api.render();
assert.equal(autoBox().textContent, 'auto off', 'a second account starts with both pruners off');
assert.equal(fitBox().textContent, 'fit off');
autoBox().click();
assert.equal(context.localStorage.getItem('dqc-auto:a2'), '1');
api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'a1' }) } };
api.render();
assert.equal(autoBox().textContent, 'auto on', 'the first account keeps its own choice');
assert.equal(fitBox().textContent, 'fit on');

// The dated fixtures schedule a deadline tick, so the test ends the process itself.
console.log('auto fit filter: drivable and deadline pruners, stacked filters, empty reset and per-account storage pass');
process.exit(0);
