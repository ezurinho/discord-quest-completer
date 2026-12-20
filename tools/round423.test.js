'use strict';

// 4.23.0: the run starts by itself on the quest page with no Start click, and
// the Playwright checks find an installed browser instead of failing on a
// newer expected build.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const lanes = fs.readFileSync(path.join(root, 'src', '50-lanes.js'), 'utf8');
const panel = fs.readFileSync(path.join(root, 'src', '30-panel.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-quest-completer.js'), 'utf8');

const fn = lanes.slice(lanes.indexOf('function questPageAuto()'), lanes.indexOf('async function run()'));
assert.ok(fn.includes("const isQ = () => /^\\/quests?(-home)?(\\/|$)/.test(window.location.pathname || '')"), 'quest page paths only');
assert.ok(fn.includes("log('quest page open · starting automatically', 'ok'); run();"), 'auto start logs and runs');
assert.ok(fn.includes('autoStart.tries > 20'), 'the wait for the client is bounded');
assert.ok(fn.includes("not ready · press Start', 'warn')"), 'a clear message when the client never answers');
assert.ok(fn.includes('mods.questStore || mods.api || domQuests().length'), 'only starts when the client is readable');
assert.ok(lanes.includes("textContent = 'Ctrl+Shift+I to reopen'; questPageAuto();"), 'boot arms the auto start');
assert.ok(panel.includes('closePanel(); questPageAuto(); }'), 'route changes into a quest page arm it too');
assert.ok(built.includes('function questPageAuto()'), 'the built file carries it');
assert.ok(!/\n\s*\n/.test(fn.trim()), 'single dense line keeps the paste budget');

const chromium = require('./chromium');
assert.equal(typeof chromium.launchOptions, 'function', 'chromium helper exports launchOptions');
assert.equal(typeof chromium.findChromium, 'function', 'chromium helper exports findChromium');
for (const file of ['panel-shot.js', 'panel-renders.js', 'panel-rgb-check.js', 'panel-layout.test.js', 'userscript-layout.test.js']) {
  const text = fs.readFileSync(path.join(__dirname, file), 'utf8');
  assert.ok(text.includes("require('./chromium').launchOptions()"), file + ' uses the shared browser lookup');
}

const out = execFileSync(process.execPath, [path.join(__dirname, 'smoke.js'), '--auto-start'], { encoding: 'utf8' });
assert.ok(/smoke\s+ok\s+auto-start/.test(out), 'the run starts alone on /quest-home');
console.log('round423 ok');
