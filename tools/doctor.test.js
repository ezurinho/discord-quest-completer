'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'discord-quest-completer.js'), 'utf8');
const at = source.indexOf('function doctorRows(');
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
vm.runInNewContext(source.slice(at, end + 1) + '\nthis.rows = doctorRows;', sandbox);
const rows = sandbox.rows({
  version: '4.3.75',
  latest: '4.3.76',
  account: false,
  quests: 0,
  missing: 'Open the Quests page once.',
  lastError: 'HTTP 404 · not available on this account',
});
const text = rows.map((row) => row.label + ': ' + row.value).join('\n');
assert.match(text, /Installed version: 4\.3\.75/);
assert.match(text, /Newer release: yes · 4\.3\.76/);
assert.match(text, /Discord account: not found/);
assert.match(text, /Quest data: not loaded/);
assert.match(text, /What is missing: Open the Quests page once\./);
assert.match(text, /Last error: HTTP 404/);
const current = sandbox.rows({ version: '4.3.75', latest: '4.3.75', account: true, quests: 4 });
assert.equal(current[1].value, 'no', 'same version is not a newer release');
assert.equal(current[2].value, 'connected');
// A result ages: the row says when the check read it, and a failed read says
// so instead of looking like a check that never ran.
const aged = sandbox.rows({ version: '4.3.75', latest: '4.3.75', checkedAt: new Date(2026, 11, 12, 14, 2).getTime() });
assert.match(aged[1].value, /^no · checked \d{1,2}:\d{2}/);
const failed = sandbox.rows({ version: '4.3.75', checkFailed: true });
assert.equal(failed[1].value, 'not checked · GitHub did not answer');
// A quest that does not move is often parked by the user or by a saved 429.
const paused = sandbox.rows({ version: '4.3.75', paused: 2, cooldown: '5 min left' });
assert.equal(paused.find((row) => row.label === 'Paused by hand').value, '2 quests');
assert.equal(paused.find((row) => row.label === 'Saved cooldown').value, '5 min left');
const quiet = sandbox.rows({ version: '4.3.75', paused: 1 });
assert.equal(quiet.find((row) => row.label === 'Paused by hand').value, '1 quest');
assert.equal(quiet.find((row) => row.label === 'Saved cooldown').value, 'none');
const kept = sandbox.rows({ version: '4.3.75', journal: '2 done, 1 skipped' });
assert.equal(kept.find((row) => row.label === 'Saved journal').value, '2 done, 1 skipped');
assert.equal(sandbox.rows({ version: '4.3.75' }).find((row) => row.label === 'Saved journal').value, 'none');

assert.ok(source.includes('data-mix-bar'), 'quest mix chart exists');
assert.ok(source.includes("data-mixseg=\"video\""), 'quest mix has a real video segment');

// The fetch path itself: the request carries a deadline, and a reply fills the
// state the doctor rows read. A hang must not leave the row without a time.
function grab(name) {
  const start = source.indexOf('function ' + name + '(');
  assert.ok(start >= 0, 'missing ' + name);
  let depth = 0;
  for (let i = source.indexOf('{', start); i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    if (source[i] === '}') { depth -= 1; if (depth === 0) return source.slice(start, i + 1); }
  }
  throw new Error('unbalanced ' + name);
}
const live = { ui: { querySelector: () => ({ hidden: false }) }, doctorAt: 0, doctorErr: false, latestRelease: '' };
let asked = null;
const io = {
  state: live,
  AbortSignal,
  fetch: (url, options) => { asked = options; return Promise.resolve({ ok: true, json: () => Promise.resolve({ tag_name: 'v4.3.99' }) }); },
  renderDoctor: () => {},
  doctorRows: (info) => [{ label: 'Newer release', value: info.latest }],
  doctorInfo: () => ({ version: '4.3.75', latest: live.latestRelease, checkedAt: live.doctorAt, checkFailed: live.doctorErr }),
};
vm.runInNewContext(grab('openDoctor') + '\n;openDoctor();', io);
assert.ok(asked && asked.signal, 'the release check carries a deadline');
setTimeout(() => {
  assert.equal(live.latestRelease, '4.3.99');
  assert.ok(live.doctorAt > 0, 'the read is stamped with a time');
  assert.equal(live.doctorErr, false);
  console.log('doctor: 14/14 checks passed');
}, 20);
