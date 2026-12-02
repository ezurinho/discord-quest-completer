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
  '50-lanes.js'
];

const built = fragments.map((name) => fs.readFileSync(path.join(src, name), 'utf8')).join('');
const lines = built.split('\n').length - 1;

if (process.argv.includes('--check') >= 0) {
  const current = fs.readFileSync(artifact, 'utf8');
  if (current !== built) {
    console.error('build: discord-quest-completer.js is out of sync with src/; run npm run build');
    process.exit(1);
  }
  console.log('build: artifact in sync (' + lines + ' lines)');
} else {
  fs.writeFileSync(artifact, built);
  console.log('build: wrote discord-quest-completer.js (' + lines + ' lines)');
}
