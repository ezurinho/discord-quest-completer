'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const src = path.join(root, 'src');
const artifact = path.join(root, 'discord-quest-completer.js');

// The paste file is one IIFE; these fragments are line ranges of that same
// scope, never modules. Concatenating them in this order reproduces it exactly.
const fragments = [
  '00-header.js',
  '10-setup.js',
  '20-client.js',
  '30-panel.js',
  '40-work.js',
  '45-work-lanes.js',
  'agent.js',
  '50-lanes.js'
];

const BUDGET = require('./budget');
// The paste file keeps the code only. Full-line comments stay in src/ where
// they can explain the code without using the paste budget. The banner block
// stays because it is the first thing a reader sees in the console.
const compact = (text) => text
  // A Windows checkout hands CRLF to the source; the artifact is always LF.
  .replace(/\r\n/g, '\n')
  .split('\n')
  .filter((line) => line.trim() && !/^\s*\/\//.test(line))
  .join('\n');
const built = fragments.map((name) => compact(fs.readFileSync(path.join(src, name), 'utf8'))).join('\n') + '\n';
const lines = built.split('\n').length - 1;
const left = BUDGET - lines;
// The wall lives in tools/budget.js: without this warning you find out when
// the build fails.
const budget = `(${lines} lines, ${left} left)`;

if (process.argv.includes('--check')) {
  // Git on Windows checks the artifact out with CRLF while this tool writes
  // LF: the bytes differ but the file is the same, so the gate must compare
  // lines, not raw endings. A clean clone used to fail before anything ran.
  const current = fs.readFileSync(artifact, 'utf8').replace(/\r\n/g, '\n');
  if (current !== built) {
    console.error('build: discord-quest-completer.js is out of sync with src/; run npm run build');
    process.exit(1);
  }
  // The same order is documented for readers; a fragment added to one list and
  // not the other is drift the artifact check cannot see.
  const readme = fs.readFileSync(path.join(src, 'README.md'), 'utf8');
  const listed = Array.from(readme.matchAll(/^\| `([^`]+\.js)` \|/gm), (m) => m[1]);
  const missing = fragments.filter((name) => !listed.includes(name));
  const extra = listed.filter((name) => !fragments.includes(name));
  if (missing.length || extra.length) {
    console.error('build: src/README.md fragments do not match: ' + (missing.join(', ') || '-') + ' missing, ' + (extra.join(', ') || '-') + ' extra');
    process.exit(1);
  }
  console.log('build: artifact in sync ' + budget);
} else {
  fs.writeFileSync(artifact, built);
  console.log('build: wrote discord-quest-completer.js ' + budget);
}
// The warning applies to both modes: `--check` has to warn too.
if (left < 50) console.warn('build: only ' + left + ' lines left before the ' + BUDGET + '-line wall');
