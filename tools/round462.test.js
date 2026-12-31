'use strict';

// 4.64.0: repo agent workflow pin check and action, streak penalty, real
// cycle and docs pins.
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
const SHA_CHECKOUT = '3d3c42e5aac5ba805825da76410c181273ba90b1';
const SHA_NODE = '8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce';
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
  '.github/workflows/check.yml': 'steps:\n  - uses: actions/checkout@' + SHA_CHECKOUT + ' # v7.0.1\n  - uses: ./local-action\n  - uses: docker://alpine:3.19\n',
  'tools/build.js': '', 'tools/build-userscript.js': '', 'tools/check.js': '', 'tools/check-english.js': '', 'tools/english-comments.test.js': '', 'tools/readme.test.js': '', 'tools/panel-map.test.js': '', 'tools/panel-remount.test.js': ''
};
const happyLists = { '.github/workflows': ['check.yml', 'notes.txt'], tools: ['alpha.test.js', 'beta.test.js', 'other.js'] };
const makeStorage = () => { const map = new Map(); return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) }; };

// ---- version pins, docs and the build budget ------------------------------
assert.equal(version, '4.64.0', 'the package carries the new version');
assert.match(read('src/00-header.js'), /Discord Quest Completer 4.64.0/);
assert.match(read('src/10-setup.js'), /const VERSION = '4.64.0'/);
assert.match(read('README.md'), /Download-v4.64.0/);
assert.match(read('README.md'), /releases\/tag\/v4.64.0/);
assert.match(read('README.md'), /workflow_pins/);
assert.match(read('README.md'), /pin_workflow_actions/);
assert.match(read('README.md'), /streak factor/);
assert.match(read('CHANGELOG.md'), /## 4.64.0/);
assert.match(read('CHANGELOG.md'), /workflow_pins/);
assert.match(read('CHANGELOG.md'), /streak factor/);
assert.match(read('docs/VERIFY.md'), /\(4.64.0\)/);
assert.match(read('docs/VERIFY.md'), /pin_workflow_actions/);
assert.match(read('docs/ROUND94.md'), /Round 94/);
assert.match(read('docs/ROUND94.md'), /score_rate/);
assert.match(read('docs/ROUND94.md'), /workflow_pins/);
assert.match(read('package.json'), /tools\/round462\.test\.js/);
assert.match(read('package.json'), /"test:round462"/);
assert.match(read('src/README.md'), /workflow pin checks/);
assert.match(read('tools/check.js'), /AGENT_STREAK_PENALTY/);
assert.match(read('tools/check.js'), /pin_workflow_actions/);
const oldRounds = fs.readdirSync(path.join(root, 'tools')).filter((name) => /^round4(?:2[7-9]|[3-4][0-9]|5[0-9]|6[0-1])\.test\.js$/.test(name));
assert.ok(oldRounds.length >= 35, 'the old round tests are present');
for (const name of oldRounds) {
  const text = read('tools/' + name);
  assert.ok(!text.includes('4.61.0'), name + ' no longer pins 4.61.0');
  assert.ok(text.includes('4.64.0'), name + ' pins 4.64.0');
}
const built = read('discord-quest-completer.js');
const builtLines = built.split('\n').length - 1;
assert.ok(BUDGET - builtLines >= 25, 'the paste build keeps 25 free lines: ' + builtLines + ' of ' + BUDGET);
for (const needle of ['AGENT_STREAK_PENALTY', 'function agentStreakFactor(', 'function agentCheckWorkflowPins(', 'function agentActWorkflowPins(', "'workflow_pins'", 'pin_workflow_actions', 'pin workflow actions']) {
  assert.ok(built.includes(needle), 'the built script carries: ' + needle);
}

// ---- streak penalty -------------------------------------------------------
const memoryWithStreak = (streak, wins = 1, losses = 0) => ({ version: 1, stats: { k: { wins, losses, tries: wins + losses, streak, last: 't' } }, blocked: [], history: [] });
assert.equal(agent.streakFactor(agent.memoryDefault(), 'k'), 1, 'fresh memory has no streak penalty');
assert.equal(agent.streakFactor(null, 'k'), 1);
assert.equal(agent.streakFactor(memoryWithStreak(0), 'k'), 1);
assert.equal(agent.streakFactor(memoryWithStreak(1, 0, 1), 'k'), 1, 'one failure keeps the plain score');
assert.equal(agent.streakFactor(memoryWithStreak(2, 0, 2), 'k'), 0.8, 'two failures lower the score');
assert.ok(Math.abs(agent.streakFactor(memoryWithStreak(3, 0, 3), 'k') - 2 / 3) < 1e-12);
assert.equal(agent.streakFactor({ stats: { k: { streak: -4 } } }, 'k'), 1);
assert.equal(agent.streakFactor({ stats: { k: { streak: 'x' } } }, 'k'), 1);
const streakEnv = agent.browserEnv({ storage: makeStorage(), version: V });
const streakObs = { checks: [{ name: 'check_dupes', ok: false, detail: 'duplicate: x' }, { name: 'workflow_pins', ok: false, detail: 'bad: check.yml: a@v1 unpinned' }] };
const streakMemory = { version: 1, stats: { dedupe_check_script: { wins: 0, losses: 2, tries: 2, streak: 2, last: 't' } }, blocked: [], history: [] };
const streakCands = agent.decide(streakObs, { env: streakEnv, memory: streakMemory });
const dedupeCand = streakCands.find((c) => c.kind === 'dedupe_check_script'), pinCand = streakCands.find((c) => c.kind === 'pin_workflow_actions');
assert.ok(dedupeCand && pinCand);
assert.ok(Math.abs(dedupeCand.score - 0.67 * (0.25 + 0.75 * 0.25) * 0.8) < 1e-12, 'a two-failure streak multiplies the score by 0.8');
assert.ok(Math.abs(pinCand.score - (0.66 * 0.625 + 0.02)) < 1e-12, 'an untried kind keeps the plain score plus the explore bonus');
assert.equal(streakCands[0].kind, 'pin_workflow_actions', 'a healthy untried action beats a recovering kind');
const cleanMemory = { version: 1, stats: { dedupe_check_script: { wins: 1, losses: 0, tries: 1, streak: 0, last: 't' } }, blocked: [], history: [] };
const cleanCands = agent.decide({ checks: [{ name: 'check_dupes', ok: false, detail: 'duplicate: x' }] }, { env: streakEnv, memory: cleanMemory });
assert.ok(Math.abs(cleanCands[0].score - 0.67 * 0.75) < 1e-12, 'a clean streak keeps the exact old score');

// ---- workflow_pins check and pin_workflow_actions action ------------------
const healthyEnv = fakeNodeEnv(goodFiles, { lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
const healthyObs = agent.observe({ env: healthyEnv, ci: false });
assert.equal(healthyObs.checks.length, 15);
assert.ok(healthyObs.checks.every((c) => c.ok), 'the fake repo is healthy: ' + JSON.stringify(healthyObs.checks.filter((c) => !c.ok)));
assert.equal(healthyObs.checks.find((c) => c.name === 'workflow_pins').detail, 'all workflow actions are pinned');
assert.ok(!agent.decide(healthyObs, { env: healthyEnv }).some((c) => c.kind === 'pin_workflow_actions'));

const workflowFiles = {
  ...goodFiles,
  '.github/workflows/check.yml': 'steps:\n  - uses: actions/checkout@v7.0.1\n  - uses: actions/setup-node@' + SHA_NODE + ' # v7.2.0\n  - uses: ./local-action\n  - uses: docker://alpine:3.19\n',
  '.github/workflows/ci.yml': 'steps:\n  - uses: actions/setup-node@' + SHA_NODE + '\n  - uses: actions/checkout@' + SHA_CHECKOUT + ' # v7.0.1\n'
};
const workflowLists = { ...happyLists, '.github/workflows': ['check.yml', 'ci.yml'] };
const pinEnv = fakeNodeEnv(workflowFiles, { lists: workflowLists, memory: JSON.stringify(agent.memoryDefault()) });
const pinObs = agent.observe({ env: pinEnv, ci: false });
const pinCheck = pinObs.checks.find((c) => c.name === 'workflow_pins');
assert.equal(pinCheck.ok, false);
assert.equal(pinCheck.detail, 'bad: check.yml: actions/checkout@v7.0.1 unpinned; ci.yml: actions/setup-node@' + SHA_NODE + ' missing label');
const pinCands = agent.decide(pinObs, { env: pinEnv });
const actionCand = pinCands.find((c) => c.kind === 'pin_workflow_actions');
assert.ok(actionCand, 'the failed check emits the pin action');
assert.equal(actionCand.context, '.github/workflows');
assert.equal(actionCand.title, 'pin workflow actions');
assert.equal(actionCand.base, 0.66);
assert.ok(Math.abs(actionCand.score - 0.66 * 0.625) < 1e-12);
const beforeCheck = pinEnv.read('.github/workflows/check.yml'), beforeCi = pinEnv.read('.github/workflows/ci.yml');
const pinDry = agent.act(actionCand, { env: pinEnv, dryRun: true });
assert.equal(pinDry.ok, true);
assert.equal(pinDry.changed, false);
assert.equal(pinDry.wouldChange, true);
assert.equal(pinDry.detail, 'would pin workflow actions: check.yml: actions/checkout@v7.0.1, ci.yml: actions/setup-node@' + SHA_NODE + ' (v7.2.0)');
assert.equal(pinEnv.read('.github/workflows/check.yml'), beforeCheck, 'dry run leaves check.yml alone');
assert.equal(pinEnv.read('.github/workflows/ci.yml'), beforeCi, 'dry run leaves ci.yml alone');
const pinFixed = agent.act(actionCand, { env: pinEnv });
assert.equal(pinFixed.ok, true);
assert.equal(pinFixed.changed, true);
assert.equal(pinFixed.detail, 'pinned workflow actions: check.yml: actions/checkout@v7.0.1, ci.yml: actions/setup-node@' + SHA_NODE + ' (v7.2.0)');
assert.equal(pinEnv.read('.github/workflows/check.yml'), 'steps:\n  - uses: actions/checkout@' + SHA_CHECKOUT + ' # v7.0.1\n  - uses: actions/setup-node@' + SHA_NODE + ' # v7.2.0\n  - uses: ./local-action\n  - uses: docker://alpine:3.19\n');
assert.equal(pinEnv.read('.github/workflows/ci.yml'), 'steps:\n  - uses: actions/setup-node@' + SHA_NODE + ' # v7.2.0\n  - uses: actions/checkout@' + SHA_CHECKOUT + ' # v7.0.1\n');
assert.equal(agent.act(actionCand, { env: pinEnv }).changed, false, 'the action is idempotent');
assert.equal(agent.act(actionCand, { env: pinEnv }).detail, 'workflow actions are pinned');
assert.equal(agent.observe({ env: pinEnv, ci: false }).checks.find((c) => c.name === 'workflow_pins').ok, true);

const edgeEnv = (files, list = ['check.yml']) => fakeNodeEnv(files, { lists: { ...happyLists, '.github/workflows': list }, memory: JSON.stringify(agent.memoryDefault()) });
assert.equal(agent.observe({ env: edgeEnv({}), ci: false, tests: false }).checks.find((c) => c.name === 'workflow_pins').detail, 'all workflow actions are pinned', 'no workflow files is ok');
const manualTag = edgeEnv({ '.github/workflows/check.yml': 'steps:\n  - uses: some/action@v1\n' });
const manualTagCheck = agent.observe({ env: manualTag, ci: false, tests: false }).checks.find((c) => c.name === 'workflow_pins');
assert.equal(manualTagCheck.ok, false);
assert.equal(manualTagCheck.detail, 'bad: check.yml: some/action@v1 unpinned');
const manualTagAct = agent.act({ kind: 'pin_workflow_actions', context: '.github/workflows' }, { env: manualTag });
assert.equal(manualTagAct.ok, false);
assert.equal(manualTagAct.changed, false);
assert.equal(manualTagAct.detail, 'manual pin needed: check.yml: some/action@v1 unpinned');
assert.equal(manualTag.read('.github/workflows/check.yml'), 'steps:\n  - uses: some/action@v1\n', 'an unfixable pin writes nothing');
const manualLabel = edgeEnv({ '.github/workflows/check.yml': 'steps:\n  - uses: some/action@' + SHA_CHECKOUT + '\n' });
const manualLabelCheck = agent.observe({ env: manualLabel, ci: false, tests: false }).checks.find((c) => c.name === 'workflow_pins');
assert.equal(manualLabelCheck.detail, 'bad: check.yml: some/action@' + SHA_CHECKOUT + ' missing label');
const manualLabelAct = agent.act({ kind: 'pin_workflow_actions', context: '.github/workflows' }, { env: manualLabel });
assert.equal(manualLabelAct.ok, false);
assert.equal(manualLabelAct.detail, 'manual pin needed: check.yml: some/action@' + SHA_CHECKOUT + ' missing label');
const emptyAct = agent.act({ kind: 'pin_workflow_actions', context: '.github/workflows' }, { env: edgeEnv({}, []) });
assert.equal(emptyAct.ok, true);
assert.equal(emptyAct.changed, false);
assert.equal(emptyAct.detail, 'workflow actions are pinned');
assert.equal(agent.act({ kind: 'pin_workflow_actions', context: '.github/workflows' }, { env: agent.browserEnv({ storage: makeStorage(), version: V }) }).detail, 'file edits run in the CLI, not in the browser');

// Fake cycle: the pin action runs, learns a win and the next cycle is clean.
const cycleEnv = fakeNodeEnv(workflowFiles, { lists: workflowLists, memory: JSON.stringify(agent.memoryDefault()) });
const cycle1 = agent.run_cycle({ env: cycleEnv, ts: '2026-12-30T16:00:00Z' });
assert.equal(cycle1.chosen.kind, 'pin_workflow_actions');
assert.equal(cycle1.result.ok, true);
assert.equal(cycle1.result.changed, true);
assert.equal(cycle1.report_line, 'agent: pin workflow actions · hit rate 100% (1/1) · 0 blocked');
assert.equal(cycle1.memory.per_kind.pin_workflow_actions.wins, 1);
assert.equal(cycle1.memory.per_kind.pin_workflow_actions.streak, 0);
const cycle2 = agent.run_cycle({ env: cycleEnv, ts: '2026-12-30T16:01:00Z' });
assert.equal(cycle2.chosen, null);
assert.equal(cycle2.report_line, 'agent: nothing to do · hit rate 100% (1/1) · 0 blocked');

// ---- real repo observation and real cycle on a copy -----------------------
const repoObs = agent.observe({ root, ci: false, tests: false, ts: '2026-12-30T16:10:00Z' });
assert.equal(repoObs.version, '4.64.0');
assert.equal(repoObs.checks.length, 15);
for (const name of ['version_sync', 'tools_check', 'build_fresh', 'english', 'readme_truth', 'checksums', 'docs', 'panel_map', 'round_scripts', 'check_tests', 'check_dupes', 'workflow_pins', 'lock_meta', 'lock_deps', 'memory']) {
  const check = repoObs.checks.find((c) => c.name === name);
  assert.ok(check, 'real check ' + name + ' exists');
  assert.equal(check.ok, true, 'real check ' + name + ' passes: ' + check.detail);
  assert.ok(typeof check.ms === 'number' && check.ms >= 0, name + ' reports ms');
}
assert.equal(repoObs.checks.find((c) => c.name === 'workflow_pins').detail, 'all workflow actions are pinned');
assert.equal(repoObs.checks.find((c) => c.name === 'docs').detail, 'round doc, changelog and verify name v4.64.0');
assert.ok(typeof repoObs.duration_ms === 'number' && repoObs.duration_ms >= 0);
assert.deepEqual(repoObs.errors, []);

const copyDir = tmp('dqc-agent462-');
cleanups.push(copyDir);
for (const name of ['src', 'tools', 'docs', '.github']) fs.cpSync(path.join(root, name), path.join(copyDir, name), { recursive: true });
for (const name of ['package.json', 'package-lock.json', 'README.md', 'CHANGELOG.md', 'SHA256SUMS.txt', 'discord-quest-completer.js', 'discord-quest-completer.user.js']) fs.copyFileSync(path.join(root, name), path.join(copyDir, name));
const copyMemDir = tmp('dqc-agent462-mem-');
cleanups.push(copyMemDir);
const copyMemPath = path.join(copyMemDir, 'memory.json');
fs.writeFileSync(copyMemPath, JSON.stringify(agent.memoryDefault(), null, 2) + '\n');
const workflowPath = path.join(copyDir, '.github', 'workflows', 'check.yml');
const realWorkflow = fs.readFileSync(workflowPath, 'utf8');
const pinnedLine = '- uses: actions/checkout@' + SHA_CHECKOUT + ' # v7.0.1';
assert.ok(realWorkflow.includes(pinnedLine), 'the real check workflow pins checkout');
fs.writeFileSync(workflowPath, realWorkflow.replace(pinnedLine, '- uses: actions/checkout@v7.0.1'));
const realRun1 = agent.run_cycle({ root: copyDir, memoryPath: copyMemPath, ci: false, tests: false, ts: '2026-12-30T16:11:00Z' });
assert.equal(realRun1.chosen.kind, 'pin_workflow_actions');
assert.equal(realRun1.result.ok, true);
assert.equal(realRun1.result.changed, true);
assert.equal(realRun1.result.detail, 'pinned workflow actions: check.yml: actions/checkout@v7.0.1');
assert.equal(realRun1.report_line, 'agent: pin workflow actions · hit rate 100% (1/1) · 0 blocked');
assert.equal(fs.readFileSync(workflowPath, 'utf8'), realWorkflow, 'the action restores the real workflow byte for byte');
const savedCopy = JSON.parse(fs.readFileSync(copyMemPath, 'utf8'));
assert.equal(savedCopy.stats.pin_workflow_actions.wins, 1);
assert.equal(savedCopy.stats.pin_workflow_actions.streak, 0);
assert.equal(savedCopy.history[0].kind, 'pin_workflow_actions');
const realRun2 = agent.run_cycle({ root: copyDir, memoryPath: copyMemPath, ci: false, tests: false, ts: '2026-12-30T16:12:00Z' });
assert.equal(realRun2.chosen, null, 'the copy repo is clean after the fix: ' + JSON.stringify(realRun2.observation.checks.filter((c) => !c.ok)));
assert.equal(realRun2.report_line, 'agent: nothing to do · hit rate 100% (1/1) · 0 blocked');
const realStatus = agent.status({ env: agent.nodeEnv({ root: copyDir, memoryPath: copyMemPath }) });
assert.equal(realStatus.hit_rate, 1);
assert.equal(realStatus.per_kind.pin_workflow_actions.confidence, 0.2);
assert.equal(realStatus.per_kind.pin_workflow_actions.streak, 0);

console.log('round462: repo agent workflow pins and streak penalty pass');
