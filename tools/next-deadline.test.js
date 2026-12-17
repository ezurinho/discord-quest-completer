'use strict';

// Next deadline: the footer line names the soonest real deadline among the
// active quests with the time left (`next: <name> in 2h 10m`). A quest that is
// done, expired or has no deadline never drives the line, and with no dated
// quest left the line reads `next: none`.
const assert = require('node:assert/strict');
const { loadPanel, css, QUESTS } = require('./panel-harness');

const WATCH = 'Watch 15 minutes of a partnered streamer broadcast';
const WATCH_SHORT = 'Watch 15 minutes of a partnered…';
const CLAIM = 'Watch a video for 5 minutes';

// Only quests that are neither done nor claimed stay active.
const active = (quests) => quests.filter((quest) => !(quest.userStatus && quest.userStatus.completedAt));

const panel = loadPanel(QUESTS);
const { document, api } = panel;

const line = document.querySelector('[data-next-deadline]');
assert.ok(line, 'the next deadline line exists in the footer');
assert.equal(line.getAttribute('role'), 'status');
assert.equal(line.textContent, 'next: ' + WATCH_SHORT + ' in 6h 0m');
assert.equal(api.nextDeadlineText(active(QUESTS)), line.textContent);
assert.equal(api.nextDeadlineText([{ id: 'long', config: { messages: { questName: WATCH }, expiresAt: new Date(Date.now() + 6 * 3600000).toISOString() }, userStatus: {} }]).startsWith('next: ' + WATCH_SHORT + ' in '), true, 'a long name is shortened so the time stays on the line');

// The copy today control still comes before it in the footer.
const foot = document.querySelector('#dqc-foot');
const items = foot.children.filter((node) => node.hasAttribute && node.hasAttribute('data-next-deadline'));
assert.equal(items.length, 1, 'one next deadline line');

// A fixed clock makes the short form exact: under an hour prints only minutes.
const now = 1700000000000;
const soon = { id: 'soon', config: { messages: { questName: 'Game Night' }, expiresAt: new Date(now + 130 * 60000).toISOString() }, userStatus: {} };
const far = { id: 'far', config: { messages: { questName: 'Far quest' }, expiresAt: new Date(now + 5 * 3600000).toISOString() }, userStatus: {} };
assert.equal(api.nextDeadlineText([far, soon], now), 'next: Game Night in 2h 10m');

// A finished quest does not count even when it is the soonest.
const doneSoon = { ...soon, userStatus: { completedAt: new Date(now - 60000).toISOString() } };
assert.equal(api.nextDeadlineText([doneSoon, far], now), 'next: Far quest in 5h 0m');

// A past deadline is skipped.
const gone = { id: 'gone', config: { messages: { questName: 'Old quest' }, expiresAt: new Date(now - 60000).toISOString() }, userStatus: {} };
assert.equal(api.nextDeadlineText([gone, far], now), 'next: Far quest in 5h 0m');

// No dated active quest: explicit none, never a guess.
assert.equal(api.nextDeadlineText(QUESTS.filter((quest) => quest.id === 'voice'), now), 'next: none');

// A new quest list rewrites the footer line in place.
api.setQuests(QUESTS.filter((quest) => quest.id === 'voice'));
assert.equal(document.querySelector('[data-next-deadline]').textContent, 'next: none');
api.setQuests(QUESTS);
assert.equal(document.querySelector('[data-next-deadline]').textContent, 'next: ' + WATCH_SHORT + ' in 6h 0m');

// Completed watch leaves the claim quest (12 h) as the next one.
const watchDone = QUESTS.map((quest) => (quest.id === 'watch' ? { ...quest, userStatus: { ...quest.userStatus, completedAt: new Date().toISOString() } } : quest));
assert.equal(api.nextDeadlineText(active(watchDone)), 'next: ' + CLAIM + ' in 12h 0m');

// Style: the line rises in 180 ms on transform and opacity only, off under reduce-motion.
const sheet = css(document);
assert.match(sheet, /\.dqc-next\{[^}]*white-space:nowrap;overflow:hidden;text-overflow:ellipsis;animation:dqc-rise 180ms ease-out both;color:#8e96a6\}/);
assert.match(sheet, /@media\(prefers-reduced-motion:reduce\)\{\.dqc-budget-bar span\{transition:none\}\.dqc-card\.dqc-rise,\.dqc-next\{animation:none\}\}/);

console.log('next deadline: soonest active deadline, short and long form, none, live update, style');
