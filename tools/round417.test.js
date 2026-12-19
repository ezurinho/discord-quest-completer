'use strict';

// 4.17.0: queue lineup line in the footer (counts by task type) with the
// helper, footer hook and render wiring covered.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'discord-quest-completer.js'), 'utf8');
const panel = fs.readFileSync(path.join(root, 'src', '30-panel.js'), 'utf8');
const work = fs.readFileSync(path.join(root, 'src', '40-work.js'), 'utf8');

function grab(name) {
  let at = source.indexOf('function ' + name + '(');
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

const { helperLine } = vm.runInNewContext(
  grab('helperLine') + '\n;({ helperLine });',
  {
    taskOf: (q) => q.task,
    isSupported: () => true,
  },
);

const empty = helperLine([]);
assert.equal(empty.count, 0);
assert.equal(empty.text, 'queue empty');
assert.equal(empty.parts.length, 0);
assert.equal(helperLine(null).text, 'queue empty', 'junk input reads empty');
const quests = [
  { id: 'a', task: { key: 'WATCH_VIDEO', name: 'A' } },
  { id: 'b', task: { key: 'PLAY_ON_DESKTOP', name: 'B' } },
  { id: 'c', task: { key: 'PLAY_ON_DESKTOP', name: 'C' } },
  { id: 'd', task: { key: 'PLAY_ACTIVITY', name: 'D' } },
  { id: 'e', task: { key: 'WATCH_VIDEO', name: 'E' }, userStatus: { claimedAt: new Date().toISOString() } },
  { id: 'f', task: { key: 'WATCH_VIDEO', name: 'F' }, userStatus: { completedAt: new Date().toISOString() } },
];
const line = helperLine(quests);
assert.equal(line.count, 4, 'claimed and completed quests stay out of the lineup');
assert.equal(line.text, 'queue 4 \u00b7 play 2 \u00b7 voice 1 \u00b7 video 1', 'two play quests lead, then voice and video');
assert.equal(Array.from(line.parts).map((p) => p.key).join(','), 'PLAY_ON_DESKTOP,PLAY_ACTIVITY,WATCH_VIDEO');

const many = Array.from({ length: 6 }, (_, i) => ({ id: 'x' + i, task: { key: i < 3 ? 'WATCH_VIDEO' : i < 5 ? 'PLAY_ON_DESKTOP' : 'PLAY_ACTIVITY' } }));
assert.equal(helperLine(many).text, 'queue 6 \u00b7 video 3 \u00b7 play 2 \u00b7 voice 1');
const unknown = helperLine([{ id: 'z', task: { key: 'SOMETHING_ELSE' } }]);
assert.equal(unknown.text, 'queue 1 \u00b7 game 1', 'unknown task types read as game');

assert.match(panel, /data-helpline role="status"/, 'the footer carries the lineup line');
assert.ok(panel.includes(':not([data-helpline])'), 'Simple mode keeps the lineup line in the footer');
assert.match(work, /helperLine\(state\.quests\)/, 'the render paints the lineup line');
assert.match(work, /querySelector\('\[data-helpline\]'\)/, 'the render looks up the lineup span');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
assert.ok(/^4\.(1[7-9]|[2-9]\d)\.\d+$/.test(pkg.version), 'version stays at 4.17 or newer');
assert.ok(pkg.scripts.check.includes('tools/round417.test.js'), 'round 417 test is wired into npm run check');
assert.ok(fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8').includes('## 4.17.0'));
console.log('round 417: queue lineup line, helper buckets, footer hook, simple mode');
