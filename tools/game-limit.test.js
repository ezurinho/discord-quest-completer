'use strict';

/*
 * The game lane limit is stored and read back. A value outside 1..3 used to be
 * stored as it came in, then ignored by the reader, so the panel showed four
 * slots while one game ran. These tests run the real functions of the published
 * file.
 *
 *   node tools/game-limit.test.js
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

function sandbox(stored) {
  const store = new Map();
  if (stored !== undefined) store.set('dqc-game-limit', String(stored));
  const context = {
    GAME_LIMIT_KEY: 'dqc-game-limit',
    state: { mods: null, sig: 'x' },
    localStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
    },
    pumpGames: () => {},
    render: () => {},
  };
  vm.createContext(context);
  vm.runInContext(
    ['clampLimit', 'gameLimit', 'setGameLimit'].map(grab).join('\n') + '\nthis.gameLimit = gameLimit; this.setGameLimit = setGameLimit;',
    context
  );
  return { context, store };
}

function run() {
  const empty = sandbox();
  assert.equal(empty.context.gameLimit(), 1, 'a fresh profile runs one game');

  const two = sandbox(2);
  assert.equal(two.context.gameLimit(), 2, 'a stored 2 comes back as 2');

  const high = sandbox(4);
  assert.equal(high.context.gameLimit(), 3, 'a stored 4 becomes the nearest legal limit');
  assert.equal(high.store.get('dqc-game-limit'), '3', 'the reader repairs what it found');

  const repairs = sandbox('nonsense');
  assert.equal(repairs.context.gameLimit(), 1, 'a broken stored value becomes one');
  assert.equal(repairs.store.get('dqc-game-limit'), '1', 'the broken value is rewritten');

  const set = sandbox();
  set.context.setGameLimit(4);
  assert.equal(set.store.get('dqc-game-limit'), '3', 'the setter stores the clamped limit');
  assert.equal(set.context.gameLimit(), 3, 'the reader accepts what the setter stored');

  set.context.setGameLimit(0);
  assert.equal(set.store.get('dqc-game-limit'), '1', 'zero becomes one');

  set.context.setGameLimit('2');
  assert.equal(set.store.get('dqc-game-limit'), '2', 'a numeric string is accepted');

  set.context.setGameLimit('nonsense');
  assert.equal(set.store.get('dqc-game-limit'), '1', 'a broken value becomes one');

  console.log('game limit: 7 checks passed');
}

run();

// The screenshot tool told the reader to run npm ci, which never installed
// Playwright. The message must name the command that works.
{
  const shot = fs.readFileSync(path.join(root, 'tools/panel-shot.js'), 'utf8');
  assert.match(shot, /npm i --no-save playwright/, 'the message names the install command');
  assert.match(shot, /npx playwright install chromium/, 'the message names the browser install');
  console.log('panel shot: install hint names the working command');
}
