'use strict';

// The panel is flat on purpose: one colour per surface and no glow. This
// reads the CSS strings in the shipped source, so a gradient cannot return.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const files = fs.readdirSync(path.join(ROOT, 'src'))
  .filter((name) => name.endsWith('.js'))
  .map((name) => path.join('src', name));

const banned = /(?:linear-gradient|radial-gradient|conic-gradient|text-shadow|backdrop-filter|filter:\s*brightness|drop-shadow)/i;

for (const relative of files) {
  const source = fs.readFileSync(path.join(ROOT, relative), 'utf8');
  const line = source.split('\n').find((text) => banned.test(text));
  assert.equal(line, undefined, `${relative}: gradient or text glow: ${line && line.trim().slice(0, 120)}`);
}
console.log(`panel style: ${files.length} source files, no gradients, blur or halo filters`);
