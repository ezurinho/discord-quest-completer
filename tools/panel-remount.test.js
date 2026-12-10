'use strict';

// A second paste on the same channel must replace the panel, not add one.
// The mocked client is the harness DOM, its localStorage, and the stop hook a
// real client exposes as window.__dqcStop. Two copies would double every
// progress request, so the first copy has to stop.

const assert = require('node:assert/strict');
const test = require('node:test');

const { boot, loadPanel, QUESTS } = require('./panel-harness');

function panels(document) {
  return document.body.children.filter((node) => node.id === 'dqc-panel');
}

function sheets(document) {
  return document.head.children.filter((node) => node.tagName === 'STYLE');
}

test('a second paste leaves one panel, one stylesheet and no old chip', () => {
  const { document, context, api } = loadPanel();
  const first = document.getElementById('dqc-panel');
  assert.ok(first, 'the first paste must mount a panel');
  api.setQuests(QUESTS);
  const cards = first.querySelectorAll('.dqc-card').length;
  assert.ok(cards > 0, 'the first panel must show cards');
  assert.equal(sheets(document).length, 1);

  // Watch the old copy's stop hook before the second paste replaces it.
  const realStop = context.__dqcStop;
  let stopped = 0;
  context.__dqcStop = () => { stopped++; realStop(); };

  const second = boot(context);

  assert.equal(stopped, 1, 'the first copy must be stopped');
  assert.equal(panels(document).length, 1, 'one panel after the second paste');
  const panel = panels(document)[0];
  assert.notEqual(panel, first, 'the visible panel is the new one');
  assert.equal(sheets(document).length, 1, 'the old stylesheet must go');
  assert.equal(document.getElementById('dqc-bubble'), null, 'no old chip is left');

  second.setQuests(QUESTS);
  assert.equal(panel.querySelectorAll('.dqc-card').length, cards, 'cards are rebuilt, not doubled');
});

test('the stop hook of the live copy is the one a third paste calls', () => {
  const { document, context } = loadPanel();
  const firstStop = context.__dqcStop;
  boot(context);
  const secondStop = context.__dqcStop;
  assert.notEqual(secondStop, firstStop, 'each boot installs its own stop');
  let stopped = 0;
  const real = secondStop;
  context.__dqcStop = () => { stopped++; real(); };
  boot(context);
  assert.equal(stopped, 1);
  assert.equal(panels(document).length, 1);
});
