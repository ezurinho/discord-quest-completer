'use strict';

// 4.26.0: copy debug — one plain-text block for a bug report from the footer:
// version, page, mode, theme, density, pace, run state, quest counts by lane,
// lanes in use, read state, journal counts and the last 20 log lines.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel, QUESTS } = require('./panel-harness');
const { version } = require('../package.json');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

(async () => {
  const panel = loadPanel(QUESTS);
  const { document, api, clipboard } = panel;

  const button = document.querySelector('[data-copy-debug]');
  assert.ok(button, 'the copy debug control exists');
  assert.equal(button.textContent, 'copy debug');
  assert.equal(button.getAttribute('role'), 'button');
  assert.equal(button.getAttribute('tabindex'), '0');
  assert.equal(document.querySelector('#dqc-foot span:last-child').textContent, 'Ctrl+Shift+I to reopen', 'the reopen hint stays the last footer child');

  const before = api.state.lines.length;
  const text = api.debugText();
  const lines = text.split('\n');
  assert.equal(lines[0], 'quest completer v' + version + ' · debug');
  assert.equal(lines[1], 'page: /channels/@me/1001 · mode: simple · theme: dark · density: roomy · pace: normal');
  assert.match(lines[2], /^run: on · quests: 5 · done \d+ · ready \d+ · running \d+ · waiting \d+$/);
  assert.match(lines[3], /^lanes: video 0\/1 · game \d+\/1 · paused 0$/);
  assert.equal(lines[4], 'read: ok · journal: done 0 · skipped 0 · failed 1');
  assert.match(lines[5], /^log \(\d+\):$/);
  assert.ok(lines.slice(6).some((line) => line.includes('Quest Completer ' + version + ' ready · press Start')), 'the log tail is included');
  assert.ok(lines.length - 6 <= 20, 'at most the last 20 log lines leave');
  assert.ok(!/token|cookie|Authorization/i.test(text), 'no private field in the debug block');

  button.click();
  await sleep(5);
  assert.equal(clipboard.length, 1);
  assert.equal(clipboard[0], text);
  assert.ok(api.state.lines.some((line) => line.text === 'Debug info copied to the clipboard: v' + version + ' · ' + (api.state.lines.length - 1) + ' log lines'));

  // Keyboard Enter copies a fresh block, which now carries that log line too.
  button.lastListener = null;
  for (const handler of button.listeners.get('keydown') || []) handler({ key: 'Enter', preventDefault() {} });
  await sleep(5);
  assert.equal(clipboard.length, 2);
  assert.equal(clipboard[1].split('\n').slice(0, 5).join('\n'), lines.slice(0, 5).join('\n'), 'the second copy keeps the same head');
  assert.ok(clipboard[1].includes('Debug info copied to the clipboard: v' + version), 'the second copy includes the first copy log line');

  // More than 20 log lines: the oldest are left out.
  for (let i = 0; i < 30; i += 1) api.state.lines.push({ text: 'filler ' + i, kind: '' });
  const capped = api.debugText().split('\n').slice(6);
  assert.equal(capped.length, 20, 'the tail is capped at 20 lines');
  assert.ok(capped[capped.length - 1].includes('filler 29'));
  assert.ok(!capped.some((line) => line.includes('filler 0')));

  // Wiring in the artifact: the footer span, the two functions and the handler.
  const source = fs.readFileSync(path.join(__dirname, '..', 'discord-quest-completer.js'), 'utf8');
  assert.match(source, /data-copy-debug role="button"/);
  assert.ok(source.includes('function debugText()'));
  assert.ok(source.includes('async function copyDebug()'));
  assert.ok(source.includes("panel.querySelector('[data-copy-debug]')"));

  console.log('round426 ok');
})();
