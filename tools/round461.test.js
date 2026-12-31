'use strict';

// 4.64.0: repo agent explore bonus, check_dupes check and dedupe_check_script
// action, real cycle and docs pins.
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
  'tools/build.js': '', 'tools/build-userscript.js': '', 'tools/check.js': '', 'tools/check-english.js': '', 'tools/english-comments.test.js': '', 'tools/readme.test.js': '', 'tools/panel-map.test.js': '', 'tools/panel-remount.test.js': ''
};
const happyLists = { '.github/workflows': ['check.yml'], tools: ['alpha.test.js', 'beta.test.js', 'other.js'] };

// ---- version pins, docs and the build budget ------------------------------
assert.equal(version, '4.64.0', 'the package carries the new version');
assert.match(read('src/00-header.js'), /Discord Quest Completer 4.64.0/);
assert.match(read('src/10-setup.js'), /const VERSION = '4.64.0'/);
assert.match(read('README.md'), /Download-v4.64.0/);
assert.match(read('README.md'), /releases\/tag\/v4.64.0/);
assert.match(read('README.md'), /exploration bonus/);
assert.match(read('README.md'), /check_dupes/);
assert.match(read('README.md'), /dedupe_check_script/);
assert.match(read('CHANGELOG.md'), /## 4.64.0/);
assert.match(read('CHANGELOG.md'), /exploration bonus/);
assert.match(read('CHANGELOG.md'), /check_dupes/);
assert.match(read('CHANGELOG.md'), /dedupe_check_script/);
assert.match(read('docs/VERIFY.md'), /\(4.64.0\)/);
assert.match(read('docs/VERIFY.md'), /dedupe_check_script/);
assert.match(read('docs/ROUND94.md'), /Round 94/);
assert.match(read('docs/ROUND94.md'), /score_rate/);
assert.match(read('docs/ROUND94.md'), /check_dupes/);
assert.match(read('docs/ROUND94.md'), /dedupe_check_script/);
assert.match(read('package.json'), /tools\/round461\.test\.js/);
assert.match(read('package.json'), /"test:round461"/);
assert.match(read('src/README.md'), /explore bonus/);
assert.match(read('tools/check.js'), /AGENT_EXPLORE_BONUS/);
assert.match(read('tools/check.js'), /dedupe_check_script/);
const oldRounds = fs.readdirSync(path.join(root, 'tools')).filter((name) => /^round4(?:2[7-9]|[3-4][0-9]|5[0-9]|60)\.test\.js$/.test(name));
assert.ok(oldRounds.length >= 34, 'the old round tests are present');
for (const name of oldRounds) {
  const text = read('tools/' + name);
  assert.ok(!text.includes('4.60.0'), name + ' no longer pins 4.60.0');
  assert.ok(text.includes('4.64.0'), name + ' pins 4.64.0');
}
const built = read('discord-quest-completer.js');
const builtLines = built.split('\n').length - 1;
assert.ok(BUDGET - builtLines >= 25, 'the paste build keeps 25 free lines: ' + builtLines + ' of ' + BUDGET);
for (const needle of ['AGENT_EXPLORE_BONUS', 'function agentExploreBonus(', 'function agentCheckDupes(', 'function agentActDedupe(', "'check_dupes'", 'dedupe_check_script', 'remove duplicate check steps']) {
  assert.ok(built.includes(needle), 'the built script carries: ' + needle);
}

// ---- exploration bonus ----------------------------------------------------
const fresh = agent.memoryDefault();
assert.equal(agent.exploreBonus(fresh, 'any_kind'), 0, 'a fresh memory gets no bonus');
assert.equal(agent.exploreBonus(null, 'any_kind'), 0);
assert.equal(agent.exploreBonus({ stats: { a: { tries: 2 } } }, 'a'), 0, 'a tried kind gets no bonus');
assert.equal(agent.exploreBonus({ stats: { a: { tries: 2 } } }, 'b'), 0.02, 'an untried kind gets the small bonus');
assert.equal(agent.exploreBonus({ stats: { a: { tries: 'x' } } }, 'b'), 0);
assert.equal(agent.exploreBonus({ stats: { a: null } }, 'b'), 0);
assert.equal(agent.exploreBonus({ stats: {} }, 'b'), 0);
const freshEnv = agent.browserEnv({ storage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }, version: V });
const checksumObs = { checks: [{ name: 'checksums', ok: false, detail: 'hash mismatch' }], tests: { total: 1, passed: 1, failed: 0, skipped: 0 } };
const freshCands = agent.decide(checksumObs, { env: freshEnv, memory: fresh });
assert.equal(freshCands.length, 1);
assert.ok(Math.abs(freshCands[0].score - 0.84 * 0.625) < 1e-12, 'fresh memory keeps the plain score');
const triedMemory = { version: 1, stats: { refresh_checksums: { wins: 1, losses: 0, tries: 1, streak: 0, last: 't' } }, blocked: [], history: [] };
const bonusObs = { checks: [{ name: 'checksums', ok: false, detail: 'hash mismatch' }, { name: 'memory', ok: false, detail: 'bad' }], tests: { total: 1, passed: 1, failed: 0, skipped: 0 } };
const bonusCands = agent.decide(bonusObs, { env: freshEnv, memory: triedMemory });
const repairCand = bonusCands.find((c) => c.kind === 'repair_memory');
const refreshCand = bonusCands.find((c) => c.kind === 'refresh_checksums');
assert.ok(repairCand && refreshCand);
assert.ok(Math.abs(refreshCand.score - 0.84 * 0.75) < 1e-12, 'a tried kind keeps the plain score');
assert.ok(Math.abs(repairCand.score - (0.98 * 0.625 + 0.02)) < 1e-12, 'an untried kind adds the exploration bonus');
assert.equal(bonusCands[0].kind, 'repair_memory', 'the bonus lets the untried kind win');
assert.equal(agent.exploreBonus(triedMemory, 'repair_memory'), 0.02);
const lowMemory = { version: 1, stats: { fix_english_copy: { wins: 0, losses: 2, tries: 2, streak: 2, last: 't' } }, blocked: [], history: [] };
const lowObs = { checks: [{ name: 'english', ok: false, detail: 'README.md:1: bad' }, { name: 'checksums', ok: false, detail: 'bad' }], tests: { total: 1, passed: 1, failed: 0, skipped: 0 } };
const lowCands = agent.decide(lowObs, { env: freshEnv, memory: lowMemory });
const englishCand = lowCands.find((c) => c.kind === 'fix_english_copy');
assert.ok(Math.abs(englishCand.score - 0.55 * (0.25 + 0.75 * 0.25) * 0.8) < 1e-12, 'a low tried kind gets no bonus and a streak penalty');

// ---- check_dupes check and dedupe_check_script action ---------------------
const healthyEnv = fakeNodeEnv(goodFiles, { lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
const healthyObs = agent.observe({ env: healthyEnv, ci: false });
assert.equal(healthyObs.checks.length, 15);
assert.ok(healthyObs.checks.every((c) => c.ok), 'the fake repo is healthy: ' + JSON.stringify(healthyObs.checks.filter((c) => !c.ok)));
assert.equal(healthyObs.checks.find((c) => c.name === 'check_dupes').detail, 'no duplicate check steps');
assert.ok(!agent.decide(healthyObs, { env: healthyEnv }).some((c) => c.kind === 'dedupe_check_script'));

const dupPkg = JSON.parse(goodFiles['package.json']);
dupPkg.scripts.check = 'node tools/check.js && node tools/alpha.test.js && node tools/check.js && node tools/beta.test.js && node tools/alpha.test.js';
const dupEnv = fakeNodeEnv({ ...goodFiles, 'package.json': JSON.stringify(dupPkg, null, 2) + '\n' }, { lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
const dupObs = agent.observe({ env: dupEnv, ci: false });
const dupCheck = dupObs.checks.find((c) => c.name === 'check_dupes');
assert.equal(dupCheck.ok, false);
assert.equal(dupCheck.detail, 'duplicate: node tools/alpha.test.js, node tools/check.js');
const dupCands = agent.decide(dupObs, { env: dupEnv });
const dedupeCand = dupCands.find((c) => c.kind === 'dedupe_check_script');
assert.ok(dedupeCand, 'the failed check emits the dedupe action');
assert.equal(dedupeCand.context, 'package.json');
assert.equal(dedupeCand.title, 'remove duplicate check steps');
assert.equal(dedupeCand.base, 0.67);
assert.ok(Math.abs(dedupeCand.score - 0.67 * 0.625) < 1e-12);
const dupBefore = dupEnv.read('package.json');
const dupDry = agent.act(dedupeCand, { env: dupEnv, dryRun: true });
assert.equal(dupDry.ok, true);
assert.equal(dupDry.changed, false);
assert.equal(dupDry.wouldChange, true);
assert.equal(dupDry.detail, 'would remove duplicate steps: node tools/alpha.test.js, node tools/check.js');
assert.equal(dupEnv.read('package.json'), dupBefore, 'dry run leaves package.json alone');
const dupFixed = agent.act(dedupeCand, { env: dupEnv });
assert.equal(dupFixed.ok, true);
assert.equal(dupFixed.changed, true);
assert.equal(dupFixed.detail, 'removed duplicate steps: node tools/alpha.test.js, node tools/check.js');
assert.equal(JSON.parse(dupEnv.read('package.json')).scripts.check, 'node tools/check.js && node tools/alpha.test.js && node tools/beta.test.js');
assert.equal(agent.act(dedupeCand, { env: dupEnv }).changed, false, 'the action is idempotent');
assert.equal(agent.act(dedupeCand, { env: dupEnv }).detail, 'no duplicate check steps');
assert.equal(agent.observe({ env: dupEnv, ci: false }).checks.find((c) => c.name === 'check_dupes').ok, true);

const edge = (files) => fakeNodeEnv(files, { lists: { tools: ['alpha.test.js', 'beta.test.js'] }, memory: JSON.stringify(agent.memoryDefault()) });
assert.equal(agent.observe({ env: edge({}), ci: false, tests: false }).checks.find((c) => c.name === 'check_dupes').detail, 'package.json is missing');
assert.equal(agent.observe({ env: edge({ 'package.json': '{bad' }), ci: false, tests: false }).checks.find((c) => c.name === 'check_dupes').detail, 'package.json is not valid JSON');
assert.equal(agent.observe({ env: edge({ 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: V }) }), ci: false, tests: false }).checks.find((c) => c.name === 'check_dupes').detail, 'package.json check script is missing');
assert.equal(agent.observe({ env: edge({ 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: V, scripts: { check: '   ' } }) }), ci: false, tests: false }).checks.find((c) => c.name === 'check_dupes').detail, 'package.json check script is missing');
for (const bad of [{}, { 'package.json': '{bad' }, { 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: V }) }, { 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: V, scripts: {} }) }]) {
  const badAct = agent.act({ kind: 'dedupe_check_script', context: 'package.json' }, { env: edge(bad) });
  assert.equal(badAct.ok, false);
  assert.equal(badAct.detail, 'package.json check script is missing');
}
const cleanDedupe = agent.act({ kind: 'dedupe_check_script', context: 'package.json' }, { env: healthyEnv });
assert.equal(cleanDedupe.ok, true);
assert.equal(cleanDedupe.changed, false);
assert.equal(cleanDedupe.detail, 'no duplicate check steps');
assert.equal(agent.act({ kind: 'dedupe_check_script', context: 'package.json' }, { env: agent.browserEnv({ storage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }, version: V }) }).detail, 'file edits run in the CLI, not the browser');

// Fake cycle: the dedupe action runs, learns a win and the next cycle is clean.
const cycleEnv = fakeNodeEnv({ ...goodFiles, 'package.json': JSON.stringify(dupPkg, null, 2) + '\n' }, { lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
const cycle1 = agent.run_cycle({ env: cycleEnv, ts: '2026-12-30T15:00:00Z' });
assert.equal(cycle1.chosen.kind, 'dedupe_check_script');
assert.equal(cycle1.result.ok, true);
assert.equal(cycle1.result.changed, true);
assert.equal(cycle1.report_line, 'agent: remove duplicate check steps · hit rate 100% (1/1) · 0 blocked');
assert.equal(cycle1.memory.per_kind.dedupe_check_script.wins, 1);
assert.equal(cycle1.memory.per_kind.dedupe_check_script.streak, 0);
const cycle2 = agent.run_cycle({ env: cycleEnv, ts: '2026-12-30T15:01:00Z' });
assert.equal(cycle2.chosen, null);
assert.equal(cycle2.report_line, 'agent: nothing to do · hit rate 100% (1/1) · 0 blocked');

// ---- real repo observation and real cycle on a copy -----------------------
const repoObs = agent.observe({ root, ci: false, tests: false, ts: '2026-12-30T15:10:00Z' });
assert.equal(repoObs.version, '4.64.0');
assert.equal(repoObs.checks.length, 15);
for (const name of ['version_sync', 'tools_check', 'build_fresh', 'english', 'readme_truth', 'checksums', 'docs', 'panel_map', 'round_scripts', 'check_tests', 'check_dupes', 'workflow_pins', 'lock_meta', 'lock_deps', 'memory']) {
  const check = repoObs.checks.find((c) => c.name === name);
  assert.ok(check, 'real check ' + name + ' exists');
  assert.equal(check.ok, true, 'real check ' + name + ' passes: ' + check.detail);
  assert.ok(typeof check.ms === 'number' && check.ms >= 0, name + ' reports ms');
}
assert.equal(repoObs.checks.find((c) => c.name === 'check_dupes').detail, 'no duplicate check steps');
assert.equal(repoObs.checks.find((c) => c.name === 'workflow_pins').detail, 'all workflow actions are pinned');
assert.equal(repoObs.checks.find((c) => c.name === 'docs').detail, 'round doc, changelog and verify name v4.64.0');
assert.ok(typeof repoObs.duration_ms === 'number' && repoObs.duration_ms >= 0);
assert.deepEqual(repoObs.errors, []);

const copyDir = tmp('dqc-agent461-');
cleanups.push(copyDir);
for (const name of ['src', 'tools', 'docs', '.github']) fs.cpSync(path.join(root, name), path.join(copyDir, name), { recursive: true });
for (const name of ['package.json', 'package-lock.json', 'README.md', 'CHANGELOG.md', 'SHA256SUMS.txt', 'discord-quest-completer.js', 'discord-quest-completer.user.js']) fs.copyFileSync(path.join(root, name), path.join(copyDir, name));
const copyMemDir = tmp('dqc-agent461-mem-');
cleanups.push(copyMemDir);
const copyMemPath = path.join(copyMemDir, 'memory.json');
fs.writeFileSync(copyMemPath, JSON.stringify(agent.memoryDefault(), null, 2) + '\n');
const realPkg = fs.readFileSync(path.join(copyDir, 'package.json'), 'utf8');
const dupCopy = JSON.parse(realPkg);
dupCopy.scripts.check = dupCopy.scripts.check + ' && node tools/check.js';
fs.writeFileSync(path.join(copyDir, 'package.json'), JSON.stringify(dupCopy, null, 2) + '\n');
const realRun1 = agent.run_cycle({ root: copyDir, memoryPath: copyMemPath, ci: false, tests: false, ts: '2026-12-30T15:11:00Z' });
assert.equal(realRun1.chosen.kind, 'dedupe_check_script');
assert.equal(realRun1.result.ok, true);
assert.equal(realRun1.result.changed, true);
assert.equal(realRun1.result.detail, 'removed duplicate steps: node tools/check.js');
assert.equal(realRun1.report_line, 'agent: remove duplicate check steps · hit rate 100% (1/1) · 0 blocked');
assert.equal(fs.readFileSync(path.join(copyDir, 'package.json'), 'utf8'), realPkg, 'the action restores the real package.json byte for byte');
const savedCopy = JSON.parse(fs.readFileSync(copyMemPath, 'utf8'));
assert.equal(savedCopy.stats.dedupe_check_script.wins, 1);
assert.equal(savedCopy.stats.dedupe_check_script.streak, 0);
assert.equal(savedCopy.history[0].kind, 'dedupe_check_script');
const realRun2 = agent.run_cycle({ root: copyDir, memoryPath: copyMemPath, ci: false, tests: false, ts: '2026-12-30T15:12:00Z' });
assert.equal(realRun2.chosen, null, 'the copy repo is clean after the fix: ' + JSON.stringify(realRun2.observation.checks.filter((c) => !c.ok)));
assert.equal(realRun2.report_line, 'agent: nothing to do · hit rate 100% (1/1) · 0 blocked');
const realStatus = agent.status({ env: agent.nodeEnv({ root: copyDir, memoryPath: copyMemPath }) });
assert.equal(realStatus.hit_rate, 1);
assert.equal(realStatus.per_kind.dedupe_check_script.confidence, 0.2);
assert.equal(realStatus.per_kind.dedupe_check_script.streak, 0);

console.log('round461: repo agent explore bonus, check_dupes and dedupe_check_script pass');
