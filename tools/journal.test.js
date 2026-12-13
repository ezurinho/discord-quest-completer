'use strict';

/*
 * One journal owns the outcome: a done, failed or skipped quest is saved in the
 * same map, the old done/failed lists are imported once and retired, and the map
 * keeps only the 200 most recent attempts. These tests build the real journal
 * functions out of the shipped file, so a divergence shows up before a paste.
 *
 *   node tools/journal.test.js
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'discord-quest-completer.js'), 'utf8');

function grab(name) {
  const at = source.indexOf('function ' + name + '(');
  assert.ok(at >= 0, 'missing ' + name);
  let depth = 0;
  for (let i = source.indexOf('{', at); i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(at, i + 1);
    }
  }
  throw new Error('unbalanced ' + name);
}

function constant(name) {
  const match = new RegExp('const ' + name + ' = [^;]+;').exec(source);
  assert.ok(match, 'missing ' + name);
  return match[0];
}

const block = [
  constant('JOURNAL_KEY'),
  constant('JOURNAL_STATES'),
  constant('JOURNAL_TTL_MS'),
  constant('journalRecent'),
  grab('journalLoad'),
  grab('journalSave'),
  grab('journalMark'),
  grab('journalFresh'),
  grab('journalNote'),
].join('\n');

function sandbox() {
  const store = new Map();
  const state = { journal: new Map(), retries: new Map(), quests: [] };
  const localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
  const context = {
    state,
    localStorage,
    SAVED_LIMIT: 200,
    accountKey: (base) => base,
    loadIds: (key) => {
      try {
        const raw = JSON.parse(store.get(key) || '[]');
        return new Set(Array.isArray(raw) ? raw.map(String) : []);
      } catch (err) {
        return new Set();
      }
    },
    saveIds: (key, ids) => {
      if (!key) return;
      store.set(key, JSON.stringify(Array.from(ids)));
    },
  };
  const api = vm.runInNewContext(
    block + '\n;({ journalLoad, journalSave, journalMark, journalFresh, journalNote });',
    context,
  );
  return { store, state, api };
}

function ok(name, fn) {
  try {
    fn();
    console.log('journal   ok    ' + name);
  } catch (err) {
    console.error('journal   fail  ' + name);
    console.error('     ' + String((err && err.message) || err));
    process.exitCode = 1;
  }
}

ok('the journal keeps the 200 most recent attempts, on load and on save', () => {
  const { store, state, api } = sandbox();
  const raw = {};
  for (let i = 0; i < 250; i += 1) raw['q' + i] = { state: 'done', at: 1000 + i };
  store.set('dqc-journal', JSON.stringify(raw));
  api.journalLoad();
  assert.equal(state.journal.size, 200);
  assert.equal(state.journal.has('q0'), false, 'the oldest 50 are dropped');
  assert.equal(state.journal.get('q249').state, 'done');
  api.journalMark('late', 'failed');
  const saved = JSON.parse(store.get('dqc-journal'));
  assert.equal(Object.keys(saved).length, 200, 'a save is capped too');
  assert.ok(saved.late, 'the newest attempt is kept');
  assert.equal(Object.prototype.hasOwnProperty.call(saved, 'q50'), false, 'the oldest is dropped');
});

ok('the old done/failed lists are imported once and retired', () => {
  const { store, state, api } = sandbox();
  store.set('dqc-claimed', JSON.stringify(['a']));
  store.set('dqc-claim-failed', JSON.stringify(['b']));
  api.journalLoad();
  assert.equal(state.journal.get('a').state, 'done');
  assert.equal(state.journal.get('b').state, 'failed');
  assert.deepEqual(JSON.parse(store.get('dqc-claimed')), [], 'the done list is retired');
  assert.deepEqual(JSON.parse(store.get('dqc-claim-failed')), [], 'the failed list is retired');
  assert.equal(JSON.parse(store.get('dqc-journal')).a.state, 'done', 'the journal owns it now');
  api.journalLoad();
  assert.equal(JSON.parse(store.get('dqc-claimed')).length, 0, 'a second load imports nothing');
});

ok('a legacy list does not overwrite a newer journal entry', () => {
  const { store, state, api } = sandbox();
  const now = Date.now();
  store.set('dqc-journal', JSON.stringify({ a: { state: 'skipped', at: now } }));
  store.set('dqc-claimed', JSON.stringify(['a']));
  api.journalLoad();
  assert.equal(state.journal.get('a').state, 'skipped', 'the journal keeps the newer state');
  assert.equal(JSON.parse(store.get('dqc-journal')).a.state, 'skipped');
});


ok('a new outcome is written once, not to a second list', () => {
  const { store, state, api } = sandbox();
  store.set('dqc-claimed', JSON.stringify(['old']));
  store.set('dqc-claim-failed', JSON.stringify(['oldfail']));
  api.journalLoad();
  api.journalMark('c', 'skipped');
  const saved = JSON.parse(store.get('dqc-journal'));
  assert.equal(saved.c.state, 'skipped');
  assert.equal(saved.old.state, 'done');
  assert.equal(saved.oldfail.state, 'failed');
  assert.deepEqual(JSON.parse(store.get('dqc-claimed')), [], 'no separate done write');
  assert.deepEqual(JSON.parse(store.get('dqc-claim-failed')), [], 'no separate failed write');
});

ok('a saved time in the future is not a fresh entry', () => {
  const { state, api } = sandbox();
  const now = Date.now();
  state.journal.set('ahead', { state: 'skipped', at: now + 60 * 60 * 1000 });
  state.journal.set('fresh', { state: 'skipped', at: now - 1000 });
  state.journal.set('old', { state: 'skipped', at: now - 13 * 60 * 60 * 1000 });
  assert.equal(api.journalFresh(state.journal.get('ahead')), false);
  assert.equal(api.journalFresh(state.journal.get('fresh')), true);
  assert.equal(api.journalFresh(state.journal.get('old')), false);
});

ok('the resume note counts the live quests, not the whole journal', () => {
  const { state, api } = sandbox();
  const now = Date.now();
  state.quests = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
  state.journal.set('a', { state: 'done', at: now });
  state.journal.set('b', { state: 'failed', at: now });
  state.journal.set('c', { state: 'skipped', at: now });
  state.journal.set('d', { state: 'skipped', at: now - 13 * 60 * 60 * 1000 });
  state.journal.set('gone', { state: 'done', at: now });
  assert.equal(api.journalNote(), 'saved journal: 1 done, 1 skipped, 1 failed');
});

ok('a timestamp that is not a real date stays out of the journal', () => {
  const { store, state, api } = sandbox();
  store.set('dqc-journal', JSON.stringify({
    good: { state: 'done', at: Date.now() },
    huge: { state: 'done', at: 1e20 },
  }));
  api.journalLoad();
  assert.equal(state.journal.has('huge'), false, 'an out-of-range time is not a date');
  assert.equal(state.journal.has('good'), true);
  for (const [, entry] of state.journal) assert.doesNotThrow(() => new Date(entry.at).toISOString());
});
