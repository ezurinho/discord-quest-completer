'use strict';

/*
 * The screenshot tool needs Playwright. When it is missing, the tool must name
 * the two commands that install it. The old hint said npm ci, which never
 * installed Playwright, so the reader got the same error again.
 *
 * This check reads the file as text. It does not load Playwright, so it runs on
 * a machine without a browser.
 *
 *   node tools/panel-shot.test.js
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const shot = fs.readFileSync(path.join(root, 'tools/panel-shot.js'), 'utf8');

assert.match(shot, /npm i --no-save playwright/, 'the message names the install command');
assert.match(shot, /npx playwright install chromium/, 'the message names the browser install');

console.log('panel shot: install hint names the working command');
