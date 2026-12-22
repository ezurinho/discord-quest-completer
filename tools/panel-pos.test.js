'use strict';

// A panel saved on a wide monitor used to reopen off-screen on a laptop, with
// no drag handle in reach. The saved position is clamped to the viewport.
const assert = require('node:assert/strict');
const { loadPanel } = require('./panel-harness');

const far = loadPanel(undefined, { pos: { left: 5000, top: 5000 } });
const farPanel = far.document.getElementById('dqc-panel');
assert.equal(farPanel.style.left, '936px', '5000 is clamped to 1280 minus the 344 px panel');
assert.equal(farPanel.style.top, '620px', '5000 is clamped to 800 minus the 180 px panel');

const negative = loadPanel(undefined, { pos: { left: -40, top: -10 } });
const negativePanel = negative.document.getElementById('dqc-panel');
assert.equal(negativePanel.style.left, '0px');
assert.equal(negativePanel.style.top, '0px');

const inside = loadPanel(undefined, { pos: { left: 120, top: 80 } });
const insidePanel = inside.document.getElementById('dqc-panel');
assert.equal(insidePanel.style.left, '120px', 'a position that fits is left alone');
assert.equal(insidePanel.style.top, '80px');

const { clampPanelPos } = inside.api;
const stays = clampPanelPos(50, 40, 1000, 700, 344, 180);
assert.equal(stays.left, 50);
assert.equal(stays.top, 40);
const fits = clampPanelPos(900, 650, 1000, 700, 344, 180);
assert.equal(fits.left, 656);
assert.equal(fits.top, 520);
const unknown = clampPanelPos(50, 40, 0, 0, 344, 180);
assert.equal(unknown.left, 50, 'an unknown viewport does not move the panel');
assert.equal(unknown.top, 40);

const fire = (node, type, event) => { for (const handler of node.listeners.get(type) || []) handler(event); };

// A click on the header (no pointermove) must not move the panel to 0,0 or save a position.
const clickPanel = loadPanel();
const clickHandle = clickPanel.document.querySelector('[data-drag]');
const clickNode = clickPanel.document.getElementById('dqc-panel');
fire(clickHandle, 'pointerdown', { target: { closest: () => null }, clientX: 40, clientY: 30, pointerId: 1 });
fire(clickHandle, 'pointerup', {});
assert.equal(clickNode.style.left, undefined, 'a header click does not move the panel');
assert.equal(clickNode.style.top, undefined, 'a header click does not move the panel');
assert.equal(clickPanel.context.localStorage.getItem('dqc-pos'), null, 'a header click does not save a position');

// A real drag moves the panel and saves the position.
const dragPanel = loadPanel();
const dragHandle = dragPanel.document.querySelector('[data-drag]');
const dragNode = dragPanel.document.getElementById('dqc-panel');
fire(dragHandle, 'pointerdown', { target: { closest: () => null }, clientX: 40, clientY: 30, pointerId: 1 });
fire(dragHandle, 'pointermove', { clientX: 140, clientY: 130 });
dragNode.offsetLeft = 100; dragNode.offsetTop = 100;
fire(dragHandle, 'pointerup', {});
assert.equal(dragNode.style.left, '100px', 'a drag moves the panel by the pointer delta');
assert.equal(dragNode.style.top, '100px', 'a drag moves the panel by the pointer delta');
assert.deepEqual(JSON.parse(dragPanel.context.localStorage.getItem('dqc-pos')), { left: 100, top: 100 }, 'a drag saves the panel position');

// A cancelled drag leaves the panel where it was and saves nothing.
const cancelPanel = loadPanel();
const cancelHandle = cancelPanel.document.querySelector('[data-drag]');
const cancelNode = cancelPanel.document.getElementById('dqc-panel');
fire(cancelHandle, 'pointerdown', { target: { closest: () => null }, clientX: 40, clientY: 30, pointerId: 1 });
fire(cancelHandle, 'pointermove', { clientX: 140, clientY: 130 });
fire(cancelHandle, 'pointercancel', {});
assert.equal(cancelPanel.context.localStorage.getItem('dqc-pos'), null, 'a cancelled drag saves nothing');
assert.equal(cancelNode.style.left, '100px', 'a cancelled drag keeps the last moved position');

console.log('panel-pos: 15/15 checks passed');
