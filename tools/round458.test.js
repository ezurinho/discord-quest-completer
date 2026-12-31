'use strict';

// 4.64.0: repo agent core, CLI, panel line and the learning loop.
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
const oldVersion = '4.57' + '.0';
const ancientVersion = '4.16' + '.0';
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

const COPY = ['src', 'tools', 'package.json', 'package-lock.json', 'README.md', 'CHANGELOG.md', 'SHA256SUMS.txt', 'discord-quest-completer.js', 'discord-quest-completer.user.js', 'PANEL-MAP.md'];
function copyRepo() {
  const dir = tmp('dqc-agent-repo-');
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

const cleanups = [];
process.on('exit', () => { for (const dir of cleanups) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (err) { /* best effort */ } } });

// ---- version pins, docs and the build budget ------------------------------
assert.equal(version, '4.64.0', 'the package carries the new version');
assert.match(read('src/00-header.js'), /Discord Quest Completer 4.64.0/);
assert.match(read('src/10-setup.js'), /const VERSION = '4.64.0'/);
assert.match(read('README.md'), /Download-v4.64.0/);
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
assert.match(read('CHANGELOG.md'), /## 4.64.0/);
assert.match(read('docs/VERIFY.md'), /\(4.64.0\)/);
assert.match(read('docs/ROUND94.md'), /Round 94/);
assert.match(read('package.json'), /tools\/round458\.test\.js/);
assert.match(read('package.json'), /"test:round458"/);
assert.match(read('package.json'), /"agent": "node tools\/agent-cli\.mjs run"/);
assert.match(read('package.json'), /"agent:status": "node tools\/agent-cli\.mjs status"/);
assert.match(read('src/README.md'), /agent\.js/);
assert.match(read('tools/check.js'), /window\.QuestCompleterAgent/);
const roundFiles = fs.readdirSync(path.join(root, 'tools')).filter((name) => /^round4(?:2[7-9]|[3-4][0-9]|5[0-7])\.test\.js$/.test(name));
assert.ok(roundFiles.length >= 31, 'the old round tests are present');
for (const name of roundFiles) {
  const text = read('tools/' + name);
  assert.ok(!text.includes('4.57.0'), name + ' no longer pins 4.57.0');
  assert.ok(text.includes('4.64.0'), name + ' pins 4.64.0');
}
const built = read('discord-quest-completer.js');
const builtLines = built.split('\n').length - 1;
assert.ok(BUDGET - builtLines >= 25, 'the paste build keeps 25 free lines: ' + builtLines + ' of ' + BUDGET);
for (const needle of ['function observe(', 'function decide(', 'function act(', 'function learn(', 'function run_cycle(', 'function status(', 'window.QuestCompleterAgent', 'next.blocked.push', 'data-agent', 'paintAgent()']) {
  assert.ok(built.includes(needle), 'the built script carries: ' + needle);
}
assert.match(built, /const report = run_cycle\(\); paintAgent\(\); log\(report\.report_line/);

// ---- core exports, initial rate and score formula -------------------------
for (const name of ['observe', 'decide', 'act', 'learn', 'run_cycle', 'status']) assert.equal(typeof agent[name], 'function', 'exports ' + name);
assert.equal(agent.runCycle, agent.run_cycle);
assert.equal(agent.reportLine, agent.report_line);
assert.equal(typeof agent.nodeEnv, 'function');
assert.equal(typeof agent.browserEnv, 'function');
assert.equal(typeof agent.sha256, 'function');
assert.equal(typeof agent.satisfies, 'function');
assert.equal(typeof agent.pinnedVersions, 'function');
assert.equal(typeof agent.runTests, 'function');
assert.equal(typeof agent.testCounts, 'function');
assert.equal(typeof agent.kindTitle, 'function');
assert.equal(typeof agent.normalizeMemory, 'function');
assert.equal(typeof agent.validateMemory, 'function');
assert.equal(typeof agent.parse, 'function');
assert.equal(typeof agent.defaultEnv, 'function');
assert.deepEqual(agent.memoryDefault(), { version: 1, stats: {}, blocked: [], history: [] });
assert.equal(agent.rate(agent.memoryDefault(), 'refresh_checksums'), 0.5);
assert.equal(agent.hit_rate(agent.memoryDefault()), 0);
assert.equal(agent.line(agent.memoryDefault()), 'agent: nothing to do · hit rate 0% (0/0) · 0 blocked');
assert.equal(agent.kindTitle('sync_version_pin'), 'sync version pin');
assert.equal(agent.kindTitle('unknown_kind'), 'unknown kind');
assert.equal(agent.kindTitle(''), 'unknown');

const baseObs = {
  version: '4.64.0',
  checks: [
    { name: 'memory', ok: false, detail: 'memory is missing' },
    { name: 'checksums', ok: false, detail: 'hash mismatch' },
    { name: 'build_fresh', ok: true, detail: 'ok' }
  ],
  tests: { total: 2, passed: 2, failed: 0, skipped: 0, command: 'node tools/panel-remount.test.js' }
};
const firstStorage = makeStorage();
const firstEnv = agent.browserEnv({ storage: firstStorage, version: '4.64.0' });
const firstCandidates = agent.decide(baseObs, { env: firstEnv });
assert.equal(firstCandidates.length, 2);
assert.equal(firstCandidates[0].kind, 'repair_memory');
assert.equal(firstCandidates[1].kind, 'refresh_checksums');
assert.ok(Math.abs(firstCandidates[0].score - 0.98 * 0.625) < 1e-9, 'initial score uses the 0.5 prior');
assert.ok(Math.abs(firstCandidates[1].score - 0.84 * 0.625) < 1e-9);
assert.ok(firstCandidates[0].score > firstCandidates[1].score);
for (const key of ['id', 'kind', 'context', 'title', 'reason', 'base', 'score', 'expected']) assert.ok(firstCandidates[0][key] !== undefined, 'candidate has ' + key);

// ---- learning moves the rate and the chosen candidate ---------------------
const learnedMemory = { version: 1, stats: { refresh_checksums: { wins: 4, losses: 0, tries: 4, last: '2026-12-29T20:00:00Z' } }, blocked: [], history: [] };
assert.equal(agent.rate(learnedMemory, 'refresh_checksums'), 5 / 6);
const learnedStorage = makeStorage({ 'dqc-agent-memory': JSON.stringify(learnedMemory) });
const learnedEnv = agent.browserEnv({ storage: learnedStorage, version: '4.64.0' });
const learnedCandidates = agent.decide(baseObs, { env: learnedEnv });
assert.equal(learnedCandidates[0].kind, 'refresh_checksums', 'a higher learned rate changes the chosen candidate');
assert.equal(learnedCandidates[1].kind, 'repair_memory');
assert.ok(learnedCandidates[0].score > firstCandidates[1].score, 'the learned score went up');
assert.ok(Math.abs(learnedCandidates[0].score - 0.84 * (0.25 + 0.75 * 5 / 6)) < 1e-9);

const simStorage = makeStorage();
const simEnv = agent.browserEnv({ storage: simStorage, version: '4.64.0' });
const simCandidate = { kind: 'refresh_checksums', context: 'SHA256SUMS.txt', score: 0.525 };
const afterWin = agent.learn(simCandidate, { ok: true, detail: 'refreshed' }, { env: simEnv, ts: '2026-12-29T21:00:00Z' });
assert.equal(afterWin.hit_rate, 1);
assert.equal(afterWin.wins, 1);
assert.equal(afterWin.tries, 1);
assert.equal(afterWin.per_kind.refresh_checksums.rate, 2 / 3);
const afterLoss = agent.learn(simCandidate, { ok: false, detail: 'nope' }, { env: simEnv, ts: '2026-12-29T21:01:00Z' });
assert.equal(afterLoss.hit_rate, 0.5);
assert.equal(afterLoss.wins, 1);
assert.equal(afterLoss.losses, 1);
assert.equal(afterLoss.tries, 2);
assert.equal(afterLoss.per_kind.refresh_checksums.rate, (1 + 1) / (1 + 1 + 2));
const simDecided = agent.decide(baseObs, { env: simEnv });
assert.ok(Math.abs(simDecided[1].score - 0.84 * (0.25 + 0.75 * 53 / 110)) < 1e-9, 'score follows the recency and context rate');
const simStatus = agent.status({ env: simEnv });
assert.equal(simStatus.hit_rate, 0.5);
assert.equal(simStatus.wins, 1);
assert.equal(simStatus.tries, 2);
assert.equal(simStatus.last.kind, 'refresh_checksums');
assert.equal(simStatus.memory, 'dqc-agent-memory');
assert.equal(simStatus.report_line, 'agent: refresh checksums · hit rate 50% (1/2) · 0 blocked');

const blockedFixture = { version: 1, stats: { refresh_checksums: { wins: 4, losses: 2, tries: 6, last: '2026-12-29T20:00:00Z' } }, blocked: [{ kind: 'fix_english_copy', context: 'README.md', failures: 2, since: '2026-12-29T19:00:00Z' }], history: [{ ts: '2026-12-29T20:00:00Z', kind: 'refresh_checksums', context: 'SHA256SUMS.txt', score: 0.5, ok: true, detail: 'refreshed SHA256SUMS.txt' }] };
assert.equal(agent.line(blockedFixture), 'agent: refresh checksums · hit rate 67% (4/6) · 1 blocked');
assert.equal(agent.report_line(blockedFixture, 'custom title'), 'agent: custom title · hit rate 67% (4/6) · 1 blocked');
assert.equal(agent.line({ version: 1, stats: { weird_kind: { wins: 0, losses: 1, tries: 1, last: 't' } }, blocked: [], history: [{ ts: 't', kind: 'weird_kind', context: '', score: 0, ok: false, detail: '' }] }), 'agent: weird kind · hit rate 0% (0/1) · 0 blocked');

// ---- two failures block, a success clears the block -----------------------
const blockStorage = makeStorage();
const blockEnv = agent.browserEnv({ storage: blockStorage, version: '4.64.0' });
const englishCandidate = { kind: 'fix_english_copy', context: 'README.md', score: 0.34 };
const failOnce = agent.learn(englishCandidate, { ok: false, detail: 'manual translation needed' }, { env: blockEnv, ts: '2026-12-29T21:10:00Z' });
assert.deepEqual(failOnce.blocked, []);
assert.equal(failOnce.per_kind.fix_english_copy.losses, 1);
const failTwice = agent.learn(englishCandidate, { ok: false, detail: 'manual translation needed' }, { env: blockEnv, ts: '2026-12-29T21:11:00Z' });
assert.equal(failTwice.blocked.length, 1);
assert.deepEqual(failTwice.blocked[0], { kind: 'fix_english_copy', context: 'README.md', failures: 2, since: '2026-12-29T21:10:00Z', until: '2026-12-30T03:11:00.000Z' });
const failThree = agent.learn(englishCandidate, { ok: false, detail: 'still manual' }, { env: blockEnv, ts: '2026-12-29T21:12:00Z' });
assert.equal(failThree.blocked[0].failures, 3);
assert.equal(failThree.blocked[0].since, '2026-12-29T21:10:00Z');
const otherCandidate = { kind: 'fix_english_copy', context: 'CHANGELOG.md', score: 0.34 };
const otherFail = agent.learn(otherCandidate, { ok: false, detail: 'other' }, { env: blockEnv, ts: '2026-12-29T21:13:00Z' });
assert.equal(otherFail.blocked.length, 1, 'a different context is not blocked after one failure');
const clear = agent.learn(englishCandidate, { ok: true, detail: 'fixed by hand' }, { env: blockEnv, ts: '2026-12-29T21:14:00Z' });
assert.deepEqual(clear.blocked, [], 'a success clears the block');
assert.equal(clear.per_kind.fix_english_copy.wins, 1);
assert.equal(clear.per_kind.fix_english_copy.losses, 4);
assert.equal(clear.per_kind.fix_english_copy.rate, (1 + 1) / (1 + 4 + 2));

// A failure streak counts only the outcomes of that kind and context.
const streakStorage = makeStorage();
const streakEnv = agent.browserEnv({ storage: streakStorage, version: '4.64.0' });
const cA = { kind: 'fix_docs_round', context: 'docs/ROUND94.md', score: 0.3 };
const cB = { kind: 'refresh_checksums', context: 'SHA256SUMS.txt', score: 0.4 };
agent.learn(cA, { ok: false, detail: 'fail 1' }, { env: streakEnv, ts: '2026-12-29T22:00:00Z' });
agent.learn(cB, { ok: true, detail: 'other action worked' }, { env: streakEnv, ts: '2026-12-29T22:01:00Z' });
const secondA = agent.learn(cA, { ok: false, detail: 'fail 2' }, { env: streakEnv, ts: '2026-12-29T22:02:00Z' });
assert.equal(secondA.blocked.length, 1, 'other actions do not reset the failure streak of this action');
assert.equal(secondA.blocked[0].kind, 'fix_docs_round');

// ---- memory schema, normalization and persistence -------------------------
assert.equal(agent.parse(null), null);
assert.equal(agent.parse(undefined), null);
assert.equal(agent.parse('bad'), undefined);
assert.deepEqual(agent.parse('{"a":1}'), { a: 1 });
assert.deepEqual(agent.parse({ a: 2 }), { a: 2 });
assert.equal(agent.validateMemory(null).ok, false);
assert.deepEqual(agent.validateMemory(null).problems, ['memory is missing']);
assert.equal(agent.validateMemory('bad').problems[0], 'invalid JSON');
assert.equal(agent.validateMemory('[]').problems[0], 'memory is not an object');
const broken = agent.validateMemory(JSON.stringify({
  version: 2,
  stats: { a: 'bad', b: { wins: -1, losses: 'x', tries: 0, last: 5 } },
  blocked: [{ kind: '', context: '' }, { kind: 'k', context: 'c', failures: 1, since: 9 }, { kind: 'k', context: 'c', failures: 2 }, 'bad'],
  history: [{ kind: 'x' }, { ts: 't', kind: 'k', context: 'c', score: 'x', ok: true }, { ts: 't2', kind: 'k2', ok: false, detail: 5, score: 1 }]
}));
assert.equal(broken.ok, false);
assert.ok(broken.problems.includes('version is not 1'));
assert.ok(broken.problems.includes('stats.a is not an object'));
assert.ok(broken.problems.includes('stats.b has invalid counts'));
assert.ok(broken.problems.includes('blocked entry is invalid'));
assert.ok(broken.problems.includes('blocked has a duplicate'));
assert.ok(broken.problems.includes('blocked.k has invalid failures'));
assert.ok(broken.problems.includes('history entry is invalid'));
assert.deepEqual(broken.memory.stats.b, { wins: 0, losses: 0, tries: 0, streak: 0, last: '' });
assert.equal(broken.memory.blocked.length, 1);
assert.equal(broken.memory.blocked[0].failures, 2);
assert.equal(broken.memory.blocked[0].since, '');
assert.deepEqual(broken.memory.history, [{ ts: 't', kind: 'k', context: 'c', score: 0, ok: true, detail: '' }, { ts: 't2', kind: 'k2', context: '', score: 1, ok: false, detail: '' }]);
const notLists = agent.validateMemory(JSON.stringify({ version: 1, stats: [], blocked: 'x', history: 'y' }));
assert.ok(notLists.problems.includes('stats is not an object'));
assert.ok(notLists.problems.includes('blocked is not a list'));
assert.ok(notLists.problems.includes('history is not a list'));
const longHistory = { version: 1, stats: {}, blocked: [], history: Array.from({ length: 205 }, (_, i) => ({ ts: 't' + i, kind: 'k', context: 'c', score: 0.5, ok: true, detail: '' })) };
const trimmed = agent.validateMemory(JSON.stringify(longHistory));
assert.equal(trimmed.memory.history.length, 200);
assert.equal(trimmed.memory.history[0].ts, 't5');
assert.ok(trimmed.problems.includes('history is longer than 200'));

const persistDir = tmp('dqc-agent-persist-');
cleanups.push(persistDir);
const persistEnv = agent.nodeEnv({ root: persistDir });
assert.equal(persistEnv.label, '.agent/memory.json');
const persistSummary = agent.learn({ kind: 'refresh_checksums', context: 'SHA256SUMS.txt', score: 0.5 }, { ok: true, detail: 'refreshed' }, { env: persistEnv, ts: '2026-12-29T23:00:00Z' });
assert.equal(persistSummary.wins, 1);
const savedText = fs.readFileSync(path.join(persistDir, '.agent', 'memory.json'), 'utf8');
assert.ok(savedText.endsWith('\n'));
assert.deepEqual(JSON.parse(savedText).stats.refresh_checksums, { wins: 1, losses: 0, tries: 1, streak: 0, last: '2026-12-29T23:00:00Z' });
assert.deepEqual(fs.readdirSync(path.join(persistDir, '.agent')), ['memory.json'], 'atomic write leaves no temp file');
const reloadEnv = agent.nodeEnv({ root: persistDir });
const reloaded = agent.status({ env: reloadEnv });
assert.equal(reloaded.wins, 1);
assert.equal(reloaded.tries, 1);
assert.equal(reloaded.last.kind, 'refresh_checksums');
assert.equal(reloaded.per_kind.refresh_checksums.wins, 1);
const reloadedAgain = agent.observe({ env: reloadEnv, ci: false, tests: false });
const memoryCheck = reloadedAgain.checks.find((check) => check.name === 'memory');
assert.equal(memoryCheck.ok, true);
assert.match(memoryCheck.detail, /memory ok \(1 history\)/);

// ---- helpers: time, first line, semver, hashing, environments -------------
assert.equal(agent.now({ now: new Date('2026-12-29T21:00:00Z') }), '2026-12-29T21:00:00.000Z');
assert.equal(agent.now({ now: 0 }), '1970-01-01T00:00:00.000Z');
assert.equal(agent.now({ now: '2026-12-29T21:00:00Z' }), '2026-12-29T21:00:00Z');
assert.match(agent.now({}), /^\d{4}-\d{2}-\d{2}T/);
assert.equal(agent.now({ now: new Date('2026-12-29T21:00:00Z') }), '2026-12-29T21:00:00.000Z');
assert.equal(agent.satisfies('1.2.3', '^1.2.0'), true);
assert.equal(agent.satisfies('2.0.0', '^1.2.0'), false);
assert.equal(agent.satisfies('0.2.0', '^0.1.0'), false);
assert.equal(agent.satisfies('0.1.5', '^0.1.0'), true);
assert.equal(agent.satisfies('0.0.4', '^0.0.3'), false);
assert.equal(agent.satisfies('0.0.3', '^0.0.3'), true);
assert.equal(agent.satisfies('1.2.9', '~1.2.0'), true);
assert.equal(agent.satisfies('1.3.0', '~1.2.0'), false);
assert.equal(agent.satisfies('1.2.3', '1.2.3'), true);
assert.equal(agent.satisfies('1.2.4', '1.2.3'), false);
assert.equal(agent.satisfies('9.9.9', '>=1.0.0 <10.0.0'), true);
assert.equal(agent.satisfies('bad', '^1.0.0'), false);
assert.equal(agent.satisfies('1.0.0', '*'), true);
assert.equal(agent.satisfies('v1.2.3', '^1.0.0'), true);
assert.equal(agent.satisfies('1.2.3', ''), true);
assert.equal(agent.sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
const savedWindow = global.window;
try {
  global.window = {};
  assert.equal(agent.sha256('abc'), '', 'browser hashing returns empty');
  const fallbackEnv = agent.defaultEnv();
  assert.equal(fallbackEnv.node, false);
  assert.equal(fallbackEnv.version, 'unknown');
  assert.equal(fallbackEnv.read('x'), null);
  assert.equal(fallbackEnv.write('x', 'y'), false);
  assert.equal(fallbackEnv.exists('x'), false);
  assert.deepEqual(fallbackEnv.list('x'), []);
  assert.equal(fallbackEnv.run(['x']).status, -1);
  assert.equal(fallbackEnv.runBin('gh', []).status, -1);
  assert.equal(fallbackEnv.memoryRead(), null);
  assert.equal(fallbackEnv.memoryWrite('x'), false);
  assert.equal(fallbackEnv.storageOk(), false);
} finally {
  if (savedWindow === undefined) delete global.window; else global.window = savedWindow;
}
const nodeEnvTmp = tmp('dqc-agent-env-');
cleanups.push(nodeEnvTmp);
const realEnv = agent.nodeEnv({ root: nodeEnvTmp, runEnv: { DQC_TEST_ENV: '1' } });
assert.equal(realEnv.exists('missing.txt'), false);
assert.equal(realEnv.read('missing.txt'), null);
assert.deepEqual(realEnv.list('missing-dir'), []);
assert.equal(realEnv.memoryRead(), null);
realEnv.write('sub/dir/file.txt', 'hello\r\nworld');
assert.equal(realEnv.read('sub/dir/file.txt'), 'hello\nworld');
assert.equal(realEnv.exists('sub/dir/file.txt'), true);
realEnv.memoryWrite('{"version":1}\n');
assert.equal(realEnv.memoryRead(), '{"version":1}\n');
assert.equal(realEnv.storageOk(), true);
const nodeRun = realEnv.run(['-e', 'console.log(process.env.DQC_TEST_ENV || "none")'], 10000);
assert.equal(nodeRun.status, 0);
assert.equal(nodeRun.stdout.trim(), '1');
const missingBin = realEnv.runBin('definitely-missing-agent-binary-xyz', [], 2000);
assert.equal(missingBin.status, -1);
assert.ok(missingBin.error);
const dotEnv = agent.nodeEnv({ root: nodeEnvTmp, memoryPath: '.' });
assert.equal(dotEnv.label, '.agent/memory.json');
const browserNoStorage = agent.browserEnv({ storage: null, version: undefined });
assert.equal(browserNoStorage.memoryRead(), null);
assert.equal(browserNoStorage.memoryWrite('x'), false);
assert.equal(browserNoStorage.storageOk(), false);
assert.equal(browserNoStorage.version, 'unknown');
const throwingStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
const browserBlocked = agent.browserEnv({ storage: throwingStorage, version: '4.64.0' });
assert.equal(browserBlocked.memoryRead(), null);
assert.equal(browserBlocked.memoryWrite('x'), false);
assert.equal(browserBlocked.storageOk(), false);

// ---- observation and decision branches with a fake environment ------------
const goodFiles = {
  'package.json': JSON.stringify({ name: 'discord-quest-completer', version: '4.64.0', scripts: { check: 'node tools/round457.test.js && node tools/round416.test.js', 'test:round457': 'node tools/round457.test.js' }, devDependencies: { a: '^1.2.0', b: '~2.0.0', c: '3.0.0', d: '>=1' } }),
  'package-lock.json': JSON.stringify({ name: 'discord-quest-completer', version: '4.64.0', packages: { '': { name: 'discord-quest-completer', version: '4.64.0', devDependencies: { a: '^1.2.0', b: '~2.0.0', c: '3.0.0', d: '>=1' } }, 'node_modules/a': { version: '1.2.3' }, 'node_modules/b': { version: '2.0.5' }, 'node_modules/c': { version: '3.0.0' }, 'node_modules/d': { version: '9.0.0' } } }),
  'src/00-header.js': '/* Discord Quest Completer 4.64.0 — paste */\n',
  'src/10-setup.js': "const VERSION = '4.64.0';\n",
  'README.md': 'badge Download-v4.64.0 link releases/tag/v4.64.0\n',
  'SHA256SUMS.txt': agent.sha256('js') + '  discord-quest-completer.js\n' + agent.sha256('user') + '  discord-quest-completer.user.js\n',
  'discord-quest-completer.js': 'js',
  'discord-quest-completer.user.js': 'user',
  'CHANGELOG.md': '## 4.64.0 — 2026-12-29\n',
  'docs/VERIFY.md': '## Repo agent (4.64.0)\n',
  'docs/ROUND94.md': '# Round 94 — repo agent\n',
  'tools/round457.test.js': "assert.equal(version, '4.64.0');\n",
  'tools/round416.test.js': '// old test with no version pin',
  'tools/build.js': '', 'tools/build-userscript.js': '', 'tools/check.js': '', 'tools/check-english.js': '', 'tools/english-comments.test.js': '', 'tools/readme.test.js': '', 'tools/panel-map.test.js': '', 'tools/panel-remount.test.js': '', 'tools/budget.js': 'module.exports = 1600;\n'
};
const happyRuns = {
  'tools/build.js --check': { status: 0, stdout: 'ok', stderr: '' },
  'tools/build-userscript.js --check': { status: 0, stdout: 'ok', stderr: '' },
  'tools/check.js': { status: 0, stdout: 'check     ok    v4.64.0\n', stderr: '' },
  'tools/check-english.js': { status: 0, stdout: 'english ok\n', stderr: '' },
  'tools/english-comments.test.js': { status: 0, stdout: 'english ok\n', stderr: '' },
  'tools/readme.test.js': { status: 0, stdout: 'README ok\n', stderr: '' },
  'tools/panel-map.test.js': { status: 0, stdout: 'panel map ok\n', stderr: '' },
  'tools/panel-remount.test.js': { status: 0, stdout: 'ℹ tests 2\nℹ pass 2\nℹ fail 0\nℹ skipped 0\n', stderr: '' }
};
const happyLists = { '.github/workflows': ['check.yml', 'panel.yaml', 'notes.txt'], tools: ['round457.test.js', 'round416.test.js', 'other.js'] };
const happyEnv = fakeNodeEnv(goodFiles, { runs: happyRuns, lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) + '\n' });
const happyObs = agent.observe({ env: happyEnv, ci: false });
assert.equal(happyObs.version, '4.64.0');
assert.equal(happyObs.tests.total, 2);
assert.equal(happyObs.tests.passed, 2);
assert.equal(happyObs.tests.failed, 0);
assert.equal(happyObs.checks.length, 15);
assert.ok(happyObs.checks.every((check) => check.ok), 'the fake repo is healthy: ' + JSON.stringify(happyObs.checks.filter((c) => !c.ok)));
assert.equal(happyObs.checks.find((c) => c.name === 'check_tests').detail, 'every test file runs in check');
assert.equal(happyObs.checks.find((c) => c.name === 'check_dupes').detail, 'no duplicate check steps');
assert.equal(happyObs.errors.length, 0);
assert.deepEqual(happyObs.deps, { missing: 0, outdated: 0, pinned: 4 });
assert.deepEqual(happyObs.ci, { workflows: ['check', 'panel'], state: 'unknown', detail: 'not checked' });
assert.match(happyObs.timestamp, /^\d{4}-\d{2}-\d{2}T/);

// CI branches: gh missing, gh fail, invalid JSON, empty list, pending and done runs.
const ciEnv = (bins) => fakeNodeEnv(goodFiles, { runs: happyRuns, lists: happyLists, memory: JSON.stringify(agent.memoryDefault()), bins });
assert.equal(agent.observe({ env: ciEnv({}), ci: true }).ci.detail, 'gh is not available');
assert.match(agent.observe({ env: ciEnv({ 'gh --version': { status: 0, stdout: 'gh 1' } }), ci: true }).ci.detail, /gh run list failed/);
const ghOk = { 'gh --version': { status: 0, stdout: 'gh 1' } };
ghOk['gh run list --repo ezurinho/discord-quest-completer --limit 1 --json name,status,conclusion,headSha,createdAt'] = { status: 0, stdout: 'not json' };
assert.equal(agent.observe({ env: ciEnv(ghOk), ci: true }).ci.detail, 'no workflow run found');
const ghEmpty = { ...ghOk, 'gh run list --repo ezurinho/discord-quest-completer --limit 1 --json name,status,conclusion,headSha,createdAt': { status: 0, stdout: '[]' } };
assert.equal(agent.observe({ env: ciEnv(ghEmpty), ci: true }).ci.detail, 'no workflow run found');
const ghPending = { ...ghOk, 'gh run list --repo ezurinho/discord-quest-completer --limit 1 --json name,status,conclusion,headSha,createdAt': { status: 0, stdout: JSON.stringify([{ name: 'check', status: 'in_progress', conclusion: null, headSha: 'abcdef1234567' }]) } };
const pendingCi = agent.observe({ env: ciEnv(ghPending), ci: true }).ci;
assert.equal(pendingCi.state, 'in_progress');
assert.equal(pendingCi.detail, 'check · in_progress · abcdef1');
const ghDone = { ...ghOk, 'gh run list --repo ezurinho/discord-quest-completer --limit 1 --json name,status,conclusion,headSha,createdAt': { status: 0, stdout: JSON.stringify([{ name: 'check', status: 'completed', conclusion: 'SUCCESS', headSha: '1234567' }]) } };
assert.equal(agent.observe({ env: ciEnv(ghDone), ci: true }).ci.state, 'success');
assert.equal(agent.observe({ env: ciEnv({ ...ghOk, 'gh run list --repo ezurinho/discord-quest-completer --limit 1 --json name,status,conclusion,headSha,createdAt': { status: 1, stderr: 'boom' } }), ci: true }).ci.detail, 'gh run list failed: boom');
const noWorkflowsEnv = fakeNodeEnv(goodFiles, { runs: happyRuns, lists: {}, memory: JSON.stringify(agent.memoryDefault()) });
assert.equal(agent.observe({ env: noWorkflowsEnv, ci: true }).ci.detail, 'no workflow files');
assert.equal(agent.observe({ env: noWorkflowsEnv, ci: false }).ci.detail, 'not checked');

// Missing package and dependency branches.
const noPkg = fakeNodeEnv({}, { runs: {}, lists: {} });
const noPkgObs = agent.observe({ env: noPkg, ci: false, tests: false });
assert.equal(noPkgObs.version, '');
assert.equal(noPkgObs.checks.find((c) => c.name === 'version_sync').detail, 'package.json missing or unreadable');
assert.deepEqual(noPkgObs.deps, { missing: 0, outdated: 0, pinned: 0 });
const badPkg = fakeNodeEnv({ 'package.json': '{bad' }, { runs: {}, lists: {} });
assert.equal(agent.observe({ env: badPkg, ci: false, tests: false }).version, '');
const emptyDeps = fakeNodeEnv({ 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: '4.64.0' }) }, { runs: {}, lists: {} });
assert.deepEqual(agent.observe({ env: emptyDeps, ci: false, tests: false }).deps, { missing: 0, outdated: 0, pinned: 0 });
const noLock = fakeNodeEnv({ 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: '4.64.0', devDependencies: { a: '1.0.0' } }) }, { runs: {}, lists: {} });
assert.deepEqual(agent.observe({ env: noLock, ci: false, tests: false }).deps, { missing: 1, outdated: 0, pinned: 0 });
const badLock = fakeNodeEnv({ 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: '4.64.0', dependencies: { a: '1.0.0' } }), 'package-lock.json': 'bad' }, { runs: {}, lists: {} });
assert.deepEqual(agent.observe({ env: badLock, ci: false, tests: false }).deps, { missing: 1, outdated: 0, pinned: 0 });
const outdatedEnv = fakeNodeEnv({ 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: '4.64.0', devDependencies: { a: '^2.0.0', b: '~1.0.0', c: '1.0.0' } }), 'package-lock.json': JSON.stringify({ name: 'discord-quest-completer', version: '4.64.0', packages: { '': { name: 'discord-quest-completer', version: '4.64.0' }, 'node_modules/a': { version: '1.0.0' }, 'node_modules/b': { version: '1.1.0' }, 'node_modules/c': { version: '1.0.0' }, 'node_modules/d': 'bad' } }) }, { runs: {}, lists: {} });
assert.deepEqual(agent.observe({ env: outdatedEnv, ci: false, tests: false }).deps, { missing: 0, outdated: 2, pinned: 3 });

// Failure detail extraction from the real tools.
const failEnv = fakeNodeEnv(goodFiles, {
  lists: happyLists,
  memory: JSON.stringify(agent.memoryDefault()),
  runs: {
    ...happyRuns,
    'tools/check.js': { status: 1, stderr: 'check     fail  the artifact is out of sync with src/\n' },
    'tools/check-english.js': { status: 1, stderr: 'README.md:12: non-English word in user-facing copy: la\n' },
    'tools/readme.test.js': { status: 1, stderr: 'README/code agreement failed:\n - README says 4.57.0, package.json says 4.64.0\n' },
    'tools/panel-map.test.js': { status: 1, stderr: 'AssertionError: row mismatch\n' }
  }
});
failEnv.memoryRead = () => 'bad json';
const failObs = agent.observe({ env: failEnv, ci: false, tests: true });
assert.equal(failObs.checks.find((c) => c.name === 'tools_check').detail, 'the artifact is out of sync with src/');
assert.match(failObs.checks.find((c) => c.name === 'english').detail, /non-English word/);
assert.equal(failObs.checks.find((c) => c.name === 'readme_truth').detail, 'README says 4.57.0, package.json says 4.64.0');
assert.match(failObs.checks.find((c) => c.name === 'panel_map').detail, /row mismatch/);
assert.equal(failObs.checks.find((c) => c.name === 'memory').ok, false);
assert.ok(failObs.errors.length > 0 && failObs.errors.length <= 10);
const failCandidates = agent.decide(failObs, { env: failEnv });
assert.equal(failCandidates[0].kind, 'repair_memory');
assert.ok(failCandidates.some((c) => c.kind === 'rebuild_artifacts' && c.context === 'artifacts'));
assert.ok(failCandidates.some((c) => c.kind === 'fix_readme_truth'));
assert.ok(failCandidates.some((c) => c.kind === 'fix_english_copy' && c.context === 'README.md'));
assert.ok(failCandidates.some((c) => c.kind === 'refresh_panel_map'));
for (const candidate of failCandidates) assert.ok(candidate.score <= candidate.base, 'score never outruns base');

// Other observation branches: missing tools, build failures, bad version pins, bad sums, docs gaps.
const bareEnv = fakeNodeEnv({ 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: '4.64.0' }), 'README.md': 'no badge', 'src/00-header.js': 'no banner', 'src/10-setup.js': 'no version', 'package-lock.json': '{bad', 'SHA256SUMS.txt': 'bad line\n' + agent.sha256('wrong') + '  discord-quest-completer.js\n', 'discord-quest-completer.user.js': 'user', 'CHANGELOG.md': 'nothing', 'docs/VERIFY.md': 'nothing', 'docs/ROUND94.md': 'nothing', 'tools/round458.test.js': "assert.equal(version, '" + oldVersion + "');\n" }, { lists: { tools: ['round458.test.js', 'other.js'] }, memory: '[]' });
bareEnv.read = ((orig) => (rel) => (rel === 'package-lock.json' ? '{bad' : orig(rel)))(bareEnv.read);
const bareObs = agent.observe({ env: bareEnv, ci: false, tests: true });
assert.match(bareObs.checks.find((c) => c.name === 'version_sync').detail, /package-lock\.json/);
assert.match(bareObs.checks.find((c) => c.name === 'version_sync').detail, /src\/00-header\.js/);
assert.match(bareObs.checks.find((c) => c.name === 'version_sync').detail, /src\/10-setup\.js/);
assert.match(bareObs.checks.find((c) => c.name === 'version_sync').detail, /README\.md/);
assert.match(bareObs.checks.find((c) => c.name === 'version_sync').detail, /tools\/round458\.test\.js/);
assert.equal(bareObs.checks.find((c) => c.name === 'build_fresh').detail, 'build tools are missing');
assert.equal(bareObs.checks.find((c) => c.name === 'tools_check').detail, 'tools/check.js is missing');
assert.equal(bareObs.checks.find((c) => c.name === 'english').detail, 'tools/check-english.js is missing');
assert.equal(bareObs.checks.find((c) => c.name === 'readme_truth').detail, 'tools/readme.test.js is missing');
assert.equal(bareObs.checks.find((c) => c.name === 'panel_map').detail, 'tools/panel-map.test.js is missing');
assert.match(bareObs.checks.find((c) => c.name === 'checksums').detail, /discord-quest-completer.js is missing/);
assert.match(bareObs.checks.find((c) => c.name === 'checksums').detail, /is not listed/);
assert.match(bareObs.checks.find((c) => c.name === 'docs').detail, /docs\/ROUND94\.md/);
assert.match(bareObs.checks.find((c) => c.name === 'docs').detail, /CHANGELOG\.md/);
assert.match(bareObs.checks.find((c) => c.name === 'docs').detail, /docs\/VERIFY\.md/);
assert.equal(bareObs.tests.command, 'node tools/panel-remount.test.js');
assert.equal(bareObs.tests.total, 0);
const bareDecided = agent.decide(bareObs, { env: bareEnv });
assert.ok(bareDecided.some((c) => c.kind === 'sync_version_pin' && c.context === 'package-lock.json'));
assert.ok(bareDecided.some((c) => c.kind === 'sync_version_pin' && c.context === 'src/00-header.js'));
assert.ok(bareDecided.some((c) => c.kind === 'sync_version_pin' && c.context === 'src/10-setup.js'));
assert.ok(bareDecided.some((c) => c.kind === 'sync_version_pin' && c.context === 'README.md'));
assert.ok(bareDecided.some((c) => c.kind === 'sync_version_pin' && c.context === 'tools/round458.test.js'));
assert.ok(bareDecided.some((c) => c.kind === 'repair_tools_check'));
assert.ok(bareDecided.some((c) => c.kind === 'fix_docs_round' && c.context === 'docs/ROUND94.md'));
assert.ok(bareDecided.some((c) => c.kind === 'fix_docs_round' && c.context === 'CHANGELOG.md'));
assert.ok(bareDecided.some((c) => c.kind === 'fix_docs_round' && c.context === 'docs/VERIFY.md'));

// Build and tools check failure branches.
const buildFailEnv = fakeNodeEnv(goodFiles, { runs: { ...happyRuns, 'tools/check.js': { status: 1, stderr: 'check     fail  the artifact is out of sync with src/\n' } }, lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
assert.match(agent.observe({ env: buildFailEnv, ci: false, tests: false }).checks.find((c) => c.name === 'build_fresh').detail, /out of sync/);
const userFailEnv = fakeNodeEnv(goodFiles, { runs: { ...happyRuns, 'tools/build-userscript.js --check': { status: 1, stderr: 'userscript: out of sync\n' } }, lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
assert.match(agent.observe({ env: userFailEnv, ci: false, tests: false }).checks.find((c) => c.name === 'build_fresh').detail, /userscript/);
const checkFailNoLine = fakeNodeEnv(goodFiles, { runs: { ...happyRuns, 'tools/check.js': { status: 1, stderr: '', stdout: '' } }, lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
assert.equal(agent.observe({ env: checkFailNoLine, ci: false, tests: false }).checks.find((c) => c.name === 'tools_check').detail, 'tools/check.js failed');
const commentsFail = fakeNodeEnv(goodFiles, { runs: { ...happyRuns, 'tools/english-comments.test.js': { status: 1, stderr: 'AssertionError: src/x.js:3: Spanish words in a comment\n' } }, lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
assert.match(agent.observe({ env: commentsFail, ci: false, tests: false }).checks.find((c) => c.name === 'english').detail, /Spanish words/);
const readmeNoDash = fakeNodeEnv(goodFiles, { runs: { ...happyRuns, 'tools/readme.test.js': { status: 1, stderr: 'README failed\n' } }, lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
assert.equal(agent.observe({ env: readmeNoDash, ci: false, tests: false }).checks.find((c) => c.name === 'readme_truth').detail, 'README failed');
const missingBuilt = fakeNodeEnv({ ...goodFiles, 'discord-quest-completer.js': undefined }, { runs: happyRuns, lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
missingBuilt.read = (rel) => (rel === 'discord-quest-completer.js' ? null : (goodFiles[rel] === undefined ? null : goodFiles[rel]));
missingBuilt.exists = (rel) => rel in goodFiles && rel !== 'discord-quest-completer.js';
assert.match(agent.observe({ env: missingBuilt, ci: false, tests: false }).checks.find((c) => c.name === 'checksums').detail, /discord-quest-completer\.js is missing/);
const noSums = fakeNodeEnv({ ...goodFiles, 'SHA256SUMS.txt': undefined }, { runs: happyRuns, lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
noSums.read = (rel) => (rel === 'SHA256SUMS.txt' ? null : (goodFiles[rel] === undefined ? null : goodFiles[rel]));
assert.equal(agent.observe({ env: noSums, ci: false, tests: false }).checks.find((c) => c.name === 'checksums').detail, 'SHA256SUMS.txt is missing');
const toolsCheckBanner = fakeNodeEnv(goodFiles, { runs: { ...happyRuns, 'tools/check.js': { status: 1, stderr: 'check     fail  banner 4.57.0 != package 4.64.0\n' } }, lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
assert.ok(agent.decide(agent.observe({ env: toolsCheckBanner, ci: false, tests: false }), { env: toolsCheckBanner }).some((c) => c.kind === 'sync_version_pin' && c.context === 'src/00-header.js'));
const toolsCheckVersion = fakeNodeEnv(goodFiles, { runs: { ...happyRuns, 'tools/check.js': { status: 1, stderr: 'check     fail  VERSION 4.57.0 != package 4.64.0\n' } }, lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
assert.ok(agent.decide(agent.observe({ env: toolsCheckVersion, ci: false, tests: false }), { env: toolsCheckVersion }).some((c) => c.kind === 'sync_version_pin' && c.context === 'src/10-setup.js'));
const toolsCheckSync = fakeNodeEnv(goodFiles, { runs: { ...happyRuns, 'tools/check.js': { status: 1, stderr: 'check     fail  the artifact is out of sync with src/\n' } }, lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
assert.ok(agent.decide(agent.observe({ env: toolsCheckSync, ci: false, tests: false }), { env: toolsCheckSync }).some((c) => c.kind === 'rebuild_artifacts' && c.context === 'artifacts'));

// Test count parser: node:test output, TAP fallback, partial lines and failures.
assert.deepEqual(agent.testCounts('ℹ tests 7\nℹ pass 6\nℹ fail 1\nℹ skipped 2\n', 1), { total: 7, passed: 6, failed: 1, skipped: 2 });
assert.deepEqual(agent.testCounts('ok 1 - a\nok 2 - b\nnot ok 3 - c\n', 1), { total: 3, passed: 2, failed: 1, skipped: 0 });
assert.deepEqual(agent.testCounts('✔ a\n✖ b\n', 1), { total: 2, passed: 1, failed: 1, skipped: 0 });
assert.deepEqual(agent.testCounts('# tests 4\n# fail 1\n', 1), { total: 4, passed: 3, failed: 1, skipped: 0 });
assert.deepEqual(agent.testCounts('# tests 4\n# fail 0\n', 0), { total: 4, passed: 4, failed: 0, skipped: 0 });
assert.deepEqual(agent.testCounts('', 1), { total: 0, passed: 0, failed: 0, skipped: 0 });
assert.deepEqual(agent.testCounts('', 0), { total: 0, passed: 0, failed: 0, skipped: 0 });
const testsFake = fakeNodeEnv(goodFiles, { runs: { ...happyRuns, 'tools/panel-remount.test.js': { status: 1, stdout: 'ℹ tests 2\nℹ pass 1\nℹ fail 1\n', stderr: 'boom\n' } }, lists: happyLists, memory: JSON.stringify(agent.memoryDefault()) });
const testsFakeObs = agent.observe({ env: testsFake, ci: false });
assert.equal(testsFakeObs.tests.failed, 1);
assert.ok(testsFakeObs.errors.some((line) => line.startsWith('tests: 1 failed')));
const failedTestsDecided = agent.decide(testsFakeObs, { env: testsFake });
assert.ok(failedTestsDecided.some((c) => c.kind === 'fix_failing_tests' && c.context === 'tools/panel-remount.test.js'));
const failedTestsNoFile = agent.decide({ tests: { total: 1, passed: 0, failed: 1, skipped: 0, command: 'custom' }, checks: [] }, { env: testsFake });
assert.equal(failedTestsNoFile[0].context, 'tests');
assert.equal(agent.runTests({ node: false }, {}).tests.command, 'browser panel');
assert.equal(agent.runTests(fakeNodeEnv(goodFiles, { lists: happyLists }), { tests: false }).tests.command, 'node tools/panel-remount.test.js');

// History losses show in observation errors and browser observation branches.
const lossMemory = JSON.stringify({ version: 1, stats: { fix_english_copy: { wins: 0, losses: 2, tries: 2, last: 't' } }, blocked: [{ kind: 'fix_english_copy', context: 'README.md', failures: 2, since: 't' }], history: [{ ts: 't1', kind: 'fix_english_copy', context: 'README.md', score: 0.3, ok: false, detail: 'one' }, { ts: 't2', kind: 'fix_english_copy', context: 'README.md', score: 0.3, ok: false, detail: 'two' }] });
const lossEnv = agent.browserEnv({ storage: makeStorage({ 'dqc-agent-memory': lossMemory }), version: '4.64.0' });
const lossObs = agent.observe({ env: lossEnv });
assert.equal(lossObs.version, '4.64.0');
assert.equal(lossObs.tests.command, 'browser panel');
assert.equal(lossObs.errors.length, 2);
assert.ok(lossObs.errors[0].startsWith('last failure fix_english_copy'));
assert.equal(lossObs.ci.state, 'unknown');
const badBrowser = agent.browserEnv({ storage: makeStorage({ 'dqc-agent-memory': 'bad' }, true), version: 'bad' });
const badBrowserObs = agent.observe({ env: badBrowser });
assert.equal(badBrowserObs.checks.find((c) => c.name === 'version_sync').ok, false);
assert.equal(badBrowserObs.checks.find((c) => c.name === 'storage').ok, false);
assert.equal(badBrowserObs.checks.find((c) => c.name === 'memory').ok, false);

// Decide tie-break and dedupe branches.
const tieObs = { checks: [{ name: 'docs', ok: false, detail: 'something else' }, { name: 'english', ok: false, detail: 'no file prefix' }, { name: 'version_sync', ok: false, detail: 'package.json missing or unreadable' }, { name: 'memory', ok: false, detail: 'x' }, { name: 'checksums', ok: false, detail: 'y' }, { name: 'build_fresh', ok: false, detail: 'z' }, { name: 'tools_check', ok: false, detail: 'generic fail' }, { name: 'readme_truth', ok: false, detail: 'r' }, { name: 'panel_map', ok: false, detail: 'p' }], tests: { total: 3, passed: 2, failed: 1, skipped: 0, command: 'node tools/panel-remount.test.js' } };
const tieCands = agent.decide(tieObs, { env: happyEnv });
assert.equal(tieCands.length, 10);
assert.ok(tieCands.some((c) => c.kind === 'fix_docs_round' && c.context === 'docs'));
assert.ok(tieCands.some((c) => c.kind === 'fix_english_copy' && c.context === 'docs'));
assert.ok(tieCands.some((c) => c.kind === 'sync_version_pin' && c.context === 'version'));
assert.ok(tieCands.some((c) => c.kind === 'repair_tools_check'));
assert.ok(tieCands.some((c) => c.kind === 'fix_failing_tests' && c.context === 'tools/panel-remount.test.js'));
const dupObs = { checks: [{ name: 'build_fresh', ok: false, detail: 'out' }, { name: 'tools_check', ok: false, detail: 'artifact is out of sync with src/' }] };
const dupCands = agent.decide(dupObs, { env: happyEnv });
assert.equal(dupCands.filter((c) => c.kind === 'rebuild_artifacts').length, 1, 'duplicate candidates are merged');

// ---- dry run, the real repair chain and idempotency -----------------------
const chainDir = copyRepo();
cleanups.push(chainDir);
const chainEnv = agent.nodeEnv({ root: chainDir });
const memoryFile = path.join(chainDir, '.agent', 'memory.json');
fs.mkdirSync(path.dirname(memoryFile), { recursive: true });
fs.writeFileSync(memoryFile, JSON.stringify(agent.memoryDefault(), null, 2) + '\n');
const setupFile = path.join(chainDir, 'src', '10-setup.js');
const setupBefore = fs.readFileSync(setupFile, 'utf8');
fs.writeFileSync(setupFile, setupBefore.replace("const VERSION = '4.64.0';", "const VERSION = '" + oldVersion + "';").replace('VIDEO_MIN_MS = 7000', 'VIDEO_MIN_MS = 7001'));
const memoryBefore = fs.readFileSync(memoryFile, 'utf8');
const dryReport = agent.run_cycle({ root: chainDir, ci: false, tests: false, dryRun: true, ts: '2026-12-29T23:10:00Z' });
assert.equal(dryReport.dry_run, true);
assert.equal(dryReport.chosen.kind, 'sync_version_pin');
assert.equal(dryReport.chosen.context, 'src/10-setup.js');
assert.equal(dryReport.result.ok, true);
assert.equal(dryReport.result.changed, false);
assert.equal(dryReport.result.wouldChange, true);
assert.equal(dryReport.result.dry_run, true);
assert.match(dryReport.report_line, /^agent: sync version pin in src\/10-setup\.js · hit rate 0% \(0\/0\) · 0 blocked$/);
assert.match(fs.readFileSync(setupFile, 'utf8'), /VERSION = '4\.57\.0'/, 'dry run does not write the source');
assert.equal(fs.readFileSync(memoryFile, 'utf8'), memoryBefore, 'dry run does not change memory');
assert.equal(agent.act({ kind: 'sync_version_pin', context: 'src/10-setup.js' }, { root: chainDir, dryRun: true }).changed, false);
assert.match(fs.readFileSync(setupFile, 'utf8'), /VERSION = '4\.57\.0'/);
assert.equal(agent.act({ kind: 'rebuild_artifacts', context: 'artifacts' }, { root: chainDir, dryRun: true }).wouldChange, true);

// Real cycle 1: sync the version pin and learn from the win.
const cycle1 = agent.run_cycle({ root: chainDir, ci: false, tests: false, ts: '2026-12-29T23:11:00Z' });
assert.equal(cycle1.chosen.kind, 'sync_version_pin');
assert.equal(cycle1.result.ok, true);
assert.equal(cycle1.result.changed, true);
assert.match(fs.readFileSync(setupFile, 'utf8'), /VERSION = '4.64.0'/);
assert.match(cycle1.report_line, /^agent: sync version pin in src\/10-setup\.js · hit rate 100% \(1\/1\) · 0 blocked$/);
assert.equal(cycle1.memory.hit_rate, 1);
assert.equal(cycle1.memory.tries, 1);
const idemPin = agent.act(cycle1.chosen, { root: chainDir });
assert.equal(idemPin.ok, true);
assert.equal(idemPin.changed, false);
assert.match(idemPin.detail, /already at 4.64.0/);

// Real cycle 2: rebuild the stale artifacts.
const cycle2 = agent.run_cycle({ root: chainDir, ci: false, tests: false, ts: '2026-12-29T23:12:00Z' });
assert.equal(cycle2.chosen.kind, 'rebuild_artifacts');
assert.equal(cycle2.result.ok, true);
assert.equal(cycle2.result.changed, true);
assert.equal(cycle2.memory.tries, 2);
assert.match(fs.readFileSync(path.join(chainDir, 'discord-quest-completer.js'), 'utf8'), /const VERSION = '4.64.0';/);
const idemBuild = agent.act(cycle2.chosen, { root: chainDir });
assert.equal(idemBuild.ok, true);
assert.equal(idemBuild.changed, false);

// Real cycle 3: refresh the checksums for the rebuilt files.
const cycle3 = agent.run_cycle({ root: chainDir, ci: false, tests: false, ts: '2026-12-29T23:13:00Z' });
assert.equal(cycle3.chosen.kind, 'refresh_checksums');
assert.equal(cycle3.result.ok, true);
assert.equal(cycle3.result.changed, true);
assert.equal(cycle3.memory.tries, 3);
assert.equal(cycle3.memory.per_kind.refresh_checksums.wins, 1);
const sums = fs.readFileSync(path.join(chainDir, 'SHA256SUMS.txt'), 'utf8');
assert.ok(sums.includes(agent.sha256(fs.readFileSync(path.join(chainDir, 'discord-quest-completer.js'), 'utf8'))));
assert.ok(sums.includes('Discord-Quest-Completer-Launcher.exe'), 'the launcher line is kept');
const idemSums = agent.act(cycle3.chosen, { root: chainDir });
assert.equal(idemSums.ok, true);
assert.equal(idemSums.changed, false);
assert.equal(agent.sha256(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');

// Real cycle 4: everything is clean, so the agent reports nothing to do.
const cycle4 = agent.run_cycle({ root: chainDir, ci: false, tests: false, ts: '2026-12-29T23:14:00Z' });
assert.equal(cycle4.chosen, null);
assert.equal(cycle4.result, null);
assert.equal(cycle4.candidates.length, 0, 'all checks pass: ' + JSON.stringify(cycle4.observation.checks.filter((c) => !c.ok)));
assert.equal(cycle4.report_line, 'agent: nothing to do · hit rate 100% (3/3) · 0 blocked');
assert.equal(cycle4.memory.tries, 3);
const chainMemory = JSON.parse(fs.readFileSync(memoryFile, 'utf8'));
assert.equal(chainMemory.history.length, 3);
assert.deepEqual(chainMemory.history.map((row) => row.kind), ['sync_version_pin', 'rebuild_artifacts', 'refresh_checksums']);
assert.ok(chainMemory.history.every((row) => row.ok === true));
assert.equal(chainMemory.stats.rebuild_artifacts.wins, 1);

// ---- blocked candidates are skipped on a real fixture ---------------------
const blockDir = copyRepo();
cleanups.push(blockDir);
const blockMemoryPath = path.join(blockDir, '.agent', 'memory.json');
fs.mkdirSync(path.dirname(blockMemoryPath), { recursive: true });
const preBlocked = { version: 1, stats: { fix_readme_truth: { wins: 0, losses: 2, tries: 2, last: '2026-12-29T20:00:00Z' }, fix_english_copy: { wins: 0, losses: 2, tries: 2, last: '2026-12-29T20:00:00Z' } }, blocked: [{ kind: 'fix_readme_truth', context: 'README.md', failures: 2, since: '2026-12-29T19:00:00Z' }, { kind: 'fix_english_copy', context: 'README.md', failures: 2, since: '2026-12-29T19:00:00Z' }], history: [] };
fs.writeFileSync(blockMemoryPath, JSON.stringify(preBlocked, null, 2) + '\n');
fs.appendFileSync(path.join(blockDir, 'README.md'), '\nla ventana esta aqui\n');
fs.writeFileSync(path.join(blockDir, 'README.md'), fs.readFileSync(path.join(blockDir, 'README.md'), 'utf8').replaceAll('Discord-Quest-Completer-Launcher.exe', 'The Launcher'));
const blockedBefore = fs.readFileSync(blockMemoryPath, 'utf8');
const blockedObs = agent.observe({ root: blockDir, ci: false, tests: false });
assert.equal(blockedObs.checks.find((c) => c.name === 'english').ok, false);
assert.equal(blockedObs.checks.find((c) => c.name === 'readme_truth').ok, false);
const blockedDecided = agent.decide(blockedObs, { env: agent.nodeEnv({ root: blockDir }), memory: JSON.parse(blockedBefore) });
assert.ok(blockedDecided.length >= 2, 'the failing checks still produce candidates');
const blockedCycle = agent.run_cycle({ root: blockDir, ci: false, tests: false, ts: '2026-12-29T23:20:00Z' });
assert.equal(blockedCycle.chosen, null, 'all failing candidates are blocked and skipped');
assert.equal(blockedCycle.candidates.length, blockedDecided.length);
assert.equal(blockedCycle.skipped.length, blockedDecided.length);
assert.equal(blockedCycle.report_line, 'agent: nothing to do · hit rate 0% (0/4) · 2 blocked');
assert.equal(fs.readFileSync(blockMemoryPath, 'utf8'), blockedBefore, 'a skipped cycle leaves memory alone');

// ---- direct action tests: version pins ------------------------------------
const pinDir = copyRepo();
cleanups.push(pinDir);
const pinEnv = agent.nodeEnv({ root: pinDir });
const lockPath = path.join(pinDir, 'package-lock.json');
fs.writeFileSync(lockPath, fs.readFileSync(lockPath, 'utf8').replace(/"version": "4.64.0"/g, '"version": "4.57.0"'));
const headerPath = path.join(pinDir, 'src', '00-header.js');
fs.writeFileSync(headerPath, fs.readFileSync(headerPath, 'utf8').replace('4.64.0', '4.57.0'));
const pinSetup = path.join(pinDir, 'src', '10-setup.js');
fs.writeFileSync(pinSetup, fs.readFileSync(pinSetup, 'utf8').replace("const VERSION = '4.64.0';", "const VERSION = '" + oldVersion + "';"));
const pinReadme = path.join(pinDir, 'README.md');
fs.writeFileSync(pinReadme, fs.readFileSync(pinReadme, 'utf8').replace('Download-v4.64.0', 'Download-v4.57.0').replace('releases/tag/v4.64.0', 'releases/tag/v4.57.0'));
const pinRound = path.join(pinDir, 'tools', 'round457.test.js');
fs.writeFileSync(pinRound, fs.readFileSync(pinRound, 'utf8').replace(/4.64.0/g, '4.57.0'));
for (const context of ['package-lock.json', 'src/00-header.js', 'src/10-setup.js', 'README.md', 'tools/round457.test.js']) {
  const fixed = agent.act({ kind: 'sync_version_pin', context }, { root: pinDir });
  assert.equal(fixed.ok, true, context + ' sync ok');
  assert.equal(fixed.changed, true, context + ' sync changed');
  const again = agent.act({ kind: 'sync_version_pin', context }, { root: pinDir });
  assert.equal(again.ok, true);
  assert.equal(again.changed, false, context + ' sync is idempotent');
}
assert.equal(JSON.parse(fs.readFileSync(lockPath, 'utf8')).version, '4.64.0');
assert.equal(JSON.parse(fs.readFileSync(lockPath, 'utf8')).packages[''].version, '4.64.0');
assert.match(fs.readFileSync(headerPath, 'utf8'), /4.64.0/);
assert.match(fs.readFileSync(pinSetup, 'utf8'), /4.64.0/);
assert.match(fs.readFileSync(pinReadme, 'utf8'), /Download-v4.64.0/);
assert.ok(!fs.readFileSync(pinRound, 'utf8').includes('4.57.0'));
const pinObs = agent.observe({ root: pinDir, ci: false, tests: false });
assert.equal(pinObs.checks.find((c) => c.name === 'version_sync').ok, true, pinObs.checks.find((c) => c.name === 'version_sync').detail);
const unknownPin = agent.act({ kind: 'sync_version_pin', context: 'package.json' }, { root: pinDir });
assert.equal(unknownPin.ok, false);
assert.equal(unknownPin.detail, 'no version pin rule for package.json');
const missingPin = agent.act({ kind: 'sync_version_pin', context: 'tools/round999.test.js' }, { root: pinDir });
assert.equal(missingPin.ok, false);
assert.equal(missingPin.detail, 'tools/round999.test.js is missing');
const browserPin = agent.act({ kind: 'sync_version_pin', context: 'README.md' }, { env: agent.browserEnv({ storage: makeStorage(), version: '4.64.0' }) });
assert.equal(browserPin.ok, false);
assert.match(browserPin.detail, /CLI/);
const pinFakeBase = { 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: '4.64.0' }), 'package-lock.json': '{bad', 'src/00-header.js': 'no banner', 'src/10-setup.js': 'no version', 'README.md': 'no badge', 'tools/round457.test.js': "assert.equal(version, '4.64.0');\n" };
const pinFake = fakeNodeEnv(pinFakeBase);
assert.match(agent.act({ kind: 'sync_version_pin', context: 'package-lock.json' }, { env: pinFake }).detail, /not valid JSON/);
assert.match(agent.act({ kind: 'sync_version_pin', context: 'src/00-header.js' }, { env: pinFake }).detail, /banner version is missing/);
assert.match(agent.act({ kind: 'sync_version_pin', context: 'src/10-setup.js' }, { env: pinFake }).detail, /VERSION is missing/);
assert.match(agent.act({ kind: 'sync_version_pin', context: 'README.md' }, { env: pinFake }).detail, /badge or release link is missing/);
const roundNoPin = agent.act({ kind: 'sync_version_pin', context: 'tools/round457.test.js' }, { env: pinFake });
assert.equal(roundNoPin.ok, true);
assert.equal(roundNoPin.changed, false);
const noVersionPkg = fakeNodeEnv({ 'package.json': '{}' });
assert.match(agent.act({ kind: 'sync_version_pin', context: 'README.md' }, { env: noVersionPkg }).detail, /version is missing/);
const missingRead = fakeNodeEnv({ 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: '4.64.0' }) });
assert.match(agent.act({ kind: 'sync_version_pin', context: 'README.md' }, { env: missingRead }).detail, /is missing/);
const readmeDry = agent.act({ kind: 'sync_version_pin', context: 'README.md' }, { root: pinDir, dryRun: true });
assert.equal(readmeDry.ok, true);
assert.equal(readmeDry.changed, false);

// ---- direct action tests: panel map, docs, memory, readme, english, tests --
const mapDir = copyRepo();
cleanups.push(mapDir);
const mapPath = path.join(mapDir, 'docs', 'PANEL-MAP.md');
const panelSource = path.join(mapDir, 'src', '30-panel.js');
fs.writeFileSync(panelSource, '// shifted line\n' + fs.readFileSync(panelSource, 'utf8'));
const mapCheck = runNode([path.join(mapDir, 'tools', 'panel-map.test.js')], { cwd: mapDir });
assert.notEqual(mapCheck.status, 0, 'a shifted source line fails the panel map');
const mapDry = agent.act({ kind: 'refresh_panel_map', context: 'docs/PANEL-MAP.md' }, { root: mapDir, dryRun: true });
assert.equal(mapDry.ok, true);
assert.equal(mapDry.wouldChange, true);
assert.notEqual(runNode([path.join(mapDir, 'tools', 'panel-map.test.js')], { cwd: mapDir }).status, 0, 'dry run leaves the map stale');
const mapFixed = agent.act({ kind: 'refresh_panel_map', context: 'docs/PANEL-MAP.md' }, { root: mapDir });
assert.equal(mapFixed.ok, true);
assert.equal(mapFixed.changed, true);
assert.equal(runNode([path.join(mapDir, 'tools', 'panel-map.test.js')], { cwd: mapDir }).status, 0, 'the refreshed map passes');
assert.match(fs.readFileSync(mapPath, 'utf8'), /uses the 1600-line artifact/);
assert.equal(agent.act({ kind: 'refresh_panel_map', context: 'docs/PANEL-MAP.md' }, { root: mapDir }).changed, false);
const mapMissing = fakeNodeEnv({});
assert.match(agent.act({ kind: 'refresh_panel_map', context: 'docs/PANEL-MAP.md' }, { env: mapMissing }).detail, /is missing/);
const mapNoRows = fakeNodeEnv({ 'docs/PANEL-MAP.md': 'no rows\n', 'tools/budget.js': 'module.exports = 1600;\n' });
assert.match(agent.act({ kind: 'refresh_panel_map', context: 'docs/PANEL-MAP.md' }, { env: mapNoRows }).detail, /no panel map rows/);
const mapBadFn = fakeNodeEnv({ 'docs/PANEL-MAP.md': '| `#x` | a | `missingFn()` | `src/a.js:1` | `b.js:1` |\n', 'src/a.js': 'function other() {}\n', 'b.js': 'function other() {}\n' });
assert.match(agent.act({ kind: 'refresh_panel_map', context: 'docs/PANEL-MAP.md' }, { env: mapBadFn }).detail, /function missingFn\(\) not found in src\/a\.js/);
const mapNoBudget = fakeNodeEnv({ 'docs/PANEL-MAP.md': '| `#x` | a | `foo()` | `src/a.js:1` | `b.js:1` |\n', 'src/a.js': 'function foo() {}\n', 'b.js': 'function foo() {}\n' });
assert.equal(agent.act({ kind: 'refresh_panel_map', context: 'docs/PANEL-MAP.md' }, { env: mapNoBudget }).ok, true);
assert.equal(agent.act({ kind: 'refresh_panel_map', context: 'docs/PANEL-MAP.md' }, { env: agent.browserEnv({ storage: makeStorage(), version: '4.64.0' }) }).ok, false);

const docsDir = copyRepo();
cleanups.push(docsDir);
assert.equal(agent.act({ kind: 'fix_docs_round', context: 'docs/ROUND94.md' }, { root: docsDir }).ok, true);
fs.rmSync(path.join(docsDir, 'docs', 'ROUND94.md'));
const docsBroken = agent.act({ kind: 'fix_docs_round', context: 'docs/ROUND94.md' }, { root: docsDir });
assert.equal(docsBroken.ok, false);
assert.match(docsBroken.detail, /add the missing docs section by hand: missing: docs\/ROUND94\.md/);
const docsNoVersion = fakeNodeEnv({ 'package.json': '{}', 'docs/ROUND94.md': '# Round 94\n', 'CHANGELOG.md': 'x', 'docs/VERIFY.md': 'y' });
const docsNoVersionResult = agent.act({ kind: 'fix_docs_round', context: 'CHANGELOG.md' }, { env: docsNoVersion });
assert.equal(docsNoVersionResult.ok, false);
assert.match(docsNoVersionResult.detail, /CHANGELOG\.md/);

const memDir = copyRepo();
cleanups.push(memDir);
const memPath = path.join(memDir, '.agent', 'memory.json');
fs.mkdirSync(path.dirname(memPath), { recursive: true });
fs.writeFileSync(memPath, '{bad json');
const memDry = agent.act({ kind: 'repair_memory', context: '.agent/memory.json' }, { root: memDir, dryRun: true });
assert.equal(memDry.ok, true);
assert.equal(memDry.wouldChange, true);
assert.equal(fs.readFileSync(memPath, 'utf8'), '{bad json');
const memFixed = agent.act({ kind: 'repair_memory', context: '.agent/memory.json' }, { root: memDir });
assert.equal(memFixed.ok, true);
assert.equal(memFixed.changed, true);
assert.match(memFixed.detail, /repaired memory: invalid JSON/);
assert.deepEqual(JSON.parse(fs.readFileSync(memPath, 'utf8')), agent.memoryDefault());
assert.equal(agent.act({ kind: 'repair_memory', context: '.agent/memory.json' }, { root: memDir }).changed, false);
fs.writeFileSync(memPath, JSON.stringify(agent.memoryDefault()));
const canonical = agent.act({ kind: 'repair_memory', context: '.agent/memory.json' }, { root: memDir });
assert.equal(canonical.ok, true);
assert.equal(canonical.changed, true);
assert.match(canonical.detail, /canonical format/);
fs.rmSync(memPath);
const created = agent.act({ kind: 'repair_memory', context: '.agent/memory.json' }, { root: memDir });
assert.equal(created.ok, true);
assert.equal(created.changed, true);
assert.match(created.detail, /created \.agent\/memory\.json/);
const memFail = agent.act({ kind: 'repair_memory', context: 'x' }, { env: fakeNodeEnv({}, { memory: '{bad', memoryFail: true }) });
assert.equal(memFail.ok, false);
assert.equal(memFail.detail, 'memory write failed');
const memThrow = agent.act({ kind: 'repair_memory', context: 'x' }, { env: fakeNodeEnv({}, { memory: '{bad', throwMemory: true }) });
assert.equal(memThrow.ok, false);
assert.match(memThrow.detail, /memory boom/);

const readmeDir = copyRepo();
cleanups.push(readmeDir);
const readmePath = path.join(readmeDir, 'README.md');
const readmeText = fs.readFileSync(readmePath, 'utf8').replace('releases/tag/v4.64.0', 'releases/tag/v4.57.0');
fs.writeFileSync(readmePath, readmeText);
const readmeDryAct = agent.act({ kind: 'fix_readme_truth', context: 'README.md' }, { root: readmeDir, dryRun: true });
assert.equal(readmeDryAct.ok, true);
assert.equal(readmeDryAct.wouldChange, true);
assert.match(fs.readFileSync(readmePath, 'utf8'), /releases\/tag\/v4\.57\.0/);
const readmeFixed = agent.act({ kind: 'fix_readme_truth', context: 'README.md' }, { root: readmeDir });
assert.equal(readmeFixed.ok, true);
assert.equal(readmeFixed.changed, true);
assert.match(readmeFixed.detail, /synced README\.md to 4.64.0/);
assert.match(fs.readFileSync(readmePath, 'utf8'), /releases\/tag\/v4.64.0/);
assert.equal(agent.act({ kind: 'fix_readme_truth', context: 'README.md' }, { root: readmeDir }).ok, true);
const readmeManualDir = copyRepo();
cleanups.push(readmeManualDir);
const readmeManualPath = path.join(readmeManualDir, 'README.md');
fs.writeFileSync(readmeManualPath, fs.readFileSync(readmeManualPath, 'utf8').replaceAll('Discord-Quest-Completer-Launcher.exe', 'The Launcher'));
const readmeManual = agent.act({ kind: 'fix_readme_truth', context: 'README.md' }, { root: readmeManualDir });
assert.equal(readmeManual.ok, false);
assert.match(readmeManual.detail, /manual README fix needed: README does not name the release asset/);
const readmeMissing = agent.act({ kind: 'fix_readme_truth', context: 'README.md' }, { env: fakeNodeEnv({}) });
assert.match(readmeMissing.detail, /readme\.test\.js is missing/);
const readmeSecondFail = fakeNodeEnv({ 'package.json': JSON.stringify({ name: 'discord-quest-completer', version: '4.64.0' }), 'README.md': 'badge Download-v4.64.0 link releases/tag/v4.64.0\n' }, { runs: { 'tools/readme.test.js': { status: 1, stderr: 'failed\n - README says 4.57.0, package.json says 4.64.0\n' } }, exists: ['tools/readme.test.js'] });
assert.equal(agent.act({ kind: 'fix_readme_truth', context: 'README.md' }, { env: readmeSecondFail }).ok, false);
const readmeNoPkg = fakeNodeEnv({ 'README.md': 'x' }, { runs: { 'tools/readme.test.js': { status: 1, stderr: 'failed\n - README says 4.57.0, package.json says 4.64.0\n' } }, exists: ['tools/readme.test.js'] });
assert.equal(agent.act({ kind: 'fix_readme_truth', context: 'README.md' }, { env: readmeNoPkg }).ok, false);
const readmeAlreadyOk = fakeNodeEnv({ 'README.md': 'x' }, { runs: { 'tools/readme.test.js': { status: 0, stdout: 'ok' } }, exists: ['tools/readme.test.js'] });
assert.equal(agent.act({ kind: 'fix_readme_truth', context: 'README.md' }, { env: readmeAlreadyOk }).ok, true);

const englishDir = copyRepo();
cleanups.push(englishDir);
fs.appendFileSync(path.join(englishDir, 'README.md'), '\nla ventana esta aqui\n');
const englishObs = agent.observe({ root: englishDir, ci: false, tests: false });
const englishCheck = englishObs.checks.find((c) => c.name === 'english');
assert.equal(englishCheck.ok, false);
assert.match(englishCheck.detail, /^README\.md:\d+: non-English word/);
const englishDecided = agent.decide(englishObs, { env: agent.nodeEnv({ root: englishDir }) });
assert.ok(englishDecided.some((c) => c.kind === 'fix_english_copy' && c.context === 'README.md'));
const englishAct = agent.act({ kind: 'fix_english_copy', context: 'README.md' }, { root: englishDir });
assert.equal(englishAct.ok, false);
assert.match(englishAct.detail, /manual translation needed: README\.md:\d+: non-English word/);
assert.match(agent.act({ kind: 'fix_english_copy', context: 'README.md' }, { env: fakeNodeEnv({}) }).detail, /check-english\.js is missing/);
const commentFailEnv = fakeNodeEnv({ 'tools/check-english.js': '' }, { exists: ['tools/check-english.js', 'tools/english-comments.test.js'], runs: { 'tools/check-english.js': { status: 0, stdout: 'ok' }, 'tools/english-comments.test.js': { status: 1, stderr: 'bad comment\n' } } });
assert.match(agent.act({ kind: 'fix_english_copy', context: 'docs' }, { env: commentFailEnv }).detail, /manual comment fix needed: bad comment/);
const englishOkEnv = fakeNodeEnv({ 'tools/check-english.js': '', 'tools/english-comments.test.js': '' }, { exists: ['tools/check-english.js', 'tools/english-comments.test.js'], runs: { 'tools/check-english.js': { status: 0, stdout: 'ok' }, 'tools/english-comments.test.js': { status: 0, stdout: 'ok' } } });
assert.equal(agent.act({ kind: 'fix_english_copy', context: 'docs' }, { env: englishOkEnv }).ok, true);
const englishOneFailEnv = fakeNodeEnv({ 'tools/check-english.js': '' }, { exists: ['tools/check-english.js'], runs: { 'tools/check-english.js': { status: 1, stderr: 'README.md:2: non-English word\n' } } });
assert.match(agent.act({ kind: 'fix_english_copy', context: 'docs' }, { env: englishOneFailEnv }).detail, /manual translation needed/);

// ---- direct action tests: checksums, rebuild, tools check, failing tests --
const sumDir = copyRepo();
cleanups.push(sumDir);
const sumPath = path.join(sumDir, 'SHA256SUMS.txt');
const sumBefore = fs.readFileSync(sumPath, 'utf8');
fs.writeFileSync(sumPath, sumBefore.replace(/^[0-9a-f]{64}  discord-quest-completer\.js$/m, '0'.repeat(64) + '  discord-quest-completer.js'));
const sumObs = agent.observe({ root: sumDir, ci: false, tests: false });
assert.equal(sumObs.checks.find((c) => c.name === 'checksums').ok, false);
const sumDry = agent.act({ kind: 'refresh_checksums', context: 'SHA256SUMS.txt' }, { root: sumDir, dryRun: true });
assert.equal(sumDry.ok, true);
assert.equal(sumDry.wouldChange, true);
assert.match(fs.readFileSync(sumPath, 'utf8'), /^0{64}/m);
const sumFixed = agent.act({ kind: 'refresh_checksums', context: 'SHA256SUMS.txt' }, { root: sumDir });
assert.equal(sumFixed.ok, true);
assert.equal(sumFixed.changed, true);
assert.equal(fs.readFileSync(sumPath, 'utf8'), sumBefore);
assert.equal(agent.act({ kind: 'refresh_checksums', context: 'SHA256SUMS.txt' }, { root: sumDir }).changed, false);
fs.rmSync(sumPath);
const sumCreated = agent.act({ kind: 'refresh_checksums', context: 'SHA256SUMS.txt' }, { root: sumDir });
assert.equal(sumCreated.ok, true);
assert.equal(sumCreated.changed, true);
assert.equal(fs.readFileSync(sumPath, 'utf8').trim().split('\n').length, 2);
const sumMissingFile = copyRepo();
cleanups.push(sumMissingFile);
fs.rmSync(path.join(sumMissingFile, 'discord-quest-completer.user.js'));
assert.match(agent.act({ kind: 'refresh_checksums', context: 'SHA256SUMS.txt' }, { root: sumMissingFile }).detail, /discord-quest-completer\.user\.js is missing/);
assert.equal(agent.act({ kind: 'refresh_checksums', context: 'SHA256SUMS.txt' }, { env: agent.browserEnv({ storage: makeStorage(), version: '4.64.0' }) }).ok, false);

const buildDir = copyRepo();
cleanups.push(buildDir);
const buildSrc = path.join(buildDir, 'src', '10-setup.js');
fs.writeFileSync(buildSrc, fs.readFileSync(buildSrc, 'utf8').replace('VIDEO_MIN_MS = 7000', 'VIDEO_MIN_MS = 7001'));
const buildDry = agent.act({ kind: 'rebuild_artifacts', context: 'artifacts' }, { root: buildDir, dryRun: true });
assert.equal(buildDry.ok, true);
assert.equal(buildDry.wouldChange, true);
assert.match(fs.readFileSync(path.join(buildDir, 'discord-quest-completer.js'), 'utf8'), /VIDEO_MIN_MS = 7000/, 'dry run leaves the artifact alone');
const buildFixed = agent.act({ kind: 'rebuild_artifacts', context: 'artifacts' }, { root: buildDir });
assert.equal(buildFixed.ok, true);
assert.equal(buildFixed.changed, true);
assert.match(fs.readFileSync(path.join(buildDir, 'discord-quest-completer.js'), 'utf8'), /VIDEO_MIN_MS = 7001/);
assert.equal(agent.act({ kind: 'rebuild_artifacts', context: 'artifacts' }, { root: buildDir }).changed, false);
const rebuildNoTools = fakeNodeEnv({});
assert.match(agent.act({ kind: 'rebuild_artifacts', context: 'artifacts' }, { env: rebuildNoTools }).detail, /build tools are missing/);
const rebuildBrowser = fakeNodeEnv({}, { node: false, exists: ['tools/build.js', 'tools/build-userscript.js'] });
assert.match(agent.act({ kind: 'rebuild_artifacts', context: 'artifacts' }, { env: rebuildBrowser }).detail, /CLI/);
const buildFail = fakeNodeEnv({ 'tools/build.js': '', 'tools/build-userscript.js': '' }, { exists: ['tools/build.js', 'tools/build-userscript.js'], runs: { 'tools/build.js': { status: 1, stderr: 'build failed hard\n' } } });
assert.match(agent.act({ kind: 'rebuild_artifacts', context: 'artifacts' }, { env: buildFail }).detail, /build failed: build failed hard/);
const userBuildFail = fakeNodeEnv({ 'tools/build.js': '', 'tools/build-userscript.js': '' }, { exists: ['tools/build.js', 'tools/build-userscript.js'], runs: { 'tools/build.js': { status: 0, stdout: 'ok' }, 'tools/build-userscript.js': { status: 1, stderr: 'userscript broke\n' } } });
assert.match(agent.act({ kind: 'rebuild_artifacts', context: 'artifacts' }, { env: userBuildFail }).detail, /userscript build failed: userscript broke/);

const checkDir = copyRepo();
cleanups.push(checkDir);
const checkSrc = path.join(checkDir, 'src', '10-setup.js');
fs.writeFileSync(checkSrc, fs.readFileSync(checkSrc, 'utf8').replace('VIDEO_MIN_MS = 7000', 'VIDEO_MIN_MS = 7002'));
const repairCheck = agent.act({ kind: 'repair_tools_check', context: 'tools/check.js' }, { root: checkDir });
assert.equal(repairCheck.ok, true);
assert.equal(repairCheck.changed, true);
assert.match(repairCheck.detail, /tools\/check\.js passes/);
assert.equal(agent.act({ kind: 'repair_tools_check', context: 'tools/check.js' }, { root: checkDir }).ok, true);
assert.match(agent.act({ kind: 'repair_tools_check', context: 'tools/check.js' }, { env: fakeNodeEnv({}) }).detail, /tools\/check\.js is missing/);
const repairCheckFail = fakeNodeEnv({ 'tools/check.js': '' }, { exists: ['tools/check.js'], runs: { 'tools/check.js': { status: 1, stderr: 'check     fail  regression: missing needle\n' } } });
assert.match(agent.act({ kind: 'repair_tools_check', context: 'tools/check.js' }, { env: repairCheckFail }).detail, /regression: missing needle/);
const repairCheckStillFail = fakeNodeEnv({ 'tools/check.js': '', 'tools/build.js': '', 'tools/build-userscript.js': '' }, { exists: ['tools/check.js', 'tools/build.js', 'tools/build-userscript.js'], runs: { 'tools/check.js': { status: 1, stderr: 'check     fail  the artifact is out of sync with src/\n' }, 'tools/build.js': { status: 0 }, 'tools/build-userscript.js': { status: 0 }, 'tools/build.js --check': { status: 1 }, 'tools/build-userscript.js --check': { status: 1 } } });
const stillFail = agent.act({ kind: 'repair_tools_check', context: 'tools/check.js' }, { env: repairCheckStillFail });
assert.equal(stillFail.ok, false);
assert.match(stillFail.detail, /out of sync/);
const repairCheckDry = agent.act({ kind: 'repair_tools_check', context: 'tools/check.js' }, { env: repairCheckStillFail, dryRun: true });
assert.equal(repairCheckDry.ok, true);
assert.equal(repairCheckDry.wouldChange, true);
const repairCheckDryInSync = fakeNodeEnv({ 'tools/check.js': '', 'tools/build.js': '', 'tools/build-userscript.js': '' }, { exists: ['tools/check.js', 'tools/build.js', 'tools/build-userscript.js'], runs: { 'tools/check.js': { status: 1, stderr: 'check     fail  the artifact is out of sync with src/\n' }, 'tools/build.js --check': { status: 0 }, 'tools/build-userscript.js --check': { status: 0 } } });
assert.equal(agent.act({ kind: 'repair_tools_check', context: 'tools/check.js' }, { env: repairCheckDryInSync, dryRun: true }).wouldChange, false);

const testsActEnv = (runs) => fakeNodeEnv({ 'tools/panel-remount.test.js': '' }, { exists: ['tools/panel-remount.test.js'], runs });
assert.match(agent.act({ kind: 'fix_failing_tests', context: 'tools/panel-remount.test.js' }, { env: testsActEnv({ 'tools/panel-remount.test.js': { status: 0, stdout: 'ℹ tests 2\nℹ pass 2\nℹ fail 0\n' } }) }).detail, /tests pass \(2\/2\)/);
const testsFailAct = agent.act({ kind: 'fix_failing_tests', context: 'tools/panel-remount.test.js' }, { env: testsActEnv({ 'tools/panel-remount.test.js': { status: 1, stdout: 'ℹ tests 2\nℹ pass 1\nℹ fail 1\n', stderr: 'boom\n' } }) });
assert.equal(testsFailAct.ok, false);
assert.match(testsFailAct.detail, /test failure: 1 of 2 failed/);
assert.equal(agent.act({ kind: 'fix_failing_tests', context: 'x' }, { env: fakeNodeEnv({}) }).ok, false);
assert.equal(agent.act({ kind: 'fix_failing_tests', context: 'x' }, { env: fakeNodeEnv({}, { node: false }) }).ok, false);

const storageBrowser = agent.browserEnv({ storage: throwingStorage, version: '4.64.0' });
assert.equal(agent.act({ kind: 'repair_storage', context: 'localStorage' }, { env: storageBrowser }).ok, false);
assert.equal(agent.act({ kind: 'repair_storage', context: 'localStorage' }, { env: agent.browserEnv({ storage: makeStorage(), version: '4.64.0' }) }).ok, true);

// Act guard branches: no candidate, unknown kind and a thrown action.
assert.equal(agent.act(null, { env: happyEnv }).ok, false);
assert.match(agent.act({ kind: 'made_up', context: 'x' }, { env: happyEnv }).detail, /unknown action: made_up/);
const throwEnv = fakeNodeEnv({ 'tools/build.js': '', 'tools/build-userscript.js': '' }, { exists: ['tools/build.js', 'tools/build-userscript.js'], throwRun: true });
assert.match(agent.act({ kind: 'rebuild_artifacts', context: 'artifacts' }, { env: throwEnv }).detail, /spawn failed/);
const writeThrowEnv = fakeNodeEnv({ 'docs/PANEL-MAP.md': '| `#x` | a | `foo()` | `src/a.js:2` | `b.js:2` |', 'src/a.js': 'function foo() {}', 'b.js': 'function foo() {}' }, { throwWrite: true });
assert.match(agent.act({ kind: 'refresh_panel_map', context: 'docs/PANEL-MAP.md' }, { env: writeThrowEnv }).detail, /disk full/);

// ---- browser cycle: blocked actions, memory repair and panel line ---------
const probeFailStorage = makeStorage();
const probeSet = probeFailStorage.setItem, probeRemove = probeFailStorage.removeItem;
probeFailStorage.setItem = (key, value) => { if (key === 'dqc-agent-probe') throw new Error('probe blocked'); probeSet(key, value); };
probeFailStorage.removeItem = (key) => { if (key === 'dqc-agent-probe') throw new Error('probe blocked'); probeRemove(key); };
const blockedBrowserEnv = agent.browserEnv({ storage: probeFailStorage, version: '4.64.0' });
const b1 = agent.run_cycle({ env: blockedBrowserEnv, ts: '2026-12-29T23:30:00Z' });
assert.equal(b1.chosen.kind, 'repair_storage');
assert.equal(b1.result.ok, false);
assert.equal(b1.report_line, 'agent: repair panel storage · hit rate 0% (0/1) · 0 blocked');
const b2 = agent.run_cycle({ env: blockedBrowserEnv, ts: '2026-12-29T23:31:00Z' });
assert.equal(b2.chosen.kind, 'repair_storage');
assert.equal(b2.memory.blocked.length, 1);
assert.equal(b2.memory.blocked[0].failures, 2);
assert.equal(b2.report_line, 'agent: repair panel storage · hit rate 0% (0/2) · 1 blocked');
const b3 = agent.run_cycle({ env: blockedBrowserEnv, ts: '2026-12-29T23:32:00Z' });
assert.equal(b3.chosen, null, 'the blocked storage action is skipped');
assert.deepEqual(b3.skipped, ['repair_storage:localStorage']);
assert.equal(b3.report_line, 'agent: nothing to do · hit rate 0% (0/2) · 1 blocked');
const b4 = agent.run_cycle({ env: blockedBrowserEnv, ts: '2026-12-29T23:33:00Z' });
assert.equal(b4.chosen, null);
assert.equal(b4.memory.tries, 2, 'a skipped cycle does not add a try');
const deadStorage = agent.browserEnv({ storage: makeStorage({}, true), version: '4.64.0' });
const dead = agent.run_cycle({ env: deadStorage, ts: '2026-12-29T23:34:00Z' });
assert.equal(dead.chosen.kind, 'repair_storage');
assert.equal(dead.result.ok, false);
assert.equal(dead.memory.tries, 1, 'a blocked storage still reports the cycle outcome');

const browserStorage = makeStorage();
const browserCycleEnv = agent.browserEnv({ storage: browserStorage, version: '4.64.0' });
const bDry = agent.run_cycle({ env: browserCycleEnv, dryRun: true, ts: '2026-12-29T23:35:00Z' });
assert.equal(bDry.chosen.kind, 'repair_memory');
assert.equal(bDry.result.ok, true);
assert.equal(bDry.result.changed, false);
assert.equal(bDry.result.wouldChange, true);
assert.equal(browserStorage.map.size, 0, 'dry run leaves browser memory alone');
const bReal = agent.run_cycle({ env: browserCycleEnv, ts: '2026-12-29T23:36:00Z' });
assert.equal(bReal.chosen.kind, 'repair_memory');
assert.equal(bReal.result.ok, true);
assert.equal(bReal.result.changed, true);
assert.equal(bReal.memory.hit_rate, 1);
assert.equal(bReal.report_line, 'agent: repair agent memory · hit rate 100% (1/1) · 0 blocked');
assert.equal(JSON.parse(browserStorage.map.get('dqc-agent-memory')).stats.repair_memory.wins, 1);
const bAgain = agent.run_cycle({ env: browserCycleEnv, ts: '2026-12-29T23:37:00Z' });
assert.equal(bAgain.chosen, null);
assert.equal(bAgain.report_line, 'agent: nothing to do · hit rate 100% (1/1) · 0 blocked');
const bStatus = agent.status({ env: browserCycleEnv });
assert.equal(bStatus.hit_rate, 1);
assert.equal(bStatus.memory, 'dqc-agent-memory');

// ---- panel line: style, light theme, click and keyboard -------------------
const fixtureMemory = {
  version: 1,
  stats: { refresh_checksums: { wins: 4, losses: 2, tries: 6, last: '2026-12-29T20:00:00Z' } },
  blocked: [{ kind: 'fix_english_copy', context: 'README.md', failures: 2, since: '2026-12-29T19:00:00Z' }],
  history: [{ ts: '2026-12-29T20:00:00Z', kind: 'refresh_checksums', context: 'SHA256SUMS.txt', score: 0.5, ok: true, detail: 'refreshed SHA256SUMS.txt' }]
};
const panel = loadPanel(QUESTS, { store: { 'dqc-agent-memory': JSON.stringify(fixtureMemory), 'dqc-theme': 'light' } });
const panelBox = panel.document.querySelector('[data-agent]');
assert.ok(panelBox, 'the footer has the agent line');
assert.equal(panelBox.id, 'dqc-agent');
assert.equal(panelBox.getAttribute('role'), 'status');
assert.equal(panelBox.getAttribute('aria-live'), 'polite');
assert.equal(panelBox.getAttribute('tabindex'), '0');
assert.equal(panelBox.textContent, 'agent: refresh checksums · hit rate 67% (4/6) · 1 blocked');
assert.equal(panelBox.getAttribute('data-agent-state'), 'blocked');
assert.match(panelBox.getAttribute('title'), /1 blocked/);
assert.match(panelBox.getAttribute('aria-label'), /^agent: refresh checksums · hit rate 67% \(4\/6\) · 1 blocked\. Repo agent\. Activate to run a cycle\.$/);
assert.equal(panel.document.querySelector('#dqc-panel').getAttribute('data-theme'), 'light');
const panelCss = panel.document.head.children.find((node) => node.tagName === 'STYLE').textContent;
assert.ok(panelCss.includes('.dqc-agent{'), 'the agent line has its own style');
assert.ok(panelCss.includes('#dqc-panel[data-theme=light] .dqc-agent{'), 'the agent line has light theme colours');
assert.ok(panelCss.includes('.dqc-agent[data-agent-state=blocked]'), 'the blocked state is styled');
assert.ok(panelCss.includes('.dqc-agent[data-agent-state=ok]:before'), 'the ok state is styled');
assert.ok(panel.document.querySelector('#dqc-foot').innerHTML.includes('data-agent'), 'the agent line sits in the footer');
assert.equal(typeof panel.context.QuestCompleterAgent, 'object');
assert.equal(typeof panel.context.QuestCompleterAgent.run_cycle, 'function');
assert.equal(typeof panel.context.QuestCompleterAgent.observe, 'function');
panel.context.__dqc.stop();

const clickPanel = loadPanel(QUESTS, { store: { 'dqc-agent-memory': 'not json' } });
const clickBox = clickPanel.document.querySelector('[data-agent]');
assert.equal(clickBox.textContent, 'agent: nothing to do · hit rate 0% (0/0) · 0 blocked');
assert.equal(clickBox.getAttribute('data-agent-state'), 'idle');
clickBox.click();
assert.equal(clickBox.textContent, 'agent: repair agent memory · hit rate 100% (1/1) · 0 blocked');
assert.equal(clickBox.getAttribute('data-agent-state'), 'ok');
assert.ok(clickPanel.api.state.lines.some((line) => line.text === 'agent: repair agent memory · hit rate 100% (1/1) · 0 blocked'), 'the click logs the report line');
const storedMemory = JSON.parse(clickPanel.context.localStorage.getItem('dqc-agent-memory'));
assert.equal(storedMemory.version, 1);
assert.equal(storedMemory.stats.repair_memory.wins, 1);
assert.equal(storedMemory.history.length, 1);
clickBox.click();
assert.equal(clickBox.textContent, 'agent: repair agent memory · hit rate 100% (1/1) · 0 blocked');
const keyHandlers = clickBox.listeners.get('keydown') || [];
assert.ok(keyHandlers.length >= 1, 'the agent line handles the keyboard');
let prevented = false;
keyHandlers[0]({ key: 'Enter', preventDefault() { prevented = true; } });
assert.equal(prevented, true);
keyHandlers[0]({ key: ' ', preventDefault() {} });
keyHandlers[0]({ key: 'a', preventDefault() {} });
clickPanel.context.__dqc.stop();

const warnPanel = loadPanel(QUESTS, { store: { 'dqc-agent-memory': JSON.stringify({ version: 1, stats: { fix_docs_round: { wins: 0, losses: 2, tries: 2, last: 't' } }, blocked: [], history: [{ ts: 't', kind: 'fix_docs_round', context: 'docs', score: 0.3, ok: false, detail: 'x' }] }) } });
const warnBox = warnPanel.document.querySelector('[data-agent]');
assert.equal(warnBox.textContent, 'agent: fix round docs · hit rate 0% (0/2) · 0 blocked');
assert.equal(warnBox.getAttribute('data-agent-state'), 'warn');
warnPanel.context.__dqc.stop();

const userPanel = loadPanel(QUESTS, { sourceText: read('discord-quest-completer.user.js'), filename: 'discord-quest-completer.user.js' });
assert.ok(userPanel.document.querySelector('[data-agent]'), 'the userscript carries the agent line');
assert.equal(typeof userPanel.context.QuestCompleterAgent, 'object');
assert.equal(userPanel.document.querySelector('[data-agent]').textContent, 'agent: nothing to do · hit rate 0% (0/0) · 0 blocked');
userPanel.context.__dqc.stop();

// ---- real repo checks and the real run cycle ------------------------------
const repoObs = agent.observe({ root, ci: false, tests: true, ts: '2026-12-29T23:40:00Z' });
assert.equal(repoObs.version, '4.64.0');
assert.ok(repoObs.tests.total >= 1, 'real tests ran');
assert.equal(repoObs.tests.failed, 0);
assert.equal(repoObs.tests.passed, repoObs.tests.total);
assert.match(repoObs.tests.command, /panel-remount\.test\.js/);
for (const name of ['version_sync', 'build_fresh', 'tools_check', 'english', 'readme_truth', 'checksums', 'docs', 'panel_map', 'check_tests', 'check_dupes', 'workflow_pins', 'lock_meta', 'lock_deps', 'memory']) {
  const check = repoObs.checks.find((c) => c.name === name);
  assert.ok(check, 'real check ' + name + ' exists');
  assert.equal(check.ok, true, 'real check ' + name + ' passes: ' + check.detail);
}
assert.deepEqual(repoObs.errors, []);
assert.equal(repoObs.ci.state, 'unknown');
assert.ok(repoObs.ci.workflows.includes('check'));
assert.ok(repoObs.deps.pinned >= 1);
assert.equal(repoObs.deps.missing, 0);
assert.equal(repoObs.deps.outdated, 0);

const realMemoryDir = tmp('dqc-agent-realmem-');
cleanups.push(realMemoryDir);
const realMemoryPath = path.join(realMemoryDir, 'memory.json');
const realRun1 = agent.run_cycle({ root, memoryPath: realMemoryPath, ci: false, tests: false, ts: '2026-12-29T23:41:00Z' });
assert.equal(realRun1.chosen.kind, 'repair_memory');
assert.equal(realRun1.result.ok, true);
assert.equal(realRun1.result.changed, true);
assert.equal(realRun1.report_line, 'agent: repair agent memory · hit rate 100% (1/1) · 0 blocked');
assert.ok(fs.existsSync(realMemoryPath), 'the real cycle writes the memory file');
assert.equal(JSON.parse(fs.readFileSync(realMemoryPath, 'utf8')).stats.repair_memory.wins, 1);
const realRun2 = agent.run_cycle({ root, memoryPath: realMemoryPath, ci: false, tests: false, ts: '2026-12-29T23:42:00Z' });
assert.equal(realRun2.chosen, null, 'the real repo is clean after memory exists: ' + JSON.stringify(realRun2.observation.checks.filter((c) => !c.ok)));
assert.equal(realRun2.report_line, 'agent: nothing to do · hit rate 100% (1/1) · 0 blocked');
const realStatus = agent.status({ env: agent.nodeEnv({ root, memoryPath: realMemoryPath }) });
assert.equal(realStatus.hit_rate, 1);
assert.ok(realStatus.memory.endsWith('memory.json'));
const committedMemory = JSON.parse(read('.agent/memory.json'));
assert.equal(committedMemory.version, 1);
assert.ok(Array.isArray(committedMemory.history));
assert.ok(Array.isArray(committedMemory.blocked));
assert.ok(committedMemory.stats && typeof committedMemory.stats === 'object');
assert.ok(committedMemory.history.length <= 200);

// ---- CLI: run, dry-run, json, status, reset-memory and errors -------------
const cliDir = copyRepo();
cleanups.push(cliDir);
const cli = path.join(cliDir, 'tools', 'agent-cli.mjs');
const cliEnv = { ...process.env, DQC_AGENT_NO_CI: '1', DQC_AGENT_NO_TESTS: '1' };
const cliDry = runNode([cli, 'run', '--dry-run', '--json'], { cwd: cliDir, env: cliEnv });
assert.equal(cliDry.status, 0, cliDry.stderr);
const dryJson = JSON.parse(cliDry.stdout);
assert.equal(dryJson.dry_run, true);
assert.equal(dryJson.chosen.kind, 'repair_memory');
assert.equal(dryJson.observation.version, '4.64.0');
assert.ok(dryJson.observation.checks.length >= 9);
assert.equal(fs.existsSync(path.join(cliDir, '.agent', 'memory.json')), false, 'CLI dry run writes no memory');
const cliDryText = runNode([cli, 'run', '--dry-run'], { cwd: cliDir, env: cliEnv });
assert.equal(cliDryText.status, 0, cliDryText.stderr);
assert.match(cliDryText.stdout.split('\n')[0], /^agent: repair agent memory · hit rate 0% \(0\/0\) · 0 blocked$/);
assert.match(cliDryText.stdout, /chosen: repair agent memory/);
assert.match(cliDryText.stdout, /dry run: no files or memory were changed/);
const cliEmptyStatus = runNode([cli, 'status'], { cwd: cliDir, env: cliEnv });
assert.equal(cliEmptyStatus.status, 0, cliEmptyStatus.stderr);
assert.match(cliEmptyStatus.stdout, /no decisions yet · memory: \.agent\/memory\.json/);
const cliRun = runNode([cli, 'run', '--json'], { cwd: cliDir, env: cliEnv });
assert.equal(cliRun.status, 0, cliRun.stderr);
const runJson = JSON.parse(cliRun.stdout);
assert.equal(runJson.chosen.kind, 'repair_memory');
assert.equal(runJson.result.ok, true);
assert.equal(runJson.result.changed, true);
assert.equal(runJson.report_line, 'agent: repair agent memory · hit rate 100% (1/1) · 0 blocked');
assert.equal(runJson.memory.hit_rate, 1);
assert.ok(fs.existsSync(path.join(cliDir, '.agent', 'memory.json')));
const cliRunText = runNode([cli, 'run'], { cwd: cliDir, env: cliEnv });
assert.equal(cliRunText.status, 0, cliRunText.stderr);
assert.equal(cliRunText.stdout.split('\n')[0], 'agent: nothing to do · hit rate 100% (1/1) · 0 blocked');
assert.equal(cliRunText.stdout.trim(), 'agent: nothing to do · hit rate 100% (1/1) · 0 blocked');
const cliStatus = runNode([cli, 'status', '--json'], { cwd: cliDir, env: cliEnv });
assert.equal(cliStatus.status, 0, cliStatus.stderr);
const statusJson = JSON.parse(cliStatus.stdout);
assert.equal(statusJson.hit_rate, 1);
assert.equal(statusJson.wins, 1);
assert.equal(statusJson.tries, 1);
assert.equal(statusJson.per_kind.repair_memory.wins, 1);
assert.equal(statusJson.memory, '.agent/memory.json');
assert.equal(statusJson.report_line, 'agent: repair agent memory · hit rate 100% (1/1) · 0 blocked');
const cliStatusText = runNode([cli, 'status'], { cwd: cliDir, env: cliEnv });
assert.equal(cliStatusText.status, 0, cliStatusText.stderr);
assert.match(cliStatusText.stdout, /^agent: repair agent memory · hit rate 100% \(1\/1\) · 0 blocked\n/);
assert.match(cliStatusText.stdout, /repair_memory: 1 wins, 0 losses · rate 67%/);
assert.match(cliStatusText.stdout, /last: repair_memory \(\.agent\/memory\.json\) · ok · repaired memory: created \.agent\/memory\.json/);
const cliReset = runNode([cli, 'reset-memory', '--json'], { cwd: cliDir, env: cliEnv });
assert.equal(cliReset.status, 0, cliReset.stderr);
const resetJson = JSON.parse(cliReset.stdout);
assert.match(resetJson.archived, /^\.agent\/memory\.archive-.+\.json$/);
assert.equal(resetJson.memory, '.agent/memory.json');
assert.equal(resetJson.reset, true);
assert.ok(fs.existsSync(path.join(cliDir, resetJson.archived)), 'reset archives the old memory');
assert.equal(JSON.parse(fs.readFileSync(path.join(cliDir, resetJson.archived), 'utf8')).stats.repair_memory.wins, 1);
assert.deepEqual(JSON.parse(fs.readFileSync(path.join(cliDir, '.agent', 'memory.json'), 'utf8')), agent.memoryDefault());
const cliResetText = runNode([cli, 'reset-memory'], { cwd: cliDir, env: cliEnv });
assert.equal(cliResetText.status, 0, cliResetText.stderr);
assert.match(cliResetText.stdout, /memory archived to \.agent\/memory\.archive-/);
assert.match(cliResetText.stdout, /agent memory reset · \.agent\/memory\.json/);
fs.rmSync(path.join(cliDir, '.agent'), { recursive: true, force: true });
const cliResetFresh = runNode([cli, 'reset-memory'], { cwd: cliDir, env: cliEnv });
assert.equal(cliResetFresh.status, 0, cliResetFresh.stderr);
assert.equal(cliResetFresh.stdout.trim(), 'agent memory reset · .agent/memory.json');
assert.ok(fs.existsSync(path.join(cliDir, '.agent', 'memory.json')));
const cliHelp = runNode([cli, '--help'], { cwd: cliDir, env: cliEnv });
assert.equal(cliHelp.status, 0, cliHelp.stderr);
assert.match(cliHelp.stdout, /usage: node tools\/agent-cli\.mjs <command>/);
assert.match(cliHelp.stdout, /run \[--dry-run\] \[--json\]/);
assert.match(cliHelp.stdout, /status \[--json\]/);
assert.match(cliHelp.stdout, /reset-memory/);
assert.equal(runNode([cli, 'help'], { cwd: cliDir, env: cliEnv }).status, 0);
const cliBad = runNode([cli, 'explode'], { cwd: cliDir, env: cliEnv });
assert.equal(cliBad.status, 2);
assert.match(cliBad.stderr, /unknown command "explode"/);

// CLI real fix: break the setup version in the temp repo, run the CLI and see the pin fixed.
const cliSetup = path.join(cliDir, 'src', '10-setup.js');
fs.writeFileSync(cliSetup, fs.readFileSync(cliSetup, 'utf8').replace("const VERSION = '4.64.0';", "const VERSION = '" + oldVersion + "';"));
const cliFix = runNode([cli, 'run', '--json'], { cwd: cliDir, env: cliEnv });
assert.equal(cliFix.status, 0, cliFix.stderr);
const fixJson = JSON.parse(cliFix.stdout);
assert.equal(fixJson.chosen.kind, 'sync_version_pin');
assert.equal(fixJson.chosen.context, 'src/10-setup.js');
assert.equal(fixJson.result.ok, true);
assert.equal(fixJson.result.changed, true);
assert.match(fs.readFileSync(cliSetup, 'utf8'), /VERSION = '4.64.0'/);
const cliStatusAfter = runNode([cli, 'status', '--json'], { cwd: cliDir, env: cliEnv });
assert.equal(JSON.parse(cliStatusAfter.stdout).per_kind.sync_version_pin.wins, 1);

// CLI edge path: an invalid memory file and an empty repo still report cleanly.
const cliBrokenDir = tmp('dqc-agent-cli-broken-');
cleanups.push(cliBrokenDir);
fs.mkdirSync(path.join(cliBrokenDir, 'src'), { recursive: true });
fs.mkdirSync(path.join(cliBrokenDir, 'tools'), { recursive: true });
fs.copyFileSync(path.join(root, 'src', 'agent.js'), path.join(cliBrokenDir, 'src', 'agent.js'));
fs.copyFileSync(path.join(root, 'tools', 'agent-cli.mjs'), path.join(cliBrokenDir, 'tools', 'agent-cli.mjs'));
fs.writeFileSync(path.join(cliBrokenDir, 'package.json'), JSON.stringify({ name: 'discord-quest-completer', version: '4.64.0' }));
const cliBroken = runNode([path.join(cliBrokenDir, 'tools', 'agent-cli.mjs'), 'status', '--json'], { cwd: cliBrokenDir, env: cliEnv });
assert.equal(cliBroken.status, 0, cliBroken.stderr);
const brokenStatus = JSON.parse(cliBroken.stdout);
assert.equal(brokenStatus.hit_rate, 0);
assert.equal(brokenStatus.report_line, 'agent: nothing to do · hit rate 0% (0/0) · 0 blocked');
fs.mkdirSync(path.join(cliBrokenDir, '.agent'), { recursive: true });
fs.writeFileSync(path.join(cliBrokenDir, '.agent', 'memory.json'), 'bad');
const cliBrokenRun = runNode([path.join(cliBrokenDir, 'tools', 'agent-cli.mjs'), 'run', '--dry-run'], { cwd: cliBrokenDir, env: cliEnv });
assert.equal(cliBrokenRun.status, 0, cliBrokenRun.stderr);
assert.equal(cliBrokenRun.stdout.split(String.fromCharCode(10))[0], 'agent: repair agent memory · hit rate 0% (0/0) · 0 blocked');
assert.equal(fs.readFileSync(path.join(cliBrokenDir, '.agent', 'memory.json'), 'utf8'), 'bad');

console.log('round458: repo agent core, CLI, panel line and learning loop pass');
