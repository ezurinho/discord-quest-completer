'use strict';

/*
 * El enfriamiento de un 429 vive en el disco, no solo en memoria: una recarga
 * tiene que seguir esperando lo que el sitio pidio, con sus strikes, y un pedido
 * limpio tiene que borrarlo. Estas pruebas ejecutan las funciones reales del
 * archivo publicado, asi que una divergencia se ve antes de pegar el script.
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

const block = ['coolDownRead', 'coolDownSave', 'coolDownClear', 'coolDown', 'coolDownLeft', 'coolDownStrike', 'coolDownClock']
  .map(grab)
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
  };
  vm.runInNewContext(block + '\n;', context);
  return { context, store };
}

const KEY = 'dqc-pause:u1';

// Un 429 guarda el plazo y los strikes, y una recarga los restaura.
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

// El formato viejo (solo el numero) se sigue leyendo: nadie queda sin espera.
{
  const { context, store } = sandbox();
  store.set(KEY, String(Date.now() + 60000));
  context.coolDownRead();
  assert.ok(context.pauseUntil > Date.now(), 'a legacy number is still a deadline');
  assert.equal(context.limits, 0, 'without strikes it starts at zero');
}

// Un plazo que ya paso no aparca la cola y no deja basura en el disco.
{
  const { context, store } = sandbox();
  store.set(KEY, JSON.stringify({ until: Date.now() - 1000, strikes: 3 }));
  context.coolDownRead();
  assert.equal(context.pauseUntil, 0, 'a past deadline does not park');
  assert.equal(context.limits, 0);
  assert.equal(store.has(KEY), false, 'and the stale key is removed');
}

// Un pedido limpio borra el enfriamiento que el sitio ya perdono.
{
  const { context, store } = sandbox();
  context.coolDown(60000);
  context.coolDownClear();
  assert.equal(context.pauseUntil, 0);
  assert.equal(context.limits, 0);
  assert.equal(store.has(KEY), false, 'a clean request clears the saved cooldown');
}

// Un plazo guardado con dos strikes los expone por el mismo dueno del plazo.
{
  const { context, store } = sandbox();
  store.set(KEY, JSON.stringify({ until: Date.now() + 60000, strikes: 2 }));
  context.coolDownRead();
  assert.equal(context.coolDownStrike(), 2, 'two saved strikes are readable');
}

// Los strikes persisten y escalan el proximo plazo: el limite no vuelve a uno.
{
  const { context, store } = sandbox();
  context.coolDown(1000);
  const first = context.pauseUntil;
  context.coolDown(1000);
  assert.equal(context.limits, 2);
  assert.ok(context.pauseUntil > first, 'the second strike waits longer');
  assert.equal(JSON.parse(store.get(KEY)).strikes, 2, 'and both are saved');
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

// El plazo tambien se lee como hora local, no solo como cuenta atras.
{
  const { context } = sandbox();
  assert.equal(context.coolDownClock(new Date(2026, 0, 15, 4, 12).getTime()), '04:12', 'the deadline renders as a 24 h clock');
  assert.equal(context.coolDownClock(new Date(2026, 0, 15, 0, 5).getTime()), '00:05', 'with two digits');
}

console.log('cooldown  ok    9/9 checks passed');
