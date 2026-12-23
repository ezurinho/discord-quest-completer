'use strict';

// UI pass: the Quest Log skin, the scroll area, the footer layout, the state
// classes, the header labels and the contrast of the main text pairs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel, css } = require('./panel-harness');

const root = path.resolve(__dirname, '..');
const { document } = loadPanel();
const sheet = css(document);
const panel = document.querySelector('#dqc-panel');

// The middle of the panel scrolls as one column.
const scroll = document.querySelector('#dqc-scroll');
assert.ok(scroll, 'the panel has a scroll area');
assert.deepEqual(scroll.children.map((node) => node.id), ['dqc-chart', 'dqc-queue', 'dqc-body', 'dqc-log'], 'chart, queue, list and log share one scroll area');
assert.equal(document.querySelector('#dqc-doctor').parentNode, panel, 'the doctor stays on the panel');
assert.equal(document.querySelector('#dqc-prefs').parentNode, panel, 'prefs stays on the panel');
assert.equal(document.querySelector('#dqc-foot').parentNode, panel, 'the footer stays on the panel');

// CSS: scroll area, list padding, footer columns, tools row and focus ring.
assert.match(sheet, /#dqc-scroll\{[^}]*overflow-y:auto/);
assert.match(sheet, /#dqc-body\{display:contents\}/);
assert.match(sheet, /#dqc-body>\[data-list\]\{display:block;padding:2px 12px 4px\}/);
assert.match(sheet, /#dqc-foot \[data-count\]\{order:1;flex:1 1 100%/);
assert.match(sheet, /#dqc-foot \.dqc-next,#dqc-foot \[data-orbsleft\]\{order:2;flex:1 1 calc\(50% - 5px\)/);
assert.match(sheet, /#dqc-tools\{order:3;flex:1 1 100%;display:flex;flex-wrap:nowrap;gap:4px;overflow-x:auto/);
assert.match(sheet, /#dqc-tools \[data-lanes\]\{color:var\(--acc\)/);
assert.match(sheet, /#dqc-foot \[data-keys\]\{order:3;flex:0 0 auto/);
assert.match(sheet, /#dqc-foot>span:last-child\{order:6/);
assert.match(sheet, /#dqc-panel :focus-visible,#dqc-bubble:focus-visible\{outline:2px solid var\(--acc\);outline-offset:2px\}/);

// Footer structure: stats are direct children, tools sit in one row, reopen is last.
const foot = document.querySelector('#dqc-foot');
for (const name of ['data-count', 'data-next-deadline', 'data-closing', 'data-split', 'data-timeleft', 'data-history', 'data-orbtoday', 'data-streak', 'data-orbsleft', 'data-helpline', 'data-ready', 'data-balance']) {
  const node = foot.children.find((child) => child.hasAttribute(name));
  assert.ok(node, name + ' is a direct child of the footer');
}
const tools = document.querySelector('#dqc-tools');
assert.equal(tools.parentNode, foot, 'the tools row is a direct child of the footer');
assert.equal(tools.querySelectorAll('[role="button"]').length, 14, 'fourteen role=button tools sit in the row');
assert.equal(tools.querySelector('[data-hide-activity]').getAttribute('aria-pressed'), 'false', 'the hide activity tool starts off');
assert.equal(tools.querySelector('[data-prefs]').tagName, 'BUTTON', 'prefs is a native button');
assert.equal(foot.children[foot.children.length - 1].textContent, 'Ctrl+Shift+I to reopen', 'the reopen hint is the last footer child');
assert.equal(document.querySelector('[data-keys]').textContent, 'keys', 'the keys control keeps its label');
assert.equal(document.querySelector('#dqc-keys').hidden, true, 'the keys help starts hidden');

// State classes and data attributes.
const claimCard = document.querySelector('.dqc-card[data-quest="claim"]');
assert.ok(claimCard.classList.contains('ready'), 'a quest ready to claim gets the ready class');
const doneCard = document.querySelector('.dqc-card[data-quest="done"]');
assert.ok(doneCard.classList.contains('done'), 'a completed card keeps the done class');
assert.equal(document.querySelector('[data-orbtoday]').getAttribute('data-orbs'), '0', 'today orbs carries its count');
assert.equal(document.querySelector('[data-streak]').getAttribute('data-days'), '0', 'streak carries its days');
assert.match(document.querySelector('[data-ready]').getAttribute('data-ready-count'), /^\d+$/, 'ready line carries its count');

// Header labels and the theme and mode labels follow the next choice.
assert.equal(document.querySelector('#dqc-start').getAttribute('aria-label'), 'Start the run');
assert.equal(document.querySelector('#dqc-stop').getAttribute('aria-label'), 'Stop the run');
assert.equal(document.querySelector('#dqc-copy').getAttribute('aria-label'), 'Copy the quest journal to the clipboard');
assert.equal(document.querySelector('#dqc-theme').getAttribute('aria-label'), 'Switch to the light theme');
assert.equal(document.querySelector('#dqc-mode').getAttribute('aria-label'), 'Switch to Advanced: every control and stat');
document.querySelector('#dqc-theme').click();
assert.equal(document.querySelector('#dqc-theme').getAttribute('aria-label'), 'Switch to the rgb theme');
document.querySelector('#dqc-mode').click();
assert.equal(document.querySelector('#dqc-mode').getAttribute('aria-label'), 'Switch to Simple: the essentials only');

// The bubble chip has its own tokens in every theme, and Stop is readable in light.
assert.match(sheet, /#dqc-bubble\{--line:#2a3647;--raise:#151c26;--ink:#edf2f8;--acc:#5ad1c0/);
assert.match(sheet, /#dqc-bubble\[data-theme=light\]\{--line:#d3dbe5;--raise:#ffffff;--ink:#17212d;--acc:#0f766e/);
assert.match(sheet, /#dqc-bubble\[data-theme=rgb\]\{[^}]*background:var\(--raise\);border-color:var\(--acc\);color:var\(--acc\)/);
assert.match(sheet, /#dqc-stop\{background:transparent;border-color:var\(--line\);color:var\(--ink\)\}/);
assert.match(sheet, /#dqc-stop:not\(:disabled\)\{background:var\(--red-bg\);border-color:var\(--red\);color:var\(--red\)\}/);
assert.match(sheet, /#dqc-panel\[data-theme=light\] #dqc-start:disabled\{background:var\(--acc-bg\);border-color:var\(--acc\);color:var\(--acc\)\}/);

// Motion: the pulse exists and reduce motion turns every animation off.
assert.match(sheet, /@keyframes dqc-pulse\{0%,100%\{opacity:1\}50%\{opacity:\.35\}\}/);
assert.match(sheet, /@media\(prefers-reduced-motion:reduce\)\{#dqc-panel,#dqc-panel \*,#dqc-bubble\{animation:none!important;transition:none!important\}\}/);

// Contrast of the main text pairs (WCAG AA needs 4.5:1 for small text).
function lum(hex) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16 & 255, n >> 8 & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a, b) {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
const pairs = [
  ['#edf2f8', '#0f141b'], ['#a7b4c6', '#0f141b'], ['#7e8da2', '#0f141b'], ['#7e8da2', '#18212d'],
  ['#17212d', '#f3f5f8'], ['#4b5a6d', '#f3f5f8'], ['#5c6c80', '#f3f5f8'], ['#5c6c80', '#ffffff'],
  ['#04211d', '#5ad1c0'], ['#ffffff', '#0f766e'], ['#1d1404', '#f0bd63'], ['#ffffff', '#946200'],
];
for (const [fg, bg] of pairs) {
  assert.ok(ratio(fg, bg) >= 4.5, fg + ' on ' + bg + ' is ' + ratio(fg, bg).toFixed(2));
}

// Docs: the UI note exists and the map names the scroll area.
const uiDoc = fs.readFileSync(path.join(root, 'docs', 'UI.md'), 'utf8');
assert.match(uiDoc, /Quest Log/);
assert.match(uiDoc, /#dqc-scroll/);
const map = fs.readFileSync(path.join(root, 'docs', 'PANEL-MAP.md'), 'utf8');
assert.match(map, /`#dqc-scroll`/);
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
assert.match(readme, /Quest Log skin/);

console.log('ui pass: scroll area, footer layout, states, labels, contrast and docs pass');
