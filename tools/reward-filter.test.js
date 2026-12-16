'use strict';

// The reward filter cycles all, orbs and other, narrows the rendered cards
// together with the state filter, the type filter and the name box, keeps the
// state counts on the full list and saves the choice per account.
const assert = require('node:assert/strict');
const { loadPanel } = require('./panel-harness');

function video(id, name, orbs, extra) {
  return {
    id,
    config: {
      messages: { questName: name },
      rewards: orbs ? [{ orbQuantity: orbs }] : (extra || [{ rewardType: 'COLLECTIBLE' }]),
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 300, applications: [{ id: '1' }] } } },
    },
    userStatus: { enrolledAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 0 } } },
  };
}

const QUESTS = [
  video('orbvideo', 'Watch with Orbs', 10),
  {
    id: 'orbgame',
    config: {
      messages: { questName: 'Play a game for Orbs' },
      rewards: [{ orbQuantity: 30 }],
      taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 1800, applications: [{ id: '2' }] } } },
    },
    userStatus: { enrolledAt: new Date().toISOString(), progress: {} },
  },
  video('ornament', 'Collect an avatar ornament'),
  {
    id: 'orbdone',
    config: {
      messages: { questName: 'Claimed Orb watch' },
      rewards: [{ orbQuantity: 25 }],
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60, applications: [{ id: '4' }] } } },
    },
    userStatus: { completedAt: new Date().toISOString(), claimedAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 60 } } },
  },
  {
    id: 'voice',
    config: {
      messages: { questName: 'Complete a quest in a voice channel' },
      rewards: [{ orbQuantity: 20 }],
      taskConfigV2: { tasks: { PLAY_ACTIVITY: { target: 1, applications: [{ id: '5' }] } } },
    },
    userStatus: { progress: {} },
  },
];

const panel = loadPanel(QUESTS);
const { document, api, context } = panel;
const order = () => [...document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest).sort();
const button = document.querySelector('[data-reward-filter]');
const stateLine = () => document.querySelector('[data-filter-state]').textContent;

assert.ok(button, 'the reward filter control is mounted');
assert.equal(button.textContent, 'reward all');
assert.equal(button.getAttribute('aria-pressed'), 'false');
assert.equal(button.getAttribute('aria-label'), 'Reward filter off. Activate to show Orbs reward quests only.');
assert.equal(button.title, 'Show Orbs reward quests only');
assert.equal(order().length, QUESTS.length, 'the default shows every quest');
assert.equal(stateLine(), 'Showing all \u00b7 5');

button.click();
assert.equal(button.textContent, 'reward orbs');
assert.equal(button.getAttribute('aria-pressed'), 'true');
assert.equal(context.localStorage.getItem('dqc-reward'), 'orbs');
assert.equal(button.getAttribute('aria-label'), 'Reward filter Orbs only. Activate to show quests without Orbs only.');
assert.equal(button.title, 'Show quests without Orbs only');
assert.deepEqual(order(), ['orbdone', 'orbgame', 'orbvideo', 'voice'], 'only Orb reward quests stay in the list');
assert.equal(stateLine(), 'Showing all \u00b7 orbs \u00b7 4 of 5');
assert.equal(document.querySelector('[data-filter="done"] b').textContent, '1', 'state counts stay on the full list');
assert.equal(document.querySelector('[data-chart-total]').textContent, '1 / 5 claimed');

button.click();
assert.equal(button.textContent, 'reward other');
assert.equal(button.getAttribute('aria-pressed'), 'true');
assert.equal(context.localStorage.getItem('dqc-reward'), 'other');
assert.equal(button.getAttribute('aria-label'), 'Reward filter no Orbs. Activate to show every quest reward.');
assert.equal(button.title, 'Show every quest reward');
assert.deepEqual(order(), ['ornament'], 'only the quest without Orbs stays in the list');
assert.equal(stateLine(), 'Showing all \u00b7 no orbs \u00b7 1 of 5');

button.click();
assert.equal(button.textContent, 'reward all');
assert.equal(button.getAttribute('aria-pressed'), 'false');
assert.equal(context.localStorage.getItem('dqc-reward'), 'all');
assert.equal(button.getAttribute('aria-label'), 'Reward filter off. Activate to show Orbs reward quests only.');
assert.equal(order().length, 5);
assert.equal(stateLine(), 'Showing all \u00b7 5');

// The reward filter stacks with the type filter, the state filter and the name box.
button.click();
assert.equal(button.textContent, 'reward orbs');
document.querySelector('[data-type-filter]').click();
assert.equal(stateLine(), 'Showing all \u00b7 video \u00b7 orbs \u00b7 2 of 5');
assert.deepEqual(order(), ['orbdone', 'orbvideo']);
document.querySelector('[data-name-filter]').input('ornament');
assert.deepEqual(order(), [], 'the name box still narrows the reward list');
assert.match(document.querySelector('#dqc-body').textContent, /No quests match/);
assert.match(document.querySelector('#dqc-body').textContent, /Nothing matches "ornament"\./);
document.querySelector('[data-name-filter]').input('');
document.querySelector('[data-filter="done"]').click();
assert.deepEqual(order(), ['orbdone']);
assert.equal(stateLine(), 'Showing claimed \u00b7 video \u00b7 orbs \u00b7 1 of 1');
document.querySelector('[data-filter="all"]').click();
document.querySelector('[data-type-filter]').click();
assert.equal(document.querySelector('[data-type-filter]').textContent, 'type game');
document.querySelector('[data-type-filter]').click();
assert.equal(document.querySelector('[data-type-filter]').textContent, 'type other');
document.querySelector('[data-type-filter]').click();
assert.equal(document.querySelector('[data-type-filter]').textContent, 'type all');
assert.equal(stateLine(), 'Showing all \u00b7 orbs \u00b7 4 of 5');

// An empty reward view names the filter and offers a one-click way back.
api.setQuestReward('other');
document.querySelector('[data-filter="done"]').click();
assert.deepEqual(order(), [], 'no claimed quest here is a no-Orb quest');
assert.match(document.querySelector('#dqc-body').textContent, /No no-Orb quests/);
assert.match(document.querySelector('#dqc-body').textContent, /The reward filter hides the rest\./);
document.querySelector('[data-empty-reward]').click();
assert.equal(api.questReward(), 'all');
assert.equal(document.querySelector('[data-filter="done"]').getAttribute('aria-pressed'), 'true', 'the state filter stays after the reward filter is cleared');
assert.deepEqual(order(), ['orbdone']);
document.querySelector('[data-filter="all"]').click();

// The select-all count follows the reward filter.
api.setQuestReward('other');
document.querySelector('[data-select-all]').click();
assert.match(document.querySelector('[data-select-all]').textContent, /^clear \(1\)$/, 'only the visible no-Orb quest is ticked');
document.querySelector('[data-select-all]').click();
api.setQuestReward('all');

// A hand-edited value falls back to all, and an unknown reward is ignored.
api.setQuestReward('garbage');
assert.equal(api.questReward(), 'all', 'an unknown reward is ignored');
context.localStorage.setItem('dqc-reward', 'garbage');
api.render();
assert.equal(api.questReward(), 'all');
assert.equal(button.textContent, 'reward all');
assert.equal(context.localStorage.getItem('dqc-reward'), 'garbage', 'the saved garbage stays as found');

// The choice follows the account, like the other panel preferences.
context.localStorage.removeItem('dqc-reward');
api.state.mods = { userStore: { getCurrentUser: () => ({ id: 't1' }) } };
button.click();
assert.equal(context.localStorage.getItem('dqc-reward:t1'), 'orbs');
api.state.mods = { userStore: { getCurrentUser: () => ({ id: 't2' }) } };
api.render();
assert.equal(button.textContent, 'reward all', 'a second account starts from all');
button.click();
button.click();
assert.equal(context.localStorage.getItem('dqc-reward:t2'), 'other');
api.state.mods = { userStore: { getCurrentUser: () => ({ id: 't1' }) } };
api.render();
assert.equal(button.textContent, 'reward orbs', 'the first account choice returns');

console.log('reward filter: all, orbs and other cycle, combine, clear and save per account');
