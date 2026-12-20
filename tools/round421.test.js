'use strict';

// 4.21.0: hide done toggle in the panel. Claimed quests leave the list, the
// plan and the CSV while every count stays on the full list; the choice is
// saved per account under dqc-hide-done, clears with the filters and travels
// in the prefs snapshot.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel, QUESTS } = require('./panel-harness');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'discord-quest-completer.js'), 'utf8');
const panelSource = fs.readFileSync(path.join(root, 'src', '30-panel.js'), 'utf8');
const workSource = fs.readFileSync(path.join(root, 'src', '40-work.js'), 'utf8');

const panel = loadPanel();
const { document, api, context } = panel;
const order = () => [...document.querySelectorAll('.dqc-card')].map((card) => card.dataset.quest);
const button = () => document.querySelector('[data-hide-done]');
const stateLine = () => document.querySelector('[data-filter-state]').textContent;

assert.ok(button(), 'the hide done toggle is mounted');
assert.equal(button().textContent, 'hide done');
assert.equal(button().getAttribute('aria-pressed'), 'false');
assert.equal(stateLine(), 'Showing all \u00b7 5');
assert.ok(order().includes('done'), 'the claimed quest starts visible');

button().click();
assert.equal(context.localStorage.getItem('dqc-hide-done'), '1');
assert.equal(api.hideDone(), true);
assert.equal(button().textContent, 'show done');
assert.equal(button().getAttribute('aria-pressed'), 'true');
assert.equal(button().getAttribute('aria-label'), 'Claimed quests are hidden. Activate to show them again.');
assert.equal(button().title, 'Show claimed quests again');
assert.equal(order().includes('done'), false, 'the claimed card leaves the list');
assert.equal(order().length, 4);
assert.equal(stateLine(), 'Showing all \u00b7 hide done \u00b7 4 of 5');
assert.equal(document.querySelector('[data-chart-total]').textContent, '1 / 5 claimed', 'the count stays on the full list');
assert.equal(document.querySelector('[data-split]').textContent, '4 pending \u00b7 1 claimed', 'the split stays on the full list');
assert.doesNotMatch(api.csvText(), /Send a message in a server/, 'the CSV follows the visible list');
assert.doesNotMatch(api.planText(), /Send a message in a server/, 'the plan follows the visible list');

button().click();
assert.equal(context.localStorage.getItem('dqc-hide-done'), '0');
assert.equal(api.hideDone(), false);
assert.equal(button().textContent, 'hide done');
assert.equal(button().getAttribute('aria-pressed'), 'false');
assert.equal(stateLine(), 'Showing all \u00b7 5');
assert.ok(order().includes('done'), 'the claimed card comes back');

// A saved choice survives a fresh paste.
const saved = loadPanel(QUESTS, { store: { 'dqc-hide-done': '1' } });
assert.equal(saved.document.querySelectorAll('.dqc-card').length, 4);
assert.equal(saved.document.querySelector('[data-hide-done]').textContent, 'show done');

// When nothing but claimed quests remain, the empty view names the filter and clears it.
const only = loadPanel([QUESTS[3]]);
only.document.querySelector('[data-hide-done]').click();
assert.equal(only.document.querySelectorAll('.dqc-card').length, 0);
assert.match(only.document.querySelector('#dqc-body').textContent, /Claimed quests are hidden/);
assert.match(only.document.querySelector('#dqc-body').textContent, /The hide done filter hides the rest\./);
only.document.querySelector('[data-empty-done]').click();
assert.equal(only.api.hideDone(), false);
assert.equal(only.document.querySelectorAll('.dqc-card').length, 1, 'Show done brings the card back');

// The filter reset clears hide done too and logs the reset once.
const reset = loadPanel();
reset.document.querySelector('[data-hide-done]').click();
reset.api.state.lines.length = 0;
assert.equal(reset.api.resetFilters(), true);
assert.equal(reset.api.hideDone(), false);
assert.equal(reset.context.localStorage.getItem('dqc-hide-done'), '0');
assert.equal(reset.document.querySelectorAll('.dqc-card').length, 5);
assert.ok(reset.api.state.lines.some((line) => /filters cleared \u00b7 showing all quests/.test(line.text)));
assert.equal(reset.api.resetFilters(), false, 'a second reset has nothing left to clear');

// The choice follows the account, like the other list pruners.
const account = loadPanel();
account.api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'a1' }) } };
account.document.querySelector('[data-hide-done]').click();
assert.equal(account.context.localStorage.getItem('dqc-hide-done:a1'), '1');
account.api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'a2' }) } };
account.api.render();
assert.equal(account.document.querySelector('[data-hide-done]').textContent, 'hide done', 'a second account starts shown');
assert.equal(account.document.querySelectorAll('.dqc-card').length, 5);
account.document.querySelector('[data-hide-done]').click();
assert.equal(account.context.localStorage.getItem('dqc-hide-done:a2'), '1');
account.api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'a1' }) } };
account.api.render();
assert.equal(account.document.querySelector('[data-hide-done]').textContent, 'show done', 'the first account keeps its choice');
assert.equal(account.document.querySelectorAll('.dqc-card').length, 4);

// Prefs export and import carry the new field with a default of shown.
const prefs = loadPanel();
assert.equal(prefs.api.prefsData().prefs['dqc-hide-done'], '0');
prefs.document.querySelector('[data-hide-done]').click();
assert.equal(prefs.api.prefsData().prefs['dqc-hide-done'], '1');
prefs.api.importPrefsText(JSON.stringify({ schema: 'dqc-prefs', version: 1, prefs: { 'dqc-hide-done': '0' }, global: {}, lists: {} }));
assert.equal(prefs.api.hideDone(), false);
assert.equal(prefs.document.querySelector('[data-hide-done]').textContent, 'hide done');

// Source wiring and release metadata.
assert.match(panelSource, /class="dqc-hide-done" data-hide-done aria-pressed="false"/);
assert.match(panelSource, /querySelector\('\[data-hide-done\]'\)\.addEventListener\('click', \(\) => toggleHideDone\(\)\)/);
assert.match(panelSource, /\.dqc-hide-done\{min-height:26px/);
assert.match(panelSource, /'dqc-hide-done': hideDone\(\) \? '1' : '0'/);
assert.match(workSource, /const HIDE_DONE_KEY = 'dqc-hide-done'/);
assert.match(workSource, /function hideDone\(\)/);
assert.match(workSource, /function toggleHideDone\(\)/);
assert.match(source, /function toggleHideDone\(/, 'the built script carries toggleHideDone');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
assert.ok(Number(pkg.version.split('.')[0]) === 4 && Number(pkg.version.split('.')[1]) >= 21, '4.21.0 features stay in every later build');
assert.ok(pkg.scripts.check.includes('tools/round421.test.js'), 'round 421 test is wired into npm run check');
assert.ok(fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8').includes('## 4.21.0'));
console.log('round 421: hide done toggle, per-account save, empty reset, prefs');
