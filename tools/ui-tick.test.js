'use strict';

// The retry line says "in 9s"; a request is not due every second, so the panel
// needs its own repaint while that count is on screen.
const assert = require('node:assert/strict');
const { loadPanel } = require('./panel-harness');

(async () => {
  const { document, api } = loadPanel();
  api.state.running = true;
  api.state.retries.set('watch', 1);
  api.state.retryUntil.set('watch', Date.now() + 9000);
  api.render();

  const row = () => document.querySelector('[data-queue-row]').textContent;
  const first = row();
  assert.match(first, /retry 1 in \d+s/);
  assert.ok(api.state.tick, 'a countdown schedules a repaint');

  await new Promise((resolve) => setTimeout(resolve, 1200));
  const second = row();
  const before = Number((first.match(/in (\d+)s/) || [])[1]);
  const after = Number((second.match(/in (\d+)s/) || [])[1]);
  assert.ok(Number.isFinite(after), 'the retry line still shows a count: ' + second);
  assert.ok(after < before, 'the count moved down: ' + first + ' -> ' + second);

  api.state.running = false;
  api.state.retryUntil.clear();
  api.render();
  console.log('ui tick: 4/4 checks passed');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
