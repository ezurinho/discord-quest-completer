'use strict';

// Auto next keeps the run armed once every quest is done. While it waits, the
// footer counts down to the next heartbeat (60 s pulse), and the deadline chip
// names the exact local end time in its tooltip and aria label.
const assert = require('node:assert/strict');
const { loadPanel } = require('./panel-harness');

const { document, api, context } = loadPanel();
const count = document.querySelector('[data-count]');
const deadline = document.querySelector('[data-deadline]');
const title = deadline.getAttribute('title');
assert.match(title, /^ends \S/, 'the deadline chip carries the exact end time in title');
assert.ok(deadline.getAttribute('aria-label').endsWith(', ends ' + title.slice(5)), 'the aria label names the same end time');
assert.ok(deadline.getAttribute('aria-label').startsWith('Next deadline in '), 'the aria label keeps the countdown');
assert.match(deadline.textContent, /^next deadline /, 'the chip still shows the next deadline text');

const clean = count.textContent;
assert.ok(!clean.includes('waiting for quests'), 'a running batch is not waiting');

api.state.waitingNext = true;
api.state.pulseAt = Date.now() + 42000;
api.render();
assert.match(count.textContent, /waiting for quests · next check 0:4[12]/, 'the footer counts down to the next check');
assert.ok(api.state.tick, 'waiting for quests schedules a one-second refresh');

api.state.pulseAt = Date.now() - 5000;
api.render();
assert.match(count.textContent, /next check 0:00/, 'a late check floors at zero');

api.state.waitingNext = false;
api.state.pulseAt = 0;
if (api.state.tick) { context.clearTimeout(api.state.tick); api.state.tick = null; }
api.render();
assert.ok(!count.textContent.includes('waiting for quests'), 'new quests clear the waiting text');
assert.ok(!count.textContent.includes('next check'), 'no countdown without a wait');

// The real pulse stamps the next check sixty seconds out and stop clears it;
// the browser smoke run (--waiting-next) drives that path on the bundle.
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '..', 'discord-quest-completer.js'), 'utf8');
assert.ok(source.includes('state.pulseAt = Date.now() + 60000;'), 'pulse stamps the next check at sixty seconds');
assert.ok(source.includes('state.waitingNext = false; state.pulseAt = 0;'), 'start clears an old wait stamp');
assert.ok(/state\.waitingNext = false;\s+state\.pulseAt = 0;/.test(source), 'stop clears the wait stamp');

console.log('waiting-next: countdown to the next check and exact deadline end time');
