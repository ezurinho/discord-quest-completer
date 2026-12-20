'use strict';

// 4.22.0: the failed-read line is a real retry button and an empty real read
// says "no quests on this account" instead of looking like a failure.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const work = fs.readFileSync(path.join(root, 'src', '40-work.js'), 'utf8');
const panel = fs.readFileSync(path.join(root, 'src', '30-panel.js'), 'utf8');
const lanes = fs.readFileSync(path.join(root, 'src', '50-lanes.js'), 'utf8');

const paint = work.slice(work.indexOf("const splitBox = state.ui"), work.indexOf("const leftBox = state.ui"));
assert.ok(paint.includes("empty ? { text: 'no quests on this account'"), 'empty real read has its own line');
assert.ok(paint.includes("readFailed ? { text: 'could not read quests · retry'"), 'failed read keeps the retry line');
assert.ok(paint.includes("readFailed ? 'error' : empty ? 'empty' : 'ok'"), 'data-read has error, empty and ok');
assert.ok(paint.includes("if (readFailed) { splitBox.setAttribute('role', 'button'); splitBox.setAttribute('tabindex', '0');"), 'failed read is a button');
assert.ok(paint.includes("splitBox.setAttribute('role', 'status'); if (splitBox.removeAttribute) splitBox.removeAttribute('tabindex');"), 'other states are plain status');

assert.ok(panel.includes("const retryBtn = panel.querySelector('[data-split]')"), 'footer split is bound');
assert.ok(panel.includes("if (retryBtn.getAttribute('data-read') === 'error') retryRead();"), 'click only acts on a failed read');
assert.ok(panel.includes("[data-split][data-read=error]{color:#ffb86b;cursor:pointer"), 'error line looks clickable');

assert.ok(lanes.includes('async function retryRead()'), 'retryRead exists');
const fn = lanes.slice(lanes.indexOf('async function retryRead()'), lanes.indexOf('async function run()'));
assert.ok(fn.includes('loadQuests(state.mods)'), 'retry re-reads the endpoint');
assert.ok(fn.includes('questsRead = questReadInfo()'), 'retry records the new read state');
assert.ok(fn.includes('pumpGames(state.mods)'), 'retry starts work when quests arrive');
assert.ok(fn.includes("'no quests on this account'"), 'retry logs the empty state');

console.log('round422 ok');
