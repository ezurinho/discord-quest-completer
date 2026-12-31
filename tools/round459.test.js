'use strict';

// 4.64.0: repo agent learning pass (recency, context, streak, cooldown,
// explore, round script check and action, timings, real cycle, CLI, panel).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { loadPanel, QUESTS } = require('./panel-harness');
const { version } = require('../package.json');
const BUDGET = require('./budget');
const agent = require('../src/agent.js');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const tmp = (prefix) => fs.mkdtempSync(path.join(os.tmpdir(), prefix));
const cleanEnv = (extra = {}) => { const env = { ...process.env, ...extra }; delete env.NODE_TEST_CONTEXT; return env; };
const runNode = (args, options = {}) => spawnSync(process.execPath, args, { encoding: 'utf8', windowsHide: true, timeout: 120000, ...options, env: cleanEnv(options.env || {}) });

function makeStorage(initial = {}, fail = false) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem(key) { if (fail) throw new Error('blocked'); return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { if (fail) throw new Error('blocked'); map.set(key, String(value)); },
    removeItem(key) { if (fail) throw new Error('blocked'); map.delete(key); }
  };
}

function fakeNodeEnv(files = {}, opts = {}) {
  const map = new Map(Object.entries(files));
  const env = {
    node: opts.node !== false, root: '/fake', label: opts.label || '.agent/memory.json', memoryPath: '/fake/.agent/memory.json', version: '',
    read(rel) { if (opts.throwRead) throw new Error('read boom'); return map.has(rel) ? map.get(rel) : null; },
    write(rel, text) { if (opts.throwWrite) throw new Error('disk full'); map.set(rel, String(text)); return true; },
    exists(rel) { return map.has(rel) || (opts.exists || []).includes(rel); },
    list(rel) { return opts.lists && opts.lists[rel] ? opts.lists[rel] : []; },
    run(args) { if (opts.throwRun) throw new Error('spawn failed'); const key = args.join(' '); return (opts.runs && (opts.runs[key] || opts.runs[args[0]])) || { status: 1, stdout: '', stderr: 'missing stub ' + key }; },
    runBin(bin, args) { const key = bin + ' ' + args.join(' '); return (opts.bins && (opts.bins[key] || opts.bins[bin])) || { status: 1, stdout: '', stderr: 'no ' + bin }; },
    memoryRead() { return opts.memory === undefined ? null : opts.memory; },
    memoryWrite(text) { if (opts.memoryFail) return false; if (opts.throwMemory) throw new Error('memory boom'); opts.memory = String(text); return true; },
    storageOk() { return opts.storageOk !== false; },
    map
  };
  return env;
}

const COPY = ['src', 'tools', 'package.json', 'package-lock.json', 'README.md', 'CHANGELOG.md', 'SHA256SUMS.txt', 'discord-quest-completer.js', 'discord-quest-completer.user.js'];
function copyRepo() {
  const dir = tmp('dqc-agent459-');
  for (const name of COPY) {
    const from = path.join(root, name);
    if (!fs.existsSync(from)) continue;
    if (fs.statSync(from).isDirectory()) fs.cpSync(from, path.join(dir, name), { recursive: true });
    else fs.copyFileSync(from, path.join(dir, name));
  }
  fs.mkdirSync(path.join(dir, 'docs'), { recursive: true });
  for (const entry of fs.readdirSync(path.join(root, 'docs'))) if (entry.endsWith('.md')) fs.copyFileSync(path.join(root, 'docs', entry), path.join(dir, 'docs', entry));
  fs.cpSync(path.join(root, '.github'), path.join(dir, '.github'), { recursive: true });
  return dir;
}
function writeMemory(dir, memory) {
  fs.mkdirSync(path.join(dir, '.agent'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.agent', 'memory.json'), JSON.stringify(memory || agent.memoryDefault(), null, 2) + '\n');
}

const cleanups = [];
process.on('exit', () => { for (const dir of cleanups) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (err) { /* best effort */ } } });

// ---- version pins, docs and the build budget ------------------------------
assert.equal(version, '4.64.0', 'the package carries the new version');
assert.match(read('src/00-header.js'), /Discord Quest Completer 4.64.0/);
assert.match(read('src/10-setup.js'), /const VERSION = '4.64.0'/);
assert.match(read('README.md'), /Download-v4.64.0/);
assert.match(read('README.md'), /releases\/tag\/v4.64.0/);
assert.match(read('README.md'), /## Repo agent/);
assert.match(read('README.md'), /OBSERVE/);
assert.match(read('README.md'), /DECIDE/);
assert.match(read('README.md'), /ACT/);
assert.match(read('README.md'), /LEARN/);
assert.match(read('README.md'), /node tools\/agent-cli\.mjs run/);
assert.match(read('README.md'), /--dry-run/);
assert.match(read('README.md'), /--json/);
assert.match(read('README.md'), /\.agent\/memory\.json/);
assert.match(read('README.md'), /agent: refresh checksums · hit rate 67% \(4\/6\) · 1 blocked/);
assert.match(read('README.md'), /score_rate/);
assert.match(read('README.md'), /cooldown/);
assert.match(read('README.md'), /confidence/);
assert.match(read('README.md'), /sync_test_script/);
assert.match(read('README.md'), /round_scripts/);
assert.match(read('CHANGELOG.md'), /## 4.64.0/);
assert.match(read('CHANGELOG.md'), /recency-weighted/);
assert.match(read('CHANGELOG.md'), /Block cooldown/);
assert.match(read('docs/VERIFY.md'), /\(4.64.0\)/);
assert.match(read('docs/VERIFY.md'), /retry after/);
assert.match(read('docs/ROUND94.md'), /Round 94/);
assert.match(read('docs/ROUND94.md'), /score_rate/);
assert.match(read('package.json'), /tools\/round459\.test\.js/);
assert.match(read('package.json'), /"test:round459"/);
assert.match(read('package.json'), /"agent": "node tools\/agent-cli\.mjs run"/);
assert.match(read('package.json'), /"agent:status": "node tools\/agent-cli\.mjs status"/);
assert.match(read('src/README.md'), /recency and context scoring/);
assert.match(read('tools/check.js'), /function agentScoreRate\(/);
assert.match(read('tools/check.js'), /sync_test_script/);
assert.match(read('tools/check.js'), /blocked\.until = until/);
const oldRounds = fs.readdirSync(path.join(root, 'tools')).filter((name) => /^round4(?:2[7-9]|[3-4][0-9]|5[0-8])\.test\.js$/.test(name));
assert.ok(oldRounds.length >= 32, 'the old round tests are present');
for (const name of oldRounds) {
  const text = read('tools/' + name);
  assert.ok(!text.includes('4.58.0'), name + ' no longer pins 4.58.0');
  assert.ok(text.includes('4.64.0'), name + ' pins 4.64.0');
}
const built = read('discord-quest-completer.js');
const builtLines = built.split('\n').length - 1;
assert.ok(BUDGET - builtLines >= 25, 'the paste build keeps 25 free lines: ' + builtLines + ' of ' + BUDGET);
for (const needle of ['function observe(', 'function decide(', 'function act(', 'function learn(', 'function run_cycle(', 'function status(', 'function agentScoreRate(', 'function agentConfidence(', 'stat.streak = agentInt(stat.streak) + 1', 'blocked.until = until', 'sync_test_script', "'round_scripts'", 'duration_ms', 'explored', 'window.QuestCompleterAgent', 'data-agent', 'paintAgent()']) {
  assert.ok(built.includes(needle), 'the built script carries: ' + needle);
}

// ---- core exports and the learning math -----------------------------------
for (const name of ['observe', 'decide', 'act', 'learn', 'run_cycle', 'status', 'scoreRate', 'recentRate', 'contextRate', 'confidence', 'blockMs']) assert.ok(agent[name] !== undefined, 'exports ' + name);
assert.equal(agent.blockMs, 6 * 60 * 60 * 1000);
assert.equal(agent.rate(agent.memoryDefault(), 'any_kind'), 0.5);
assert.equal(agent.scoreRate(agent.memoryDefault(), 'any_kind', 'ctx'), 0.5);
assert.equal(agent.scoreRate(null, 'any_kind', 'ctx'), 0.5);
assert.equal(agent.confidence(0), 0);
assert.equal(agent.confidence(4), 0.5);
assert.equal(agent.confidence(6), 0.6);
assert.equal(agent.confidence(-2), 0);
assert.equal(agent.kindTitle('sync_test_script'), 'sync round test script');

// Recency: the newest outcomes carry more weight than old ones.
const recentLoss = {
  version: 1,
  stats: { k: { wins: 2, losses: 2, tries: 4, streak: 2, last: 't' } },
  blocked: [],
  history: [
    { ts: 't1', kind: 'k', context: '', score: 0.5, ok: true, detail: '' },
    { ts: 't2', kind: 'k', context: '', score: 0.5, ok: true, detail: '' },
    { ts: 't3', kind: 'k', context: '', score: 0.5, ok: false, detail: '' },
    { ts: 't4', kind: 'k', context: '', score: 0.5, ok: false, detail: '' }
  ]
};
const recentWin = {
  version: 1,
  stats: { k: { wins: 2, losses: 2, tries: 4, streak: 0, last: 't' } },
  blocked: [],
  history: [
    { ts: 't1', kind: 'k', context: '', score: 0.5, ok: false, detail: '' },
    { ts: 't2', kind: 'k', context: '', score: 0.5, ok: false, detail: '' },
    { ts: 't3', kind: 'k', context: '', score: 0.5, ok: true, detail: '' },
    { ts: 't4', kind: 'k', context: '', score: 0.5, ok: true, detail: '' }
  ]
};
assert.equal(agent.rate(recentLoss, 'k'), 0.5, 'the all-time Laplace rate stays 0.5');
assert.ok(Math.abs(agent.recentRate(recentLoss, 'k').rate - 7 / 23) < 1e-12, 'recent rate with the newest loss');
assert.ok(Math.abs(agent.recentRate(recentLoss, 'k').tries - 1.875) < 1e-12);
assert.ok(Math.abs(agent.recentRate(recentWin, 'k').rate - 16 / 23) < 1e-12);
assert.ok(Math.abs(agent.scoreRate(recentLoss, 'k', '') - 473 / 1081) < 1e-12, 'a recent loss pulls the score down');
assert.ok(Math.abs(agent.scoreRate(recentWin, 'k', '') - 608 / 1081) < 1e-12, 'a recent win pulls the score up');
assert.ok(agent.scoreRate(recentWin, 'k', '') > agent.scoreRate(recentLoss, 'k', ''));
assert.deepEqual(agent.recentRate(agent.memoryDefault(), 'k'), { rate: 0.5, tries: 0 });

// Context: the same kind scores higher in a context with wins than one with losses.
const contextMemory = {
  version: 1,
  stats: { sync_version_pin: { wins: 1, losses: 1, tries: 2, streak: 1, last: 't' } },
  blocked: [],
  history: [
    { ts: 't1', kind: 'sync_version_pin', context: 'src/a', score: 0.5, ok: false, detail: '' },
    { ts: 't2', kind: 'sync_version_pin', context: 'src/a', score: 0.5, ok: false, detail: '' },
    { ts: 't3', kind: 'sync_version_pin', context: 'src/b', score: 0.5, ok: true, detail: '' },
    { ts: 't4', kind: 'sync_version_pin', context: 'src/b', score: 0.5, ok: true, detail: '' }
  ]
};
const kindScore = (4 * 0.5 + 1.875 * (16 / 23)) / 5.875;
assert.ok(Math.abs(agent.contextRate(contextMemory, 'sync_version_pin', 'src/a').rate - 0.25) < 1e-12);
assert.ok(Math.abs(agent.contextRate(contextMemory, 'sync_version_pin', 'src/b').rate - 0.75) < 1e-12);
assert.deepEqual(agent.contextRate(contextMemory, 'sync_version_pin', ''), { rate: 0.5, tries: 0 });
assert.ok(Math.abs(agent.scoreRate(contextMemory, 'sync_version_pin', 'src/a') - (4 * kindScore + 2 * 0.25) / 6) < 1e-12);
assert.ok(Math.abs(agent.scoreRate(contextMemory, 'sync_version_pin', 'src/b') - (4 * kindScore + 2 * 0.75) / 6) < 1e-12);
assert.ok(agent.scoreRate(contextMemory, 'sync_version_pin', 'src/b') > agent.scoreRate(contextMemory, 'sync_version_pin', 'src/a'));
const contextObs = { checks: [{ name: 'version_sync', ok: false, detail: 'mismatch: src/a (1), src/b (1)' }] };
const contextCands = agent.decide(contextObs, { env: agent.browserEnv({ storage: makeStorage(), version: '4.64.0' }), memory: contextMemory });
assert.equal(contextCands.length, 2);
assert.equal(contextCands[0].context, 'src/b', 'the winning context is ranked first');
assert.equal(contextCands[1].context, 'src/a');
assert.ok(Math.abs(contextCands[0].score - 0.92 * (0.25 + 0.75 * agent.scoreRate(contextMemory, 'sync_version_pin', 'src/b'))) < 1e-12);
assert.ok(contextCands[0].score > contextCands[1].score);
const plainMemory = { version: 1, stats: { sync_version_pin: { wins: 3, losses: 1, tries: 4, streak: 0, last: 't' } }, blocked: [], history: [] };
assert.equal(agent.scoreRate(plainMemory, 'sync_version_pin', 'src/a'), agent.rate(plainMemory, 'sync_version_pin'), 'no history keeps the Laplace rate');
assert.equal(agent.scoreRate({}, 'sync_version_pin', ''), 0.5);
assert.equal(agent.scoreRate({ stats: { sync_version_pin: { wins: 1, losses: 0 } } }, 'sync_version_pin', ''), 2 / 3);

// ---- memory normalization for streak and until ----------------------------
const withExtras = agent.validateMemory(JSON.stringify({
  version: 1,
  stats: { a: { wins: 1, losses: 2, tries: 3, streak: 2, last: 't' }, b: { wins: 1, losses: 0, tries: 1, last: 't' } },
  blocked: [{ kind: 'k', context: 'c', failures: 2, since: 's', until: 'u' }, { kind: 'k2', context: 'c2', failures: 2, since: 's2' }],
  history: []
}));
assert.equal(withExtras.ok, true, JSON.stringify(withExtras.problems));
assert.equal(withExtras.memory.stats.a.streak, 2);
assert.equal(withExtras.memory.stats.b.streak, 0);
assert.equal(withExtras.memory.blocked[0].until, 'u');
assert.equal(withExtras.memory.blocked[1].until, '');
const badStreak = agent.validateMemory(JSON.stringify({ version: 1, stats: { a: { wins: 1, losses: 0, tries: 1, streak: -3, last: 't' } }, blocked: [], history: [] }));
assert.ok(badStreak.problems.includes('stats.a has invalid streak'));
assert.equal(badStreak.memory.stats.a.streak, 0);
assert.equal(badStreak.ok, false);

// ---- streak resets on success, cooldown blocks and clears -----------------
const streakStorage = makeStorage();
const streakEnv = agent.browserEnv({ storage: streakStorage, version: '4.64.0' });
const streakCand = { kind: 'fix_english_copy', context: 'README.md', score: 0.3 };
const s1 = agent.learn(streakCand, { ok: false, detail: 'fail one' }, { env: streakEnv, ts: '2026-12-29T21:10:00Z' });
assert.equal(s1.per_kind.fix_english_copy.streak, 1);
assert.ok(Math.abs(s1.per_kind.fix_english_copy.confidence - 1 / 5) < 1e-12);
const s2 = agent.learn(streakCand, { ok: false, detail: 'fail two' }, { env: streakEnv, ts: '2026-12-29T21:11:00Z' });
assert.equal(s2.per_kind.fix_english_copy.streak, 2);
assert.equal(s2.blocked.length, 1);
assert.equal(s2.blocked[0].until, '2026-12-30T03:11:00.000Z');
assert.equal(s2.blocked[0].failures, 2);
const s3 = agent.learn({ kind: 'refresh_checksums', context: 'SHA256SUMS.txt', score: 0.4 }, { ok: true, detail: 'ok' }, { env: streakEnv, ts: '2026-12-29T21:12:00Z' });
assert.equal(s3.per_kind.fix_english_copy.streak, 2, 'another kind does not reset this streak');
const s4 = agent.learn(streakCand, { ok: true, detail: 'fixed' }, { env: streakEnv, ts: '2026-12-29T21:13:00Z' });
assert.equal(s4.per_kind.fix_english_copy.streak, 0, 'a success resets the streak');
assert.equal(s4.blocked.length, 0, 'a success clears the block');
const cooldownStorage = makeStorage();
const cooldownEnv = agent.browserEnv({ storage: cooldownStorage, version: '4.64.0' });
const c1 = agent.learn(streakCand, { ok: false, detail: 'fail one' }, { env: cooldownEnv, ts: '2026-12-29T21:10:00Z' });
assert.deepEqual(c1.blocked, []);
const c2 = agent.learn(streakCand, { ok: false, detail: 'fail two' }, { env: cooldownEnv, ts: '2026-12-29T21:11:00Z', cooldownMs: 60000 });
assert.equal(c2.blocked[0].until, '2026-12-29T21:12:00.000Z', 'the cooldown option moves the retry time');
const statusCooldown = agent.status({ env: cooldownEnv });
assert.equal(statusCooldown.per_kind.fix_english_copy.streak, 2);
assert.equal(statusCooldown.per_kind.fix_english_copy.confidence, 2 / 6);
assert.equal(statusCooldown.blocked[0].until, '2026-12-29T21:12:00.000Z');
const oddStorage = makeStorage();
const oddEnv = agent.browserEnv({ storage: oddStorage, version: '4.64.0' });
agent.learn(streakCand, { ok: false, detail: 'one' }, { env: oddEnv, ts: '2026-12-29T21:10:00Z' });
const oddBlock = agent.learn(streakCand, { ok: false, detail: 'two' }, { env: oddEnv, ts: '2026-12-29T21:11:00Z', cooldownMs: 'nope' });
assert.equal(oddBlock.blocked[0].until, '2026-12-30T03:11:00.000Z', 'an invalid cooldown falls back to 6 hours');
const badTimeStorage = makeStorage();
const badTimeEnv = agent.browserEnv({ storage: badTimeStorage, version: '4.64.0' });
agent.learn(streakCand, { ok: false, detail: 'one' }, { env: badTimeEnv, ts: 'bad' });
const badTimeBlock = agent.learn(streakCand, { ok: false, detail: 'two' }, { env: badTimeEnv, ts: 'bad' });
assert.equal(badTimeBlock.blocked[0].until, 'bad', 'a bad timestamp stays as is');

// ---- fake repo for the cycle tests ----------------------------------------
const V = '4.64.0';
const goodFiles = {
  'package.json': JSON.stringify({ name: 'discord-quest-completer', version: V, scripts: { check: 'node tools/round457.test.js', 'test:round457': 'node tools/round457.test.js' }, devDependencies: { a: '^1.2.0' } }),
  'package-lock.json': JSON.stringify({ name: 'discord-quest-completer', version: V, packages: { '': { name: 'discord-quest-completer', version: V, devDependencies: { a: '^1.2.0' } }, 'node_modules/a': { version: '1.2.3' } } }),
  'src/00-header.js': '/* Discord Quest Completer 4.64.0 — paste */\n',
  'src/10-setup.js': "const VERSION = '4.64.0';\n",
  'README.md': 'badge Download-v4.64.0 link releases/tag/v4.64.0\n',
  'SHA256SUMS.txt': agent.sha256('js') + '  discord-quest-completer.js\n' + agent.sha256('user') + '  discord-quest-completer.user.js\n',
  'discord-quest-completer.js': 'js',
  'discord-quest-completer.user.js': 'user',
  'CHANGELOG.md': '## 4.64.0 — 2026-12-29\n',
  'docs/VERIFY.md': '## Repo agent learning pass (4.64.0)\n',
  'docs/ROUND94.md': '# Round 94 — repo agent learning pass\n',
  'tools/round457.test.js': "assert.equal(version, '4.64.0');\n",
  'tools/build.js': '', 'tools/build-userscript.js': '', 'tools/check.js': '', 'tools/check-english.js': '', 'tools/english-comments.test.js': '', 'tools/readme.test.js': '', 'tools/panel-map.test.js': '', 'tools/panel-remount.test.js': '', 'tools/budget.js': 'module.exports = 1600;\n'
};
const okRun = { status: 0, stdout: 'ok\n', stderr: '' };
const happyRuns = {
  'tools/build.js --check': okRun,
  'tools/build-userscript.js --check': okRun,
  'tools/check.js': { status: 0, stdout: 'check     ok    v4.64.0\n', stderr: '' },
  'tools/check-english.js': okRun,
  'tools/english-comments.test.js': okRun,
  'tools/readme.test.js': okRun,
  'tools/panel-map.test.js': okRun,
  'tools/panel-remount.test.js': { status: 0, stdout: 'ℹ tests 2\nℹ pass 2\nℹ fail 0\nℹ skipped 0\n', stderr: '' }
};
const happyLists = { '.github/workflows': ['check.yml'], tools: ['round457.test.js', 'other.js'] };
const freshMemory = JSON.stringify(agent.memoryDefault());

// Fast observation: a passing tools/check.js skips the duplicate build check.
const calls = [];
const fastEnv = fakeNodeEnv(goodFiles, { runs: happyRuns, lists: happyLists, memory: freshMemory });
const baseRun = fastEnv.run.bind(fastEnv);
fastEnv.run = (args) => { calls.push(args.join(' ')); return baseRun(args); };
const fastObs = agent.observe({ env: fastEnv, ci: false });
assert.equal(fastObs.checks.length, 15);
assert.ok(fastObs.checks.every((c) => c.ok), 'fake repo is healthy: ' + JSON.stringify(fastObs.checks.filter((c) => !c.ok)));
assert.equal(fastObs.checks.find((c) => c.name === 'round_scripts').detail, 'round457.test.js has its script and runs in check');
assert.equal(fastObs.checks.find((c) => c.name === 'check_tests').detail, 'every test file runs in check');
assert.equal(fastObs.checks.find((c) => c.name === 'check_dupes').detail, 'no duplicate check steps');
assert.ok(calls.includes('tools/check.js'));
assert.ok(!calls.includes('tools/build.js --check'), 'tools/check.js already ran the build check');
assert.ok(calls.includes('tools/build-userscript.js --check'));
assert.equal(typeof fastObs.duration_ms, 'number');
for (const check of fastObs.checks) assert.ok(typeof check.ms === 'number' && check.ms >= 0, check.name + ' reports ms');
assert.equal(fastObs.tests.total, 2);
assert.equal(fastObs.errors.length, 0);

// Stale console from tools/check.js fails build_fresh without another spawn.
const staleCalls = [];
const staleEnv = fakeNodeEnv(goodFiles, { runs: { ...happyRuns, 'tools/check.js': { status: 1, stderr: 'check     fail  the artifact is out of sync with src/\n' } }, lists: happyLists, memory: freshMemory });
const staleRun = staleEnv.run.bind(staleEnv);
staleEnv.run = (args) => { staleCalls.push(args.join(' ')); return staleRun(args); };
const staleObs = agent.observe({ env: staleEnv, ci: false, tests: false });
assert.equal(staleObs.checks.find((c) => c.name === 'tools_check').ok, false);
assert.equal(staleObs.checks.find((c) => c.name === 'build_fresh').ok, false);
assert.equal(staleObs.checks.find((c) => c.name === 'build_fresh').detail, 'discord-quest-completer.js: the artifact is out of sync with src/');
assert.ok(!staleCalls.includes('tools/build.js --check'));
assert.ok(!staleCalls.includes('tools/build-userscript.js --check'), 'a stale console fails early');
assert.ok(staleObs.errors.some((line) => line.startsWith('check build_fresh:')));

// Without tools/check.js the build check runs both scripts.
const noCheckFiles = { ...goodFiles };
delete noCheckFiles['tools/check.js'];
const noCheckCalls = [];
const noCheckEnv = fakeNodeEnv(noCheckFiles, { runs: { ...happyRuns, 'tools/build.js --check': { status: 1, stderr: 'build: out of sync\n' } }, lists: happyLists, memory: freshMemory });
const noCheckRun = noCheckEnv.run.bind(noCheckEnv);
noCheckEnv.run = (args) => { noCheckCalls.push(args.join(' ')); return noCheckRun(args); };
const noCheckObs = agent.observe({ env: noCheckEnv, ci: false, tests: false });
assert.equal(noCheckObs.checks.find((c) => c.name === 'tools_check').detail, 'tools/check.js is missing');
assert.match(noCheckObs.checks.find((c) => c.name === 'build_fresh').detail, /^discord-quest-completer\.js: /);
assert.ok(noCheckCalls.includes('tools/build.js --check'));

// ---- cooldown retry and explore in a real cycle ---------------------------
const failFiles = { ...goodFiles, 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: V, scripts: { check: 'node tools/round457.test.js' }, devDependencies: { a: '^1.2.0' } }) };
const cooldownOpts = { runs: happyRuns, lists: happyLists, memory: freshMemory, throwWrite: true };
const cooldownFake = fakeNodeEnv(failFiles, cooldownOpts);
const t1 = '2026-12-29T22:00:00Z';
const t2 = '2026-12-29T22:10:00Z';
const cycleFail1 = agent.run_cycle({ env: cooldownFake, ts: t1 });
assert.equal(cycleFail1.chosen.kind, 'sync_test_script');
assert.equal(cycleFail1.explored, false);
assert.equal(cycleFail1.result.ok, false);
assert.equal(cycleFail1.result.detail, 'sync_test_script failed: disk full');
assert.equal(cycleFail1.memory.per_kind.sync_test_script.streak, 1);
assert.equal(cycleFail1.memory.blocked.length, 0);
const cycleFail2 = agent.run_cycle({ env: cooldownFake, ts: t2 });
assert.equal(cycleFail2.chosen.kind, 'sync_test_script');
assert.equal(cycleFail2.result.ok, false);
assert.equal(cycleFail2.memory.per_kind.sync_test_script.streak, 2);
assert.equal(cycleFail2.memory.blocked.length, 1);
assert.equal(cycleFail2.memory.blocked[0].failures, 2);
assert.equal(cycleFail2.memory.blocked[0].since, t1);
assert.equal(cycleFail2.memory.blocked[0].until, '2026-12-30T04:10:00.000Z');
const cycleSkip = agent.run_cycle({ env: cooldownFake, ts: '2026-12-29T23:10:00Z' });
assert.equal(cycleSkip.chosen, null, 'the block holds while the cooldown runs');
assert.equal(cycleSkip.explored, false);
assert.deepEqual(cycleSkip.skipped, ['sync_test_script:package.json']);
assert.equal(cycleSkip.memory.tries, 2);
assert.equal(cycleSkip.report_line, 'agent: nothing to do · hit rate 0% (0/2) · 1 blocked');
cooldownOpts.throwWrite = false;
cooldownFake.map.set('package.json', JSON.stringify({ name: 'discord-quest-completer', version: V, scripts: { check: 'node tools/round457.test.js' }, devDependencies: { a: '^1.2.0' } }));
const cycleRetry = agent.run_cycle({ env: cooldownFake, ts: '2026-12-30T04:10:00Z' });
assert.equal(cycleRetry.chosen.kind, 'sync_test_script', 'the action is retried after the cooldown');
assert.equal(cycleRetry.result.ok, true);
assert.equal(cycleRetry.result.changed, true);
assert.equal(cycleRetry.memory.blocked.length, 0, 'the win clears the block');
assert.equal(cycleRetry.memory.per_kind.sync_test_script.streak, 0, 'the win resets the streak');
assert.equal(cycleRetry.memory.per_kind.sync_test_script.wins, 1);
assert.equal(cycleRetry.memory.per_kind.sync_test_script.losses, 2);
assert.equal(cycleRetry.report_line, 'agent: sync the newest round test script · hit rate 33% (1/3) · 0 blocked');
const retriedPkg = JSON.parse(cooldownFake.map.get('package.json'));
assert.equal(retriedPkg.scripts['test:round457'], 'node tools/round457.test.js');
assert.equal(retriedPkg.scripts.check, 'node tools/round457.test.js');
const cycleClean = agent.run_cycle({ env: cooldownFake, ts: '2026-12-30T04:11:00Z' });
assert.equal(cycleClean.chosen, null);
assert.equal(cycleClean.report_line, 'agent: nothing to do · hit rate 33% (1/3) · 0 blocked');

// Old memory without until stays blocked until a success.
const legacyBlocked = { version: 1, stats: {}, blocked: [{ kind: 'sync_test_script', context: 'package.json', failures: 2, since: t1 }], history: [] };
const legacyFake = fakeNodeEnv(failFiles, { runs: happyRuns, lists: happyLists, memory: JSON.stringify(legacyBlocked) });
const legacyCycle = agent.run_cycle({ env: legacyFake, ts: '2099-01-01T00:00:00Z' });
assert.equal(legacyCycle.chosen, null, 'legacy blocked entries stay blocked');
assert.equal(legacyCycle.memory.tries, 0);
const badUntilMemory = { version: 1, stats: {}, blocked: [{ kind: 'sync_test_script', context: 'package.json', failures: 2, since: t1, until: 'not a date' }], history: [] };
const badUntilFake = fakeNodeEnv(failFiles, { runs: happyRuns, lists: happyLists, memory: JSON.stringify(badUntilMemory) });
const badUntilCycle = agent.run_cycle({ env: badUntilFake, ts: '2099-01-01T00:00:00Z' });
assert.equal(badUntilCycle.chosen, null, 'an invalid until time stays blocked');
assert.equal(badUntilCycle.skipped.length, 1);

// Explore: a blocked top candidate leaves the next open one to act.
const exploreRuns = {
  ...happyRuns,
  'tools/panel-map.test.js': { status: 1, stderr: 'AssertionError: row mismatch\n' },
  'tools/readme.test.js': { status: 1, stderr: 'README/code agreement failed:\n - README does not name the release asset Discord-Quest-Completer-Launcher.exe\n' },
  'tools/check-english.js': { status: 1, stderr: 'README.md:12: non-English word in user-facing copy: la\n' }
};
const exploreMemory = { version: 1, stats: {}, blocked: [{ kind: 'refresh_panel_map', context: 'docs/PANEL-MAP.md', failures: 2, since: t1, until: '2099-01-01T00:00:00.000Z' }], history: [] };
const exploreFake = fakeNodeEnv(goodFiles, { runs: exploreRuns, lists: happyLists, memory: JSON.stringify(exploreMemory) });
const exploreCycle = agent.run_cycle({ env: exploreFake, ts: '2026-12-29T23:00:00Z' });
assert.equal(exploreCycle.candidates[0].kind, 'refresh_panel_map', 'the blocked candidate has the top score');
assert.equal(exploreCycle.chosen.kind, 'fix_readme_truth', 'the next open candidate is chosen');
assert.equal(exploreCycle.explored, true);
assert.deepEqual(exploreCycle.skipped, ['refresh_panel_map:docs/PANEL-MAP.md']);
assert.equal(exploreCycle.result.ok, false);
assert.equal(exploreCycle.memory.per_kind.fix_readme_truth.losses, 1);
assert.equal(exploreCycle.report_line, 'agent: fix README truth · hit rate 0% (0/1) · 1 blocked');

// ---- round_scripts check and sync_test_script action ----------------------
const realPkg = read('package.json');
const roundPkg = JSON.parse(realPkg);
const round459Script = roundPkg.scripts['test:round459'];
delete roundPkg.scripts['test:round459'];
roundPkg.scripts['test:round459'] = round459Script;
roundPkg.scripts.check = roundPkg.scripts.check.split(' && ').filter((step) => step.trim() !== 'node tools/round459.test.js').concat('node tools/round459.test.js').join(' && ');
const roundPkgText = JSON.stringify(roundPkg, null, 2) + '\n';
const brokenPkg = JSON.parse(roundPkgText);
delete brokenPkg.scripts['test:round459'];
brokenPkg.scripts.check = brokenPkg.scripts.check.replace(' && node tools/round459.test.js', '');
const roundFake = fakeNodeEnv({ ...goodFiles, 'package.json': JSON.stringify(brokenPkg, null, 2) + '\n' }, { runs: happyRuns, lists: { '.github/workflows': ['check.yml'], tools: ['round459.test.js', 'round457.test.js', 'other.js'] }, memory: freshMemory });
const roundObs = agent.observe({ env: roundFake, ci: false, tests: false });
const roundCheck = roundObs.checks.find((c) => c.name === 'round_scripts');
assert.equal(roundCheck.ok, false);
assert.equal(roundCheck.detail, 'missing: test:round459, check script');
const roundCands = agent.decide(roundObs, { env: roundFake });
assert.ok(roundCands.some((c) => c.kind === 'sync_test_script' && c.context === 'package.json' && c.base === 0.7));
const roundDry = agent.act({ kind: 'sync_test_script', context: 'package.json' }, { env: roundFake, dryRun: true });
assert.equal(roundDry.ok, true);
assert.equal(roundDry.changed, false);
assert.equal(roundDry.wouldChange, true);
assert.equal(roundDry.detail, 'would add test:round459 and run round459.test.js in check');
assert.equal(JSON.parse(roundFake.map.get('package.json')).scripts['test:round459'], undefined);
const roundFixed = agent.act({ kind: 'sync_test_script', context: 'package.json' }, { env: roundFake });
assert.equal(roundFixed.ok, true);
assert.equal(roundFixed.changed, true);
assert.equal(roundFixed.detail, 'added test:round459 and added round459.test.js to check');
assert.equal(roundFake.map.get('package.json'), roundPkgText, 'the action restores the package.json byte for byte');
const roundAgain = agent.act({ kind: 'sync_test_script', context: 'package.json' }, { env: roundFake });
assert.equal(roundAgain.ok, true);
assert.equal(roundAgain.changed, false);
assert.equal(roundAgain.detail, 'round459.test.js already has its script and runs in check');
const roundObsFixed = agent.observe({ env: roundFake, ci: false, tests: false });
assert.equal(roundObsFixed.checks.find((c) => c.name === 'round_scripts').ok, true);
assert.equal(roundObsFixed.checks.find((c) => c.name === 'round_scripts').detail, 'round459.test.js has its script and runs in check');

const roundActFake = (files, lists) => fakeNodeEnv(files, { lists, exists: Object.keys(files) });
const noScriptsPkg = JSON.stringify({ name: 'discord-quest-completer', version: V });
assert.match(agent.act({ kind: 'sync_test_script', context: 'package.json' }, { env: roundActFake({ 'package.json': noScriptsPkg }, { tools: ['round459.test.js'] }) }).detail, /scripts are missing/);
assert.match(agent.act({ kind: 'sync_test_script', context: 'package.json' }, { env: roundActFake({ 'package.json': '{bad' }, { tools: ['round459.test.js'] }) }).detail, /scripts are missing/);
const noRounds = agent.act({ kind: 'sync_test_script', context: 'package.json' }, { env: roundActFake({ 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: V, scripts: { check: 'x' } }) }, { tools: ['other.js'] }) });
assert.equal(noRounds.ok, true);
assert.equal(noRounds.changed, false);
assert.equal(noRounds.detail, 'no round tests yet');
assert.match(agent.act({ kind: 'sync_test_script', context: 'package.json' }, { env: agent.browserEnv({ storage: makeStorage(), version: V }) }).detail, /CLI/);
const checkNoRounds = agent.observe({ env: fakeNodeEnv({ ...goodFiles, 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: V, scripts: { check: 'x' } }) }, { runs: happyRuns, lists: { '.github/workflows': ['check.yml'], tools: ['other.js'] }, memory: freshMemory }), ci: false, tests: false });
assert.equal(checkNoRounds.checks.find((c) => c.name === 'round_scripts').ok, true);
assert.equal(checkNoRounds.checks.find((c) => c.name === 'round_scripts').detail, 'no round tests yet');
const missingPkgObs = agent.observe({ env: fakeNodeEnv({}, { runs: happyRuns, lists: happyLists, memory: freshMemory }), ci: false, tests: false });
assert.equal(missingPkgObs.checks.find((c) => c.name === 'round_scripts').detail, 'package.json is missing');
const badPkgObs = agent.observe({ env: fakeNodeEnv({ 'package.json': '{bad' }, { runs: happyRuns, lists: happyLists, memory: freshMemory }), ci: false, tests: false });
assert.equal(badPkgObs.checks.find((c) => c.name === 'round_scripts').detail, 'package.json is not valid JSON');

// ---- real cycle on a copy with a missing round script ---------------------
const chainDir = copyRepo();
cleanups.push(chainDir);
writeMemory(chainDir);
const chainPkg = fs.readFileSync(path.join(chainDir, 'package.json'), 'utf8');
const chainBroken = JSON.parse(chainPkg);
delete chainBroken.scripts['test:round463'];
fs.writeFileSync(path.join(chainDir, 'package.json'), JSON.stringify(chainBroken, null, 2) + '\n');
const chainCycle = agent.run_cycle({ root: chainDir, ci: false, tests: false, ts: '2026-12-30T01:00:00Z' });
assert.equal(chainCycle.chosen.kind, 'sync_test_script');
assert.equal(chainCycle.result.ok, true);
assert.equal(chainCycle.result.changed, true);
assert.equal(chainCycle.report_line, 'agent: sync the newest round test script · hit rate 100% (1/1) · 0 blocked');
assert.equal(fs.readFileSync(path.join(chainDir, 'package.json'), 'utf8'), chainPkg);
const chainMemory = JSON.parse(fs.readFileSync(path.join(chainDir, '.agent', 'memory.json'), 'utf8'));
assert.equal(chainMemory.stats.sync_test_script.wins, 1);
assert.equal(chainMemory.stats.sync_test_script.streak, 0);
assert.equal(chainMemory.history[0].kind, 'sync_test_script');

// ---- real repo observation and real cycle ---------------------------------
const repoObs = agent.observe({ root, ci: false, tests: true, ts: '2026-12-30T01:02:00Z' });
assert.equal(repoObs.version, '4.64.0');
assert.equal(repoObs.checks.length, 15);
for (const name of ['version_sync', 'tools_check', 'build_fresh', 'english', 'readme_truth', 'checksums', 'docs', 'panel_map', 'round_scripts', 'check_tests', 'check_dupes', 'workflow_pins', 'lock_meta', 'lock_deps', 'memory']) {
  const check = repoObs.checks.find((c) => c.name === name);
  assert.ok(check, 'real check ' + name + ' exists');
  assert.equal(check.ok, true, 'real check ' + name + ' passes: ' + check.detail);
  assert.ok(typeof check.ms === 'number' && check.ms >= 0, name + ' reports ms');
}
assert.equal(repoObs.checks.find((c) => c.name === 'round_scripts').detail, 'round463.test.js has its script and runs in check');
assert.ok(typeof repoObs.duration_ms === 'number' && repoObs.duration_ms >= 0);
assert.ok(repoObs.tests.total >= 1, 'real tests ran');
assert.equal(repoObs.tests.failed, 0);
assert.equal(repoObs.tests.passed, repoObs.tests.total);
assert.deepEqual(repoObs.errors, []);
assert.equal(repoObs.ci.state, 'unknown');
assert.equal(repoObs.deps.missing, 0);
assert.equal(repoObs.deps.outdated, 0);

const realMemoryDir = tmp('dqc-agent459-mem-');
cleanups.push(realMemoryDir);
const realMemoryPath = path.join(realMemoryDir, 'memory.json');
const realRun1 = agent.run_cycle({ root, memoryPath: realMemoryPath, ci: false, tests: false, ts: '2026-12-30T01:03:00Z' });
assert.equal(realRun1.chosen.kind, 'repair_memory');
assert.equal(realRun1.result.ok, true);
assert.equal(realRun1.result.changed, true);
assert.equal(realRun1.report_line, 'agent: repair agent memory · hit rate 100% (1/1) · 0 blocked');
assert.ok(fs.existsSync(realMemoryPath));
const savedReal = JSON.parse(fs.readFileSync(realMemoryPath, 'utf8'));
assert.equal(savedReal.stats.repair_memory.streak, 0);
const realRun2 = agent.run_cycle({ root, memoryPath: realMemoryPath, ci: false, tests: false, ts: '2026-12-30T01:04:00Z' });
assert.equal(realRun2.chosen, null, 'the real repo is clean after memory exists: ' + JSON.stringify(realRun2.observation.checks.filter((c) => !c.ok)));
assert.equal(realRun2.report_line, 'agent: nothing to do · hit rate 100% (1/1) · 0 blocked');
const realStatus = agent.status({ env: agent.nodeEnv({ root, memoryPath: realMemoryPath }) });
assert.equal(realStatus.hit_rate, 1);
assert.equal(realStatus.per_kind.repair_memory.confidence, 0.2);
assert.equal(realStatus.per_kind.repair_memory.streak, 0);
const committedMemory = JSON.parse(read('.agent/memory.json'));
assert.equal(committedMemory.version, 1);
assert.ok(Array.isArray(committedMemory.history));
assert.ok(Array.isArray(committedMemory.blocked));
assert.ok(committedMemory.history.length <= 200);
for (const kind of Object.keys(committedMemory.stats)) {
  assert.equal(typeof committedMemory.stats[kind].streak, 'number', kind + ' keeps a streak');
  assert.ok(committedMemory.stats[kind].streak >= 0);
}
for (const block of committedMemory.blocked) assert.equal(typeof block.until, 'string');

// ---- CLI: status fields, real dry run and reset ---------------------------
const cliDir = tmp('dqc-agent459-cli-');
cleanups.push(cliDir);
fs.mkdirSync(path.join(cliDir, 'src'), { recursive: true });
fs.mkdirSync(path.join(cliDir, 'tools'), { recursive: true });
fs.mkdirSync(path.join(cliDir, '.agent'), { recursive: true });
fs.copyFileSync(path.join(root, 'src', 'agent.js'), path.join(cliDir, 'src', 'agent.js'));
fs.copyFileSync(path.join(root, 'tools', 'agent-cli.mjs'), path.join(cliDir, 'tools', 'agent-cli.mjs'));
const cli = path.join(cliDir, 'tools', 'agent-cli.mjs');
const cliEnv = { ...process.env, DQC_AGENT_NO_CI: '1', DQC_AGENT_NO_TESTS: '1' };
const cliMemory = { version: 1, stats: { repair_memory: { wins: 1, losses: 0, tries: 1, streak: 0, last: 't' }, fix_english_copy: { wins: 0, losses: 2, tries: 2, streak: 2, last: 't' } }, blocked: [{ kind: 'fix_english_copy', context: 'README.md', failures: 2, since: '2026-12-29T19:00:00Z', until: '2026-12-29T23:00:00.000Z' }], history: [{ ts: 't', kind: 'repair_memory', context: '.agent/memory.json', score: 0.6, ok: true, detail: 'repaired memory' }] };
fs.writeFileSync(path.join(cliDir, '.agent', 'memory.json'), JSON.stringify(cliMemory, null, 2) + '\n');
const cliStatus = runNode([cli, 'status', '--json'], { cwd: cliDir, env: cliEnv });
assert.equal(cliStatus.status, 0, cliStatus.stderr);
const statusJson = JSON.parse(cliStatus.stdout);
assert.equal(statusJson.hit_rate, 1 / 3);
assert.equal(statusJson.per_kind.repair_memory.confidence, 0.2);
assert.equal(statusJson.per_kind.repair_memory.streak, 0);
assert.equal(statusJson.per_kind.fix_english_copy.streak, 2);
assert.equal(statusJson.report_line, 'agent: repair agent memory · hit rate 33% (1/3) · 1 blocked');
const cliStatusText = runNode([cli, 'status'], { cwd: cliDir, env: cliEnv });
assert.equal(cliStatusText.status, 0, cliStatusText.stderr);
assert.match(cliStatusText.stdout, /^agent: repair agent memory · hit rate 33% \(1\/3\) · 1 blocked\n/);
assert.match(cliStatusText.stdout, /repair_memory: 1 wins, 0 losses · rate 67% · confidence 20% · streak 0/);
assert.match(cliStatusText.stdout, /fix_english_copy: 0 wins, 2 losses · rate 25% · confidence 33% · streak 2/);
assert.match(cliStatusText.stdout, /blocked: fix_english_copy \(README\.md\) · 2 failures · retry after 2026-12-29T23:00:00\.000Z/);
const cliReset = runNode([cli, 'reset-memory', '--json'], { cwd: cliDir, env: cliEnv });
assert.equal(cliReset.status, 0, cliReset.stderr);
const resetJson = JSON.parse(cliReset.stdout);
assert.equal(resetJson.reset, true);
assert.match(resetJson.archived, /^\.agent\/memory\.archive-.+\.json$/);
assert.deepEqual(JSON.parse(fs.readFileSync(path.join(cliDir, '.agent', 'memory.json'), 'utf8')), agent.memoryDefault());
// ---- panel line and browser cycle -----------------------------------------
const fixtureMemory = {
  version: 1,
  stats: { refresh_checksums: { wins: 4, losses: 2, tries: 6, streak: 1, last: '2026-12-29T20:00:00Z' } },
  blocked: [{ kind: 'fix_english_copy', context: 'README.md', failures: 2, since: '2026-12-29T19:00:00Z', until: '2026-12-30T01:00:00.000Z' }],
  history: [{ ts: '2026-12-29T20:00:00Z', kind: 'refresh_checksums', context: 'SHA256SUMS.txt', score: 0.5, ok: true, detail: 'refreshed SHA256SUMS.txt' }]
};
const panel = loadPanel(QUESTS, { store: { 'dqc-agent-memory': JSON.stringify(fixtureMemory), 'dqc-theme': 'light' } });
const panelBox = panel.document.querySelector('[data-agent]');
assert.ok(panelBox, 'the footer has the agent line');
assert.equal(panelBox.id, 'dqc-agent');
assert.equal(panelBox.textContent, 'agent: refresh checksums · hit rate 67% (4/6) · 1 blocked');
assert.equal(panelBox.getAttribute('data-agent-state'), 'blocked');
assert.equal(panel.document.querySelector('#dqc-panel').getAttribute('data-theme'), 'light');
const panelCss = panel.document.head.children.find((node) => node.tagName === 'STYLE').textContent;
assert.ok(panelCss.includes('.dqc-agent{'));
assert.ok(panelCss.includes('#dqc-panel[data-theme=light] .dqc-agent{'));
assert.equal(typeof panel.context.QuestCompleterAgent.run_cycle, 'function');
assert.equal(typeof panel.context.QuestCompleterAgent.scoreRate, 'function');
assert.equal(typeof panel.context.QuestCompleterAgent.confidence, 'function');
panel.context.__dqc.stop();

const clickPanel = loadPanel(QUESTS, { store: {} });
const clickBox = clickPanel.document.querySelector('[data-agent]');
assert.equal(clickBox.textContent, 'agent: nothing to do · hit rate 0% (0/0) · 0 blocked');
clickBox.click();
assert.equal(clickBox.textContent, 'agent: repair agent memory · hit rate 100% (1/1) · 0 blocked');
assert.equal(clickBox.getAttribute('data-agent-state'), 'ok');
const stored = JSON.parse(clickPanel.context.localStorage.getItem('dqc-agent-memory'));
assert.equal(stored.stats.repair_memory.streak, 0);
assert.equal(stored.stats.repair_memory.wins, 1);
clickBox.click();
assert.equal(clickBox.textContent, 'agent: repair agent memory · hit rate 100% (1/1) · 0 blocked');
clickPanel.context.__dqc.stop();

const userPanel = loadPanel(QUESTS, { sourceText: read('discord-quest-completer.user.js'), filename: 'discord-quest-completer.user.js' });
assert.ok(userPanel.document.querySelector('[data-agent]'), 'the userscript carries the agent line');
assert.equal(typeof userPanel.context.QuestCompleterAgent, 'object');
assert.equal(userPanel.document.querySelector('[data-agent]').textContent, 'agent: nothing to do · hit rate 0% (0/0) · 0 blocked');
userPanel.context.__dqc.stop();

console.log('round459: repo agent learning, cooldown, round script check and action pass');
