'use strict';

// Package the console build for Tampermonkey without a second copy of the
// work code: the userscript is the metadata, the same IIFE, and a small shell
// that makes the panel compact and keeps it inside the viewport.
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const consoleFile = path.join(root, 'discord-quest-completer.js');
const artifact = path.join(root, 'discord-quest-completer.user.js');
const shell = fs.readFileSync(path.join(__dirname, 'userscript-shell.js'), 'utf8').replace(/\r\n/g, '\n');

const metadata = [
  '// ==UserScript==',
  '// @name         quest completer',
  '// @namespace    https://github.com/ezurinho/discord-quest-completer',
  '// @version      ' + pkg.version,
  '// @description  run discord quests from the discord web app with your own session',
  '// @author       ezurinho',
  '// @homepageURL  https://github.com/ezurinho/discord-quest-completer',
  '// @updateURL    https://github.com/ezurinho/discord-quest-completer/releases/latest/download/discord-quest-completer.user.js',
  '// @downloadURL  https://github.com/ezurinho/discord-quest-completer/releases/latest/download/discord-quest-completer.user.js',
  '// @match        https://discord.com/app',
  '// @match        https://discord.com/app/*',
  '// @match        https://discord.com/channels/*',
  '// @match        https://discord.com/quest-home*',
  '// @run-at       document-idle',
  '// @grant        none',
  '// @noframes',
  '// ==/UserScript==',
].join('\n');

if (!fs.existsSync(consoleFile)) {
  console.error('userscript: build the console file first (npm run build)');
  process.exit(1);
}

const banner = '/* Discord Quest Completer ' + pkg.version + ' — Tampermonkey userscript for discord.com/app.\n'
  + ' * Uses the session already open in the browser; it never asks for a token.\n'
  + ' * Automating your account against Discord\'s Terms of Service is your risk. */';
const body = fs.readFileSync(consoleFile, 'utf8')
  .replace(/\r\n/g, '\n')
  // The console banner names the paste flow; the userscript has its own way in.
  .replace(/\/\* Discord Quest Completer[\s\S]*?\*\//, banner);
const built = metadata + '\n\n' + body.replace(/\n*$/, '\n') + '\n' + shell;

if (process.argv.includes('--check')) {
  const current = fs.existsSync(artifact)
    ? fs.readFileSync(artifact, 'utf8').replace(/\r\n/g, '\n')
    : '';
  if (current !== built) {
    console.error('userscript: discord-quest-completer.user.js is out of sync; run npm run build');
    process.exit(1);
  }
  console.log('userscript: artifact in sync');
} else {
  fs.writeFileSync(artifact, built);
  console.log('userscript: wrote discord-quest-completer.user.js');
}
