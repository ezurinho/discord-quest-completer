'use strict';

// 4.20.0: the quest reader against the real https://discord.com/quest-home API.
// GET /quests/@me answers { quests, excluded_quests, quest_enrollment_blocked_until }
// and every quest carries its progression in the top-level `user_status`
// (snake_case: completed_at, claimed_at, claimed_tier, orb_quantity_claimed,
// assignment_method). The panel must tell "read, 0 quests" apart from
// "could not read" instead of showing 0 pending on a failed request.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'src', '20-client.js'), 'utf8');
const work = fs.readFileSync(path.join(root, 'src', '40-work.js'), 'utf8');
const lanes = fs.readFileSync(path.join(root, 'src', '50-lanes.js'), 'utf8');

const sandbox = {
  window: { webpackChunkdiscord_app: null },
  document: { querySelectorAll: () => [] },
  fetch: null,
  setTimeout,
  console, Map, Date, Object, Array, Number, String, Error, RegExp, Promise
};
vm.createContext(sandbox);
vm.runInContext(`${source}\nthis.__apiQuests = apiQuests; this.__apiQuestsState = apiQuestsState; this.__loadQuests = loadQuests; this.__parseQuestsEnvelope = parseQuestsEnvelope; this.__questReadInfo = questReadInfo; this.__questList = questList;`, sandbox);
const { __apiQuests: apiQuests, __apiQuestsState: apiQuestsState, __loadQuests: loadQuests, __parseQuestsEnvelope: parseQuestsEnvelope, __questReadInfo: questReadInfo, __questList: questList } = sandbox;

const quest = (id, extra) => Object.assign({
  id,
  config: { messages: { questName: 'Quest ' + id }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } }, rewards: [{ orbQuantity: 100 }] },
  user_status: null,
}, extra || {});

// ---- user_status (snake, top-level) maps like the store shape -----------
const q1 = quest('q1', { user_status: { completed_at: '2026-12-19T09:00:00Z', claimed_at: null, claimed_tier: 1, orb_quantity_claimed: 300, assignment_method: 'TIERED' } });
const q2 = quest('q2', { quest_user_status: { claimed_at: '2026-12-19T10:00:00Z' } });
const listed = questList([q1, q2, quest('q3')]);
assert.equal(listed[0].userStatus.completedAt, '2026-12-19T09:00:00Z', 'top-level user_status completed_at is read');
assert.equal(listed[0].userStatus.claimedTier, 1, 'claimed_tier is read');
assert.equal(listed[0].userStatus.orbQuantityClaimed, 300, 'orb_quantity_claimed is read');
assert.equal(listed[0].userStatus.assignmentMethod, 'TIERED', 'assignment_method is read');
assert.equal(listed[1].userStatus.claimedAt, '2026-12-19T10:00:00Z', 'quest_user_status still works');
assert.equal(Object.keys(listed[2].userStatus).length, 0, 'missing status reads empty, never null');

// ---- envelope parsing: the real GET /quests/@me body --------------------
const envelope = {
  quests: [quest('a', { user_status: { completed_at: '2026-12-19T09:00:00Z' } })],
  excluded_quests: [{ id: 'x', config: {} }],
  quest_enrollment_blocked_until: null,
};
const parsed = parseQuestsEnvelope(envelope);
assert.equal(parsed.length, 1, 'envelope quests are unwrapped');
assert.equal(parsed[0].userStatus.completedAt, '2026-12-19T09:00:00Z');
assert.equal(parseQuestsEnvelope({ quests: [] }).length, 0, 'an empty quests array is a valid read');
assert.equal(parseQuestsEnvelope({ quests: [quest('a')], blocked_quests: [quest('b')] }).length, 2, 'blocked_quests are included');
assert.equal(parseQuestsEnvelope({ error: 'nope' }), null, 'an error body is not a read');
assert.equal(parseQuestsEnvelope(null), null);
assert.equal(parseQuestsEnvelope('html'), null);

(async () => {
  // ---- api module answers with the real envelope -------------------------
  const api = { get: async ({ url }) => { assert.equal(url, '/quests/@me'); return { ok: true, status: 200, body: { quests: [quest('api1')], excluded_quests: [] } }; } };
  let state = await apiQuestsState({ api });
  assert.equal(state.ok, true, 'api module read is ok');
  assert.equal(state.source, 'api');
  assert.equal(state.quests.length, 1);

  // api module with an empty envelope is still a successful read (not an error)
  state = await apiQuestsState({ api: { get: async () => ({ body: { quests: [], excluded_quests: [] } }) } });
  assert.equal(state.ok, true, 'empty envelope from api is ok');
  assert.equal(state.quests.length, 0);

  // api module error status falls through to fetch
  sandbox.fetch = async (url) => {
    assert.equal(url, '/api/v9/quests/@me');
    return { ok: true, status: 200, json: async () => ({ quests: [quest('f1', { user_status: { claimed_at: '2026-12-19T11:00:00Z' } })], excluded_quests: [] }) };
  };
  state = await apiQuestsState({ api: { get: async () => ({ ok: false, status: 403 }) } });
  assert.equal(state.ok, true, 'api 403 falls back to same-origin fetch');
  assert.equal(state.source, 'v9');
  assert.equal(state.quests[0].userStatus.claimedAt, '2026-12-19T11:00:00Z');

  // v9 fails with 500 then v10 answers
  let calls = [];
  sandbox.fetch = async (url) => {
    calls.push(url);
    if (url.indexOf('/v9/') >= 0) return { ok: false, status: 500 };
    return { ok: true, status: 200, json: async () => ({ quests: [quest('v10a')] }) };
  };
  state = await apiQuestsState({});
  assert.equal(state.ok, true, 'v10 fallback works');
  assert.equal(state.source, 'v10');
  assert.ok(calls.includes('/api/v9/quests/@me') && calls.includes('/api/v10/quests/@me'), 'both versions tried');
  assert.equal(state.quests[0].id, 'v10a');

  // a 4xx does not retry the same version
  calls = [];
  sandbox.fetch = async (url) => { calls.push(url); return { ok: false, status: 401 }; };
  state = await apiQuestsState({});
  assert.equal(state.ok, false, '401 is a failed read');
  assert.equal(calls.filter((u) => u.indexOf('/v9/') >= 0).length, 1, 'v9 is not retried on 401');
  assert.match(state.error, /401/);

  // network error twice per version, then fail with a reason
  sandbox.fetch = async () => { throw new Error('offline'); };
  state = await apiQuestsState({});
  assert.equal(state.ok, false, 'offline is a failed read');
  assert.equal(state.source, '');
  assert.match(state.error, /offline/);
  assert.equal((await apiQuests({})).length, 0, 'apiQuests still returns a plain list');

  // ---- loadQuests records the read state --------------------------------
  sandbox.fetch = async () => ({ ok: true, status: 200, json: async () => ({ quests: [quest('l1', { user_status: { claimed_at: '2026-12-19T12:00:00Z' } })] }) });
  const loaded = await loadQuests({});
  assert.equal(loaded.length, 1);
  assert.equal(questReadInfo().ok, true, 'loadQuests records a successful read');
  assert.equal(questReadInfo().done, true);

  sandbox.fetch = async () => ({ ok: false, status: 503 });
  const failed = await loadQuests({});
  assert.equal(failed.length, 0, 'failed read with no local data is empty');
  assert.equal(questReadInfo().ok, false, 'loadQuests records the failed read');
  assert.match(questReadInfo().error, /503/);

  // ---- UI says "could not read quests" instead of 0 pending -------------
  assert.match(work, /could not read quests · retry/, 'footer shows a retry line when the read failed');
  assert.match(work, /data-read/, 'footer exposes the read state');
  assert.match(work, /state\.questsRead && state\.questsRead\.ok === false/, 'the failed-read branch only fires for an empty list');
  assert.match(lanes, /state\.questsRead = questReadInfo\(\)/, 'the lane passes the read state to the panel');
  assert.match(lanes, /could not read quests · retry/, 'the lane logs the failed read');
  assert.match(source, /'\/api\/' \+ ver \+ '\/quests\/@me'/, 'v9 and v10 are both requested');
  assert.match(source, /credentials: 'include'/, 'the endpoint is read with the page session');

  console.log('round 420: user_status shape, envelope, v9/v10 fallback and failed-read state');
})().catch((err) => { console.error(err); process.exit(1); });
