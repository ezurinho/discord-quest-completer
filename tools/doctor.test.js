'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'discord-quest-completer.js'), 'utf8');
const start = source.indexOf('function newerRelease(');
const at = source.indexOf('function doctorRows(', start);
assert.ok(start >= 0, 'newerRelease exists');
assert.ok(at >= 0, 'doctorRows exists');
let depth = 0;
let end = source.indexOf('{', at);
for (; end < source.length; end += 1) {
  if (source[end] === '{') depth += 1;
  if (source[end] === '}') {
    depth -= 1;
    if (depth === 0) break;
  }
}
const sandbox = {};
vm.runInNewContext(source.slice(start, end + 1) + '\nthis.rows = doctorRows;', sandbox);
const rows = sandbox.rows({
  version: '4.3.76',
  latest: '4.3.77',
  account: false,
  quests: 0,
  loaded: false,
  missing: 'Open the Quests page once.',
  lastError: 'HTTP 404 · not available on this account',
});
const text = rows.map((row) => row.label + ': ' + row.value).join('\n');
assert.match(text, /Installed version: 4\.3\.76/);
assert.match(text, /Newer release: yes · 4\.3\.77/);
assert.match(text, /Discord account: not found/);
assert.match(text, /Quest data: not loaded/);
assert.match(text, /What is missing: Open the Quests page once\./);
assert.match(text, /Panel storage: blocked/);
assert.match(text, /Ready Orbs: none/);
assert.match(text, /Last error: HTTP 404/);
const current = sandbox.rows({ version: '4.3.76', latest: '4.3.76', account: true, quests: 4, loaded: true });
assert.equal(current[1].value, 'no', 'same version is not a newer release');
assert.equal(current[2].value, 'connected');
assert.equal(current[3].value, '4 quests loaded');
const withTop = sandbox.rows({ version: '4.3.84', latest: '4.3.84', account: true, quests: 2, loaded: true, rewards: 20, topOrbs: 50 });
assert.equal(withTop[5].value, '20 ready to claim · top 50', 'the Ready Orbs row names the top reward');
const withValue = sandbox.rows({ version: '4.3.85', account: true, quests: 2, loaded: true, bestValue: '2.5 Orbs/min · Watch a video' });
assert.equal(withValue[6].label, 'Best value', 'the Best value row follows Ready Orbs');
assert.equal(withValue[6].value, '2.5 Orbs/min · Watch a video', 'the Best value row names the rate and the quest');
const checking = sandbox.rows({ version: '4.3.81', checking: true });
assert.equal(checking[1].value, 'checking…', 'a running release check is visible');
const older = sandbox.rows({ version: '4.3.76', latest: '4.3.75', account: true, quests: 0, loaded: true });
assert.equal(older[1].value, 'no', 'an older release is not newer');
assert.equal(older[3].value, '0 quests loaded', 'a loaded empty store is not missing data');
assert.equal(older[4].value, 'blocked', 'no storage means the check says blocked');
assert.equal(older[6].value, 'none', 'a quest without work has no reward rate');
assert.equal(older[7].value, 'nothing');
assert.equal(sandbox.rows({ version: '4.3.80', latest: '4.3.80', account: true, quests: 1, loaded: true, storage: true })[4].value, 'read and write');
assert.equal(sandbox.rows({ version: '4.3.10', latest: '4.3.9', account: true, quests: 0, loaded: true })[1].value, 'no', 'numeric compare, not text');

assert.ok(source.includes('data-expiry'), 'deadline runway exists');
assert.ok(source.includes('expiryRows'), 'deadline rows read the expiry');
assert.ok(source.includes('planRows'), 'deadline plan compares work with the time left');
assert.ok(source.includes('Intl.RelativeTimeFormat'), 'deadlines have a locale-aware label');
assert.ok(source.includes('aria-modal="true"'), 'the setup check is a modal dialog');
assert.ok(source.includes('data-mix-bar'), 'quest mix chart exists');
assert.ok(source.includes("data-mixseg=\"video\""), 'quest mix has a real video segment');
assert.ok(source.includes('counts[key][0]'), 'quest mix counts claimed per type');
const { loadPanel } = require('./panel-harness');
const panel = loadPanel();
const doc = panel.document;
const opener = doc.querySelector('#dqc-doctor-open');
const dialog = doc.querySelector('#dqc-doctor');
opener.click();
assert.equal(dialog.hidden, false, 'the setup check opens on click');
assert.equal(doc.activeElement.id, 'dqc-doctor-close', 'focus enters the setup check');
const key = (name) => { for (const handler of dialog.listeners.get('keydown') || []) handler({ key: name, preventDefault() {} }); };
key('Tab');
assert.equal(doc.activeElement.id, 'dqc-doctor-close', 'Tab stays inside the setup check');
key('Escape');
assert.equal(dialog.hidden, true, 'Escape closes the setup check');
assert.equal(doc.activeElement.id, 'dqc-doctor-open', 'focus returns to the opener');
(async () => {
  const { loadPanel } = require('./panel-harness');
  const late = loadPanel();
  let resolveRelease;
  late.context.fetch = () => new Promise((resolve) => { resolveRelease = resolve; });
  late.document.querySelector('#dqc-doctor-open').click();
  const lateDialog = late.document.querySelector('#dqc-doctor');
  assert.equal(lateDialog.hidden, false, 'the setup check opens');
  late.document.querySelector('#dqc-doctor-close').click();
  assert.equal(lateDialog.hidden, true, 'the setup check closes');
  resolveRelease({ ok: true, json: async () => ({ tag_name: 'v99.0.0', body: '' }) });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(lateDialog.hidden, true, 'a late release reply does not reopen a closed setup check');
  console.log('doctor: 22/22 checks passed');
})().catch((err) => { console.error(err); process.exit(1); });
