'use strict';

// 4.64.0: repo agent time decay, adaptive block cooldown, check_tests check
// and sync_check_tests action, real cycle and docs pins.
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
const goodFiles = {
  'package.json': JSON.stringify({ name: 'discord-quest-completer', version: V, scripts: { check: 'node tools/alpha.test.js && node tools/beta.test.js', 'test:round459': 'node tools/round459.test.js' } }),
  'package-lock.json': JSON.stringify({ name: 'discord-quest-completer', version: V, packages: { '': { name: 'discord-quest-completer', version: V } } }),
  'src/00-header.js': '/* Discord Quest Completer 4.64.0 — paste */\n',
  'src/10-setup.js': "const VERSION = '4.64.0';\n",
  'README.md': 'badge Download-v4.64.0 link releases/tag/v4.64.0\n',
  'SHA256SUMS.txt': agent.sha256('js') + '  discord-quest-completer.js\n' + agent.sha256('user') + '  discord-quest-completer.user.js\n',
  'discord-quest-completer.js': 'js',
  'discord-quest-completer.user.js': 'user',
  'CHANGELOG.md': '## 4.64.0 — 2026-12-30\n',
  'docs/VERIFY.md': '## Repo agent (4.64.0)\n',
  'docs/ROUND94.md': '# Round 94 — repo agent\n',
  'tools/round459.test.js': "assert.equal(version, '4.64.0');\n",
  'tools/build.js': '', 'tools/build-userscript.js': '', 'tools/check.js': '', 'tools/check-english.js': '', 'tools/english-comments.test.js': '', 'tools/readme.test.js': '', 'tools/panel-map.test.js': '', 'tools/panel-remount.test.js': ''
};
const happyLists = { '.github/workflows': ['check.yml'], tools: ['alpha.test.js', 'beta.test.js', 'other.js'] };

// ---- version pins, docs and the build budget ------------------------------
assert.equal(version, '4.64.0', 'the package carries the new version');
assert.match(read('src/00-header.js'), /Discord Quest Completer 4.64.0/);
assert.match(read('src/10-setup.js'), /const VERSION = '4.64.0'/);
assert.match(read('README.md'), /Download-v4.64.0/);
assert.match(read('README.md'), /releases\/tag\/v4.64.0/);
assert.match(read('README.md'), /7 day time half-life/);
assert.match(read('README.md'), /sync_check_tests/);
assert.match(read('README.md'), /check_tests/);
assert.match(read('README.md'), /doubling/);
assert.match(read('CHANGELOG.md'), /## 4.64.0/);
assert.match(read('CHANGELOG.md'), /7 day half-life/);
assert.match(read('CHANGELOG.md'), /sync_check_tests/);
assert.match(read('docs/VERIFY.md'), /\(4.64.0\)/);
assert.match(read('docs/VERIFY.md'), /sync_check_tests/);
assert.match(read('docs/ROUND94.md'), /Round 94/);
assert.match(read('docs/ROUND94.md'), /check_tests/);
assert.match(read('docs/ROUND94.md'), /score_rate/);
assert.match(read('package.json'), /tools\/round460\.test\.js/);
assert.match(read('package.json'), /"test:round460"/);
assert.match(read('src/README.md'), /check test sync/);
assert.match(read('tools/check.js'), /AGENT_HALF_LIFE_DAYS/);
assert.match(read('tools/check.js'), /sync_check_tests/);
const oldRounds = fs.readdirSync(path.join(root, 'tools')).filter((name) => /^round4(?:2[7-9]|[3-4][0-9]|5[0-9])\.test\.js$/.test(name));
assert.ok(oldRounds.length >= 33, 'the old round tests are present');
for (const name of oldRounds) {
  const text = read('tools/' + name);
  assert.ok(!text.includes('4.59.0'), name + ' no longer pins 4.59.0');
  assert.ok(text.includes('4.64.0'), name + ' pins 4.64.0');
}
const built = read('discord-quest-completer.js');
const builtLines = built.split('\n').length - 1;
assert.ok(BUDGET - builtLines >= 25, 'the paste build keeps 25 free lines: ' + builtLines + ' of ' + BUDGET);
for (const needle of ['function agentCheckTests(', 'function agentActCheckTests(', 'AGENT_HALF_LIFE_DAYS', 'Math.min(4, Math.pow(2, Math.max(0, streak - 2)))', "'check_tests'", 'sync_check_tests', 'sync missing check tests']) {
  assert.ok(built.includes(needle), 'the built script carries: ' + needle);
}

// ---- time-aware recency ---------------------------------------------------
const row = (ts, ok, context = 'c') => ({ ts, kind: 'k', context, score: 0.5, ok, detail: '' });
const memoryWith = (history) => ({ version: 1, stats: { k: { wins: history.filter((r) => r.ok).length, losses: history.filter((r) => !r.ok).length, tries: history.length, last: 't' } }, blocked: [], history });
assert.deepEqual(agent.recentRate(memoryWith([]), 'k'), { rate: 0.5, tries: 0 });
assert.equal(agent.recentRate(memoryWith([row('t1', true), row('t2', false)]), 'k').rate, 0.4, 'invalid timestamps keep the positional weights');
assert.equal(agent.recentRate(memoryWith([row('t1', true), row('t2', false)]), 'k').tries, 1.5);
const sameDay = memoryWith([row('2026-12-08T10:00:00Z', true), row('2026-12-08T10:01:00Z', false)]);
assert.equal(agent.recentRate(sameDay, 'k').rate, 0.4, 'rows on one day keep the positional weights');
assert.equal(agent.recentRate(sameDay, 'k').tries, 1.5);
const weekOldWin = memoryWith([row('2026-12-01T00:00:00Z', true), row('2026-12-08T00:00:00Z', false)]);
assert.equal(agent.recentRate(weekOldWin, 'k').rate, 1 / 3, 'a win one week old counts half');
assert.equal(agent.recentRate(weekOldWin, 'k').tries, 1.25);
const weekOldLoss = memoryWith([row('2026-12-01T00:00:00Z', false), row('2026-12-08T00:00:00Z', true)]);
assert.equal(agent.recentRate(weekOldLoss, 'k').rate, 2 / 3, 'a loss one week old counts half');
assert.equal(agent.recentRate(weekOldLoss, 'k').tries, 1.25);
const twoWeeksOldWin = memoryWith([row('2026-11-24T00:00:00Z', true), row('2026-12-08T00:00:00Z', false)]);
assert.equal(agent.recentRate(twoWeeksOldWin, 'k').rate, 5 / 17, 'a win two weeks old counts a quarter');
assert.equal(agent.recentRate(twoWeeksOldWin, 'k').tries, 1.125);
const noDecay = memoryWith([row('t1', true), row('t2', false)]);
assert.ok(Math.abs(agent.scoreRate(weekOldWin, 'k', 'c') - 179 / 378) < 1e-12, 'the score uses the decayed recent rate');
assert.ok(Math.abs(agent.scoreRate(weekOldLoss, 'k', 'c') - 199 / 378) < 1e-12);
assert.ok(Math.abs(agent.scoreRate(noDecay, 'k', 'c') - 53 / 110) < 1e-12);
assert.ok(agent.scoreRate(weekOldWin, 'k', 'c') < agent.scoreRate(noDecay, 'k', 'c'), 'a stale win lowers the score');
assert.ok(agent.scoreRate(weekOldLoss, 'k', 'c') > agent.scoreRate(noDecay, 'k', 'c'), 'a stale loss raises the score');
assert.ok(agent.scoreRate(twoWeeksOldWin, 'k', 'c') < agent.scoreRate(weekOldWin, 'k', 'c'), 'older wins fade more');

// ---- adaptive block cooldown ----------------------------------------------
const makeStorage = () => { const map = new Map(); return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) }; };
const coolEnv = agent.browserEnv({ storage: makeStorage(), version: V });
const cand = { kind: 'fix_english_copy', context: 'README.md', score: 0.3 };
const failAt = (env, ts, extra = {}) => agent.learn(cand, { ok: false, detail: 'manual fix' }, { env, ts, ...extra });
const c1 = failAt(coolEnv, '2026-12-30T01:00:00Z');
assert.equal(c1.blocked.length, 0);
assert.equal(c1.per_kind.fix_english_copy.streak, 1);
const c2 = failAt(coolEnv, '2026-12-30T01:01:00Z');
assert.deepEqual(c2.blocked[0], { kind: 'fix_english_copy', context: 'README.md', failures: 2, since: '2026-12-30T01:00:00Z', until: '2026-12-30T07:01:00.000Z' });
const c3 = failAt(coolEnv, '2026-12-30T01:02:00Z');
assert.equal(c3.blocked[0].failures, 3);
assert.equal(c3.blocked[0].until, '2026-12-30T13:02:00.000Z', 'the third failure waits 12 hours');
assert.equal(c3.blocked[0].since, '2026-12-30T01:00:00Z');
const c4 = failAt(coolEnv, '2026-12-30T01:03:00Z');
assert.equal(c4.blocked[0].failures, 4);
assert.equal(c4.blocked[0].until, '2026-12-31T01:03:00.000Z', 'the fourth failure waits 24 hours');
const c5 = failAt(coolEnv, '2026-12-30T01:04:00Z');
assert.equal(c5.blocked[0].failures, 5);
assert.equal(c5.blocked[0].until, '2026-12-31T01:04:00.000Z', 'the cooldown stays capped at 24 hours');
const cWin = agent.learn(cand, { ok: true, detail: 'fixed' }, { env: coolEnv, ts: '2026-12-30T01:05:00Z' });
assert.equal(cWin.blocked.length, 0, 'a success clears the block');
assert.equal(cWin.per_kind.fix_english_copy.streak, 0, 'a success resets the streak');
const customEnv = agent.browserEnv({ storage: makeStorage(), version: V });
failAt(customEnv, '2026-12-30T02:00:00Z', { cooldownMs: 60000 });
assert.equal(failAt(customEnv, '2026-12-30T02:01:00Z', { cooldownMs: 60000 }).blocked[0].until, '2026-12-30T02:02:00.000Z');
assert.equal(failAt(customEnv, '2026-12-30T02:02:00Z', { cooldownMs: 60000 }).blocked[0].until, '2026-12-30T02:04:00.000Z');
assert.equal(failAt(customEnv, '2026-12-30T02:03:00Z', { cooldownMs: 60000 }).blocked[0].until, '2026-12-30T02:07:00.000Z');
assert.equal(failAt(customEnv, '2026-12-30T02:04:00Z', { cooldownMs: 60000 }).blocked[0].until, '2026-12-30T02:08:00.000Z', 'a custom cooldown uses the same cap');

// ---- check_tests check and sync_check_tests action ------------------------
const healthyEnv = fakeNodeEnv(goodFiles, { lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
const healthyObs = agent.observe({ env: healthyEnv, ci: false });
assert.equal(healthyObs.checks.length, 15);
assert.ok(healthyObs.checks.every((c) => c.ok), 'the fake repo is healthy: ' + JSON.stringify(healthyObs.checks.filter((c) => !c.ok)));
assert.equal(healthyObs.checks.find((c) => c.name === 'check_tests').detail, 'every test file runs in check');
assert.equal(healthyObs.checks.find((c) => c.name === 'check_dupes').detail, 'no duplicate check steps');
assert.ok(!agent.decide(healthyObs, { env: healthyEnv }).some((c) => c.kind === 'sync_check_tests'));

const missingOne = JSON.parse(goodFiles['package.json']);
missingOne.scripts.check = 'node tools/alpha.test.js && node tools/check.js';
const brokenEnv = fakeNodeEnv({ ...goodFiles, 'package.json': JSON.stringify(missingOne, null, 2) + '\n' }, { lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
const brokenObs = agent.observe({ env: brokenEnv, ci: false });
const checkTests = brokenObs.checks.find((c) => c.name === 'check_tests');
assert.equal(checkTests.ok, false);
assert.equal(checkTests.detail, 'missing: beta.test.js');
const brokenCands = agent.decide(brokenObs, { env: brokenEnv });
const syncCand = brokenCands.find((c) => c.kind === 'sync_check_tests');
assert.ok(syncCand, 'the failed check emits the sync action');
assert.equal(syncCand.context, 'package.json');
assert.equal(syncCand.title, 'sync missing check tests');
assert.equal(syncCand.base, 0.69);
assert.ok(Math.abs(syncCand.score - 0.69 * 0.625) < 1e-12);
const brokenPkg = brokenEnv.read('package.json');
const brokenDry = agent.act(syncCand, { env: brokenEnv, dryRun: true });
assert.equal(brokenDry.ok, true);
assert.equal(brokenDry.changed, false);
assert.equal(brokenDry.wouldChange, true);
assert.equal(brokenDry.detail, 'would add beta.test.js to check');
assert.equal(brokenEnv.read('package.json'), brokenPkg, 'dry run leaves package.json alone');
const brokenFixed = agent.act(syncCand, { env: brokenEnv });
assert.equal(brokenFixed.ok, true);
assert.equal(brokenFixed.changed, true);
assert.equal(brokenFixed.detail, 'added beta.test.js to check');
const fixedPkg = JSON.parse(brokenEnv.read('package.json'));
assert.equal(fixedPkg.scripts.check, 'node tools/alpha.test.js && node tools/check.js && node tools/beta.test.js');
assert.equal(fixedPkg.scripts['test:round459'], 'node tools/round459.test.js');
assert.equal(agent.act(syncCand, { env: brokenEnv }).changed, false, 'the action is idempotent');
assert.equal(agent.observe({ env: brokenEnv, ci: false }).checks.find((c) => c.name === 'check_tests').ok, true);

const multiFiles = { ...goodFiles, 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: V, scripts: { check: 'node tools/check.js' } }, null, 2) + '\n' };
const multiEnv = fakeNodeEnv(multiFiles, { lists: { tools: ['zeta.test.js', 'alpha.test.js', 'other.js'] }, memory: JSON.stringify(agent.memoryDefault()) });
const multiObs = agent.observe({ env: multiEnv, ci: false });
assert.equal(multiObs.checks.find((c) => c.name === 'check_tests').detail, 'missing: alpha.test.js, zeta.test.js');
const multiDry = agent.act({ kind: 'sync_check_tests', context: 'package.json' }, { env: multiEnv, dryRun: true });
assert.equal(multiDry.detail, 'would add alpha.test.js, zeta.test.js to check');
const multiFixed = agent.act({ kind: 'sync_check_tests', context: 'package.json' }, { env: multiEnv });
assert.equal(multiFixed.detail, 'added alpha.test.js, zeta.test.js to check');
assert.equal(JSON.parse(multiEnv.read('package.json')).scripts.check, 'node tools/check.js && node tools/alpha.test.js && node tools/zeta.test.js');

const edge = (files, tools = ['alpha.test.js', 'beta.test.js']) => fakeNodeEnv(files, { lists: { tools }, memory: JSON.stringify(agent.memoryDefault()) });
assert.equal(agent.observe({ env: edge({}), ci: false, tests: false }).checks.find((c) => c.name === 'check_tests').detail, 'package.json is missing');
assert.equal(agent.observe({ env: edge({ 'package.json': '{bad' }), ci: false, tests: false }).checks.find((c) => c.name === 'check_tests').detail, 'package.json is not valid JSON');
assert.equal(agent.observe({ env: edge({ 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: V }) }), ci: false, tests: false }).checks.find((c) => c.name === 'check_tests').detail, 'package.json check script is missing');
assert.equal(agent.observe({ env: edge({ 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: V, scripts: { check: '   ' } }) }), ci: false, tests: false }).checks.find((c) => c.name === 'check_tests').detail, 'package.json check script is missing');
const noTestsEnv = edge({ 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: V, scripts: { check: 'node tools/check.js' } }) }, ['other.js']);
assert.equal(agent.observe({ env: noTestsEnv, ci: false, tests: false }).checks.find((c) => c.name === 'check_tests').detail, 'no test files yet');
const noTestsAct = agent.act({ kind: 'sync_check_tests', context: 'package.json' }, { env: noTestsEnv });
assert.equal(noTestsAct.ok, true);
assert.equal(noTestsAct.changed, false);
assert.equal(noTestsAct.detail, 'no test files yet');
assert.equal(agent.act({ kind: 'sync_check_tests', context: 'package.json' }, { env: agent.browserEnv({ storage: makeStorage(), version: V }) }).detail, 'file edits run in the CLI, not the browser');
for (const bad of [{}, { 'package.json': '{bad' }, { 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: V }) }, { 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: V, scripts: {} }) }]) {
  const badAct = agent.act({ kind: 'sync_check_tests', context: 'package.json' }, { env: edge(bad) });
  assert.equal(badAct.ok, false);
  assert.equal(badAct.detail, 'package.json check script is missing');
}

// Fake cycle: the new action runs, learns a win and the next cycle is clean.
const cycleEnv = fakeNodeEnv({ ...goodFiles, 'package.json': JSON.stringify(missingOne, null, 2) + '\n' }, { lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
const cycle1 = agent.run_cycle({ env: cycleEnv, ts: '2026-12-30T03:00:00Z' });
assert.equal(cycle1.chosen.kind, 'sync_check_tests');
assert.equal(cycle1.result.ok, true);
assert.equal(cycle1.result.changed, true);
assert.equal(cycle1.report_line, 'agent: sync missing check tests · hit rate 100% (1/1) · 0 blocked');
assert.equal(cycle1.memory.per_kind.sync_check_tests.wins, 1);
assert.equal(cycle1.memory.per_kind.sync_check_tests.streak, 0);
const cycle2 = agent.run_cycle({ env: cycleEnv, ts: '2026-12-30T03:01:00Z' });
assert.equal(cycle2.chosen, null);
assert.equal(cycle2.report_line, 'agent: nothing to do · hit rate 100% (1/1) · 0 blocked');

// ---- real repo observation and real cycle on a copy -----------------------
const repoObs = agent.observe({ root, ci: false, tests: false, ts: '2026-12-30T03:10:00Z' });
assert.equal(repoObs.version, '4.64.0');
assert.equal(repoObs.checks.length, 15);
for (const name of ['version_sync', 'tools_check', 'build_fresh', 'english', 'readme_truth', 'checksums', 'docs', 'panel_map', 'round_scripts', 'check_tests', 'check_dupes', 'workflow_pins', 'lock_meta', 'lock_deps', 'memory']) {
  const check = repoObs.checks.find((c) => c.name === name);
  assert.ok(check, 'real check ' + name + ' exists');
  assert.equal(check.ok, true, 'real check ' + name + ' passes: ' + check.detail);
  assert.ok(typeof check.ms === 'number' && check.ms >= 0, name + ' reports ms');
}
assert.equal(repoObs.checks.find((c) => c.name === 'check_tests').detail, 'every test file runs in check');
assert.equal(repoObs.checks.find((c) => c.name === 'docs').detail, 'round doc, changelog and verify name v4.64.0');
assert.ok(typeof repoObs.duration_ms === 'number' && repoObs.duration_ms >= 0);
assert.deepEqual(repoObs.errors, []);

const copyDir = tmp('dqc-agent460-');
cleanups.push(copyDir);
for (const name of ['src', 'tools', 'docs', '.github']) fs.cpSync(path.join(root, name), path.join(copyDir, name), { recursive: true });
for (const name of ['package.json', 'package-lock.json', 'README.md', 'CHANGELOG.md', 'SHA256SUMS.txt', 'discord-quest-completer.js', 'discord-quest-completer.user.js']) fs.copyFileSync(path.join(root, name), path.join(copyDir, name));
const copyMemDir = tmp('dqc-agent460-mem-');
cleanups.push(copyMemDir);
const copyMemPath = path.join(copyMemDir, 'memory.json');
fs.writeFileSync(copyMemPath, JSON.stringify(agent.memoryDefault(), null, 2) + '\n');
const realPkgBase = fs.readFileSync(path.join(copyDir, 'package.json'), 'utf8');
const reordered = JSON.parse(realPkgBase);
const panelStep = 'node tools/panel-dom.test.js';
const steps = reordered.scripts.check.split(' && ').map((step) => step.trim()).filter((step) => step !== panelStep);
reordered.scripts.check = steps.concat(panelStep).join(' && ');
const realPkg = JSON.stringify(reordered, null, 2) + '\n';
fs.writeFileSync(path.join(copyDir, 'package.json'), realPkg);
const trimmed = JSON.parse(realPkg);
trimmed.scripts.check = trimmed.scripts.check.replace(' && ' + panelStep, '');
fs.writeFileSync(path.join(copyDir, 'package.json'), JSON.stringify(trimmed, null, 2) + '\n');
const realRun1 = agent.run_cycle({ root: copyDir, memoryPath: copyMemPath, ci: false, tests: false, ts: '2026-12-30T03:11:00Z' });
assert.equal(realRun1.chosen.kind, 'sync_check_tests');
assert.equal(realRun1.result.ok, true);
assert.equal(realRun1.result.changed, true);
assert.equal(realRun1.result.detail, 'added panel-dom.test.js to check');
assert.equal(realRun1.report_line, 'agent: sync missing check tests · hit rate 100% (1/1) · 0 blocked');
assert.equal(fs.readFileSync(path.join(copyDir, 'package.json'), 'utf8'), realPkg, 'the action restores the real package.json byte for byte');
const savedCopy = JSON.parse(fs.readFileSync(copyMemPath, 'utf8'));
assert.equal(savedCopy.stats.sync_check_tests.wins, 1);
assert.equal(savedCopy.stats.sync_check_tests.streak, 0);
assert.equal(savedCopy.history[0].kind, 'sync_check_tests');
const realRun2 = agent.run_cycle({ root: copyDir, memoryPath: copyMemPath, ci: false, tests: false, ts: '2026-12-30T03:12:00Z' });
assert.equal(realRun2.chosen, null, 'the copy repo is clean after the fix: ' + JSON.stringify(realRun2.observation.checks.filter((c) => !c.ok)));
assert.equal(realRun2.report_line, 'agent: nothing to do · hit rate 100% (1/1) · 0 blocked');
const realStatus = agent.status({ env: agent.nodeEnv({ root: copyDir, memoryPath: copyMemPath }) });
assert.equal(realStatus.hit_rate, 1);
assert.equal(realStatus.per_kind.sync_check_tests.confidence, 0.2);
assert.equal(realStatus.per_kind.sync_check_tests.streak, 0);

console.log('round460: repo agent time decay, adaptive cooldown, check_tests and sync_check_tests pass');
