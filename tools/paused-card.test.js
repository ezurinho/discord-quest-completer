'use strict';

// A paused card must not advertise a moving ETA: the lane is parked, so the
// time left would be a number nobody is working toward. The queue header also
// says when more quests are selected than the three rows it can show.
const assert = require('node:assert/strict');
const { loadPanel } = require('./panel-harness');

const { document, api } = loadPanel();
const watch = api.state.quests.find((quest) => quest.id === 'watch');
api.togglePause('watch');
const paused = api.cardFor(watch).textContent;
assert.match(paused, /PAUSED/);
assert.ok(!/ left/.test(paused), 'a paused card shows no ETA: ' + paused);
api.togglePause('watch');

const quest = (id) => ({
  id,
  config: {
    messages: { questName: id },
    rewards: [],
    taskConfigV2: { tasks: { WATCH_VIDEO: { target: 100 } } },
  },
  userStatus: { enrolledAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 10 } } },
});

const ids = ['a', 'b', 'c', 'd', 'e'];
api.setQuests(ids.map(quest));
ids.forEach((id) => api.state.selected.add(id));
api.render();

const count = document.querySelector('[data-queue-count]').textContent;
assert.match(count, /^3 of 5 active/, count);

console.log('paused card and queue: 2/2 checks passed');
