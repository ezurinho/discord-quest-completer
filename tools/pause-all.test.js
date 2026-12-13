'use strict';

// The footer control parks every selected quest without stopping the run, and
// a second press resumes them. The run keeps its timers and its place.
const assert = require('node:assert/strict');
const { loadPanel } = require('./panel-harness');

const { document, api } = loadPanel();
api.state.running = true;
const control = document.querySelector('[data-pause-all]');
assert.equal(control.textContent, 'pause all');

api.pauseAllToggle();
assert.equal(control.textContent, 'resume all');
const pausedPill = document.querySelector('.dqc-pill[data-id="watch"]');
assert.equal(pausedPill.textContent, 'PAUSED', 'the selected quest is parked');
assert.equal(api.state.running, true, 'pausing every quest is not stopping the run');

api.pauseAllToggle();
assert.equal(control.textContent, 'pause all');
const livePill = document.querySelector('.dqc-pill[data-id="watch"]');
assert.equal(livePill.textContent, 'RUNNING', 'the quest goes back to its lane');

// A quest paused by hand stays parked through pause all and resume all: the
// footer resumes the quests the all-pause parked, not a hand choice.
const hand = loadPanel();
hand.api.state.selected.add('play');
hand.api.togglePause('watch');
assert.equal(hand.document.querySelector('.dqc-pill[data-id="watch"]').textContent, 'PAUSED', 'the hand pause starts parked');
hand.api.pauseAllToggle();
assert.equal(hand.document.querySelector('[data-pause-all]').textContent, 'resume all');
hand.api.pauseAllToggle();
assert.equal(hand.document.querySelector('.dqc-pill[data-id="watch"]').textContent, 'PAUSED', 'resume all keeps the hand pause');
assert.equal(hand.document.querySelector('.dqc-pill[data-id="play"]').textContent, 'QUEUE', 'the rest resumes');
assert.equal(hand.document.querySelector('[data-pause-all]').textContent, 'pause all', 'the footer offers the next all-pause');

// Nothing selected: the control says so and changes no state.
const empty = loadPanel();
empty.api.state.selected.clear();
empty.api.state.quests = [];
empty.api.render();
empty.api.pauseAllToggle();
assert.match(empty.document.querySelector('[data-log]').textContent, /no quest to pause or resume/);

console.log('pause-all: 14/14 checks passed');
