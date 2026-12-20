'use strict';

// Coverage gate: all tools/*.test.js files under the same floors as before.
// A local launcher can preload a helper through NODE_OPTIONS; that helper is
// not part of this project, so it is excluded by full path (Node matches
// --test-coverage-exclude against absolute paths).
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const preloaded = [];
for (const m of String(process.env.NODE_OPTIONS || '').matchAll(/--require[=\s]+(?:"([^"]+)"|'([^']+)'|(\S+))/g)) {
  const file = path.resolve(m[1] || m[2] || m[3]);
  if (fs.existsSync(file)) preloaded.push(file);
}
const tests = fs.readdirSync(path.join(root, 'tools'))
  .filter((name) => name.endsWith('.test.js'))
  .sort()
  .map((name) => 'tools/' + name);
const args = [
  '--test',
  '--experimental-test-coverage',
  '--test-coverage-exclude=tools/*.test.js',
  '--test-coverage-exclude=tools/smoke.js',
  ...preloaded.map((file) => '--test-coverage-exclude=' + file),
  '--test-coverage-lines=97',
  '--test-coverage-branches=76',
  '--test-coverage-functions=97',
  ...tests,
];
const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
process.exit(result.status === null ? 1 : result.status);
