'use strict';

// Quest details expand in place and remember per account; panel keys cover
// search, select all, pause all, clear filters, density, theme and keys help.
const assert = require('node:assert/strict');
const { loadPanel, QUESTS, css } = require('./panel-harness');

const panel = loadPanel(QUESTS);
const { document, api, context } = panel;
const panelNode = document.querySelector('#dqc-panel');
const listNode = document.querySelector('[data-list]');
const sheet = css(document);
const clickInList = (node) => { for (const handler of listNode.listeners.get('click') || []) handler({ target: node, preventDefault() {} }); };
const card = (id) => document.querySelector('.dqc-card[data-quest="' + id + '"]');
const account = (id) => { api.state.mods = { userStore: { getCurrentUser: () => ({ id }) } }; };
const key = (name, extra = {}) => {
  let prevented = false;
  const event = { key: name, target: extra.target || panelNode, ctrlKey: Boolean(extra.ctrlKey), metaKey: false, altKey: false, preventDefault() { prevented = true; } };
  for (const handler of panelNode.listeners.get('keydown') || []) handler(event);
  return prevented;
};

assert.match(sheet, /\.dqc-card-detail\{/);
assert.match(sheet, /\.dqc-detail\{/);
assert.match(sheet, /#dqc-keys\[hidden\]\{display:none\}/);

// Details open in place with real requirement, app, reward and dates from the quest.
account('u1');
api.render();
const detailsButton = card('watch').querySelector('.dqc-card-detail');
assert.equal(detailsButton.textContent, 'details');
assert.equal(detailsButton.getAttribute('aria-expanded'), 'false');
assert.equal(card('watch').querySelector('.dqc-detail'), null);
clickInList(detailsButton);
assert.equal(api.isExpanded('watch'), true);
assert.equal(JSON.parse(context.localStorage.getItem('dqc-expanded:u1')).join(','), 'watch');
const openCard = card('watch');
assert.equal(openCard.querySelector('.dqc-card-detail').textContent, 'less');
assert.equal(openCard.querySelector('.dqc-card-detail').getAttribute('aria-expanded'), 'true');
const text = openCard.querySelector('.dqc-detail').textContent;
assert.match(text, /video · target 900 s · app Watch · 15 Orbs · ends .+ · enrolled .+/);
assert.doesNotMatch(text, /claimed /, 'an unclaimed quest has no claimed date');

const claimText = api.questDetails(api.state.quests.find((quest) => quest.id === 'done'));
assert.match(claimText, /video · target 1 s · app unknown · 25 Orbs · no end date · not started · claimed .+/);
const voiceText = api.questDetails(api.state.quests.find((quest) => quest.id === 'voice'));
assert.match(voiceText, /activity · target 1 · app unknown · 20 Orbs · no end date · not started/);
assert.equal(api.questDetails({ id: 'broken', config: {}, userStatus: {} }), 'no task config · app unknown · no Orbs · no end date · not started');

clickInList(openCard.querySelector('.dqc-card-detail'));
assert.equal(api.isExpanded('watch'), false);
assert.equal(card('watch').querySelector('.dqc-detail'), null);
assert.equal(JSON.parse(context.localStorage.getItem('dqc-expanded:u1')).length, 0);

// Saved details load for that account and a second account inherits none.
const persisted = loadPanel(QUESTS, { store: { 'dqc-expanded:u7': '["play"]' } });
persisted.api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u7' }) } };
persisted.api.toggleDetails('watch');
assert.deepEqual([...persisted.api.state.expanded].sort(), ['play', 'watch']);
assert.deepEqual(JSON.parse(persisted.context.localStorage.getItem('dqc-expanded:u7')).sort(), ['play', 'watch']);
assert.ok(persisted.document.querySelector('.dqc-card[data-quest="play"] .dqc-detail'));
persisted.api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u8' }) } };
persisted.api.toggleDetails('voice');
assert.deepEqual([...persisted.api.state.expanded], ['voice'], 'a second account inherits no expanded ids');
assert.equal(JSON.parse(persisted.context.localStorage.getItem('dqc-expanded:u8')).join(','), 'voice');

// Keys help opens from the footer control and from ?, Escape closes it.
const keysButton = document.querySelector('[data-keys]');
const keysBox = document.querySelector('#dqc-keys');
assert.equal(keysButton.textContent, 'keys');
assert.equal(keysBox.hidden, true);
assert.equal(keysButton.getAttribute('aria-expanded'), 'false');
keysButton.click();
assert.equal(keysBox.hidden, false);
assert.equal(keysButton.getAttribute('aria-expanded'), 'true');
assert.match(keysBox.textContent, /\/ search · a select all · p pause all · r clear filters · d density · t theme · \? keys/);
assert.equal(key('?'), true);
assert.equal(keysBox.hidden, true);
assert.equal(keysButton.getAttribute('aria-expanded'), 'false');
assert.equal(key('?'), true);
assert.equal(keysBox.hidden, false);
assert.equal(key('Escape'), true);
assert.equal(keysBox.hidden, true);
for (const handler of keysButton.listeners.get('keydown') || []) handler({ key: 'Enter', preventDefault() {} });
assert.equal(keysBox.hidden, false);
keysButton.click();
assert.equal(keysBox.hidden, true);

// / focuses the name box; typing in a field never triggers a shortcut.
const input = document.querySelector('[data-name-filter]');
assert.equal(key('/'), true);
assert.equal(document.activeElement, input);
assert.equal(key('a', { target: { tagName: 'INPUT' } }), false, 'a in a text field is typing, not select all');
assert.equal(key('a', { ctrlKey: true }), false, 'ctrl+a is left to the browser');

// a toggles select all visible, d cycles density, t cycles theme, p pauses all.
const before = new Set(api.state.selected);
assert.equal(key('a'), true);
assert.ok(api.state.selected.size > before.size, 'a selects every visible drivable quest');
assert.equal(key('a'), true);
assert.equal(api.state.selected.size, before.size, 'a again clears the visible drivable quests');

assert.equal(api.densityMode(), 'roomy');
assert.equal(key('d'), true);
assert.equal(api.densityMode(), 'compact');
assert.equal(panelNode.getAttribute('data-density'), 'compact');
assert.equal(key('d'), true);
assert.equal(api.densityMode(), 'roomy');

assert.equal(panelNode.getAttribute('data-theme'), 'dark');
assert.equal(key('t'), true);
assert.equal(panelNode.getAttribute('data-theme'), 'light');
assert.equal(key('t'), true);
assert.equal(panelNode.getAttribute('data-theme'), 'rgb');
assert.equal(key('t'), true);
assert.equal(panelNode.getAttribute('data-theme'), 'dark');

api.state.selected.add('watch'); api.render();
api.state.lines.length = 0;
assert.equal(key('p'), true);
assert.ok(api.state.lines.some((line) => /paused 1 quest · the run keeps its place/.test(line.text)), 'p pauses selected quests without stopping');

// r clears every narrowing filter at once and keeps the full list.
document.querySelector('[data-type-filter]').click();
document.querySelector('[data-reward-filter]').click();
document.querySelector('[data-min-orbs]').click();
document.querySelector('[data-auto-filter]').click();
document.querySelector('[data-fit-filter]').click();
document.querySelector('[data-filter="ready"]').click();
input.input('watch');
assert.equal(api.questType(), 'video');
assert.equal(api.questReward(), 'orbs');
assert.equal(api.minOrbs(), 50);
assert.equal(api.autoOnly(), true);
assert.equal(api.fitOnly(), true);
assert.equal(api.state.nameFilter, 'watch');
api.state.lines.length = 0;
assert.equal(key('r'), true);
assert.equal(api.questType(), 'all');
assert.equal(api.questReward(), 'all');
assert.equal(api.minOrbs(), 0);
assert.equal(api.autoOnly(), false);
assert.equal(api.fitOnly(), false);
assert.equal(api.state.nameFilter, '');
assert.equal(input.value, '');
assert.equal(document.querySelectorAll('.dqc-card').length, QUESTS.length, 'every quest is visible again');
assert.ok(api.state.lines.some((line) => /filters cleared · showing all quests/.test(line.text)));
assert.equal(key('r'), true, 'r with no active filter is still consumed');
assert.equal(api.state.lines.filter((line) => /filters cleared/.test(line.text)).length, 1, 'no second log when nothing was filtered');

console.log('details and keys: per-account details row, keys help, shortcuts and clear filters');
