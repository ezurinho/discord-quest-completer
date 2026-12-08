'use strict';

// The README, changelog and docs are the user-facing copy. This gate rejects
// common Spanish function words so a translated fragment cannot slip into a
// release unnoticed. Code comments and identifiers are not user-facing copy.
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const FILES = ['README.md', 'CHANGELOG.md'];
const docs = path.join(ROOT, 'docs');
if (fs.existsSync(docs)) {
  for (const name of fs.readdirSync(docs)) {
    if (name.endsWith('.md')) FILES.push(path.join('docs', name));
  }
}
const WORDS = /\b(?:el|los|las|una|que|para|con|por|desde|cuando|puede|solo|más|también|archivo|ventana|ejecuta|borrar|añadir|usar|después|antes|sin|sobre|entre|este|esta|estos|estas|como|pero|muy|hay|ser|está|son)\b/i;

let failed = false;
for (const relative of FILES) {
  const file = path.join(ROOT, relative);
  if (!fs.existsSync(file)) continue;
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, index) => {
    if (!WORDS.test(line)) return;
    failed = true;
    console.error(`${relative}:${index + 1}: non-English word in user-facing copy: ${line.trim()}`);
  });
}
if (failed) process.exit(1);
console.log(`english   ok    ${FILES.length} files clean`);
