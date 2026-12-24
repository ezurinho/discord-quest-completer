'use strict';

// 4.54.0 UI/UX pass: Simple is truly simple, Advanced keeps every control,
// the panel has clear roles and labels, and the main screens share one look.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel, buildHtml, css, QUESTS } = require('./panel-harness');
const { version } = require('../package.json');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');

const panel = loadPanel(QUESTS);
const { document, api } = panel;
const sheet = css(document);

assert.equal(version, '4.54.0', 'the package carries the new version');

// ---- Simple is truly simple ------------------------------------------------
assert.match(sheet, /#dqc-panel\[data-mode=simple\] #dqc-stop:disabled\{display:none\}/, 'Simple hides the disabled Stop button');
assert.match(sheet, /#dqc-panel\[data-mode=simple\] \.dqc-card-pin,#dqc-panel\[data-mode=simple\] \.dqc-card-hide\{display:none\}/, 'Simple hides pin and hide on cards');
assert.match(sheet, /#dqc-panel\[data-mode=simple\] #dqc-foot \[data-closing\]\[data-soon="0"\],#dqc-panel\[data-mode=simple\] #dqc-foot \[data-ready-count="0"\],#dqc-panel\[data-mode=simple\] #dqc-foot \[data-none="1"\]\{display:none\}/, 'Simple hides empty closing, ready and next lines');
assert.match(sheet, /#dqc-panel\[data-mode=simple\] #dqc-chart,#dqc-panel\[data-mode=simple\] #dqc-log,#dqc-panel\[data-mode=simple\] #dqc-queue\{display:none\}/, 'Simple still hides the chart, log and queue');
assert.match(sheet, /#dqc-panel\[data-mode=simple\] #dqc-foot \[data-timeleft\],#dqc-panel\[data-mode=simple\] #dqc-foot \[data-history\]/, 'Simple still hides the extra stats');
assert.equal(document.querySelector('#dqc-panel').getAttribute('data-mode'), 'simple', 'the panel starts in Simple');
assert.equal(document.querySelector('[data-next-deadline]').getAttribute('data-none'), '0', 'a real deadline is not marked empty');
const empty = loadPanel([]);
assert.equal(empty.document.querySelector('[data-next-deadline]').getAttribute('data-none'), '1', 'no deadline is marked empty');
assert.equal(empty.document.querySelector('#dqc-foot').textContent.includes('next: none'), true, 'the empty line stays in the DOM for Advanced');

// ---- roles and labels ------------------------------------------------------
assert.equal(document.querySelector('#dqc-actions').getAttribute('role'), 'toolbar', 'the header actions are a toolbar');
assert.equal(document.querySelector('#dqc-actions').getAttribute('aria-label'), 'Panel controls');
assert.equal(document.querySelector('#dqc-tools').getAttribute('role'), 'toolbar', 'the advanced tools are a toolbar');
assert.equal(document.querySelector('#dqc-tools').getAttribute('aria-label'), 'Advanced tools');
assert.equal(document.querySelector('#dqc-foot').getAttribute('role'), 'region', 'the footer is a named region');
assert.equal(document.querySelector('#dqc-foot').getAttribute('aria-label'), 'Quest summary');
assert.equal(document.querySelector('#dqc-mode').getAttribute('aria-label'), 'Switch to Advanced: every control and stat');
assert.equal(document.querySelector('#dqc-theme').getAttribute('aria-label'), 'Switch to the light theme');

// ---- shared look -----------------------------------------------------------
assert.match(sheet, /\.dqc-card\.ready \.dqc-pill\.dqc-claim\{background:var\(--gold\)!important;color:var\(--gold-ink\)!important/, 'a ready claim pill is filled gold');
assert.match(sheet, /#dqc-panel\[data-theme=light\] \.dqc-card\.ready \.dqc-pill\.dqc-claim\{background:var\(--gold\)!important/, 'the light theme keeps the filled claim pill');
assert.match(sheet, /\.dqc-detail-img\{width:48px;height:48px/, 'the details reward image is larger');
assert.match(sheet, /\.dqc-empty\{padding:30px 18px/, 'the empty state has room');
assert.match(sheet, /#dqc-doctor-close\{min-height:36px/, 'the setup check close button is easy to hit');
assert.match(sheet, /#dqc-prefs-close,#dqc-history-close\{border-color:var\(--acc-line\)/, 'the dialog close buttons are the primary action');
assert.match(sheet, /#dqc-tools\{gap:4px;padding:1px 0 4px\}/, 'the tools row is compact');
assert.match(sheet, /#dqc-panel header>div:nth-child\(2\)>div\{margin-top:1px\}/, 'the header title block is tight');
assert.doesNotMatch(sheet, /text-transform:uppercase/, 'every label stays lowercase');
assert.doesNotMatch(sheet, /gradient\(|drop-shadow|text-shadow/, 'the panel stays flat');

// ---- dialogs and details open in the real markup ---------------------------
const prefs = loadPanel(QUESTS);
prefs.api.togglePrefs(true);
assert.equal(prefs.document.querySelector('#dqc-prefs').hidden, false, 'prefs opens');
assert.match(prefs.document.querySelector('#dqc-prefs-text').value, /"schema": "dqc-prefs"/, 'prefs fills the JSON box');
const history = loadPanel(QUESTS);
history.api.toggleHistory(true);
assert.equal(history.document.querySelector('#dqc-history').hidden, false, 'history opens');
const doctor = loadPanel(QUESTS);
doctor.api.openDoctor();
assert.equal(doctor.document.querySelector('#dqc-doctor').hidden, false, 'the setup check opens');
const details = loadPanel(QUESTS);
details.api.toggleDetails('watch');
assert.ok(details.document.querySelector('.dqc-detail'), 'details open in place');

// ---- render harness states -------------------------------------------------
const doctorHtml = buildHtml({ open: 'doctor' });
assert.match(doctorHtml, /id="dqc-doctor" role="dialog"/, 'the doctor render carries the dialog');
assert.doesNotMatch(doctorHtml, /id="dqc-doctor"[^>]*hidden/, 'the doctor render is open');
const prefsHtml = buildHtml({ open: 'prefs' });
assert.doesNotMatch(prefsHtml, /id="dqc-prefs"[^>]*hidden/, 'the prefs render is open');
const historyHtml = buildHtml({ store: { 'dqc-history:render': JSON.stringify([{ id: 'h1', name: 'Watch', orbs: 15, at: Date.now() }]) }, open: 'history', history: true });
assert.match(historyHtml, /dqc-history-row/, 'the history render lists a row');
const detailHtml = buildHtml({ openDetails: 'watch' });
assert.match(detailHtml, /class="dqc-detail"/, 'the details render opens the box');

// ---- docs ------------------------------------------------------------------
const uiDoc = read('docs/UI.md');
assert.match(uiDoc, /Simple hides the disabled Stop button/, 'the UI note names the Simple header');
assert.match(uiDoc, /the pin and hide chips/, 'the UI note names the Simple card actions');
assert.match(uiDoc, /Empty closing, ready and next lines/, 'the UI note names the Simple footer');
assert.match(uiDoc, /filled gold claim pill/, 'the UI note names the ready claim pill');
assert.match(uiDoc, /advanced-1440x900\.png/, 'the UI note names the new renders');
const changelog = read('CHANGELOG.md');
assert.match(changelog, /UI\/UX pass/, 'the changelog names the UI/UX pass');
const readme = read('README.md');
assert.match(readme, /UI\/UX pass/, 'the README names the UI/UX pass');

console.log('round454: Simple is simple, Advanced is full, roles, look, dialogs and renders pass');
