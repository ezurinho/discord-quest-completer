'use strict';

// 4.64.0: repo agent package-lock metadata check and action, context streak
// penalty, real cycle and docs pins.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { version } = require('../package.json');
const BUDGET = require('./budget');
const agent = require('../src/agent.js');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const tmp = (prefix) => fs.mkdtempSync(path.join(os.tmpdir(), prefix));
const cleanups = [];
process.on('exit', () => { for (const dir of cleanups) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (err) { /* best effort */ } } });

function fakeNodeEnv(files = {}, opts = {}) {
  const map = new Map(Object.entries(files)), memory = { text: opts.memory === undefined ? null : opts.memory };
  const ok = { status: 0, stdout: 'ok\n', stderr: '' };
  return {
    node: true, root: '/fake', label: '.agent/memory.json', memoryPath: '/fake/.agent/memory.json', version: '', map,
    read(rel) { return map.has(rel) ? map.get(rel) : null; },
    write(rel, text) { map.set(rel, String(text)); return true; },
    exists(rel) { return map.has(rel); },
    list(rel) { return (opts.lists && opts.lists[rel]) || []; },
    run() { return { ...ok }; },
    runBin() { return { ...ok }; },
    memoryRead() { return memory.text; },
    memoryWrite(text) { memory.text = String(text); return true; },
    storageOk() { return true; }
  };
}

const V = '4.64.0';
const NAME = 'discord-quest-completer';
const goodLock = JSON.stringify({ name: NAME, version: V, lockfileVersion: 3, requires: true, packages: { '': { name: NAME, version: V, license: 'MIT' }, 'node_modules/a': { version: '1.0.0' } } }, null, 2) + '\n';
const goodFiles = {
  'package.json': JSON.stringify({ name: NAME, version: V, scripts: { check: 'node tools/alpha.test.js && node tools/beta.test.js', 'test:round459': 'node tools/round459.test.js' } }),
  'package-lock.json': goodLock,
  'src/00-header.js': '/* Discord Quest Completer 4.64.0 — paste */\n',
  'src/10-setup.js': "const VERSION = '4.64.0';\n",
  'README.md': 'badge Download-v4.64.0 link releases/tag/v4.64.0\n',
  'SHA256SUMS.txt': agent.sha256('js') + '  discord-quest-completer.js\n' + agent.sha256('user') + '  discord-quest-completer.user.js\n',
  'discord-quest-completer.js': 'js',
  'discord-quest-completer.user.js': 'user',
  'CHANGELOG.md': '## 4.64.0 — 2026-12-31\n',
  'docs/VERIFY.md': '## Repo agent (4.64.0)\n',
  'docs/ROUND94.md': '# Round 94 — repo agent\n',
  '.github/workflows/check.yml': 'steps:\n  - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1\n',
  'tools/build.js': '', 'tools/build-userscript.js': '', 'tools/check.js': '', 'tools/check-english.js': '', 'tools/english-comments.test.js': '', 'tools/readme.test.js': '', 'tools/panel-map.test.js': '', 'tools/panel-remount.test.js': ''
};
const happyLists = { '.github/workflows': ['check.yml'], tools: ['alpha.test.js', 'beta.test.js', 'other.js'] };
const makeStorage = () => { const map = new Map(); return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) }; };
const lockOf = (patch) => { const lock = JSON.parse(goodLock); patch(lock); return JSON.stringify(lock, null, 2) + '\n'; };

// ---- version pins, docs and the build budget ------------------------------
assert.equal(version, '4.64.0', 'the package carries the new version');
assert.match(read('src/00-header.js'), /Discord Quest Completer 4.64.0/);
assert.match(read('src/10-setup.js'), /const VERSION = '4.64.0'/);
assert.match(read('README.md'), /Download-v4.64.0/);
assert.match(read('README.md'), /releases\/tag\/v4.64.0/);
assert.match(read('README.md'), /lock_meta/);
assert.match(read('README.md'), /sync_lock_meta/);
assert.match(read('README.md'), /context streak/i);
assert.match(read('CHANGELOG.md'), /## 4.64.0/);
assert.match(read('CHANGELOG.md'), /lock_meta/);
assert.match(read('CHANGELOG.md'), /context streak/i);
assert.match(read('docs/VERIFY.md'), /\(4.64.0\)/);
assert.match(read('docs/VERIFY.md'), /sync_lock_meta/);
assert.match(read('docs/ROUND94.md'), /Round 94/);
assert.match(read('docs/ROUND94.md'), /score_rate/);
assert.match(read('docs/ROUND94.md'), /lock_meta/);
assert.match(read('package.json'), /tools\/round463\.test\.js/);
assert.match(read('package.json'), /"test:round463"/);
assert.match(read('src/README.md'), /lock metadata sync/);
assert.match(read('tools/check.js'), /'lock_meta'/);
assert.match(read('tools/check.js'), /sync_lock_meta/);
const oldRounds = fs.readdirSync(path.join(root, 'tools')).filter((name) => /^round4(?:2[7-9]|[3-4][0-9]|5[0-9]|6[0-2])\.test\.js$/.test(name));
assert.ok(oldRounds.length >= 36, 'the old round tests are present');
for (const name of oldRounds) {
  const text = read('tools/' + name);
  assert.ok(!text.includes('4.62.0'), name + ' no longer pins 4.62.0');
  assert.ok(text.includes('4.64.0'), name + ' pins 4.64.0');
}
const built = read('discord-quest-completer.js');
const builtLines = built.split('\n').length - 1;
assert.ok(BUDGET - builtLines >= 25, 'the paste build keeps 25 free lines: ' + builtLines + ' of ' + BUDGET);
for (const needle of ['AGENT_STREAK_PENALTY', 'function agentStreakFactor(memory, kind, context', 'function agentCheckLockMeta(', 'function agentActLockMeta(', "'lock_meta'", 'sync_lock_meta', 'sync package-lock metadata']) {
  assert.ok(built.includes(needle), 'the built script carries: ' + needle);
}

// ---- context streak penalty ----------------------------------------------
const row = (kind, context, ok) => ({ ts: 't', kind, context, score: 0.3, ok, detail: '' });
const baseStat = (streak = 0) => ({ wins: 1, losses: 0, tries: 1, streak, last: 't' });
const memoryWith = (stat, history) => ({ version: 1, stats: { k: stat }, blocked: [], history });
assert.equal(agent.streakFactor(agent.memoryDefault(), 'k', 'ctx'), 1);
assert.equal(agent.streakFactor(memoryWith(baseStat(0), [row('k', 'ctx', false)]), 'k', 'ctx'), 1, 'one context failure keeps the plain score');
assert.equal(agent.streakFactor(memoryWith(baseStat(0), [row('k', 'ctx', false), row('k', 'ctx', false)]), 'k', 'ctx'), 0.8, 'two context failures lower the score');
assert.ok(Math.abs(agent.streakFactor(memoryWith(baseStat(0), [row('k', 'ctx', false), row('k', 'ctx', false), row('k', 'ctx', false)]), 'k', 'ctx') - 2 / 3) < 1e-12);
assert.equal(agent.streakFactor(memoryWith(baseStat(0), [row('k', 'ctx', false), row('k', 'ctx', false)]), 'k', 'other'), 1, 'another context keeps the plain score');
assert.equal(agent.streakFactor(memoryWith(baseStat(0), [row('k', 'ctx', false), row('k', 'ctx', false)]), 'k'), 1, 'no context argument keeps the kind factor only');
assert.equal(agent.streakFactor(memoryWith(baseStat(0), [row('k', 'ctx', false), row('k', 'ctx', false), row('k', 'ctx', true)]), 'k', 'ctx'), 1, 'a context success resets the run');
assert.equal(agent.streakFactor(memoryWith(baseStat(0), [row('k', 'ctx', false), row('other', 'ctx', false), row('k', 'ctx', false)]), 'k', 'ctx'), 0.8, 'other kinds do not break the context run');
assert.equal(agent.streakFactor(memoryWith(baseStat(1), [row('k', 'ctx', false), row('k', 'ctx', false)]), 'k', 'ctx'), 0.8, 'the larger of kind streak and context run wins');
assert.equal(agent.streakFactor(memoryWith(baseStat(2), []), 'k', 'ctx'), 0.8, 'the kind streak still applies');
assert.ok(Math.abs(agent.streakFactor(memoryWith(baseStat(2), [row('k', 'ctx', false), row('k', 'ctx', false), row('k', 'ctx', false)]), 'k', 'ctx') - 2 / 3) < 1e-12, 'three context failures beat a kind streak of two');
const streakEnv = agent.browserEnv({ storage: makeStorage(), version: V });
const ctxMemory = memoryWith({ wins: 1, losses: 0, tries: 1, streak: 0, last: 't' }, [row('fix_english_copy', 'README.md', false), row('fix_english_copy', 'README.md', false)]);
ctxMemory.stats.fix_english_copy = { wins: 1, losses: 0, tries: 1, streak: 0, last: 't' };
const englishObs = { checks: [{ name: 'english', ok: false, detail: 'README.md:1: bad' }] };
const ctxCands = agent.decide(englishObs, { env: streakEnv, memory: ctxMemory });
assert.equal(ctxCands.length, 1);
assert.equal(ctxCands[0].kind, 'fix_english_copy');
assert.equal(ctxCands[0].context, 'README.md');
assert.ok(Math.abs(ctxCands[0].score - 0.55 * (0.25 + 0.75 * agent.scoreRate(ctxMemory, 'fix_english_copy', 'README.md')) * 0.8) < 1e-12, 'decide applies the context streak factor');
const otherObs = { checks: [{ name: 'english', ok: false, detail: 'src/a.js:1: bad' }] };
const otherCands = agent.decide(otherObs, { env: streakEnv, memory: ctxMemory });
assert.ok(Math.abs(otherCands[0].score - 0.55 * (0.25 + 0.75 * agent.scoreRate(ctxMemory, 'fix_english_copy', 'src/a.js'))) < 1e-12, 'another context keeps the plain score');

// ---- lock_meta check and sync_lock_meta action ----------------------------
const healthyEnv = fakeNodeEnv(goodFiles, { lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
const healthyObs = agent.observe({ env: healthyEnv, ci: false, tests: false });
assert.equal(healthyObs.checks.length, 15);
assert.ok(healthyObs.checks.every((c) => c.ok), 'the fake repo is healthy: ' + JSON.stringify(healthyObs.checks.filter((c) => !c.ok)));
assert.equal(healthyObs.checks.find((c) => c.name === 'lock_meta').detail, 'package-lock metadata matches package.json');
assert.ok(!agent.decide(healthyObs, { env: healthyEnv }).some((c) => c.kind === 'sync_lock_meta'));

const badLockAll = lockOf((lock) => { lock.name = 'wrong'; lock.version = '1.0.0'; lock.packages[''].name = 'wrong-root'; lock.packages[''].version = '2.0.0'; });
const badLockEnv = fakeNodeEnv({ ...goodFiles, 'package-lock.json': badLockAll }, { lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
const badLockObs = agent.observe({ env: badLockEnv, ci: false, tests: false });
const lockCheck = badLockObs.checks.find((c) => c.name === 'lock_meta');
assert.equal(lockCheck.ok, false);
assert.equal(lockCheck.detail, 'mismatch: name (wrong), version (1.0.0), packages name (wrong-root), packages version (2.0.0)');
const lockCands = agent.decide(badLockObs, { env: badLockEnv, memory: agent.memoryDefault() });
const lockCand = lockCands.find((c) => c.kind === 'sync_lock_meta');
assert.ok(lockCand, 'the failed check emits the lock action');
assert.equal(lockCand.context, 'package-lock.json');
assert.equal(lockCand.title, 'sync package-lock metadata');
assert.equal(lockCand.base, 0.65);
assert.ok(Math.abs(lockCand.score - 0.65 * 0.625) < 1e-12);
const lockDry = agent.act(lockCand, { env: badLockEnv, dryRun: true });
assert.equal(lockDry.ok, true);
assert.equal(lockDry.changed, false);
assert.equal(lockDry.wouldChange, true);
assert.equal(lockDry.detail, 'would sync package-lock metadata: name, version, packages name, packages version');
assert.equal(badLockEnv.read('package-lock.json'), badLockAll, 'dry run leaves the lock alone');
const lockFixed = agent.act(lockCand, { env: badLockEnv });
assert.equal(lockFixed.ok, true);
assert.equal(lockFixed.changed, true);
assert.equal(lockFixed.detail, 'synced package-lock metadata: name, version, packages name, packages version');
assert.equal(badLockEnv.read('package-lock.json'), goodLock, 'the action restores the lock metadata byte for byte');
assert.equal(agent.act(lockCand, { env: badLockEnv }).changed, false, 'the action is idempotent');
assert.equal(agent.act(lockCand, { env: badLockEnv }).detail, 'package-lock metadata matches package.json');
assert.equal(agent.observe({ env: badLockEnv, ci: false, tests: false }).checks.find((c) => c.name === 'lock_meta').ok, true);

const rootOnlyLock = lockOf((lock) => { lock.packages[''].version = '1.0.0'; });
const rootOnlyEnv = fakeNodeEnv({ ...goodFiles, 'package-lock.json': rootOnlyLock }, { lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
const rootOnlyCheck = agent.observe({ env: rootOnlyEnv, ci: false, tests: false }).checks.find((c) => c.name === 'lock_meta');
assert.equal(rootOnlyCheck.detail, 'mismatch: packages version (1.0.0)');
const rootOnlyAct = agent.act({ kind: 'sync_lock_meta', context: 'package-lock.json' }, { env: rootOnlyEnv });
assert.equal(rootOnlyAct.ok, true);
assert.equal(rootOnlyAct.detail, 'synced package-lock metadata: packages version');
assert.equal(rootOnlyEnv.read('package-lock.json'), goodLock);

const edgeEnv = (files) => fakeNodeEnv(files, { lists: { ...happyLists, tools: ['alpha.test.js', 'beta.test.js'] }, memory: JSON.stringify(agent.memoryDefault()) });
const noLockFiles = { ...goodFiles }; delete noLockFiles['package-lock.json'];
assert.equal(agent.observe({ env: edgeEnv({}), ci: false, tests: false }).checks.find((c) => c.name === 'lock_meta').detail, 'package.json is missing');
assert.equal(agent.observe({ env: edgeEnv({ 'package.json': '{bad' }), ci: false, tests: false }).checks.find((c) => c.name === 'lock_meta').detail, 'package.json is not valid JSON');
assert.equal(agent.observe({ env: edgeEnv({ 'package.json': JSON.stringify({ version: V }) }), ci: false, tests: false }).checks.find((c) => c.name === 'lock_meta').detail, 'package.json name or version is missing');
assert.equal(agent.observe({ env: edgeEnv({ 'package.json': JSON.stringify({ name: NAME }) }), ci: false, tests: false }).checks.find((c) => c.name === 'lock_meta').detail, 'package.json name or version is missing');
assert.equal(agent.observe({ env: edgeEnv({ 'package.json': goodFiles['package.json'] }), ci: false, tests: false }).checks.find((c) => c.name === 'lock_meta').detail, 'package-lock.json is missing');
assert.equal(agent.observe({ env: edgeEnv({ 'package.json': goodFiles['package.json'], 'package-lock.json': '{bad' }), ci: false, tests: false }).checks.find((c) => c.name === 'lock_meta').detail, 'package-lock.json is not valid JSON');
assert.equal(agent.observe({ env: edgeEnv({ 'package.json': goodFiles['package.json'], 'package-lock.json': JSON.stringify({ name: NAME, version: V }) }), ci: false, tests: false }).checks.find((c) => c.name === 'lock_meta').detail, 'package-lock.json packages are missing');
assert.equal(agent.observe({ env: edgeEnv({ 'package.json': goodFiles['package.json'], 'package-lock.json': JSON.stringify({ name: NAME, version: V, packages: {} }) }), ci: false, tests: false }).checks.find((c) => c.name === 'lock_meta').detail, 'package-lock.json packages are missing');
for (const [files, detail] of [
  [{}, 'package.json is missing'],
  [{ 'package.json': '{bad' }, 'package.json is not valid JSON'],
  [{ 'package.json': JSON.stringify({ version: V }) }, 'package.json name or version is missing'],
  [{ 'package.json': goodFiles['package.json'] }, 'package-lock.json is missing'],
  [{ 'package.json': goodFiles['package.json'], 'package-lock.json': '{bad' }, 'package-lock.json is not valid JSON'],
  [{ 'package.json': goodFiles['package.json'], 'package-lock.json': JSON.stringify({ name: NAME, version: V }) }, 'package-lock.json packages are missing']
]) {
  const badAct = agent.act({ kind: 'sync_lock_meta', context: 'package-lock.json' }, { env: edgeEnv(files) });
  assert.equal(badAct.ok, false, detail);
  assert.equal(badAct.changed, false);
  assert.equal(badAct.detail, detail);
}
assert.equal(agent.act({ kind: 'sync_lock_meta', context: 'package-lock.json' }, { env: healthyEnv }).detail, 'package-lock metadata matches package.json');
assert.equal(agent.act({ kind: 'sync_lock_meta', context: 'package-lock.json' }, { env: agent.browserEnv({ storage: makeStorage(), version: V }) }).detail, 'file edits run in the CLI, not in the browser');

// Fake cycle: the lock action runs, learns a win and the next cycle is clean.
const nameOnlyLock = lockOf((lock) => { lock.name = 'wrong'; lock.packages[''].name = 'wrong-root'; });
const cycleEnv = fakeNodeEnv({ ...goodFiles, 'package-lock.json': nameOnlyLock }, { lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
const cycle1 = agent.run_cycle({ env: cycleEnv, ci: false, tests: false, ts: '2026-12-31T00:00:00Z' });
assert.equal(cycle1.chosen.kind, 'sync_lock_meta');
assert.equal(cycle1.result.ok, true);
assert.equal(cycle1.result.changed, true);
assert.equal(cycle1.result.detail, 'synced package-lock metadata: name, packages name');
assert.equal(cycle1.report_line, 'agent: sync package-lock metadata · hit rate 100% (1/1) · 0 blocked');
assert.equal(cycle1.memory.per_kind.sync_lock_meta.wins, 1);
assert.equal(cycle1.memory.per_kind.sync_lock_meta.streak, 0);
const cycle2 = agent.run_cycle({ env: cycleEnv, ci: false, tests: false, ts: '2026-12-31T00:01:00Z' });
assert.equal(cycle2.chosen, null);
assert.equal(cycle2.report_line, 'agent: nothing to do · hit rate 100% (1/1) · 0 blocked');

// ---- real repo observation and real cycle on a copy -----------------------
const repoObs = agent.observe({ root, ci: false, tests: false, ts: '2026-12-31T00:10:00Z' });
assert.equal(repoObs.version, '4.64.0');
assert.equal(repoObs.checks.length, 15);
for (const name of ['version_sync', 'tools_check', 'build_fresh', 'english', 'readme_truth', 'checksums', 'docs', 'panel_map', 'round_scripts', 'check_tests', 'check_dupes', 'workflow_pins', 'lock_meta', 'lock_deps', 'memory']) {
  const check = repoObs.checks.find((c) => c.name === name);
  assert.ok(check, 'real check ' + name + ' exists');
  assert.equal(check.ok, true, 'real check ' + name + ' passes: ' + check.detail);
  assert.ok(typeof check.ms === 'number' && check.ms >= 0, name + ' reports ms');
}
assert.equal(repoObs.checks.find((c) => c.name === 'lock_meta').detail, 'package-lock metadata matches package.json');
assert.equal(repoObs.checks.find((c) => c.name === 'docs').detail, 'round doc, changelog and verify name v4.64.0');
assert.ok(typeof repoObs.duration_ms === 'number' && repoObs.duration_ms >= 0);
assert.deepEqual(repoObs.errors, []);

const copyDir = tmp('dqc-agent463-');
cleanups.push(copyDir);
for (const name of ['src', 'tools', 'docs', '.github']) fs.cpSync(path.join(root, name), path.join(copyDir, name), { recursive: true });
for (const name of ['package.json', 'package-lock.json', 'README.md', 'CHANGELOG.md', 'SHA256SUMS.txt', 'discord-quest-completer.js', 'discord-quest-completer.user.js']) fs.copyFileSync(path.join(root, name), path.join(copyDir, name));
const copyMemDir = tmp('dqc-agent463-mem-');
cleanups.push(copyMemDir);
const copyMemPath = path.join(copyMemDir, 'memory.json');
fs.writeFileSync(copyMemPath, JSON.stringify(agent.memoryDefault(), null, 2) + '\n');
const lockPath = path.join(copyDir, 'package-lock.json');
const realLock = fs.readFileSync(lockPath, 'utf8');
const renamedLock = JSON.parse(realLock);
renamedLock.name = 'wrong';
renamedLock.packages[''].name = 'wrong-root';
fs.writeFileSync(lockPath, JSON.stringify(renamedLock, null, 2) + '\n');
const realRun1 = agent.run_cycle({ root: copyDir, memoryPath: copyMemPath, ci: false, tests: false, ts: '2026-12-31T00:11:00Z' });
assert.equal(realRun1.chosen.kind, 'sync_lock_meta');
assert.equal(realRun1.result.ok, true);
assert.equal(realRun1.result.changed, true);
assert.equal(realRun1.result.detail, 'synced package-lock metadata: name, packages name');
assert.equal(realRun1.report_line, 'agent: sync package-lock metadata · hit rate 100% (1/1) · 0 blocked');
assert.equal(fs.readFileSync(lockPath, 'utf8').replace(/\r\n/g, '\n'), realLock.replace(/\r\n/g, '\n'), 'the action restores the real lock metadata');
const savedCopy = JSON.parse(fs.readFileSync(copyMemPath, 'utf8'));
assert.equal(savedCopy.stats.sync_lock_meta.wins, 1);
assert.equal(savedCopy.stats.sync_lock_meta.streak, 0);
assert.equal(savedCopy.history[0].kind, 'sync_lock_meta');
const realRun2 = agent.run_cycle({ root: copyDir, memoryPath: copyMemPath, ci: false, tests: false, ts: '2026-12-31T00:12:00Z' });
assert.equal(realRun2.chosen, null, 'the copy repo is clean after the fix: ' + JSON.stringify(realRun2.observation.checks.filter((c) => !c.ok)));
assert.equal(realRun2.report_line, 'agent: nothing to do · hit rate 100% (1/1) · 0 blocked');
const realStatus = agent.status({ env: agent.nodeEnv({ root: copyDir, memoryPath: copyMemPath }) });
assert.equal(realStatus.hit_rate, 1);
assert.equal(realStatus.per_kind.sync_lock_meta.confidence, 0.2);
assert.equal(realStatus.per_kind.sync_lock_meta.streak, 0);

console.log('round463: repo agent lock metadata and context streak penalty pass');
