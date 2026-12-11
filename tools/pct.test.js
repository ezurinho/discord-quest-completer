'use strict';

/* A malformed quest target must not paint a negative or infinite bar. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'discord-quest-completer.js'), 'utf8');
const at = source.indexOf('function pctOf(');
assert.ok(at >= 0, 'missing pctOf');
let depth = 0;
let end = at;
for (let i = source.indexOf('{', at); i < source.length; i += 1) {
  if (source[i] === '{') depth += 1;
  if (source[i] === '}') {
    depth -= 1;
    if (depth === 0) { end = i + 1; break; }
  }
}
function pct(target, value = 5) {
  const context = {
    taskOf: () => ({ target, key: 'x' }),
    questValue: () => value,
  };
  vm.runInNewContext(source.slice(at, end) + '\n; result = pctOf({});', context);
  return context.result;
}
assert.equal(pct(10), 50);
assert.equal(pct(0), 0);
assert.equal(pct(-10), 0);
assert.equal(pct(Infinity), 0);
assert.equal(pct(10, -5), 0);
console.log('pct       ok    zero, negative and infinite targets stay at 0');
