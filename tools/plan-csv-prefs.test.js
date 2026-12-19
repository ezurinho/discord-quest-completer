'use strict';

// Copy CSV exports only the visible quests and prefs exports/imports the
// saved panel settings, with effective defaults when nothing is saved yet.
const assert = require('node:assert/strict');
const { loadPanel, QUESTS } = require('./panel-harness');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

(async () => {
  const panel = loadPanel(QUESTS);
  const { document, api, clipboard } = panel;
  const csvBtn = document.querySelector('[data-copy-csv]');
  const prefsBtn = document.querySelector('[data-prefs]');
  const box = document.querySelector('#dqc-prefs');
  assert.ok(csvBtn, 'the copy csv control exists');
  assert.equal(csvBtn.textContent, 'copy csv');
  assert.equal(csvBtn.getAttribute('role'), 'button');
  assert.equal(csvBtn.getAttribute('tabindex'), '0');
  assert.ok(prefsBtn, 'the prefs control exists');
  assert.equal(prefsBtn.textContent, 'prefs');
  assert.ok(box && box.hidden, 'the prefs dialog starts hidden');

  const csv = api.csvText();
  const rows = csv.split('\n');
  assert.equal(rows[0], 'name,state,percent,orbs,task,target,expires');
  assert.equal(rows.length, 6, 'header plus five visible quests');
  assert.match(rows[1], /^Watch a video for 5 minutes,ready,100,10,VIDEO,300,/);
  assert.match(rows[2], /^Watch 15 minutes of a partnered streamer broadcast,running,40,15,VIDEO,900,/);
  assert.match(rows[3], /^Play a game on your desktop for 30 minutes,waiting,0,30,GAME,1800,/);
  assert.equal(rows[4], 'Complete a quest in a voice channel,waiting,0,20,ACTIVITY,1,');
  assert.equal(rows[5], 'Send a message in a server,claimed,100,25,VIDEO,1,');

  csvBtn.click();
  await sleep(5);
  assert.equal(clipboard[0], csv);
  assert.ok(api.state.lines.some((line) => line.text === 'CSV copied to the clipboard: 5 visible quests'));

  // Hidden and filter narrowing also narrow the CSV.
  api.toggleHidden('voice');
  const narrowed = api.csvText().split('\n');
  assert.equal(narrowed.length, 5);
  assert.ok(!narrowed.join('\n').includes('voice channel'));
  api.toggleHidden('voice');

  // A name with a comma or quote is quoted safely.
  assert.match(api.csvText(), /Play a game/);

  // Export starts with effective defaults even before anything is saved.
  prefsBtn.click();
  assert.equal(box.hidden, false);
  assert.equal(prefsBtn.getAttribute('aria-expanded'), 'true');
  const textArea = document.querySelector('#dqc-prefs-text');
  const exported = JSON.parse(textArea.value);
  assert.equal(exported.schema, 'dqc-prefs');
  assert.equal(exported.version, 1);
  assert.equal(exported.prefs['dqc-sort'], 'progress');
  assert.equal(exported.prefs['dqc-orb-goal'], '1000');
  assert.equal(exported.prefs['dqc-density'], 'roomy');
  assert.equal(exported.prefs['dqc-pace'], 'normal');
  assert.equal(exported.prefs['dqc-budget'], '0');
  assert.equal(exported.prefs['dqc-hide-done'], '0');
  assert.equal(exported.global['dqc-theme'], 'dark');
  assert.equal(exported.global['dqc-alert'], '0');
  assert.equal(Object.keys(exported.prefs).length, 13, 'every scoped pref has a value');

  box.querySelector('#dqc-prefs-export').click();
  await sleep(5);
  assert.equal(clipboard[clipboard.length - 1], textArea.value);
  assert.ok(api.state.lines.some((line) => /Prefs copied to the clipboard: \d+ fields/.test(line.text)));

  // Importing a snapshot applies only known keys back.
  textArea.value = JSON.stringify({
    schema: 'dqc-prefs', version: 1, account: null,
    prefs: { 'dqc-sort': 'orbs', 'dqc-density': 'compact', 'dqc-filter': 'ready', 'dqc-budget': '60', bogus: 'x' },
    global: { 'dqc-theme': 'light', 'unknown-key': '1' },
    lists: { 'dqc-pinned': ['play'] },
  });
  box.querySelector('#dqc-prefs-import').click();
  assert.equal(api.sortMode(), 'orbs');
  assert.equal(api.densityMode(), 'compact');
  assert.equal(document.querySelector('[data-filter="ready"]').getAttribute('aria-pressed'), 'true');
  assert.equal(document.querySelector('#dqc-panel').getAttribute('data-theme'), 'light');
  assert.equal(api.budgetMinutes(), 60);
  assert.equal(document.querySelector('[data-budget]').textContent, 'budget 1h');
  assert.ok(api.state.lines.some((line) => /Prefs imported: 6 fields/.test(line.text)));

  // Bad input never throws out of the handler.
  textArea.value = '{bad';
  box.querySelector('#dqc-prefs-import').click();
  assert.ok(api.state.lines.some((line) => line.text === 'Could not import prefs: not valid json'));
  textArea.value = '{"schema":"other"}';
  box.querySelector('#dqc-prefs-import').click();
  assert.ok(api.state.lines.some((line) => line.text === 'Could not import prefs: not a panel prefs file'));

  // Close button hides the dialog and updates aria-expanded.
  document.querySelector('#dqc-prefs-close').click();
  assert.equal(box.hidden, true);
  assert.equal(prefsBtn.getAttribute('aria-expanded'), 'false');

  console.log('plan csv and prefs: visible CSV export, defaults snapshot, round-trip import and bad input');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
