'use strict';

// The userscript is the same work code as the console build, so this test
// checks the packaging: metadata for discord.com, no hand-typed token, and the
// packaged file still mounts, lists quests, preselects them and drives them.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { loadPanel, QUESTS } = require('./panel-harness');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'discord-quest-completer.user.js');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

function metadata(source) {
  const start = source.indexOf('// ==UserScript==');
  const end = source.indexOf('// ==/UserScript==');
  assert.ok(start === 0, 'the metadata block is the first thing in the file');
  assert.ok(end > start, 'the metadata block closes');
  return source.slice(start, end);
}

test('the userscript carries the discord match and no token', () => {
  const source = fs.readFileSync(FILE, 'utf8');
  const head = metadata(source);
  assert.match(head, /^\/\/ @name\s+quest completer$/m);
  assert.equal((/^\/\/ @version\s+(\S+)$/m.exec(head) || [])[1], pkg.version);
  assert.match(head, /^\/\/ @author\s+ezurinho$/m);
  // Tampermonkey checks the release asset and updates the script by itself.
  assert.match(head, /^\/\/ @updateURL\s+https:\/\/github\.com\/ezurinho\/discord-quest-completer\/releases\/latest\/download\/discord-quest-completer\.user\.js$/m);
  assert.match(head, /^\/\/ @downloadURL\s+https:\/\/github\.com\/ezurinho\/discord-quest-completer\/releases\/latest\/download\/discord-quest-completer\.user\.js$/m);
  // `/app*` also matched `/application...`: the app page and its children are
  // two exact globs, and `/channels/*` stays the second entry point.
  assert.match(head, /^\/\/ @match\s+https:\/\/discord\.com\/app$/m);
  assert.match(head, /^\/\/ @match\s+https:\/\/discord\.com\/app\/\*$/m);
  assert.doesNotMatch(head, /^\/\/ @match\s+https:\/\/discord\.com\/app\*$/m);
  assert.match(head, /^\/\/ @match\s+https:\/\/discord\.com\/channels\/\*$/m);
  assert.match(head, /^\/\/ @match\s+https:\/\/discord\.com\/quest-home\*$/m);
  assert.match(head, /^\/\/ @run-at\s+document-idle$/m);
  assert.match(head, /^\/\/ @grant\s+none$/m);
  assert.doesNotMatch(source, /@grant\s+GM_/);
  // The session comes from the page. A token in the file, a token prompt or a
  // bearer literal is exactly what this build must not have.
  assert.doesNotMatch(source, /localStorage\.getItem\(\s*['"]token/i);
  assert.doesNotMatch(source, /prompt\(\s*['"][^'"]*token/i);
  assert.doesNotMatch(source, /Bearer\s+[A-Za-z0-9._-]{20,}/);
  assert.match(source, /webpackChunkdiscord_app/, 'it reads the client modules');
});

test('the packaged file mounts the panel and lists the quests', () => {
  const source = fs.readFileSync(FILE, 'utf8');
  const { document, api } = loadPanel(QUESTS, {
    sourceText: source,
    filename: 'discord-quest-completer.user.js',
  });
  assert.ok(document.getElementById('dqc-panel'), 'the panel is in the page');
  assert.equal(api.state.quests.length, QUESTS.length);
  assert.ok(api.state.selected.size > 0, 'a supported quest is checked before Start');
  assert.ok(document.getElementById('dqc-start'), 'start is in the panel');
  // The shell makes the panel smaller and keeps the same content.
  const shell = document.head.children.find((node) => node.id === 'dqc-userscript-style');
  assert.ok(shell, 'the userscript shell is installed');
  assert.match(shell.textContent, /width:300px/);
  assert.match(shell.textContent, /top:56px;right:12px/);
  assert.match(shell.textContent, /max-width:calc\(100vw - 24px\)/);
  // The panel stops 220 px above the bottom: the message box stays clear
  // even in a short window, and the body scrolls instead.
  assert.match(shell.textContent, /max-height:min\(560px, calc\(100vh - 220px\)\)/);
  assert.match(shell.textContent, /text-transform:lowercase/);
  // The browser panel has no goal bars; progress is text.
  assert.match(shell.textContent, /#dqc-panel \.dqc-track\{display:none\}/);
  assert.match(shell.textContent, /#dqc-panel \.dqc-pill[^}]*#dqc-panel #dqc-queue[^}]*\{text-transform:lowercase\}/);
  assert.match(shell.textContent, /#dqc-panel #dqc-upd-note\{text-transform:lowercase\}/);
});

test('the update control opens the release page and has a changelog popover', () => {
  const source = fs.readFileSync(FILE, 'utf8');
  assert.match(source, /id="dqc-upd"[^>]*releases\/latest/);
  assert.match(source, /id="dqc-upd-note"/);
  assert.match(source, /#dqc-upd-note/);
  assert.match(source, /id="dqc-upd-open"[^>]*releases\/latest/);
  assert.doesNotMatch(source, /location\.reload\(/);
});

test('a newer release shows the update button and opens a short changelog popover', async () => {
  const source = fs.readFileSync(FILE, 'utf8');
  const { document } = loadPanel(QUESTS, {
    sourceText: source,
    filename: 'discord-quest-completer.user.js',
    release: '99.0.0',
    notes: '## What changed\n\n- keep the panel inside a narrow window\n- name the update\n- third line\n- fourth line\n',
  });
  await new Promise((resolve) => setTimeout(resolve, 5));
  const link = document.querySelector('#dqc-upd');
  const note = document.querySelector('#dqc-upd-note');
  assert.equal(link.hidden, false, 'the update button is visible');
  assert.equal(link.textContent, 'update v99.0.0');
  assert.equal(note.hidden, true, 'the changelog popover starts closed');
  assert.equal(link.getAttribute('aria-expanded'), 'false');
  link.click();
  assert.equal(note.hidden, false, 'a click opens the changelog popover');
  assert.equal(link.getAttribute('aria-expanded'), 'true');
  assert.equal(note.querySelector('[data-upd-ver]').textContent, 'v99.0.0 · what changed');
  const items = note.querySelectorAll('[data-upd-list] li').map((node) => node.textContent);
  assert.deepEqual(items, ['keep the panel inside a narrow window', 'name the update', 'third line'], 'up to three short lines');
  assert.doesNotMatch(items.join(' '), /What changed/, 'a heading is not the changelog line');
  assert.match(note.querySelector('#dqc-upd-open').getAttribute('href'), /releases\/tag\/v99\.0\.0$/);
  const panel = document.querySelector('#dqc-panel');
  for (const handler of panel.listeners.get('keydown') || []) handler({ key: 'Escape', preventDefault() {} });
  assert.equal(note.hidden, true, 'Escape closes the popover');
  assert.equal(link.getAttribute('aria-expanded'), 'false');
  link.click();
  assert.equal(note.hidden, false, 'a click opens it again');
  link.click();
  assert.equal(note.hidden, true, 'a second click closes it');
});

test('a release without bullets falls back to its first plain line', async () => {
  const source = fs.readFileSync(FILE, 'utf8');
  const { document } = loadPanel(QUESTS, {
    sourceText: source,
    filename: 'discord-quest-completer.user.js',
    release: '99.0.1',
    notes: '## Notes\n\nShort plain line here\n',
  });
  await new Promise((resolve) => setTimeout(resolve, 5));
  const items = document.querySelectorAll('#dqc-upd-note [data-upd-list] li').map((node) => node.textContent);
  assert.deepEqual(items, ['Short plain line here']);
});

test('the packaged file runs the same console smoke without a token', () => {
  const run = spawnSync(process.execPath, [path.join(__dirname, 'smoke.js'), '--userscript'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 60000,
  });
  assert.equal(run.status, 0, `smoke exit ${run.status}\n${run.stdout}\n${run.stderr}`);
  assert.match(run.stdout, /smoke\s+ok\s+(prototype|default)/);
});
