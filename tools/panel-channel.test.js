'use strict';

// The panel belongs to the channel where it was opened. A channel switch in
// the Discord client is a history change, not a page load. The open panel must
// close itself: node, style, chip, timers and the route hook. A mount on the
// new channel must give one fresh panel, not a second copy.

const assert = require('node:assert/strict');
const test = require('node:test');

const { loadPanel, QUESTS } = require('./panel-harness');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const panels = (document) => document.body.children.filter((node) => node.id === 'dqc-panel');
const sheets = (document) => document.head.children.filter((node) => node.id === 'dqc-style');

test('a channel switch closes the panel and leaves nothing running', async () => {
  const { document, api, context, history, base, location } = loadPanel();
  const panel = document.getElementById('dqc-panel');
  assert.ok(panel, 'the panel mounts on channel A');
  assert.equal(location.pathname, '/channels/@me/1001');

  // A hidden panel counts: the chip goes with it.
  panel.querySelector('#dqc-hide').click();
  assert.equal(panel.style.display, 'none');
  assert.ok(document.getElementById('dqc-bubble'), 'the chip brings the panel back');

  assert.notEqual(history.pushState, base.pushState, 'the open panel watches the route');
  assert.equal(context.__dqcListeners('popstate'), 1);

  let ticks = 0;
  api.state.pulse = setInterval(() => { ticks++; }, 10);
  api.state.video = setTimeout(() => { ticks += 1000; }, 5000);
  await sleep(30);
  assert.ok(ticks > 0, 'a timer is alive before the switch');

  context.__dqcChannel('2002');

  assert.equal(location.pathname, '/channels/@me/2002');
  assert.equal(panels(document).length, 0, 'the panel node is gone');
  assert.equal(sheets(document).length, 0, 'the stylesheet is gone');
  assert.equal(document.getElementById('dqc-bubble'), null, 'the chip is gone');
  assert.equal(api.state.pulse, null, 'the pulse timer stopped');
  assert.equal(api.state.video, null, 'the video timer stopped');
  assert.equal(context.__dqcListeners('popstate'), 0, 'the route listener is gone');
  assert.equal(history.pushState, base.pushState, 'pushState is back');
  assert.equal(history.replaceState, base.replaceState, 'replaceState is back');

  const frozen = ticks;
  await sleep(40);
  assert.equal(ticks, frozen, 'no timer kept running after the switch');

  // The new channel gets one fresh panel.
  api.mount();
  api.setQuests(QUESTS);
  assert.equal(panels(document).length, 1, 'one panel on the new channel');
  assert.equal(sheets(document).length, 1, 'one stylesheet on the new channel');
  assert.equal(panels(document)[0].querySelectorAll('.dqc-card').length, QUESTS.length);
  assert.equal(document.getElementById('dqc-bubble'), null, 'no old chip is left');
});

test('a replaceState switch and a back step close the panel too', () => {
  const replaced = loadPanel();
  replaced.history.replaceState(null, '', '/channels/@me/2003');
  assert.equal(panels(replaced.document).length, 0, 'replaceState closes the panel');
  assert.equal(replaced.context.__dqcListeners('popstate'), 0);

  const back = loadPanel();
  back.context.__dqcBack('2004');
  assert.equal(panels(back.document).length, 0, 'the back button closes the panel');
  assert.equal(back.context.__dqcListeners('popstate'), 0);
});

test('a history write on the same channel keeps the panel open', () => {
  const { document, context } = loadPanel();
  context.history.pushState(null, '', '/channels/@me/1001');
  assert.equal(panels(document).length, 1, 'pushState on the same path changes nothing');
  context.__dqcBack('1001');
  assert.equal(panels(document).length, 1, 'a back step to the same path changes nothing');
});
