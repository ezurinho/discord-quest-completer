'use strict';

// Copy today writes the session plan for the active time budget: the order
// the budget card shows (nearest deadline first), fit or over on every quest,
// the totals, and a clear line when there is no budget or no timed quest.
const assert = require('node:assert/strict');
const { loadPanel, QUESTS } = require('./panel-harness');
const { version } = require('../package.json');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

(async () => {
  // No budget: the footer button explains what to do instead of inventing one.
  const off = loadPanel(QUESTS);
  assert.equal(off.api.dayText(), ['quest completer v' + version + ' · today', 'no budget set · pick a budget in the footer to get the order for today', 'timed quests in view: Watch 15 minutes of a partnered streamer broadcast · 9m; Play a game on your desktop for 30 minutes · 30m'].join(String.fromCharCode(10)));

  // 60 minutes: both timed quests fit; the order is nearest deadline first.
  const panel = loadPanel(QUESTS, { store: { 'dqc-budget': '60' } });
  const { document, api, clipboard } = panel;
  const button = document.querySelector('[data-copy-day]');
  assert.ok(button, 'the copy today control exists');
  assert.equal(button.textContent, 'copy today');
  assert.equal(button.getAttribute('role'), 'button');
  assert.equal(button.getAttribute('tabindex'), '0');

  const text = api.dayText();
  const lines = text.split('\n');
  assert.equal(lines[0], 'quest completer v' + version + ' · today');
  assert.equal(lines[1], 'budget 1h · 2 fit · 0 over · 0 late · 39m of 39m');
  assert.equal(lines[2], 'order: nearest deadline first');
  assert.match(lines[3], /^1\. \[fit\] Watch 15 minutes of a partnered streamer broadcast · 9m$/);
  assert.match(lines[4], /^2\. \[fit\] Play a game on your desktop for 30 minutes · 30m$/);
  assert.equal(lines.length, 5);

  button.click();
  await sleep(5);
  assert.equal(clipboard.length, 1);
  assert.equal(clipboard[0], text);
  assert.ok(api.state.lines.some((line) => line.text === 'Today plan copied to the clipboard: 2 quests'));

  // Keyboard Enter copies the same text.
  button.lastListener = null;
  for (const handler of button.listeners.get('keydown') || []) handler({ key: 'Enter', preventDefault() {} });
  await sleep(5);
  assert.equal(clipboard.length, 2);
  assert.equal(clipboard[1], text);

  // 30 minutes: the first fits, the second is over.
  const short = loadPanel(QUESTS, { store: { 'dqc-budget': '30' } });
  const shortLines = short.api.dayText().split('\n');
  assert.equal(shortLines[1], 'budget 30m · 1 fit · 1 over · 0 late · 9m of 39m');
  assert.match(shortLines[3], /^1\. \[fit\] /);
  assert.match(shortLines[4], /^2\. \[over\] /);

  // The budget card shows a copy this plan button that copies the same text.
  const planButton = short.document.querySelector('[data-budget-copy]');
  assert.ok(planButton, 'the budget card copy link exists');
  assert.equal(planButton.hidden, false);
  planButton.click();
  await sleep(5);
  assert.equal(short.clipboard[0], short.api.dayText());
  const offCopy = off.document.querySelector('[data-budget-copy]');
  assert.equal(offCopy.hidden, true, 'hidden while the budget is off');

  console.log('copy today: budget order, fit and over marks, button and keyboard');
})();
