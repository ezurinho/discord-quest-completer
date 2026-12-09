'use strict';

// The console script ships its comments too. A Spanish comment is still a
// non-English release, so this test scans the shipped source, not only docs.
// The tools and tests in tools/ are committed and read like the rest of the
// code, so they are scanned too: stopping at src/ let Spanish drift back in
// there after the shipped files were cleaned.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const files = [];
for (const directory of ['src', 'tools']) {
  for (const name of fs.readdirSync(path.join(ROOT, directory))) {
    if (name.endsWith('.js')) files.push(path.join(directory, name));
  }
}
files.push('discord-quest-completer.js');

const phrases = /\b(?:un jugador|un post|el plazo|sin tarea|se adopta|una quest|los stand|el bloqueo|una lista|una ventana|un solo|con el bloqueo|se rechazaba|mas rapido|sin ver)\b/i;
const words = /\b(?:la|el|los|las|una|uno|unos|unas|del|que|con|para|por|se|es|son|como|cuando|mientras|sin|sobre|entre|desde|hasta|pero|mas|muy|hay|fue|ser|tiene|puede|debe|solo|cada|todo|otra|otro|aqui|alli|cola|espera|peticion|pared|lineas|advertencia)\b/gi;
for (const relative of files) {
  const source = fs.readFileSync(path.join(ROOT, relative), 'utf8');
  for (const [index, line] of source.split('\n').entries()) {
    if (!/^\s*(\/\/|\*|\/\*)/.test(line)) continue;
    assert.ok(!/[áéíóúñ¿¡]/i.test(line), `${relative}:${index + 1}: accented Spanish in a comment: ${line.trim()}`);
    assert.ok(!phrases.test(line), `${relative}:${index + 1}: Spanish phrase in a comment: ${line.trim()}`);
    const hits = new Set((line.match(words) || []).map((word) => word.toLowerCase()));
    assert.ok(hits.size < 2, `${relative}:${index + 1}: Spanish words in a comment: ${line.trim()}`);
  }
}
console.log(`english   ok    ${files.length} files have English comments`);
