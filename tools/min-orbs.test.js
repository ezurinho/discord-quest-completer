'use strict';

// The Orbs floor hides low-paying quests: the button cycles off, 50, 100, 250,
// 500 and 1000 Orbs, stacks with the state filter, type filter, reward filter
// and name box, keeps the state counts on the full list and saves per account.
const assert = require('node:assert/strict');
const { loadPanel } = require('./panel-harness');

function video(id, name, orbs) {
  return {
    id,
    config: {
      messages: { questName: name },
      rewards: [{ orbQuantity: orbs }],
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 300, applications: [{ id: '1' }] } } },
    },
    userStatus: { enrolledAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 0 } } },
  };
}

const QUESTS = [
  video('tiny', 'Ten Orb watch', 10),
  video('small', 'Thirty Orb watch', 30),
  video('mid', 'Mid Orb watch', 120),
  video('big', 'Six hundred Orb watch', 600),
  {
    id: 'done',
    config: {
      messages: { questName: 'Thousand Orb watch' },
      rewards: [{ orbQuantity: 1000 }],
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60, applications: [{ id: '5' }] } } },
    },
    userStatus: { completedAt: new Date().toISOString(), claimedAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 60 } } },
  },
  {
    id: 'game',
    config: {
      messages: { questName: 'Play a game for Orbs' },
      rewards: [{ orbQuantity: 250 }],
      taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 1800, applications: [{ id: '6' }] } } },
    },
    userStatus: { enrolledAt: new Date().toISOString(), progress: {} },
  },
];

const panel = loadPanel(QUESTS);
const { document, api, context } = panel;
const order = () => [...document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest).sort();
const stateLine = () => document.querySelector('[data-filter-state]').textContent;
const floor = () => document.querySelector('[data-min-orbs]');

assert.ok(floor(), 'the Orbs floor control is mounted');
assert.equal(floor().textContent, 'min 0');
assert.equal(floor().getAttribute('aria-pressed'), 'false');
assert.equal(floor().getAttribute('aria-label'), 'Orbs floor off. Activate to hide quests under 50 Orbs.');
assert.equal(floor().title, 'Hide quests under 50 Orbs');
assert.equal(order().length, QUESTS.length, 'the default hides nothing');
assert.equal(stateLine(), 'Showing all \u00b7 6');

floor().click();
assert.equal(floor().textContent, 'min 50');
assert.equal(floor().getAttribute('aria-pressed'), 'true');
assert.equal(context.localStorage.getItem('dqc-min-orbs'), '50');
assert.equal(floor().getAttribute('aria-label'), 'Orbs floor 50: quests under 50 Orbs are hidden. Activate to show quests paying 100 Orbs or more.');
assert.equal(floor().title, 'Hide quests under 50 Orbs');
assert.deepEqual(order(), ['big', 'done', 'game', 'mid'], 'the 10 and 30 Orb quests leave the list');
assert.equal(stateLine(), 'Showing all \u00b7 min 50 \u00b7 4 of 6');
assert.equal(document.querySelector('[data-chart-total]').textContent, '1 / 6 claimed', 'the count stays on the full list');

floor().click();
assert.equal(floor().textContent, 'min 100');
assert.equal(context.localStorage.getItem('dqc-min-orbs'), '100');
assert.deepEqual(order(), ['big', 'done', 'game', 'mid']);
assert.equal(stateLine(), 'Showing all \u00b7 min 100 \u00b7 4 of 6');

floor().click();
assert.equal(floor().textContent, 'min 250');
assert.deepEqual(order(), ['big', 'done', 'game'], 'only 250 Orbs and up stay');
assert.equal(stateLine(), 'Showing all \u00b7 min 250 \u00b7 3 of 6');

floor().click();
assert.equal(floor().textContent, 'min 500');
assert.deepEqual(order(), ['big', 'done'], 'only 500 Orbs and up stay');
assert.equal(stateLine(), 'Showing all \u00b7 min 500 \u00b7 2 of 6');

floor().click();
assert.equal(floor().textContent, 'min 1000');
assert.deepEqual(order(), ['done'], 'only the 1000 Orb quest stays');
assert.equal(stateLine(), 'Showing all \u00b7 min 1000 \u00b7 1 of 6');

floor().click();
assert.equal(floor().textContent, 'min 0');
assert.equal(floor().getAttribute('aria-pressed'), 'false');
assert.equal(context.localStorage.getItem('dqc-min-orbs'), '0');
assert.equal(order().length, 6, 'the last click clears the floor');
assert.equal(stateLine(), 'Showing all \u00b7 6');

// The floor stacks with the type filter, the reward filter, the state filter and the name box.
floor().click();
assert.equal(floor().textContent, 'min 50');
document.querySelector('[data-type-filter]').click();
assert.equal(stateLine(), 'Showing all \u00b7 video \u00b7 min 50 \u00b7 3 of 6');
assert.deepEqual(order(), ['big', 'done', 'mid']);
document.querySelector('[data-reward-filter]').click();
assert.equal(stateLine(), 'Showing all \u00b7 video \u00b7 orbs \u00b7 min 50 \u00b7 3 of 6');
document.querySelector('[data-name-filter]').input('mid');
assert.deepEqual(order(), ['mid'], 'the name box still narrows the floor list');
document.querySelector('[data-name-filter]').input('');
document.querySelector('[data-filter="done"]').click();
assert.deepEqual(order(), ['done']);
assert.equal(stateLine(), 'Showing claimed \u00b7 video \u00b7 orbs \u00b7 min 50 \u00b7 1 of 1');

// An empty floor view names the floor and offers a one-click way back.
api.setQuestReward('all');
for (let i = 0; i < 3; i += 1) document.querySelector('[data-type-filter]').click();
assert.equal(document.querySelector('[data-type-filter]').textContent, 'type all');
api.setMinOrbs(500);
document.querySelector('[data-filter="done"]').click();
assert.deepEqual(order(), ['done']);
document.querySelector('[data-filter="ready"]').click();
assert.deepEqual(order(), [], 'no ready quest pays 500 Orbs or more');
assert.match(document.querySelector('#dqc-body').textContent, /No quest pays 500 Orbs or more/);
assert.match(document.querySelector('#dqc-body').textContent, /The Orbs floor hides the rest\./);
document.querySelector('[data-empty-min]').click();
assert.equal(api.minOrbs(), 0, 'the empty action clears the floor');
assert.equal(document.querySelector('[data-filter="ready"]').getAttribute('aria-pressed'), 'true', 'the state filter stays after the floor is cleared');
assert.equal(api.questReward(), 'all', 'the reward filter is left alone');
document.querySelector('[data-filter="all"]').click();

// The select-all count follows the floor.
api.setMinOrbs(500);
document.querySelector('[data-select-all]').click();
assert.match(document.querySelector('[data-select-all]').textContent, /^clear \(1\)$/, 'only the visible 600 Orb quest is driveable above the floor');
document.querySelector('[data-select-all]').click();
api.setMinOrbs(0);

// A hand-edited value falls back to off, and an unknown floor is ignored.
api.setMinOrbs(7);
assert.equal(api.minOrbs(), 0, 'a floor outside the ladder is ignored');
context.localStorage.setItem('dqc-min-orbs', 'garbage');
api.render();
assert.equal(floor().textContent, 'min 0');
assert.equal(context.localStorage.getItem('dqc-min-orbs'), 'garbage', 'the saved garbage stays as found');

// The floor follows the account, like the other panel preferences.
context.localStorage.removeItem('dqc-min-orbs');
api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'm1' }) } };
floor().click();
assert.equal(context.localStorage.getItem('dqc-min-orbs:m1'), '50');
api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'm2' }) } };
api.render();
assert.equal(floor().textContent, 'min 0', 'a second account starts with no floor');
floor().click();
floor().click();
assert.equal(context.localStorage.getItem('dqc-min-orbs:m2'), '100');
api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'm1' }) } };
api.render();
assert.equal(floor().textContent, 'min 50', 'the first account floor returns');

console.log('min orbs: floor ladder, stacked filters, empty reset and per-account storage pass');
