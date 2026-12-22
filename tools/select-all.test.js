'use strict';

// Select all ticks every visible quest the script can drive, the second press
// clears them, the opt-outs persist per account and the count follows the
// current filter.
const assert = require('node:assert/strict');
const { loadPanel, QUESTS } = require('./panel-harness');

const panel = loadPanel();
const { document, api, context } = panel;
const button = document.querySelector('[data-select-all]');
const logText = () => document.querySelector('[data-log]').textContent;

assert.ok(button, 'the select-all control is mounted');
assert.equal(button.hidden, false);
assert.equal(button.textContent, 'select all (3)', 'watch, play and claim are the visible supported quests');
assert.equal(button.getAttribute('aria-pressed'), 'false');
assert.equal(button.getAttribute('aria-label'), 'Select the 3 visible quests');
assert.equal(button.title, 'Tick every visible quest the script can drive');

// The harness starts with one quest selected, so the first press ticks the rest.
assert.equal(api.state.selected.has('watch'), true);
assert.equal(api.state.selected.has('play'), false);
button.click();
assert.equal(api.state.selected.has('watch'), true);
assert.equal(api.state.selected.has('play'), true, 'the unselected visible quest is ticked');
assert.equal(api.state.selected.has('claim'), true, 'a ready quest is ticked too');
assert.equal(button.textContent, 'clear (3)');
assert.equal(button.getAttribute('aria-pressed'), 'true');
assert.equal(button.getAttribute('aria-label'), 'Clear the 3 visible quests');
assert.equal(button.title, 'Untick every visible quest');
assert.equal(context.localStorage.getItem('dqc-opted-out'), null, 'without an account the opt-out set is not stored');
assert.match(logText(), /selected 3 quests/);
assert.equal(document.querySelector('.dqc-card[data-quest="watch"] .dqc-pill').textContent, 'RUNNING');

button.click();
assert.equal(api.state.selected.size, 0, 'no visible quest stays selected');
assert.equal(api.state.optedOut.has('watch'), true, 'the cleared quest is remembered as opted out');
assert.equal(button.textContent, 'select all (3)');
assert.match(logText(), /cleared 3 quests/);
assert.equal(document.querySelector('.dqc-card[data-quest="watch"] .dqc-pill').textContent, 'QUEUE', 'the cleared quest stops running');

// A narrower filter counts and selects only what is visible.
document.querySelector('[data-filter="waiting"]').click();
assert.equal(button.textContent, 'select all (2)', 'voice needs a call and is not selectable, watch and play are');
assert.equal(button.getAttribute('aria-label'), 'Select the 2 visible quests');
button.click();
assert.equal(api.state.selected.has('watch'), true);
assert.equal(api.state.selected.has('play'), true);
assert.equal(api.state.selected.has('voice'), false);
assert.equal(button.textContent, 'clear (1)', 'the running watch quest leaves the waiting filter once it is selected');
button.click();
assert.equal(api.state.selected.has('play'), false);
assert.equal(api.state.selected.has('watch'), true);

// A filter with nothing selectable hides the control and the call is harmless.
document.querySelector('[data-filter="done"]').click();
assert.equal(button.hidden, true);
assert.equal(button.textContent, 'select all');
assert.equal(button.getAttribute('aria-label'), 'No quest to select here');
api.toggleSelectVisible();
assert.match(logText(), /no quest to select here/);
document.querySelector('[data-filter="all"]').click();
assert.equal(button.hidden, false);

// With every visible quest already selected a fresh click clears them in one go.
api.state.selected.add('watch');
api.state.selected.add('play');
api.state.selected.add('claim');
api.render();
assert.equal(button.textContent, 'clear (3)');
button.click();
assert.equal(api.state.selected.size, 0);

// The opt-out list is saved under the account key and follows a switch.
api.state.mods = { userStore: { getCurrentUser: () => ({ id: 's1' }) } };
button.click();
assert.equal(api.state.selected.has('watch'), true);
assert.equal(api.state.selected.has('play'), true);
assert.equal(JSON.parse(context.localStorage.getItem('dqc-opted-out:s1')).length, 0);
button.click();
assert.deepEqual(JSON.parse(context.localStorage.getItem('dqc-opted-out:s1')).sort(), ['claim', 'play', 'watch']);
api.state.mods = { userStore: { getCurrentUser: () => ({ id: 's2' }) } };
api.render();
assert.equal(button.textContent, 'select all (3)', 'the second account starts with its own selection');
api.state.mods = { userStore: { getCurrentUser: () => ({ id: 's1' }) } };
api.render();
assert.equal(button.getAttribute('aria-pressed'), 'false');
assert.equal(QUESTS.length, 5);

// Ticking a card checkbox re-renders the card and the pill at once.
const listNode = document.querySelector('[data-list]');
const pick = document.querySelector('.dqc-pick[data-id="play"]');
assert.equal(pick.hasAttribute('checked'), false);
pick.checked = true;
for (const handler of listNode.listeners.get('change') || []) handler({ target: pick });
assert.equal(api.state.selected.has('play'), true, 'the checkbox change selects the quest');
assert.equal(document.querySelector('.dqc-card[data-quest="play"] .dqc-pick').hasAttribute('checked'), true, 'the re-rendered card keeps the tick');
assert.equal(document.querySelector('.dqc-card[data-quest="play"] .dqc-pill').getAttribute('title'), 'Pause this quest', 'the pill updates without waiting for the next tick');

console.log('select all: ticks and clears visible supported quests, counts, logs and saves per account');
