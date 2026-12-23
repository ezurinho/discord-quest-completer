'use strict';

// Claim all claims every ready, unclaimed, visible quest through the same
// claim() path: one click arms, a second confirms, the queue sends one request
// per quest, a stopped panel sends none and a failed claim stays claimable.
const assert = require('node:assert/strict');
const { loadPanel } = require('./panel-harness');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function readyQuest(id, name, orbs) {
  return {
    id,
    trafficMetadataSealed: id + '-seal',
    config: {
      messages: { questName: name },
      rewards: [{ orbQuantity: orbs }],
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60, applications: [{ id: '1' }] } } },
    },
    userStatus: {
      enrolledAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
      progress: { WATCH_VIDEO: { value: 60 } },
    },
  };
}

const runningQuest = {
  id: 'run',
  config: {
    messages: { questName: 'Still watching' },
    rewards: [{ orbQuantity: 10 }],
    taskConfigV2: { tasks: { WATCH_VIDEO: { target: 600, applications: [{ id: '1' }] } } },
  },
  userStatus: { enrolledAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 100 } } },
};

(async () => {
  const panel = loadPanel([readyQuest('r1', 'First ready', 10), readyQuest('r2', 'Second ready', 20), runningQuest]);
  const { document, api } = panel;
  // Claims are paced 2.5 to 6.5 s apart; pin the gap to its shortest so the test is quick and stable.
  panel.context.Math = Object.assign(Object.create(Math), { random: () => 0 });
  api.state.running = true;
  const button = document.querySelector('[data-claim-all]');
  assert.equal(button.hidden, false, 'the claim all bar shows when rewards are ready');
  assert.equal(button.textContent, 'claim all (2)');
  assert.match(button.getAttribute('aria-label'), /Claim all 2 ready quests/);

  const posts = [];
  api.setPost(async (req) => { posts.push(req); return { body: {} }; });
  button.click();
  assert.equal(button.textContent, 'confirm claim all (2)', 'the first click arms an inline confirm');
  assert.equal(button.getAttribute('data-armed'), '1');
  assert.equal(posts.length, 0, 'arming sends no request');
  button.click();
  assert.equal(button.textContent, 'claiming…');
  assert.equal(button.disabled, true);
  for (let i = 0; i < 120 && posts.length < 2; i += 1) await sleep(50);
  for (let i = 0; i < 120 && (api.state.journal.get('r2') || {}).state !== 'done'; i += 1) await sleep(50);
  assert.equal(posts.length, 2, 'one claim request per ready quest');
  assert.match(posts[0].url, /\/quests\/r1\/claim-reward$/);
  assert.match(posts[1].url, /\/quests\/r2\/claim-reward$/);
  assert.equal(posts[0].body.traffic_metadata_sealed, 'r1-seal', 'the sealed attribution blob is sent');
  assert.equal(api.state.journal.get('r1').state, 'done');
  assert.equal(api.state.journal.get('r2').state, 'done');
  assert.ok(api.state.lines.some((line) => /claimed 2 of 2/.test(line.text)), 'the log names the result');
  assert.equal(document.querySelector('[data-claim-all]').hidden, true, 'nothing left to claim hides the bar');

  const stopped = loadPanel([readyQuest('p1', 'Paused ready', 5)]);
  stopped.api.state.running = false;
  let stoppedPosts = 0;
  stopped.api.setPost(async () => { stoppedPosts += 1; return { body: {} }; });
  const stoppedButton = stopped.document.querySelector('[data-claim-all]');
  stoppedButton.click();
  stoppedButton.click();
  await sleep(30);
  assert.equal(stoppedPosts, 0, 'a stopped panel sends no manual claim');
  assert.ok(stopped.api.state.lines.some((line) => /press Start first/.test(line.text)));
  assert.equal(stoppedButton.textContent, 'claim all (1)');

  const failing = loadPanel([readyQuest('f1', 'Refused', 10)]);
  failing.api.setPost(async () => { const err = new Error('gone'); err.status = 404; throw err; });
  const failButton = failing.document.querySelector('[data-claim-all]');
  failButton.click();
  failButton.click();
  for (let i = 0; i < 60 && (failing.api.state.journal.get('f1') || {}).state !== 'failed'; i += 1) await sleep(50);
  await sleep(40);
  assert.equal(failing.api.state.journal.get('f1').state, 'failed');
  assert.ok(failing.api.state.lines.some((line) => /claimed 0 of 1/.test(line.text)));
  assert.equal(failing.document.querySelector('[data-claim-all]').textContent, 'claim all (1)', 'a failed claim stays ready to retry');

  const hiddenOne = loadPanel([readyQuest('h1', 'Hidden ready', 10), readyQuest('h2', 'Shown ready', 20)]);
  hiddenOne.api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u1' }) } };
  hiddenOne.api.toggleHidden('h1');
  assert.equal(hiddenOne.document.querySelector('[data-claim-all]').textContent, 'claim all (1)', 'hidden quests are left out of claim all');
  assert.equal(hiddenOne.document.querySelectorAll('.dqc-card').length, 1);

  console.log('claim all: ready count, arm then confirm, sequential claims, stop guard, failure, hidden excluded');
})().catch((err) => { console.error(err); process.exit(1); });
