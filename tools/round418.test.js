'use strict';

// 4.18.0: ready-to-claim line in the footer (finished, unclaimed quests and
// their orbs) with the helper, footer hook and render wiring covered.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'discord-quest-completer.js'), 'utf8');
const panel = fs.readFileSync(path.join(root, 'src', '30-panel.js'), 'utf8');
const work = fs.readFileSync(path.join(root, 'src', '40-work.js'), 'utf8');
const client = fs.readFileSync(path.join(root, 'src', '20-client.js'), 'utf8');

function grab(text, name) {
  let at = text.indexOf('function ' + name + '(');
  assert.ok(at >= 0, 'missing ' + name);
  let depth = 0;
  for (let i = text.indexOf('{', at); i < text.length; i += 1) {
    if (text[i] === '{') depth += 1;
    if (text[i] === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(at, i + 1);
    }
  }
  throw new Error('unbalanced ' + name);
}

const ctx = {};
vm.runInNewContext(grab(client, 'orbsOf') + '\n' + grab(client, 'readyLine') + '\n;this.readyLine = readyLine;', ctx);
const { readyLine } = ctx;

const empty = readyLine([]);
assert.equal(empty.count, 0);
assert.equal(empty.orbs, 0);
assert.equal(empty.text, 'ready to claim: none');
assert.equal(readyLine(null).text, 'ready to claim: none', 'junk input reads none');

const orbs = (n) => ({ config: { rewards: [{ orbQuantity: n }] } });
const quests = [
  { id: 'a', config: orbs(100).config, userStatus: { completedAt: '2026-12-19T10:00:00Z' } },
  { id: 'b', config: orbs(50).config, userStatus: { completedAt: '2026-12-19T11:00:00Z' } },
  { id: 'c', config: orbs(999).config, userStatus: { completedAt: '2026-12-19T11:00:00Z', claimedAt: '2026-12-19T11:05:00Z' } },
  { id: 'd', config: orbs(500).config, userStatus: {} },
  { id: 'e', config: orbs(25).config },
  null,
];
const line = readyLine(quests);
assert.equal(line.count, 2, 'only finished and unclaimed quests count');
assert.equal(line.orbs, 150);
assert.equal(line.text, 'ready to claim: 2 \u00b7 150 orbs', 'count, middle dot, orb sum');

const one = readyLine([{ id: 'x', config: orbs(1).config, userStatus: { completedAt: '2026-12-19T10:00:00Z' } }]);
assert.equal(one.text, 'ready to claim: 1 \u00b7 1 orb', 'singular orb');
const big = readyLine([{ id: 'y', config: orbs(12500).config, userStatus: { completedAt: '2026-12-19T10:00:00Z' } }]);
assert.equal(big.text, 'ready to claim: 1 \u00b7 12,500 orbs', 'thousands separator');
const noReward = readyLine([{ id: 'z', userStatus: { completedAt: '2026-12-19T10:00:00Z' } }]);
assert.equal(noReward.text, 'ready to claim: 1 \u00b7 0 orbs', 'missing rewards read zero, not NaN');

assert.match(panel, /data-ready role="status"/, 'the footer carries the ready line');
assert.match(panel, /data-ready-count="0" data-ready-orbs="0"/, 'the ready span starts at zero');
assert.ok(panel.includes(':not([data-ready])'), 'Simple mode keeps the ready line in the footer');
assert.match(work, /readyLine\(state\.quests\)/, 'the render paints the ready line');
assert.match(work, /querySelector\('\[data-ready\]'\)/, 'the render looks up the ready span');
assert.ok(work.indexOf("data-ready-count") > work.indexOf("data-helpline-count"), 'ready line is painted after the lineup line');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
assert.ok(/^4\.(1[89]|[2-9]\d)\.\d+$/.test(pkg.version), 'version stays at 4.18 or newer');
assert.ok(pkg.scripts.check.includes('tools/round418.test.js'), 'round 418 test is wired into npm run check');
assert.ok(fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8').includes('## 4.18.0'));
assert.ok(source.includes('function readyLine('), 'the built script carries readyLine');
console.log('round 418: ready-to-claim line, orb sum, footer hook, simple mode');
