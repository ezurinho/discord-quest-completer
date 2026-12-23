'use strict';

// 4.19.0: real quest detection against https://discord.com/quest-home.
// The panel no longer decides "0 pending" before the real GET /quests/@me
// answers, the snake_case quest_user_status of the endpoint (claimed_at,
// claimed_tier, orb_quantity_claimed, assignment_method) reads the same as
// the camelCase store, and TIERED Orbs rewards show the top tier.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'discord-quest-completer.js'), 'utf8');
const client = fs.readFileSync(path.join(root, 'src', '20-client.js'), 'utf8');
const work = fs.readFileSync(path.join(root, 'src', '40-work.js'), 'utf8');
const lanes = fs.readFileSync(path.join(root, 'src', '50-lanes.js'), 'utf8');

function grab(text, name) {
  let at = text.indexOf('function ' + name + '(');
  assert.ok(at >= 0, 'missing ' + name);
  let depth = 0;
  for (let i = text.indexOf('{', at); i < text.length; i += 1) {
    if (text[i] === '{') depth += 1;
    if (text[i] === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(at, i + 1);
    }
  }
  throw new Error('unbalanced ' + name);
}

// ---- normStatus: snake_case endpoint -> camelCase store shape -----------
const code = [grab(client, 'normStatus'), grab(client, 'taskKeysOf'), grab(client, 'taskAt'), grab(client, 'configOf'), grab(client, 'questList'), grab(client, 'orbsOf')].join('\n');
const ctx = {};
vm.runInNewContext(code + '\n;this.normStatus = normStatus; this.questList = questList; this.orbsOf = orbsOf;', ctx);
const { normStatus, questList, orbsOf } = ctx;

const tieredStatus = normStatus({ claimed_at: '2026-12-19T10:00:00Z', claimed_tier: 1, orb_quantity_claimed: 300, assignment_method: 'TIERED', enrolled_at: '2026-12-18T10:00:00Z' });
assert.equal(tieredStatus.claimedAt, '2026-12-19T10:00:00Z', 'claimed_at maps to claimedAt');
assert.equal(tieredStatus.claimedTier, 1, 'claimed_tier maps to claimedTier');
assert.equal(tieredStatus.orbQuantityClaimed, 300, 'orb_quantity_claimed maps to orbQuantityClaimed');
assert.equal(tieredStatus.assignmentMethod, 'TIERED', 'assignment_method maps to assignmentMethod');
assert.equal(tieredStatus.enrolledAt, '2026-12-18T10:00:00Z', 'enrolled_at maps to enrolledAt');
assert.equal(tieredStatus.claimedAt, tieredStatus.claimed_at, 'raw snake_case keys stay readable');
const camel = normStatus({ claimedAt: '2026-12-19T09:00:00Z', completedAt: '2026-12-19T08:00:00Z' });
assert.equal(camel.claimedAt, '2026-12-19T09:00:00Z', 'camelCase is untouched');
assert.equal(camel.completedAt, '2026-12-19T08:00:00Z', 'camelCase completedAt is untouched');
assert.equal(JSON.stringify(normStatus(null)), '{}', 'missing status reads empty, not a crash');

// ---- questList keeps quest_user_status at the top level -----------------
const videoQuest = (id, extra) => Object.assign({
  id,
  config: { messages: { questName: 'Watch ' + id }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } }, rewards: [{ orbQuantity: 100 }] },
}, extra || {});
const fromApi = {
  quests: [
    videoQuest('q1', { quest_user_status: { completed_at: '2026-12-19T09:00:00Z', claimed_at: null, assignment_method: 'TIERED' } }),
    videoQuest('q2', { userStatus: { completed_at: '2026-12-19T09:00:00Z' } }),
    videoQuest('q3', { taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } }),
    videoQuest('q4', { quest_user_status: {} }),
  ],
};
const listed = questList(fromApi.quests);
assert.equal(listed.length, 4, 'every quest with tasks survives');
assert.equal(listed[0].userStatus.completedAt, '2026-12-19T09:00:00Z', 'top-level quest_user_status is read');
assert.equal(listed[0].userStatus.assignmentMethod, 'TIERED');
assert.equal(listed[1].userStatus.completedAt, '2026-12-19T09:00:00Z', 'userStatus still works');
assert.equal(listed[0].userStatus.claimedAt, null, 'claimed_at null stays null');
assert.match(client, /parseQuestsEnvelope\(body\)/, 'the { quests } envelope is unwrapped before questList');
assert.match(client, /Array\.isArray\(body\.quests\)/, 'the envelope parser reads the quests array');
assert.equal(questList({ q1: videoQuest('q1') }).length, 1, 'object maps still read');
assert.equal(questList(null).length, 0, 'junk reads empty');

// ---- TIERED Orbs: the summary shows the top tier -------------------------
const tiered = {
  id: 't1',
  config: { rewards: { assignment_method: 'TIERED', rewards: [{ orbQuantity: 0, tiers: [{ orbQuantity: 100 }, { orbQuantity: 300 }, { orb_quantity: 700 }] }] } },
  userStatus: { assignmentMethod: 'TIERED', claimedTier: 1 },
};
assert.equal(orbsOf(tiered), 700, 'tiered orbs show the top tier');
const flat = { id: 'f1', config: { rewards: { rewards: [{ orbQuantity: 150 }] } } };
assert.equal(orbsOf(flat), 150, 'flat rewards unchanged');
const mixed = { id: 'm1', config: { rewards: [{ orbQuantity: 50 }, { orb_quantity: 25 }] } };
assert.equal(orbsOf(mixed), 75, 'array rewards unchanged');
assert.equal(orbsOf({}), 0, 'missing rewards read zero');
assert.equal(orbsOf(tiered), orbsOf(tiered), 'repeatable');

// ---- the real endpoint is asked before deciding --------------------------
assert.match(client, /async function loadQuests\(mods\) \{ const local = refreshQuests\(mods\), read = await apiQuestsState\(mods\), api = read\.quests;/, 'loadQuests awaits the real GET /quests/@me before returning');
assert.ok(!/async function loadQuests\(mods\) \{ const list = refreshQuests\(mods\); if \(list\.length\) return list;/.test(client), 'no early return before the endpoint');
assert.match(client, /function apiQuestsState\(mods\)[\s\S]*?'\/quests\/@me'[\s\S]*?\/api\/' \+ ver \+ '\/quests\/@me/, 'api.get then fetch of /api/v9/quests/@me');
assert.match(client, /return enrichQuests\(mergeQuests\(api, local\)\.map/, 'endpoint quests win over page cards, page extras stay');
assert.ok(lanes.includes('state.questsLoading = true; state.questsRead = null; state.quests = await loadQuests(mods); state.questsRead = questReadInfo(); state.questsLoading = false;'), 'loading flag wraps the await');
assert.match(work, /state\.questsLoading && !\(state\.quests \|\| \[\]\)\.length \? \{ text: 'loading quests…'/, 'the footer says loading instead of 0 pending while the endpoint answers');
assert.match(source, /function normStatus\(/, 'the built script carries normStatus');
assert.match(source, /read = await apiQuestsState\(mods\), api = read\.quests;/, 'the built script awaits the endpoint');

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
assert.ok(/^4\.(19|[2-9]\d)\./.test(pkg.version), 'version is 4.19 or newer');
assert.ok(pkg.scripts.check.includes('tools/round419.test.js'), 'round 419 test is wired into npm run check');
assert.ok(fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8').includes('## 4.19.0'));
console.log('round 419: endpoint first, quest_user_status shape, TIERED orbs, loading state');
