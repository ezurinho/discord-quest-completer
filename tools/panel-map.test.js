'use strict';

// The panel map is hand-written. This test reads each row and checks that the
// named source and artifact lines really hold the function that paints it.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
// A Windows checkout brings CRLF; the row rule below reads lines.
const map = fs.readFileSync(path.join(ROOT, 'docs', 'PANEL-MAP.md'), 'utf8').replace(/\r\n/g, '\n');
const rows = map.split('\n').filter((line) => line.startsWith('| `#'));
assert.ok(rows.length >= 7, 'the map has a row for each panel region');

for (const row of rows) {
  const match = row.match(/^\| `([^`]+)` \|.*\| `([^`]+)\(\)` \| `([^`]+):(\d+)` \| `([^`]+):(\d+)` \|$/);
  assert.ok(match, 'row shape: ' + row);
  const [, id, fn, source, sourceLine, artifact, artifactLine] = match;
  const sourceText = fs.readFileSync(path.join(ROOT, source), 'utf8').split('\n')[Number(sourceLine) - 1];
  const artifactText = fs.readFileSync(path.join(ROOT, artifact), 'utf8').split('\n')[Number(artifactLine) - 1];
  assert.ok(sourceText.includes(`function ${fn}(`), `${id} source ${source}:${sourceLine} has no ${fn}()`);
  assert.ok(artifactText.includes(`function ${fn}(`), `${id} artifact ${artifact}:${artifactLine} has no ${fn}()`);
}

const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
assert.ok(readme.includes('docs/PANEL-MAP.md'), 'README links the map');
const script = fs.readFileSync(path.join(ROOT, 'discord-quest-completer.js'), 'utf8');
assert.ok(script.includes('https://github.com/ezurinho/discord-quest-completer/blob/master/docs/PANEL-MAP.md'), 'artifact links the map');
console.log('panel map ok    ' + rows.length + ' rows match source and artifact');
