'use strict';

// Copy plan writes only the visible quests as a plain checklist, so the
// state/pin/hidden/reward filters shape what gets pasted.
const assert = require('node:assert/strict');
const { loadPanel, QUESTS } = require('./panel-harness');
const { version } = require('../package.json');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

(async () => {
  const panel = loadPanel(QUESTS);
  const { document, api, clipboard } = panel;
  const button = document.querySelector('[data-copy-plan]');
  assert.ok(button, 'the copy plan control exists');
  assert.equal(button.textContent, 'copy plan');
  assert.equal(button.getAttribute('role'), 'button');
  assert.equal(button.getAttribute('tabindex'), '0');

  const text = api.planText();
  const lines = text.split('\n');
  assert.equal(lines[0], 'quest plan v' + version + ' · 5 visible');
  assert.equal(lines[1], '[*] Watch a video for 5 minutes · ready · 100% · 10 Orbs · ends in 12h');
  assert.match(lines[2], /^\[ \] Watch 15 minutes of a partnered streamer broadcast · running · 40% · 15 Orbs · ends in \d+h$/);
  assert.match(lines[3], /^\[ \] Play a game on your desktop for 30 minutes · waiting · 0% · 30 Orbs · ends in \d+h$/);
  assert.equal(lines[4], '[ ] Complete a quest in a voice channel · waiting · 0% · 20 Orbs');
  assert.equal(lines[5], '[x] Send a message in a server · claimed · 100% · 25 Orbs');
  assert.equal(lines.length, 6);

  button.click();
  await sleep(5);
  assert.equal(clipboard.length, 1);
  assert.equal(clipboard[0], text);
  assert.ok(api.state.lines.some((line) => line.text === 'Plan copied to the clipboard: 5 visible quests'));

  // Hidden quests leave the plan and the header names the hidden count.
  api.toggleHidden('voice');
  const hiddenText = api.planText();
  assert.equal(hiddenText.split('\n')[0], 'quest plan v' + version + ' · 4 visible · 1 hidden');
  assert.doesNotMatch(hiddenText, /voice channel/);

  // A pinned filter narrows the plan to that pinned quest.
  api.togglePinned('play');
  document.querySelector('[data-filter="pinned"]').click();
  assert.equal(
    api.planText(),
    'quest plan v' + version + ' · 1 visible · 1 hidden\n[ ] Play a game on your desktop for 30 minutes · waiting · 0% · 30 Orbs · ends in 48h',
  );
  document.querySelector('[data-filter="all"]').click();

  // Reward filter orbs keeps every paying quest; the other mode leaves none.
  document.querySelector('[data-reward-filter]').click();
  assert.equal(api.planText().split('\n').length, 5, '4 visible plus the header');
  document.querySelector('[data-reward-filter]').click();
  assert.equal(api.planText(), 'quest plan v' + version + ' · 0 visible · 1 hidden');
  document.querySelector('[data-reward-filter]').click();
  assert.equal(api.planText().split('\n').length, 5);

  // Keyboard Enter on the footer control copies the same plan.
  const before = clipboard.length;
  for (const handler of button.listeners.get('keydown') || []) handler({ key: 'Enter', preventDefault() {} });
  await sleep(5);
  assert.equal(clipboard.length, before + 1);
  assert.equal(clipboard[clipboard.length - 1], api.planText());

  // Empty visible list still produces a valid header.
  const empty = loadPanel([]);
  assert.equal(empty.api.planText(), 'quest plan v' + version + ' · 0 visible');
  empty.document.querySelector('[data-copy-plan]').click();
  await sleep(5);
  assert.equal(empty.clipboard[0], 'quest plan v' + version + ' · 0 visible');
  assert.ok(empty.api.state.lines.some((line) => /Plan copied to the clipboard: 0 visible quests/.test(line.text)));

  // Clipboard failures log a clear fallback with the count.
  const blocked = loadPanel(QUESTS);
  blocked.context.navigator = { clipboard: { writeText: async () => { throw new Error('denied'); } } };
  await blocked.api.copyPlan();
  assert.ok(blocked.api.state.lines.some((line) => /Clipboard unavailable; the visible plan has 5 quests/.test(line.text)));

  console.log('copy plan: visible-only checklist, filters, keyboard, empty and blocked clipboard');
})();
