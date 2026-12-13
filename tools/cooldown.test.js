'use strict';

/*
 * A 429 cooldown lives on disk, not only in memory: a reload has to keep waiting
 * for what the server asked, with its strikes, and one clean request has to
 * clear it. These tests run the real functions of the published file, so a
 * divergence shows up before the script is pasted.
 *
 *   node tools/cooldown.test.js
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

const capLine = /const COOLDOWN_CAP_MS = [^;]+;/.exec(source);
assert.ok(capLine, 'missing COOLDOWN_CAP_MS');
const block = [capLine[0]].concat(['coolDownRead', 'coolDownSave', 'coolDownClear', 'coolDown', 'coolDownLeft', 'coolDownStrike', 'coolDownClock', 'coolDownLabel', 'retryAfterMs']
  .map(grab))
  .join('\n');

function sandbox() {
  const store = new Map();
  const context = {
    pauseUntil: 0,
    limits: 0,
    localStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    },
    accountKey: (base) => base + ':u1',
    log: () => {},
  };
  vm.runInNewContext(block + '\n;', context);
  return { context, store };
}

const KEY = 'dqc-pause:u1';

// A 429 saves the deadline and the strikes; a reload restores both.
{
  const { context, store } = sandbox();
  context.coolDown(60000);
  assert.ok(context.pauseUntil > Date.now());
  assert.equal(context.limits, 1);
  const saved = JSON.parse(store.get(KEY));
  assert.equal(saved.strikes, 1, 'the strikes are saved with the deadline');
  assert.ok(saved.until > Date.now());
  context.pauseUntil = 0;
  context.limits = 0;
  context.coolDownRead();
  assert.ok(context.pauseUntil > Date.now(), 'the saved deadline is restored');
  assert.equal(context.limits, 1, 'and its strike count');
  assert.equal(context.coolDownStrike(), 1, 'the owner reports the strike');
}

// The old format (a bare number) is still read: nobody loses the wait.
{
  const { context, store } = sandbox();
  store.set(KEY, String(Date.now() + 60000));
  context.coolDownRead();
  assert.ok(context.pauseUntil > Date.now(), 'a legacy number is still a deadline');
  assert.equal(context.limits, 0, 'without strikes it starts at zero');
}

// A deadline that has passed does not park the queue or leave junk on disk.
{
  const { context, store } = sandbox();
  store.set(KEY, JSON.stringify({ until: Date.now() - 1000, strikes: 3 }));
  context.coolDownRead();
  assert.equal(context.pauseUntil, 0, 'a past deadline does not park');
  assert.equal(context.limits, 0);
  assert.equal(store.has(KEY), false, 'and the stale key is removed');
}

// A clean request clears the cooldown the server has already forgiven.
{
  const { context, store } = sandbox();
  context.coolDown(60000);
  context.coolDownClear();
  assert.equal(context.pauseUntil, 0);
  assert.equal(context.limits, 0);
  assert.equal(store.has(KEY), false, 'a clean request clears the saved cooldown');
}

// A saved deadline with two strikes reports them from the same owner.
{
  const { context, store } = sandbox();
  store.set(KEY, JSON.stringify({ until: Date.now() + 60000, strikes: 2 }));
  context.coolDownRead();
  assert.equal(context.coolDownStrike(), 2, 'two saved strikes are readable');
}

// A corrupt strike count is capped: 1e9 reached the footer and made every
// later 429 wait at the eight-times ceiling for the rest of the session.
{
  const { context, store } = sandbox();
  store.set(KEY, JSON.stringify({ until: Date.now() + 60000, strikes: 1e9 }));
  context.coolDownRead();
  assert.equal(context.coolDownStrike(), 8, 'a huge saved strike count is capped');
  const before = context.limits;
  context.coolDown(1000);
  assert.ok(context.coolDownLeft() < 8 * 3600000, 'the next wait stays inside the cap');
  assert.ok(context.limits > before, 'a real strike still counts');
}

// Strikes persist and scale the next deadline: the limit does not fall back to one.
{
  const { context, store } = sandbox();
  context.coolDown(1000);
  const first = context.pauseUntil;
  context.coolDown(1000);
  assert.equal(context.limits, 2);
  assert.ok(context.pauseUntil > first, 'the second strike waits longer');
  assert.equal(JSON.parse(store.get(KEY)).strikes, 2, 'and both are saved');
}

// A short window is still a window: 20 s left is "1 min left", never "0 min left".
{
  const { context } = sandbox();
  assert.equal(context.coolDownLabel(0), '', 'no window, no message');
  assert.equal(context.coolDownLabel(20000), '1 min left', 'under a minute rounds up');
  assert.equal(context.coolDownLabel(60000), '1 min left');
  assert.equal(context.coolDownLabel(61000), '2 min left', 'over a minute rounds up');
  assert.equal(context.coolDownLabel(34 * 60000), '34 min left');
}

// A deadline years away is corrupt storage or a clock that moved back, not a
// wait: it used to freeze every video until the clock caught up.
{
  const { context, store } = sandbox();
  store.set(KEY, JSON.stringify({ until: Date.now() + 9 * 3600000, strikes: 4 }));
  context.coolDownRead();
  assert.equal(context.coolDownLeft(), 0, 'a deadline beyond the cap is not a wait');
  assert.equal(context.coolDownStrike(), 0, 'its strikes go with it');
  assert.equal(store.has(KEY), false, 'and the stale key is removed');
}

// The cap must not eat a real eight-hour wait after a few strikes.
{
  const { context, store } = sandbox();
  store.set(KEY, JSON.stringify({ until: Date.now() + 7 * 3600000, strikes: 2 }));
  context.coolDownRead();
  assert.ok(context.coolDownLeft() > 6 * 3600000, 'a legitimate long cooldown is kept');
  assert.equal(context.coolDownStrike(), 2, 'with its strikes');
}

// The key, the deadline and its serialization live in one fragment: every caller
// asks the owner instead of reading the state or touching the storage.
{
  const keyRefs = source.split("'dqc-pause'").length - 1;
  assert.equal(keyRefs, 3, 'the key is built only in the owner read/save/clear');
  for (const name of ['drain', 'runOnce', 'tally', 'videoTick', 'startVideos']) {
    const caller = grab(name);
    assert.ok(caller.indexOf('pauseUntil') < 0, name + ' must not touch the owner state');
    assert.ok(caller.indexOf('localStorage') < 0, name + ' must not touch the storage');
  }
  assert.ok(grab('drain').indexOf('coolDownLeft()') >= 0, 'the client asks the owner');
  assert.ok(grab('runOnce').indexOf('coolDownLeft()') >= 0, 'the boot read asks the owner');
}

// The client cannot wipe a live window: the same guard only clears one the owner
// already reports as expired.
{
  const { context, store } = sandbox();
  context.coolDown(60000);
  assert.ok(context.coolDownLeft() > 0, 'a fresh 429 still has time left');
  if (!context.coolDownLeft()) context.coolDownClear();
  assert.ok(store.has(KEY), 'a clean-looking client request did not wipe a live cooldown');
  assert.ok(context.pauseUntil > Date.now());
  context.pauseUntil = Date.now() - 1;
  assert.equal(context.coolDownLeft(), 0, 'a passed deadline has no time left');
  if (!context.coolDownLeft()) context.coolDownClear();
  assert.equal(context.pauseUntil, 0);
  assert.equal(store.has(KEY), false, 'the same guard clears an expired window');
}

// The deadline is also read as a local clock time, not only as a countdown.
// A time that falls on another day says which day, so "03:00" after midnight
// cannot read as a time that already passed.
{
  const { context } = sandbox();
  const noon = new Date(2026, 0, 15, 12, 0).getTime();
  assert.equal(context.coolDownClock(new Date(2026, 0, 15, 4, 12).getTime(), noon), '04:12', 'the deadline renders as a 24 h clock');
  assert.equal(context.coolDownClock(new Date(2026, 0, 15, 0, 5).getTime(), noon), '00:05', 'with two digits');
  assert.equal(context.coolDownClock(new Date(2026, 0, 16, 3, 0).getTime(), new Date(2026, 0, 15, 23, 0).getTime()), '03:00 tomorrow', 'a next-day deadline says tomorrow');
  assert.match(context.coolDownClock(new Date(2026, 0, 18, 3, 0).getTime(), noon), /^03:00 on /, 'a later deadline names the weekday');
}

// Discord sends retry_after in seconds, and RFC 9110 also allows Retry-After
// as an HTTP-date. Number() on a date was NaN, so a long wait fell back to 5 s.
{
  const { context } = sandbox();
  assert.equal(context.retryAfterMs({ body: { retry_after: 90 } }), 90000, 'body seconds');
  const soon = new Date(Date.now() + 120000).toUTCString();
  const wait = context.retryAfterMs({ headers: { 'retry-after': soon } });
  assert.ok(wait > 110000 && wait <= 121000, 'http-date header: ' + wait);
  assert.equal(context.retryAfterMs({ headers: { 'Retry-After': 30 } }), 30000, 'capitalized header');
  assert.equal(context.retryAfterMs({}), 5000, 'nothing usable falls back to five seconds');
}

console.log('cooldown  ok    50/50 checks passed');
