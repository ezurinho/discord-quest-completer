'use strict';

// Every smoke mode runs the real client stub, so a broken mode fails here and
// not in the release job. The coverage job also reads these lines, which is why
// the modes live in a test file and not only in package.json.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const CLI = path.join(__dirname, 'smoke.js');
const MODES = [
  ['--proto'],
  ['--name'],
  ['--resume'],
  ['--proto', '--suspended'],
  ['--retry'],
  ['--cooldown-reload'],
  ['--ratelimit'],
  ['--ratelimit-long'],
  ['--ratelimit-long-body'],
  ['--hang'],
  ['--stop'],
  ['--inflight'],
  ['--late-voice'],
  ['--corrupt-pos'],
  ['--storage-off'],
];

for (const flags of MODES) {
  const run = spawnSync(process.execPath, [CLI, ...flags], { encoding: 'utf8', timeout: 120000 });
  assert.equal(run.status, 0, flags.join(' ') + ': ' + run.stderr.trim());
  // Each mode names itself and its result; an empty line is not a pass.
  assert.match(run.stdout, /^smoke\s+ok\s+\S+\s+\S/m, flags.join(' ') + ' printed no result line');
}

console.log('smoke modes: ' + MODES.length + ' modes pass');
