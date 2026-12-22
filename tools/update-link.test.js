'use strict';

// The panel has no framework. This reads the shipped source and the paste
// artifact to prove the version link exists, points at the release and is
// wired to one check.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const panel = fs.readFileSync(path.join(root, 'src', '30-panel.js'), 'utf8');
const client = fs.readFileSync(path.join(root, 'src', '20-client.js'), 'utf8');
const lanes = fs.readFileSync(path.join(root, 'src', '45-work-lanes.js'), 'utf8');
const boot = fs.readFileSync(path.join(root, 'src', '50-lanes.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-quest-completer.js'), 'utf8');

assert.match(panel, /id="dqc-ver"[\s\S]{0,240}releases\/latest/);
assert.match(panel, /id="dqc-upd"/);
assert.match(panel, /#dqc-upd\[hidden\]/);
assert.match(client, /releases\/latest/);
assert.match(lanes, /function checkUpdate\(\)/);
assert.match(lanes, /UPDATE_API/);
assert.match(lanes, /newerRelease\(latest, VERSION\)/);
assert.match(boot, /checkUpdate\(\);/);
assert.match(built, /dqc-upd/);
assert.match(built, /checkUpdate\(\);/);

console.log('update link: version anchor, release href, one check call');
