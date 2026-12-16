'use strict';

// Density is a per-account panel preference: compact hides the activity log
// and the More stats block and tightens card padding. The roomy default stays
// unchanged and the choice survives a fresh paste for that account.
const assert = require('node:assert/strict');
const { loadPanel, QUESTS, css } = require('./panel-harness');

const panel = loadPanel(QUESTS);
const { document, api, context } = panel;
const node = document.querySelector('#dqc-panel');
const button = document.querySelector('[data-density-toggle]');
assert.ok(button, 'the density control exists');
assert.equal(node.getAttribute('data-density'), 'roomy');
assert.equal(button.textContent, 'density roomy');
assert.equal(button.getAttribute('aria-pressed'), 'false');
assert.equal(button.getAttribute('aria-label'), 'Density roomy. Activate to switch density.');
assert.match(button.title, /^Roomy density/);

const sheet = css(document);
assert.match(sheet, /#dqc-panel\[data-density=compact\] #dqc-log,#dqc-panel\[data-density=compact\] #dqc-stats\{display:none\}/);
assert.match(sheet, /#dqc-panel\[data-density=compact\] \.dqc-card\{padding-top:7px;padding-bottom:7px\}/);

button.click();
assert.equal(context.localStorage.getItem('dqc-density'), 'compact');
assert.equal(node.getAttribute('data-density'), 'compact');
assert.equal(button.textContent, 'density compact');
assert.equal(button.getAttribute('aria-pressed'), 'true');
assert.equal(button.getAttribute('aria-label'), 'Density compact. Activate to switch density.');
assert.match(button.title, /^Compact density/);

for (const handler of button.listeners.get('keydown') || []) handler({ key: 'Enter', preventDefault() {} });
assert.equal(context.localStorage.getItem('dqc-density'), 'roomy');
assert.equal(node.getAttribute('data-density'), 'roomy');
assert.equal(button.textContent, 'density roomy');

// A saved compact choice paints compact on a fresh paste.
const saved = loadPanel(QUESTS, { store: { 'dqc-density': 'compact' } });
assert.equal(saved.document.querySelector('#dqc-panel').getAttribute('data-density'), 'compact');
assert.equal(saved.document.querySelector('[data-density-toggle]').textContent, 'density compact');

// The value is scoped to the account; the old bare key is adopted once.
const account = (p, id) => { p.api.state.mods = { userStore: { getCurrentUser: () => ({ id }) } }; };
account(saved, 'u1');
saved.api.applyDensity();
assert.equal(saved.context.localStorage.getItem('dqc-density:u1'), 'compact', 'the bare density is adopted once');
saved.api.cycleDensity();
assert.equal(saved.context.localStorage.getItem('dqc-density:u1'), 'roomy');
assert.equal(saved.context.localStorage.getItem('dqc-density'), 'compact', 'the bare key stays as it was');
account(saved, 'u2');
saved.api.applyDensity();
assert.equal(saved.document.querySelector('#dqc-panel').getAttribute('data-density'), 'compact', 'the second account adopts the bare key, not the first account value');
saved.api.cycleDensity();
assert.equal(saved.context.localStorage.getItem('dqc-density:u2'), 'roomy');
assert.equal(saved.context.localStorage.getItem('dqc-density:u1'), 'roomy');

// A hand-edited value falls back to roomy.
const junk = loadPanel(QUESTS, { store: { 'dqc-density': 'tiny' } });
assert.equal(junk.document.querySelector('#dqc-panel').getAttribute('data-density'), 'roomy');
assert.equal(junk.api.densityMode(), 'roomy');

console.log('density: compact hides log/stats, cycles via click/keyboard, saved per account');
