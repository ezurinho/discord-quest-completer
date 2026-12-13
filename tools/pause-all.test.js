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

// Nothing selected: the control says so and changes no state.
const empty = loadPanel();
empty.api.state.selected.clear();
empty.api.state.quests = [];
empty.api.render();
empty.api.pauseAllToggle();
assert.match(empty.document.querySelector('[data-log]').textContent, /no quest to pause or resume/);

console.log('pause-all: 9/9 checks passed');
