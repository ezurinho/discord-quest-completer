'use strict';

// 4.12.0: Simple is the default panel, Advanced shows every control and stat,
// and the choice is remembered. The update link only shows when a newer
// release really exists; up to date or a failed check keeps it hidden.
const assert = require('node:assert/strict');
const { loadPanel, css, QUESTS } = require('./panel-harness');

const first = loadPanel();
const panel = first.document.querySelector('#dqc-panel');
const modeButton = first.document.querySelector('#dqc-mode');
const sheet = css(first.document);

assert.equal(panel.getAttribute('data-mode'), 'simple', 'the panel starts in Simple');
assert.equal(modeButton.textContent, 'advanced', 'the toggle names the mode it switches to');
assert.equal(modeButton.getAttribute('aria-pressed'), 'false');
assert.match(sheet, /#dqc-panel\[data-mode=simple\] #dqc-chart,#dqc-panel\[data-mode=simple\] #dqc-log,#dqc-panel\[data-mode=simple\] #dqc-queue\{display:none\}/, 'Simple hides the chart, the log and the queue');
assert.match(sheet, /#dqc-panel\[data-mode=simple\] #dqc-copy,#dqc-panel\[data-mode=simple\] #dqc-diag\{display:none\}/, 'Simple hides the debug buttons');
assert.match(sheet, /#dqc-panel\[data-mode=simple\] #dqc-foot \[data-timeleft\],#dqc-panel\[data-mode=simple\] #dqc-foot \[data-history\],#dqc-panel\[data-mode=simple\] #dqc-foot \[data-orbtoday\],#dqc-panel\[data-mode=simple\] #dqc-foot \[data-streak\],#dqc-panel\[data-mode=simple\] #dqc-foot \[data-orbsleft\],#dqc-panel\[data-mode=simple\] #dqc-foot \[data-helpline\],#dqc-panel\[data-mode=simple\] #dqc-foot \[data-balance\]\{display:none\}/, 'Simple hides the extra stats');
assert.ok(!/data-mode=simple\] #dqc-foot \[data-count\]/.test(sheet), 'Simple keeps the count line');
assert.ok(!/data-mode=simple\] #dqc-foot \[data-next-deadline\]/.test(sheet), 'Simple keeps the next deadline');
assert.ok(!/data-mode=simple\] #dqc-foot \[data-split\]/.test(sheet), 'Simple keeps the pending and claimed line');
assert.ok(!/data-mode=simple\] #dqc-foot \[data-ready\]/.test(sheet), 'Simple keeps the ready to claim line');
assert.match(sheet, /#dqc-panel\[data-mode=advanced\] #dqc-chart\{animation:dqc-rise 160ms ease-out both\}/, 'Advanced rises in with a short animation');
assert.match(sheet, /prefers-reduced-motion:reduce\)\{#dqc-panel\[data-mode=advanced\] #dqc-chart\{animation:none\}\}/, 'reduce motion turns the rise off');

modeButton.click();
assert.equal(panel.getAttribute('data-mode'), 'advanced', 'one click switches to Advanced');
assert.equal(modeButton.textContent, 'simple', 'the toggle now offers Simple');
assert.equal(modeButton.getAttribute('aria-pressed'), 'true');
assert.equal(first.context.localStorage.getItem('dqc-mode'), 'advanced', 'the choice is stored');

modeButton.click();
assert.equal(panel.getAttribute('data-mode'), 'simple', 'a second click returns to Simple');
assert.equal(first.context.localStorage.getItem('dqc-mode'), 'simple');

// A saved Advanced choice survives a new mount; junk falls back to Simple.
const saved = loadPanel(QUESTS, { store: { 'dqc-mode': 'advanced' } });
assert.equal(saved.document.querySelector('#dqc-panel').getAttribute('data-mode'), 'advanced', 'a saved Advanced mode is restored');
assert.equal(saved.document.querySelector('#dqc-mode').textContent, 'simple');
const junk = loadPanel(QUESTS, { store: { 'dqc-mode': 'neon' } });
assert.equal(junk.document.querySelector('#dqc-panel').getAttribute('data-mode'), 'simple', 'an unknown saved value stays Simple');

// Update link: hidden when the check fails, hidden when up to date, shown only for a newer tag.
const offline = loadPanel();
assert.equal(offline.document.querySelector('#dqc-upd').hidden, true, 'a failed check keeps the update link hidden');
assert.equal(offline.document.querySelector('#dqc-upd-note').hidden, true);

const same = loadPanel(QUESTS, { release: '4.11.0' });
assert.equal(same.document.querySelector('#dqc-upd').hidden, true, 'an older or equal release keeps the update link hidden');

(async () => {
  const newer = loadPanel(QUESTS, { release: '9.9.9', notes: '- A new thing\n- Another thing' });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(newer.document.querySelector('#dqc-upd').hidden, false, 'a newer release shows the update link');
  assert.match(newer.document.querySelector('#dqc-upd').textContent, /update v9\.9\.9/);
  console.log('mode and update: Simple default, Advanced remembered, update only when newer');
})().catch((err) => { console.error(err); process.exit(1); });
