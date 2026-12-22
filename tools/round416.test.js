'use strict';

// 4.16.0: expiring-quest alert, local quest history, auto-claim, and a robust
// update download (API first, raw fallback, resume/retry, SHA-256 check).
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'discord-quest-completer.js'), 'utf8');
const panel = fs.readFileSync(path.join(root, 'src', '30-panel.js'), 'utf8');
const lanes = fs.readFileSync(path.join(root, 'src', '45-work-lanes.js'), 'utf8');
const work = fs.readFileSync(path.join(root, 'src', '40-work.js'), 'utf8');

function grab(name) {
  let at = source.indexOf('function ' + name + '(');
  assert.ok(at >= 0, 'missing ' + name);
  if (source.slice(at - 6, at) === 'async ') at -= 6;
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

// ---- expiringAlert ----
const { expiringAlert } = vm.runInNewContext(
  grab('expiryRows') + '\n' + grab('expiringAlert') + '\n;({ expiringAlert });',
  { Date, Math, taskOf: (quest) => quest.task },
);
const HOUR = 36e5;
const now = 1_800_000_000_000;
const quest = (id, ms, extra) => Object.assign({
  id,
  task: { name: 'Quest ' + id },
  config: { expiresAt: new Date(now + ms).toISOString() },
}, extra || {});

assert.equal(expiringAlert([], new Set(), now), null, 'no quests, no alert');
assert.equal(expiringAlert([quest('a', 48 * HOUR)], new Set(), now), null, 'a quest two days away does not alert');
const one = expiringAlert([quest('a', 6 * HOUR + 10 * 60000)], new Set(), now);
assert.equal(one.id, 'a');
assert.equal(one.count, 1);
assert.equal(one.text, 'Quest a ends in 6h 10m', 'the alert names the quest and the time');
assert.equal(one.soon, false, 'six hours is not urgent');
const short = expiringAlert([quest('b', 40 * 60000)], new Set(), now);
assert.equal(short.text, 'Quest b ends in 40m', 'minutes only under one hour');
assert.equal(short.soon, true, 'under one hour marks the alert as soon');
assert.equal(expiringAlert([quest('a', 6 * HOUR)], new Set(['a']), now), null, 'a quest already alerted stays quiet');
const two = expiringAlert([quest('old', 6 * HOUR), quest('new', 9 * HOUR)], new Set(['old']), now);
assert.equal(two.id, 'new', 'the next unseen quest is the alert');
assert.deepEqual(Array.from(two.ids), ['new'], 'only unseen quests are listed');
const done = expiringAlert([quest('c', 2 * HOUR, { userStatus: { completedAt: new Date(now - 60000).toISOString() } })], new Set(), now);
assert.equal(done, null, 'a completed quest does not alert');
const long = quest('long', 5 * HOUR);
long.task = { name: 'A very long quest name that should be cut short' };
assert.match(expiringAlert([long], new Set(), now).text, /^A very long quest name that… ends in 5h 0m$/, 'a long name is cut on a word boundary');

// ---- historyLine ----
const { historyLine } = vm.runInNewContext(grab('historyLine') + '\n;({ historyLine });', {});
assert.equal(historyLine([]), 'history empty', 'no history reads empty');
assert.equal(historyLine(null), 'history empty', 'junk reads empty');
assert.equal(historyLine([{ id: 'a', name: 'One', orbs: 10 }]), 'history 1 quest · 10 orbs', 'one quest is singular');
assert.equal(
  historyLine([{ id: 'a', name: 'One', orbs: 1500 }, { id: 'b', name: 'Two', orbs: 1950 }, { id: 'c', name: 'bad' }]),
  'history 3 quests · 3,450 orbs',
  'orbs add up with thousands separators and junk entries stay in with zero',
);

// ---- sumFor ----
const { sumFor } = vm.runInNewContext(grab('sumFor') + '\n;({ sumFor });', {});
const SUMS = '3e9f2984cd0df5be029cc9d66a99e6be8db1f3cf750ffe58d0d7053e2b22abef  discord-quest-completer.js\nec0e8bf258b82577388c3d2528e0bbd083f9b5b7b8b2d9a10099010786e1d113  discord-quest-completer.user.js\n';
assert.equal(sumFor(SUMS, 'discord-quest-completer.user.js'), 'ec0e8bf258b82577388c3d2528e0bbd083f9b5b7b8b2d9a10099010786e1d113', 'reads the two-space format');
assert.equal(sumFor('abc  *discord-quest-completer.user.js\n', 'discord-quest-completer.user.js'), 'abc', 'reads the star format');
assert.equal(sumFor(SUMS, 'missing.js'), '', 'a missing file gives an empty hash');
assert.equal(sumFor('', 'x'), '', 'empty sums give an empty hash');

// ---- fetchUserScript: retries, resume, final failure ----
function makeFetcher(responses) {
  const calls = [];
  const fetchStub = async (url, options) => {
    calls.push({ url, headers: (options && options.headers) || {} });
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return next;
  };
  const sandbox = {
    fetch: fetchStub,
    Uint8Array,
    TextDecoder,
    setTimeout,
    Math,
    crypto: crypto.webcrypto,
    sleep: async () => {},
  };
  const body = grab('fetchUserScript') + '\n' + grab('sha256Hex') + '\n;({ fetchUserScript, sha256Hex });';
  const api = vm.runInNewContext(body, sandbox, { filename: 'update.js' });
  return { api, calls };
}
const textOf = (bytes) => Buffer.from(bytes).toString('utf8');
(async () => {
  // Retry after a thrown network error, then a full 200 response.
  const payload = '// ==UserScript==\n// @version 4.16.0\n';
  const r1 = makeFetcher([
    new Error('socket hang up'),
    { ok: true, status: 200, headers: new Map([['content-length', String(Buffer.byteLength(payload))]]), arrayBuffer: async () => Buffer.from(payload) },
  ]);
  const bytes1 = await r1.api.fetchUserScript('https://example.test/user.js');
  assert.equal(textOf(bytes1), payload, 'the second attempt returns the full text');
  assert.equal(r1.calls.length, 2, 'one failed attempt and one good one');

  // A short 200 read resumes with a Range header and joins the parts.
  const r2 = makeFetcher([
    { ok: true, status: 200, headers: new Map([['content-length', '6']]), arrayBuffer: async () => Buffer.from('abc') },
    { ok: true, status: 206, headers: new Map([['content-length', '3']]), arrayBuffer: async () => Buffer.from('def') },
  ]);
  const bytes2 = await r2.api.fetchUserScript('https://example.test/user.js');
  assert.equal(textOf(bytes2), 'abcdef', 'a short read resumes from the last byte');
  assert.equal(r2.calls[1].headers.Range, 'bytes=3-', 'the resume asks for the remaining bytes');

  // Three failures reject with the last error.
  const r3 = makeFetcher([new Error('a'), new Error('b'), new Error('c')]);
  await assert.rejects(() => r3.api.fetchUserScript('https://example.test/user.js'), /c$/, 'three failures reject');
  assert.equal(r3.calls.length, 3, 'the download stops after three attempts');

  // The hash of the downloaded bytes matches the sums line.
  const digest = crypto.createHash('sha256').update(payload).digest('hex');
  const { api: hashApi } = makeFetcher([]);
  assert.equal(await hashApi.sha256Hex(Buffer.from(payload)), digest, 'sha256Hex matches node crypto');

  // ---- source contract ----
  assert.match(lanes, /api\.github\.com\/repos\/ezurinho\/discord-quest-completer\/releases\/latest/, 'the update check reads the GitHub API first');
  assert.match(lanes, /UPDATE_RAW \+ UPDATE_USER/, 'the raw file on main is the fallback');
  assert.match(lanes, /fetchUserScript\(url\)/, 'the download uses the retry/resume helper');
  assert.match(lanes, /SHA256SUMS\.txt/, 'the sum file is read before applying');
  assert.match(lanes, /sha256Hex\(bytes\)/, 'the hash is checked before applying');
  assert.ok(!lanes.includes('new Function'), 'a verified download is never executed in place');
  assert.match(lanes, /navigator\.clipboard\.writeText\(text\)/, 'a verified download is copied to the clipboard');
  assert.match(lanes, /assetInfo\.digest/, 'the release asset digest is the first checksum source');
  assert.match(lanes, /histAdd\(quest\.id, name, orbsOf\(quest\)\)/, 'a claimed quest lands in the history');
  assert.match(lanes, /const autoClaimTried = new Set\(\);/, 'auto-claim remembers what it tried');
  assert.match(panel, /id="dqc-upd-get"[^>]*>download &amp; verify<\/a>/, 'the update note carries the download link');
  assert.match(panel, /data-history role="status"/, 'the footer carries the history line');
  assert.match(panel, /#dqc-deadline\[data-alert=\\"1\\"\]\{color:#f59e0b\}/, 'the deadline turns amber when a quest is about to expire');
  assert.match(panel, /querySelector\('#dqc-upd-get'\)/, 'the download link is wired');
  assert.match(work, /expiringAlert\(state\.quests, state\.expiringSeen, Date\.now\(\)\)/, 'the render raises the expiring alert');
  assert.match(work, /historyLine\(histLoad\(\)\)/, 'the render paints the history line');
  assert.match(work, /state\.autoClaimPrimed/, 'auto-claim only fires for quests that turn ready during the run');
  assert.ok(panel.includes(':not([data-history])'), 'Simple mode keeps the history line in the footer');

  console.log('round 416: expiring alert, history line, sum parser, resume/retry download, source contract');
})().catch((err) => { console.error(err); process.exit(1); });
