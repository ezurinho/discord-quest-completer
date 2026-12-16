'use strict';

// The video tick gap is a saved choice: normal keeps the real player cadence,
// slow backs off, quick shortens a last-minute quest. The footer control cycles
// the three, the label names the gap, and the lane reads the chosen range.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel } = require('./panel-harness');

const panel = loadPanel();
const { document, api, context } = panel;
const button = document.querySelector('[data-pace]');
assert.ok(button, 'the pace control is mounted');
assert.equal(button.textContent, 'pace normal');
assert.equal(button.getAttribute('aria-pressed'), 'false');
assert.match(button.getAttribute('aria-label'), /Video pace normal: one tick every 7 to 9\.5 seconds\. Activate to switch to slow\./);
assert.match(button.title, /7 to 9\.5 seconds/);

const gap = () => api.videoDelay();
for (let i = 0; i < 50; i += 1) {
  const ms = gap();
  assert.ok(ms >= 7000 && ms <= 9500, 'the normal gap stays inside 7 to 9.5 s: ' + ms);
}

button.click();
assert.equal(button.textContent, 'pace slow');
assert.equal(context.localStorage.getItem('dqc-pace'), 'slow');
assert.equal(button.getAttribute('aria-pressed'), 'true');
assert.match(button.getAttribute('aria-label'), /Video pace slow: one tick every 11 to 15 seconds\. Activate to switch to quick\./);
for (let i = 0; i < 50; i += 1) {
  const ms = gap();
  assert.ok(ms >= 11000 && ms <= 15000, 'the slow gap stays inside 11 to 15 s: ' + ms);
}

button.click();
assert.equal(button.textContent, 'pace quick');
assert.match(button.getAttribute('aria-label'), /Video pace quick: one tick every 5 to 7 seconds\. Activate to switch to normal\./);
for (let i = 0; i < 50; i += 1) {
  const ms = gap();
  assert.ok(ms >= 5000 && ms <= 7000, 'the quick gap stays inside 5 to 7 s: ' + ms);
}

button.click();
assert.equal(button.textContent, 'pace normal');
assert.equal(context.localStorage.getItem('dqc-pace'), 'normal');

// The footer control is a keyboard control too.
for (const handler of button.listeners.get('keydown') || []) handler({ key: 'Enter', preventDefault() {} });
assert.equal(button.textContent, 'pace slow', 'Enter moves to the next pace');
context.localStorage.setItem('dqc-pace', 'normal');

// A hand-edited value falls back to normal and is not rewritten.
context.localStorage.setItem('dqc-pace', 'garbage');
api.render();
assert.equal(api.paceMode(), 'normal');
assert.equal(button.textContent, 'pace normal');
assert.equal(context.localStorage.getItem('dqc-pace'), 'garbage', 'an unknown saved value is left as found');
assert.ok(gap() >= 7000 && gap() <= 9500);

// The saved choice is per account, like the other panel preferences.
context.localStorage.removeItem('dqc-pace');
api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u1' }) } };
button.click();
button.click();
assert.equal(context.localStorage.getItem('dqc-pace:u1'), 'quick');
api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u2' }) } };
api.render();
assert.equal(button.textContent, 'pace normal', 'a second account starts from normal');
button.click();
assert.equal(context.localStorage.getItem('dqc-pace:u2'), 'slow');
api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u1' }) } };
api.render();
assert.equal(button.textContent, 'pace quick', 'the first account choice returns');

// Both places that schedule a tick read the chosen gap.
const lanes = fs.readFileSync(path.join(__dirname, '..', 'src', '45-work-lanes.js'), 'utf8');
assert.match(lanes, /const step = videoDelay\(\) \/ 1000;/);
assert.match(lanes, /ownedTimeout\(loop, videoDelay\(\)\)/);

console.log('pace: normal, slow and quick cycle, save per account and drive the video gap');
