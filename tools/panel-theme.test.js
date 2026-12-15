'use strict';

// The panel ships dark. One switch cycles dark -> light -> rgb and the choice
// is stored, so a reload keeps it. The RGB skin animates one registered hue
// that drives the accent, the title and the frame. This reads the shipped
// source and the CSS the harness really mounts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel, css, QUESTS } = require('./panel-harness');

const { document } = loadPanel();
const sheet = css(document);
const panel = document.querySelector('#dqc-panel');
const button = document.querySelector('#dqc-theme');
const source = fs.readFileSync(path.join(__dirname, '..', 'src', '30-panel.js'), 'utf8');

assert.equal(panel.getAttribute('data-theme'), 'dark', 'no saved choice: the panel is dark');
assert.match(sheet, /#dqc-panel\{--ink:[^}]*--bg:#141610/, 'the default palette is the dark one');
assert.match(sheet, /#dqc-panel\[data-theme=light\]\{--ink:#1f2219/, 'the light palette exists behind one attribute');
assert.match(sheet, /#dqc-panel\[data-theme=rgb\]\{[^}]*--acc:hsl\(var\(--dqc-hue\)/, 'the rgb palette follows one hue');
assert.match(sheet, /#dqc-panel\[data-theme=rgb\]\{[^}]*--line:hsl\(var\(--dqc-hue\)/, 'the frame follows the hue');
assert.match(sheet, /#dqc-panel\[data-theme=rgb\]\{[^}]*animation:dqc-hue 9s linear infinite/, 'the rgb hue animates');
assert.match(sheet, /@keyframes dqc-hue\{from\{--dqc-hue:0\}to\{--dqc-hue:360\}\}/, 'the hue runs the full circle');
assert.match(sheet, /#dqc-panel\[data-theme=rgb\] #dqc-title,#dqc-panel\[data-theme=rgb\] \.dqc-focus-kicker\{color:var\(--acc\)\}/, 'the title and kicker follow the hue');
assert.match(sheet, /#dqc-bubble\[data-theme=rgb\]\{[^}]*animation:dqc-hue 9s linear infinite/, 'the chip follows the hue too');
assert.match(sheet, /@media\(prefers-reduced-motion:reduce\)\{#dqc-panel\[data-theme=rgb\],#dqc-bubble\[data-theme=rgb\]\{animation:none;--dqc-hue:95\}\}/, 'reduce motion freezes the hue');
assert.match(source, /window\.CSS\.registerProperty\(\{ name: '--dqc-hue', syntax: '<number>'/, 'the hue property is registered for interpolation');
assert.match(sheet, /#dqc-panel,#dqc-bubble\{transition:opacity 160ms/, 'the theme change fades instead of jumping');
assert.match(sheet, /prefers-reduced-motion:reduce\)\{#dqc-panel/, 'the fade respects reduce motion');
assert.doesNotMatch(sheet, /text-transform:uppercase/, 'every panel label is lowercase');
assert.doesNotMatch(sheet, /gradient\(|drop-shadow|text-shadow/, 'no gradients or glows');

button.click();
assert.equal(panel.getAttribute('data-theme'), 'light', 'one click switches to light');
assert.equal(button.textContent, 'rgb', 'the toggle now offers rgb');
assert.equal(button.getAttribute('aria-pressed'), 'true');
button.click();
assert.equal(panel.getAttribute('data-theme'), 'rgb', 'the second click switches to rgb');
assert.equal(button.textContent, 'dark', 'the toggle now offers dark');
assert.equal(button.getAttribute('aria-pressed'), 'true');
button.click();
assert.equal(panel.getAttribute('data-theme'), 'dark', 'a third click returns to dark');
assert.equal(button.textContent, 'light');
assert.equal(button.getAttribute('aria-pressed'), 'false');

// A saved rgb value survives a new mount; an unknown saved value falls back to dark.
const saved = loadPanel(QUESTS, { theme: 'rgb' });
assert.equal(saved.document.querySelector('#dqc-panel').getAttribute('data-theme'), 'rgb', 'a saved rgb theme is restored');
assert.equal(saved.document.querySelector('#dqc-theme').textContent, 'dark');
const junk = loadPanel(QUESTS, { theme: 'neon' });
assert.equal(junk.document.querySelector('#dqc-panel').getAttribute('data-theme'), 'dark', 'an unknown stored value stays dark');

console.log('panel theme: dark first, dark -> light -> rgb cycle, animated hue, reduce motion frozen');
