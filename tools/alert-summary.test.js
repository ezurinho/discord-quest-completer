'use strict';

// Copy summary writes a short plain-text summary (ready Orbs, next deadline,
// state counts, top quest) to the clipboard. The ready alert is a saved toggle:
// the Start click creates the AudioContext, a new ready quest beeps once, and
// the tab title carries the ready count. No audio API is a silent fallback.
const assert = require('node:assert/strict');
const { loadPanel, QUESTS } = require('./panel-harness');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class FakeAudio {
  constructor() {
    this.state = 'running';
    this.currentTime = 0;
    this.destination = {};
    this.started = 0;
    FakeAudio.instances.push(this);
  }
  createOscillator() {
    const self = this;
    return { frequency: { value: 0 }, connect() {}, start() { self.started += 1; }, stop() {} };
  }
  createGain() { return { gain: { value: 0 }, connect() {} }; }
}
FakeAudio.instances = [];

(async () => {
  const panel = loadPanel(QUESTS);
  const { document, api, clipboard } = panel;
  const summaryButton = document.querySelector('[data-copy-summary]');
  assert.ok(summaryButton, 'the copy summary control exists');
  assert.equal(summaryButton.textContent, 'copy summary');
  const text = api.summaryText();
  assert.match(text, /^quest completer v\d+\.\d+\.\d+ · summary\n/);
  assert.match(text, /^ready: 10 Orbs · 1 quest$/m);
  assert.match(text, /^next deadline: \d+h \d+m · ends \d{2}:\d{2}( tomorrow| on \w{3})?$/m);
  assert.match(text, /^status: 1 claimed · 1 ready · 1 running · 2 waiting$/m);
  assert.match(text, /^top: 30 Orbs · Play a game on your desktop for 30 minutes$/m);
  summaryButton.click();
  await sleep(5);
  assert.equal(clipboard.length, 1);
  assert.equal(clipboard[0], text);
  assert.ok(api.state.lines.some((line) => /Summary copied to the clipboard/.test(line.text)));

  const empty = loadPanel([]);
  assert.match(empty.api.summaryText(), /^ready: 0 Orbs · 0 quests$/m);
  assert.match(empty.api.summaryText(), /^next deadline: none$/m);
  assert.match(empty.api.summaryText(), /^top: none$/m);

  const blocked = loadPanel(QUESTS);
  blocked.context.navigator = { clipboard: { writeText: async () => { throw new Error('denied'); } } };
  blocked.api.copySummary();
  await sleep(5);
  assert.ok(blocked.api.state.lines.some((line) => /Clipboard unavailable; the summary has 5 quests/.test(line.text)));

  const alerted = loadPanel(QUESTS, { title: 'Discord' });
  const toggle = alerted.document.querySelector('[data-alert-toggle]');
  assert.equal(toggle.textContent, 'alert off');
  assert.equal(toggle.getAttribute('aria-pressed'), 'false');
  assert.equal(alerted.document.title, 'Discord');
  alerted.context.AudioContext = FakeAudio;
  alerted.document.querySelector('#dqc-start').click();
  assert.equal(FakeAudio.instances.length, 0, 'no audio context while the alert is off');
  toggle.click();
  assert.equal(toggle.textContent, 'alert on');
  assert.equal(toggle.getAttribute('aria-pressed'), 'true');
  assert.equal(alerted.context.localStorage.getItem('dqc-alert'), '1');
  assert.equal(alerted.document.title, '(1 ready) Discord', 'the tab title counts ready quests');
  assert.equal(FakeAudio.instances.length, 1, 'turning the alert on arms audio from the click');
  alerted.document.querySelector('#dqc-start').click();
  assert.equal(FakeAudio.instances.length, 1, 'the Start click reuses the armed audio context');
  assert.equal(FakeAudio.instances[0].started, 0, 'the ready quest already on screen does not beep');

  const fresh = {
    id: 'fresh',
    config: {
      messages: { questName: 'Fresh reward' },
      rewards: [{ orbQuantity: 40 }],
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60, applications: [{ id: '1' }] } } },
    },
    userStatus: { completedAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 60 } } },
  };
  alerted.api.setQuests([...QUESTS, fresh]);
  assert.equal(FakeAudio.instances[0].started, 1, 'a new ready quest beeps once');
  assert.equal(alerted.document.title, '(2 ready) Discord');
  alerted.api.render();
  assert.equal(FakeAudio.instances[0].started, 1, 'a plain re-render does not beep again');

  toggle.click();
  assert.equal(toggle.textContent, 'alert off');
  assert.equal(alerted.document.title, 'Discord', 'turning the alert off restores the title');
  assert.equal(alerted.context.localStorage.getItem('dqc-alert'), null);
  const later = { ...fresh, id: 'later', config: { ...fresh.config, messages: { questName: 'Later reward' } } };
  alerted.api.setQuests([...QUESTS, fresh, later]);
  assert.equal(FakeAudio.instances[0].started, 1, 'no beep with the alert off');

  const silent = loadPanel(QUESTS, { title: 'Discord' });
  silent.document.querySelector('[data-alert-toggle]').click();
  silent.document.querySelector('#dqc-start').click();
  silent.api.setQuests([...QUESTS, fresh]);
  assert.equal(silent.document.title, '(2 ready) Discord', 'the title works without audio');

  console.log('alert and summary: summary copy, clipboard fallback, toggle, audio armed, one beep, title, silent fallback');
})().catch((err) => { console.error(err); process.exit(1); });
