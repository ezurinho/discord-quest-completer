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

console.log('panel-pos: 9/9 checks passed');
