'use strict';

// The panel ships dark. One switch moves to the light theme and the choice is
// stored, so a reload keeps it. This reads the shipped source and the CSS the
// harness really mounts.
const assert = require('node:assert/strict');
const { loadPanel, css } = require('./panel-harness');

const { document } = loadPanel();
const sheet = css(document);
const panel = document.querySelector('#dqc-panel');
const button = document.querySelector('#dqc-theme');

assert.equal(panel.getAttribute('data-theme'), 'dark', 'no saved choice: the panel is dark');
assert.match(sheet, /#dqc-panel\{--ink:[^}]*--bg:#141610/, 'the default palette is the dark one');
assert.match(sheet, /#dqc-panel\[data-theme=light\]\{--ink:#1f2219/, 'the light palette exists behind one attribute');
assert.match(sheet, /#dqc-panel,#dqc-bubble\{transition:opacity 160ms/, 'the theme change fades instead of jumping');
assert.match(sheet, /prefers-reduced-motion:reduce\)\{#dqc-panel/, 'the fade respects reduce motion');
assert.doesNotMatch(sheet, /text-transform:uppercase/, 'every panel label is lowercase');

button.click();
assert.equal(panel.getAttribute('data-theme'), 'light', 'one click switches to light');
assert.equal(button.textContent, 'dark', 'the toggle now offers dark');
assert.equal(button.getAttribute('aria-pressed'), 'true');
button.click();
assert.equal(panel.getAttribute('data-theme'), 'dark', 'a second click returns to dark');
assert.equal(button.getAttribute('aria-pressed'), 'false');

console.log('panel theme: dark first, one stored switch, lowercase labels');
