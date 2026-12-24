'use strict';

// 4.30.4: the Orbs Quest Home payload (REST /quests/@me and the store snapshot)
// is snake_case. The reader must keep those quests, name them, count their Orbs
// and read their progress instead of dropping every one of them.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { version } = require('../package.json');

const client = fs.readFileSync(path.join(__dirname, '..', 'src', '20-client.js'), 'utf8');
const card = (attrs, title) => ({
  getAttribute: (name) => (Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null),
  querySelector: () => ({ textContent: title }),
  textContent: title
});
let nodes = [card({ 'data-list-item-id': 'quests_123456789012345678' }, 'Play a game'), card({ href: '/quests/222222222222222222' }, 'Watch a video')];
const document = { querySelectorAll: () => nodes };
let fetchBody = null;
const sandbox = {
  window: { webpackChunkdiscord_app: null },
  document,
  fetch: async () => ({ ok: true, json: async () => fetchBody }),
  console, Map, Date, Object, Array, Number, String, Error, RegExp
};
vm.createContext(sandbox);
vm.runInContext(`${client}\nthis.__t = { domQuests, apiQuests, loadQuests, refreshQuests, taskOf, orbsOf, configOf, normStatus, questList, isExpired, expiryRows, startsAt, questTimeTotal, parseQuestsEnvelope };`, sandbox);
const t = sandbox.__t;

const snakeQuest = {
  id: '333333333333333333',
  config: {
    messages: { quest_name: 'Play a game for 15 minutes' },
    expires_at: '2099-01-01T00:00:00Z',
    task_config_v2: { tasks: { PLAY_ON_DESKTOP: { target: 900, applications: [{ id: 'app-1' }] } } },
    rewards_config: { assignment_method: 1, rewards: [{ type: 4, orb_quantity: 250, premium_orb_quantity: 300 }] }
  },
  user_status: { enrolled_at: '2026-12-22T10:00:00Z', progress: { PLAY_ON_DESKTOP: { value: 120 } } }
};
fetchBody = { quests: [snakeQuest] };

(async () => {
  const viaApi = await t.apiQuests({});
  assert.equal(viaApi.length, 1, 'snake_case REST quests are kept');
  assert.equal(viaApi[0].id, snakeQuest.id);
  assert.equal(viaApi[0].userStatus.enrolledAt, '2026-12-22T10:00:00Z', 'user_status maps to userStatus');
  const task = t.taskOf(viaApi[0]);
  assert.ok(task, 'task_config_v2 is read');
  assert.equal(task.key, 'PLAY_ON_DESKTOP');
  assert.equal(task.name, 'Play a game for 15 minutes', 'messages.quest_name names the quest');
  assert.equal(task.appId, 'app-1');
  assert.equal(task.target, 900);
  assert.equal(t.orbsOf(viaApi[0]), 250, 'rewards_config orb_quantity counts');

  const camel = { id: 'c', config: { rewards: { rewards: [{ orbQuantity: 75 }] }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 5 } } }, messages: { questName: 'Legacy' } } };
  assert.equal(t.orbsOf(camel), 75, 'camelCase rewards still count');
  assert.equal(t.taskOf(camel).name, 'Legacy', 'camelCase messages still name the quest');

  const emptyRewards = { id: 'e', config: { rewards: [], rewards_config: { rewards: [{ orb_quantity: 40 }] }, task_config_v2: { tasks: { WATCH_VIDEO: { target: 5 } } } } };
  assert.equal(t.orbsOf(emptyRewards), 40, 'an empty camelCase rewards array does not hide rewards_config');

  const snakeExpiry = { id: 's', config: { expires_at: '2099-01-01T00:00:00Z', task_config_v2: { tasks: { WATCH_VIDEO: { target: 5 } } } }, userStatus: {} };
  assert.equal(t.isExpired(snakeExpiry), false, 'snake_case expires_at is read');
  assert.equal(t.expiryRows([snakeExpiry], Date.now()).length, 1, 'snake_case expires_at enters the deadline rows');
  assert.equal(t.questTimeTotal([snakeExpiry], Date.now()).count, 1, 'snake_case expires_at enters the time left');
  assert.ok(t.startsAt({ config: {}, starts_at: '2099-01-01T00:00:00Z' }) > 0, 'top-level starts_at is read');
  assert.equal(t.parseQuestsEnvelope({ quests: {}, blocked_quests: [] }).length, 0, 'a non-array quests field does not throw');

  const merged = await t.loadQuests({ questStore: { quests: [snakeQuest] } });
  assert.equal(merged.length, 3, 'store, endpoint and DOM quests merge');
  assert.ok(merged.some((q) => q.id === '123456789012345678'), 'data-list-item-id quest id is read');
  assert.ok(merged.some((q) => q.id === '222222222222222222'), 'href quest id is read');

  const fromDom = t.domQuests();
  assert.equal(fromDom.length, 2);
  assert.equal(fromDom[0].config.messages.questName, 'Play a game');

  const built = fs.readFileSync(path.join(__dirname, '..', 'discord-quest-completer.js'), 'utf8');
  assert.ok(built.includes('task_config_v2'), 'built script carries the snake_case reader');
  assert.ok(built.includes('rewards_config'), 'built script carries the snake_case rewards');
  assert.ok(built.includes('data-list-item-id'), 'built script carries the Orbs Quest Home selector');
  assert.ok(built.includes('quest_name'), 'built script carries the snake_case quest name');
  assert.equal(version, '4.54.0');

  console.log('round431 ok');
})().catch((err) => { console.error(err); process.exit(1); });
