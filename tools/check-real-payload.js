'use strict';

/*
 * Check a QuestStore payload copied from a real Discord client.
 *
 * The contract test uses a hand-built shape. This check reads the JSON that
 * tools/capture-quest-store.js copied, so a real client build can prove the
 * fields the console script reads.
 *
 *   npm run test:real -- tests/fixtures/quest-store.real.json
 */

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const file = process.argv[2] || process.env.REAL_QUEST_STORE;
if (!file) {
  console.error('usage: npm run test:real -- tests/fixtures/quest-store.real.json');
  process.exit(2);
}

const payload = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
const raw = payload && payload.quests ? payload.quests : payload;
if (!raw || typeof raw !== 'object') {
  console.error('real payload: the file has no quests object');
  process.exit(1);
}

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'src', '20-client.js'), 'utf8');
const sandbox = {
  window: { webpackChunkdiscord_app: null },
  console, Map, Date, Object, Array, Number, String, Error, RegExp
};
vm.createContext(sandbox);
vm.runInContext(`${source}\nthis.__allQuests = allQuests;`, sandbox);

const entries = Array.isArray(raw) ? raw.length : Object.keys(raw).length;
const active = sandbox.__allQuests({ questStore: { quests: raw } });
assert.ok(Array.isArray(active), 'allQuests did not return a list');
console.log(`real payload ok: ${entries} quest(s), ${active.length} active`);
