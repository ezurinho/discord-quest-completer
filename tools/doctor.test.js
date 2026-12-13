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

assert.ok(source.includes('data-mix-bar'), 'quest mix chart exists');
assert.ok(source.includes("data-mixseg=\"video\""), 'quest mix has a real video segment');
console.log('doctor: 8/8 checks passed');
