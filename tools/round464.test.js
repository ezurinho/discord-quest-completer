'use strict';

// 4.64.0: repo agent package-lock dependency check and action, time-aware
// failure streak decay, real cycle and docs pins.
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
const goodLock = JSON.stringify({
  name: NAME,
  version: V,
  lockfileVersion: 3,
  requires: true,
  packages: {
    '': { name: NAME, version: V, license: 'MIT', dependencies: { alpha: '^1.0.0' }, devDependencies: { beta: '~2.0.0' } },
    'node_modules/alpha': { version: '1.0.0' },
    'node_modules/beta': { version: '2.0.0' }
  }
}, null, 2) + '\n';
const goodFiles = {
  'package.json': JSON.stringify({ name: NAME, version: V, scripts: { check: 'node tools/alpha.test.js && node tools/beta.test.js', 'test:round459': 'node tools/round459.test.js' }, dependencies: { alpha: '^1.0.0' }, devDependencies: { beta: '~2.0.0' } }),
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
assert.match(read('src/00-header.js'), /Discord Quest Completer 4\.64\.0/);
assert.match(read('src/10-setup.js'), /const VERSION = '4\.64\.0'/);
assert.match(read('README.md'), /Download-v4\.64\.0/);
assert.match(read('README.md'), /releases\/tag\/v4\.64\.0/);
assert.match(read('README.md'), /lock_deps/);
assert.match(read('README.md'), /sync_lock_deps/);
assert.match(read('README.md'), /old failure streaks/i);
assert.match(read('CHANGELOG.md'), /## 4\.64\.0/);
assert.match(read('CHANGELOG.md'), /lock_deps/);
assert.match(read('CHANGELOG.md'), /sync_lock_deps/);
assert.match(read('CHANGELOG.md'), /old failure streaks/i);
assert.match(read('docs/VERIFY.md'), /\(4\.64\.0\)/);
assert.match(read('docs/VERIFY.md'), /sync_lock_deps/);
assert.match(read('docs/ROUND94.md'), /Round 94/);
assert.match(read('docs/ROUND94.md'), /score_rate/);
assert.match(read('docs/ROUND94.md'), /lock_deps/);
assert.match(read('docs/ROUND94.md'), /streak decay/i);
assert.match(read('package.json'), /tools\/round464\.test\.js/);
assert.match(read('package.json'), /"test:round464"/);
assert.match(read('src/README.md'), /lock dependency sync/);
assert.match(read('src/README.md'), /streak decay/);
assert.match(read('tools/check.js'), /'lock_deps'/);
assert.match(read('tools/check.js'), /sync_lock_deps/);
assert.match(read('tools/check.js'), /agentStreakFactor\(memory, item\.kind, item\.context, obs\.timestamp\)/);
const oldRounds = fs.readdirSync(path.join(root, 'tools')).filter((name) => /^round4(?:2[7-9]|[3-4][0-9]|5[0-9]|6[0-3])\.test\.js$/.test(name));
assert.ok(oldRounds.length >= 37, 'the old round tests are present');
for (const name of oldRounds) {
  const text = read('tools/' + name);
  assert.ok(!text.includes('4.63.0'), name + ' no longer pins 4.63.0');
  assert.ok(text.includes('4.64.0'), name + ' pins 4.64.0');
}
const built = read('discord-quest-completer.js');
const builtLines = built.split('\n').length - 1;
assert.ok(BUDGET - builtLines >= 25, 'the paste build keeps 25 free lines: ' + builtLines + ' of ' + BUDGET);
for (const needle of ['AGENT_STREAK_PENALTY', 'function agentStreakFactor(memory, kind, context', 'function agentCheckLockDeps(', 'function agentActLockDeps(', "'lock_deps'", 'sync_lock_deps', 'sync package-lock dependencies', 'agentStreakFactor(memory, item.kind, item.context, obs.timestamp)']) {
  assert.ok(built.includes(needle), 'the built script carries: ' + needle);
}

// ---- time-aware failure streak decay --------------------------------------
const day = (offset) => new Date(Date.UTC(2026, 11, 1 + offset, 0, 0, 0)).toISOString();
const rowAt = (ts, kind, context, ok) => ({ ts, kind, context, score: 0.3, ok, detail: '' });
const statAt = (streak, last) => ({ wins: 1, losses: 0, tries: 1, streak, last });
const memoryWith = (stat, history) => ({ version: 1, stats: { k: stat }, blocked: [], history });
const near = (actual, expected) => Math.abs(actual - expected) < 1e-12;

assert.equal(agent.streakFactor(memoryWith(statAt(2, 't'), []), 'k', 'ctx', day(7)), 0.8, 'invalid timestamps keep the full streak penalty');
assert.equal(agent.streakFactor(memoryWith(statAt(2, day(0)), []), 'k', 'ctx', day(0)), 0.8, 'a fresh two-failure streak keeps the full penalty');
assert.ok(near(agent.streakFactor(memoryWith(statAt(2, day(0)), []), 'k', 'ctx', day(7)), 8 / 9), 'a seven day old two-failure streak fades to 8/9');
assert.ok(near(agent.streakFactor(memoryWith(statAt(2, day(0)), []), 'k', 'ctx', day(14)), 16 / 17), 'a fourteen day old two-failure streak fades to 16/17');
assert.ok(near(agent.streakFactor(memoryWith(statAt(3, day(0)), []), 'k', 'ctx', day(7)), 0.8), 'a seven day old three-failure streak fades to the old two-failure factor');
assert.ok(near(agent.streakFactor(memoryWith(statAt(2, day(0)), [rowAt(day(7), 'other', 'x', true)]), 'k', 'ctx'), 8 / 9), 'a newer history row ages an old kind streak without a now argument');
assert.equal(agent.streakFactor(memoryWith(statAt(0, day(0)), [rowAt(day(0), 'k', 'ctx', false), rowAt(day(0), 'k', 'ctx', false)]), 'k', 'ctx', day(0)), 0.8, 'a fresh context run keeps the full penalty');
assert.ok(near(agent.streakFactor(memoryWith(statAt(0, day(0)), [rowAt(day(0), 'k', 'ctx', false), rowAt(day(0), 'k', 'ctx', false)]), 'k', 'ctx', day(7)), 8 / 9), 'a seven day old context run fades to 8/9');
assert.ok(near(agent.streakFactor(memoryWith(statAt(0, day(0)), [rowAt(day(0), 'k', 'ctx', false), rowAt(day(7), 'k', 'ctx', false)]), 'k', 'ctx', day(7)), 0.8), 'a recent failure in the run keeps the full penalty');
assert.ok(near(agent.streakFactor(memoryWith(statAt(2, day(0)), [rowAt(day(7), 'k', 'ctx', false), rowAt(day(7), 'k', 'ctx', false)]), 'k', 'ctx', day(7)), 0.8), 'the fresher context run wins over an older kind streak');

const streakEnv = agent.browserEnv({ storage: makeStorage(), version: V });
const decayMemory = { version: 1, stats: { dedupe_check_script: statAt(2, day(0)) }, blocked: [], history: [] };
const decayObs = { checks: [{ name: 'check_dupes', ok: false, detail: 'duplicate: x' }], timestamp: day(7) };
const decayCands = agent.decide(decayObs, { env: streakEnv, memory: decayMemory });
assert.equal(decayCands.length, 1);
assert.ok(near(decayCands[0].score, 0.67 * (0.25 + 0.75 * agent.scoreRate(decayMemory, 'dedupe_check_script', 'package.json')) * 8 / 9), 'decide uses the observation time for the decayed streak factor');
const noNowObs = { checks: [{ name: 'check_dupes', ok: false, detail: 'duplicate: x' }] };
const historyAged = { version: 1, stats: { dedupe_check_script: statAt(2, day(0)) }, blocked: [], history: [rowAt(day(7), 'other_kind', 'x', true)] };
const agedCands = agent.decide(noNowObs, { env: streakEnv, memory: historyAged });
assert.ok(near(agedCands[0].score, 0.67 * (0.25 + 0.75 * agent.scoreRate(historyAged, 'dedupe_check_script', 'package.json')) * 8 / 9), 'decide without a timestamp falls back to the newest history row');
const ctxDecayMemory = { version: 1, stats: { fix_english_copy: statAt(0, day(0)) }, blocked: [], history: [rowAt(day(0), 'fix_english_copy', 'README.md', false), rowAt(day(0), 'fix_english_copy', 'README.md', false)] };
const ctxDecayObs = { checks: [{ name: 'english', ok: false, detail: 'README.md:1: bad' }], timestamp: day(7) };
const ctxDecayCands = agent.decide(ctxDecayObs, { env: streakEnv, memory: ctxDecayMemory });
assert.ok(near(ctxDecayCands[0].score, 0.55 * (0.25 + 0.75 * agent.scoreRate(ctxDecayMemory, 'fix_english_copy', 'README.md')) * 8 / 9), 'decide decays an old context streak run too');

// ---- lock_deps check and sync_lock_deps action ----------------------------
const healthyEnv = fakeNodeEnv(goodFiles, { lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
const healthyObs = agent.observe({ env: healthyEnv, ci: false, tests: false });
assert.equal(healthyObs.checks.length, 15);
assert.ok(healthyObs.checks.every((c) => c.ok), 'the fake repo is healthy: ' + JSON.stringify(healthyObs.checks.filter((c) => !c.ok)));
assert.equal(healthyObs.checks.find((c) => c.name === 'lock_deps').detail, 'package-lock dependencies match package.json');
assert.ok(!agent.decide(healthyObs, { env: healthyEnv }).some((c) => c.kind === 'sync_lock_deps'));

const badDepsLock = lockOf((lock) => { delete lock.packages[''].dependencies.alpha; lock.packages[''].devDependencies.beta = '^9.0.0'; lock.packages[''].devDependencies.gamma = '1.0.0'; });
const badDepsEnv = fakeNodeEnv({ ...goodFiles, 'package-lock.json': badDepsLock }, { lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
const badDepsObs = agent.observe({ env: badDepsEnv, ci: false, tests: false });
const depsCheck = badDepsObs.checks.find((c) => c.name === 'lock_deps');
assert.equal(depsCheck.ok, false);
assert.equal(depsCheck.detail, 'mismatch: dependencies (alpha), devDependencies (beta, gamma)');
assert.equal(depsCheck.ms >= 0, true);
const depsCands = agent.decide(badDepsObs, { env: badDepsEnv, memory: agent.memoryDefault() });
const depsCand = depsCands.find((c) => c.kind === 'sync_lock_deps');
assert.ok(depsCand, 'the failed check emits the lock dependency action');
assert.equal(depsCand.context, 'package-lock.json');
assert.equal(depsCand.title, 'sync package-lock dependencies');
assert.equal(depsCand.base, 0.64);
assert.ok(near(depsCand.score, 0.64 * 0.625));
const depsDry = agent.act(depsCand, { env: badDepsEnv, dryRun: true });
assert.equal(depsDry.ok, true);
assert.equal(depsDry.changed, false);
assert.equal(depsDry.wouldChange, true);
assert.equal(depsDry.detail, 'would sync package-lock dependencies: dependencies (alpha), devDependencies (beta, gamma)');
assert.equal(badDepsEnv.read('package-lock.json'), badDepsLock, 'dry run leaves the lock alone');
const depsFixed = agent.act(depsCand, { env: badDepsEnv });
assert.equal(depsFixed.ok, true);
assert.equal(depsFixed.changed, true);
assert.equal(depsFixed.detail, 'synced package-lock dependencies: dependencies (alpha), devDependencies (beta, gamma)');
assert.equal(badDepsEnv.read('package-lock.json'), goodLock, 'the action restores the lock dependencies byte for byte');
assert.equal(agent.act(depsCand, { env: badDepsEnv }).changed, false, 'the action is idempotent');
assert.equal(agent.act(depsCand, { env: badDepsEnv }).detail, 'package-lock dependencies match package.json');
assert.equal(agent.observe({ env: badDepsEnv, ci: false, tests: false }).checks.find((c) => c.name === 'lock_deps').ok, true);

const missingRootLock = lockOf((lock) => { delete lock.packages[''].dependencies; delete lock.packages[''].devDependencies; });
const missingRootEnv = fakeNodeEnv({ ...goodFiles, 'package-lock.json': missingRootLock }, { lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
assert.equal(agent.observe({ env: missingRootEnv, ci: false, tests: false }).checks.find((c) => c.name === 'lock_deps').detail, 'mismatch: dependencies (alpha), devDependencies (beta)');
const missingRootAct = agent.act({ kind: 'sync_lock_deps', context: 'package-lock.json' }, { env: missingRootEnv });
assert.equal(missingRootAct.ok, true);
assert.equal(missingRootAct.detail, 'synced package-lock dependencies: dependencies (alpha), devDependencies (beta)');
assert.equal(missingRootEnv.read('package-lock.json'), goodLock);

const extraLock = lockOf((lock) => { lock.packages[''].dependencies.extra = '1.0.0'; });
const extraEnv = fakeNodeEnv({ ...goodFiles, 'package-lock.json': extraLock }, { lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
assert.equal(agent.observe({ env: extraEnv, ci: false, tests: false }).checks.find((c) => c.name === 'lock_deps').detail, 'mismatch: dependencies (extra)');
const extraAct = agent.act({ kind: 'sync_lock_deps', context: 'package-lock.json' }, { env: extraEnv });
assert.equal(extraAct.ok, true);
assert.equal(extraAct.detail, 'synced package-lock dependencies: dependencies (extra)');
assert.equal(extraEnv.read('package-lock.json'), goodLock);

const barePkg = JSON.parse(goodFiles['package.json']);
delete barePkg.dependencies;
delete barePkg.devDependencies;
const barePkgText = JSON.stringify(barePkg, null, 2) + '\n';
const emptyPkgEnv = fakeNodeEnv({ ...goodFiles, 'package.json': barePkgText }, { lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
assert.equal(agent.observe({ env: emptyPkgEnv, ci: false, tests: false }).checks.find((c) => c.name === 'lock_deps').detail, 'mismatch: dependencies (alpha), devDependencies (beta)');
const emptyPkgAct = agent.act({ kind: 'sync_lock_deps', context: 'package-lock.json' }, { env: emptyPkgEnv });
assert.equal(emptyPkgAct.ok, true);
assert.equal(emptyPkgAct.detail, 'synced package-lock dependencies: dependencies (alpha), devDependencies (beta)');
const emptyRootLock = lockOf((lock) => { delete lock.packages[''].dependencies; delete lock.packages[''].devDependencies; });
assert.equal(emptyPkgEnv.read('package-lock.json'), emptyRootLock, 'empty package dependency maps remove the root lock fields');
assert.equal(agent.observe({ env: emptyPkgEnv, ci: false, tests: false }).checks.find((c) => c.name === 'lock_deps').ok, true);

const invalidDepsPkg = JSON.parse(goodFiles['package.json']);
invalidDepsPkg.dependencies = [];
const invalidDepsEnv = fakeNodeEnv({ ...goodFiles, 'package.json': JSON.stringify(invalidDepsPkg, null, 2) + '\n' }, { lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
assert.equal(agent.observe({ env: invalidDepsEnv, ci: false, tests: false }).checks.find((c) => c.name === 'lock_deps').detail, 'package.json dependencies are invalid');
const invalidDepsAct = agent.act({ kind: 'sync_lock_deps', context: 'package-lock.json' }, { env: invalidDepsEnv });
assert.equal(invalidDepsAct.ok, false);
assert.equal(invalidDepsAct.changed, false);
assert.equal(invalidDepsAct.detail, 'package.json dependencies are invalid');

const edgeEnv = (files) => fakeNodeEnv(files, { lists: { ...happyLists, tools: ['alpha.test.js', 'beta.test.js'] }, memory: JSON.stringify(agent.memoryDefault()) });
const edgeChecks = [
  [{}, 'package.json is missing'],
  [{ 'package.json': '{bad' }, 'package.json is not valid JSON'],
  [{ 'package.json': goodFiles['package.json'] }, 'package-lock.json is missing'],
  [{ 'package.json': goodFiles['package.json'], 'package-lock.json': '{bad' }, 'package-lock.json is not valid JSON'],
  [{ 'package.json': goodFiles['package.json'], 'package-lock.json': JSON.stringify({ name: NAME, version: V }) }, 'package-lock.json packages are missing'],
  [{ 'package.json': goodFiles['package.json'], 'package-lock.json': JSON.stringify({ name: NAME, version: V, packages: {} }) }, 'package-lock.json packages are missing']
];
for (const [files, detail] of edgeChecks) {
  assert.equal(agent.observe({ env: edgeEnv(files), ci: false, tests: false }).checks.find((c) => c.name === 'lock_deps').detail, detail);
  const badAct = agent.act({ kind: 'sync_lock_deps', context: 'package-lock.json' }, { env: edgeEnv(files) });
  assert.equal(badAct.ok, false, detail);
  assert.equal(badAct.changed, false);
  assert.equal(badAct.detail, detail);
}
assert.equal(agent.act({ kind: 'sync_lock_deps', context: 'package-lock.json' }, { env: healthyEnv }).detail, 'package-lock dependencies match package.json');
assert.equal(agent.act({ kind: 'sync_lock_deps', context: 'package-lock.json' }, { env: agent.browserEnv({ storage: makeStorage(), version: V }) }).detail, 'file edits run in the CLI, not the browser');

// Fake cycle: the lock dependency action runs, learns a win and the next cycle is clean.
const cycleLock = lockOf((lock) => { lock.packages[''].devDependencies.beta = '^9.0.0'; });
const cycleEnv = fakeNodeEnv({ ...goodFiles, 'package-lock.json': cycleLock }, { lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
const cycle1 = agent.run_cycle({ env: cycleEnv, ci: false, tests: false, ts: '2026-12-31T01:00:00Z' });
assert.equal(cycle1.chosen.kind, 'sync_lock_deps');
assert.equal(cycle1.result.ok, true);
assert.equal(cycle1.result.changed, true);
assert.equal(cycle1.result.detail, 'synced package-lock dependencies: devDependencies (beta)');
assert.equal(cycle1.report_line, 'agent: sync package-lock dependencies · hit rate 100% (1/1) · 0 blocked');
assert.equal(cycle1.memory.per_kind.sync_lock_deps.wins, 1);
assert.equal(cycle1.memory.per_kind.sync_lock_deps.streak, 0);
const cycle2 = agent.run_cycle({ env: cycleEnv, ci: false, tests: false, ts: '2026-12-31T01:01:00Z' });
assert.equal(cycle2.chosen, null);
assert.equal(cycle2.report_line, 'agent: nothing to do · hit rate 100% (1/1) · 0 blocked');

// ---- real repo observation and real cycle on a copy -----------------------
const repoObs = agent.observe({ root, ci: false, tests: false, ts: '2026-12-31T01:10:00Z' });
assert.equal(repoObs.version, '4.64.0');
assert.equal(repoObs.checks.length, 15);
for (const name of ['version_sync', 'tools_check', 'build_fresh', 'english', 'readme_truth', 'checksums', 'docs', 'panel_map', 'round_scripts', 'check_tests', 'check_dupes', 'workflow_pins', 'lock_meta', 'lock_deps', 'memory']) {
  const check = repoObs.checks.find((c) => c.name === name);
  assert.ok(check, 'real check ' + name + ' exists');
  assert.equal(check.ok, true, 'real check ' + name + ' passes: ' + check.detail);
  assert.ok(typeof check.ms === 'number' && check.ms >= 0, name + ' reports ms');
}
assert.equal(repoObs.checks.find((c) => c.name === 'lock_meta').detail, 'package-lock metadata matches package.json');
assert.equal(repoObs.checks.find((c) => c.name === 'lock_deps').detail, 'package-lock dependencies match package.json');
assert.equal(repoObs.checks.find((c) => c.name === 'docs').detail, 'round doc, changelog and verify name v4.64.0');
assert.ok(typeof repoObs.duration_ms === 'number' && repoObs.duration_ms >= 0);
assert.deepEqual(repoObs.errors, []);

const copyDir = tmp('dqc-agent464-');
cleanups.push(copyDir);
for (const name of ['src', 'tools', 'docs', '.github']) fs.cpSync(path.join(root, name), path.join(copyDir, name), { recursive: true });
for (const name of ['package.json', 'package-lock.json', 'README.md', 'CHANGELOG.md', 'SHA256SUMS.txt', 'discord-quest-completer.js', 'discord-quest-completer.user.js']) fs.copyFileSync(path.join(root, name), path.join(copyDir, name));
const copyMemDir = tmp('dqc-agent464-mem-');
cleanups.push(copyMemDir);
const copyMemPath = path.join(copyMemDir, 'memory.json');
fs.writeFileSync(copyMemPath, JSON.stringify(agent.memoryDefault(), null, 2) + '\n');
const lockPath = path.join(copyDir, 'package-lock.json');
const realLock = fs.readFileSync(lockPath, 'utf8');
const changedLock = JSON.parse(realLock);
changedLock.packages[''].devDependencies.playwright = '^1.0.0';
changedLock.packages[''].devDependencies['left-pad'] = '^1.0.0';
fs.writeFileSync(lockPath, JSON.stringify(changedLock, null, 2) + '\n');
const realRun1 = agent.run_cycle({ root: copyDir, memoryPath: copyMemPath, ci: false, tests: false, ts: '2026-12-31T01:11:00Z' });
assert.equal(realRun1.chosen.kind, 'sync_lock_deps');
assert.equal(realRun1.result.ok, true);
assert.equal(realRun1.result.changed, true);
assert.equal(realRun1.result.detail, 'synced package-lock dependencies: devDependencies (left-pad, playwright)');
assert.equal(realRun1.report_line, 'agent: sync package-lock dependencies · hit rate 100% (1/1) · 0 blocked');
assert.equal(fs.readFileSync(lockPath, 'utf8').replace(/\r\n/g, '\n'), realLock.replace(/\r\n/g, '\n'), 'the action restores the real lock dependencies');
const savedCopy = JSON.parse(fs.readFileSync(copyMemPath, 'utf8'));
assert.equal(savedCopy.stats.sync_lock_deps.wins, 1);
assert.equal(savedCopy.stats.sync_lock_deps.streak, 0);
assert.equal(savedCopy.history[0].kind, 'sync_lock_deps');
const realRun2 = agent.run_cycle({ root: copyDir, memoryPath: copyMemPath, ci: false, tests: false, ts: '2026-12-31T01:12:00Z' });
assert.equal(realRun2.chosen, null, 'the copy repo is clean after the fix: ' + JSON.stringify(realRun2.observation.checks.filter((c) => !c.ok)));
assert.equal(realRun2.report_line, 'agent: nothing to do · hit rate 100% (1/1) · 0 blocked');
const realStatus = agent.status({ env: agent.nodeEnv({ root: copyDir, memoryPath: copyMemPath }) });
assert.equal(realStatus.hit_rate, 1);
assert.equal(realStatus.per_kind.sync_lock_deps.confidence, 0.2);
assert.equal(realStatus.per_kind.sync_lock_deps.streak, 0);

console.log('round464: repo agent lock dependencies and streak decay pass');
