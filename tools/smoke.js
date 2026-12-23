'use strict';
// Runs the real bundle against a stub DOM and fake client modules, so a change that
// breaks mounting, rendering or the video tick fails here instead of in someone's
// console.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function makeNode(tag) {
  const node = {
    tagName: tag || 'div',
    style: {},
    dataset: {},
    className: '',
    children: [],
    attributes: {},
    text: '',
    handlers: {},
    setAttribute(name, value) { this.attributes[name] = String(value); },
    getAttribute(name) { return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null; },
    queries: new Map(),
    childElementCount: 0,
    set innerHTML(value) { this.html = String(value); },
    get innerHTML() { return this.html || ''; },
    set textContent(value) { this.text = String(value); this.children = []; },
    get textContent() {
      return this.text + this.children.map((child) => child.textContent || '').join('');
    },
    appendChild(child) { this.children.push(child); this.childElementCount = this.children.length; return child; },
    removeChild(child) { this.children = this.children.filter((c) => c !== child); this.childElementCount = this.children.length; },
    get firstChild() { return this.children[0]; },
    querySelector(selector) {
      if (!this.queries.has(selector)) this.queries.set(selector, makeNode());
      return this.queries.get(selector);
    },
    querySelectorAll() { return []; },
    addEventListener(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); },
    remove() { this.removed = true; },
    setPointerCapture() {},
    releasePointerCapture() {},
    offsetLeft: 0,
    offsetTop: 0,
    scrollTop: 0,
    scrollHeight: 0
  };
  return node;
}

const body = makeNode('body');
const head = makeNode('head');
const byId = new Map();
const document = {
  body,
  head,
  createElement: (tag) => makeNode(tag),
  createTextNode: (value) => ({ textContent: String(value) }),
  getElementById: (id) => byId.get(id) || null
};
const store = new Map();
// A browser can block storage: the read throws, not only a bad value. The panel must still open and say so.
const storageOffMode = process.argv.indexOf('--storage-off') >= 0;
const blocked = () => { throw new Error('storage is blocked'); };
const localStorage = storageOffMode
  ? { getItem: blocked, setItem: blocked, removeItem: blocked }
  : {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };

const calls = [];
const proto = (methods) => { const p = {}; for (const [k, v] of Object.entries(methods)) p[k] = v; return p; };
const quests = new Map([
  ['q-video', {
    id: 'q-video',
    config: { messages: { questName: 'Watch the trailer' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: { WATCH_VIDEO: { value: 0 } } }
  }],
  ['q-game', {
    id: 'q-game',
    config: { messages: { questName: 'Play the game' }, taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 15, applications: [{ id: '999' }] } } } },
    userStatus: {}
  }],
  ['q-404', {
    id: 'q-404',
    config: { messages: { questName: 'Gone quest' }, taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 15, applications: [{ id: '888' }] } } } },
    userStatus: {}
  }],
  // Unjoined but not part of the journal: the stale skip in the resume mode
  // has to be retried, so it needs a quest the fresh skip is not using.
  ['q-404b', {
    id: 'q-404b',
    config: { messages: { questName: 'Gone quest again' }, taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 15, applications: [{ id: '887' }] } } } },
    userStatus: {}
  }],
  ['q-act', {
    id: 'q-act',
    config: { messages: { questName: 'Join the activity' }, taskConfigV2: { tasks: { PLAY_ACTIVITY: { target: 100, applications: [{ id: '777' }] } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: {} }
  }],
  // A second activity whose beat does not complete on one response, so a paused one
  // can be observed: the smoke must see the beat stop, not only the next tick's skip.
  ['q-act-long', {
    id: 'q-act-long',
    config: { messages: { questName: 'Long activity' }, taskConfigV2: { tasks: { PLAY_ACTIVITY: { target: 100, applications: [{ id: '777' }] } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: {} }
  }],
  ['q-claim', {
    id: 'q-claim',
    config: {
      messages: { questName: 'Reward waiting' },
      rewards: { assignment_method: 0, rewards: [{ orbQuantity: 700 }] },
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 30 } } }
    },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', completedAt: '2026-01-02T00:00:00Z', progress: { WATCH_VIDEO: { value: 30 } } }
  }],
  // A second playable quest, so the game lane has a queue to backfill from when the one
  // in its single slot is paused.
  ['q-game2', {
    id: 'q-game2',
    config: { messages: { questName: 'Second game' }, taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 15, applications: [{ id: '1111' }] } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: {} }
  }],
  // Console only: PLAY_ON_XBOX contains PLAY, but Discord credits it from a linked
  // console, so a desktop stand-in cannot move it and nothing may be sent.
  ['q-console', {
    id: 'q-console',
    config: { messages: { questName: 'Play on Xbox' }, taskConfigV2: { tasks: { PLAY_ON_XBOX: { target: 15 } } } },
    userStatus: {}
  }],
  // ACHIEVEMENT_IN_ACTIVITY and ACHIEVEMENT_IN_GAME hold ACTIVITY and a play id,
  // and neither is credited by a heartbeat this script can send.
  ['q-ach-act', {
    id: 'q-ach-act',
    config: { messages: { questName: 'Achievement in activity' }, taskConfigV2: { tasks: { ACHIEVEMENT_IN_ACTIVITY: { target: 1, event_name: 'progress', applications: [{ id: '6666' }] } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: {} }
  }],
  ['q-ach-game', {
    id: 'q-ach-game',
    config: { messages: { questName: 'Achievement in game' }, taskConfigV2: { tasks: { ACHIEVEMENT_IN_GAME: { target: 1, applications: [{ id: '5555' }] } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: {} }
  }],
  // Keys are variants, not requirements: a quest that also offers a drivable key
  // is finished on that key, whatever achievement or console variant sits beside it.
  ['q-ach-mixed', {
    id: 'q-ach-mixed',
    config: { messages: { questName: 'Achievement and play' }, taskConfigV2: { tasks: { ACHIEVEMENT_IN_GAME: { target: 1, applications: [{ id: '4444' }] }, PLAY_ON_DESKTOP: { target: 15, applications: [{ id: '4444' }] } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: {} }
  }],
  // Both keys: the desktop key is the one this script can finish.
  ['q-both', {
    id: 'q-both',
    config: { messages: { questName: 'Play anywhere' }, taskConfigV2: { tasks: { PLAY_ON_XBOX: { target: 15 }, PLAY_ON_DESKTOP: { target: 15, applications: [{ id: '2222' }] } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: {} }
  }],
  // Saved state from an earlier paste: the user excluded this quest, already
  // claimed this one, and a claim on this one failed. None may be touched again.
  ['q-opt', {
    id: 'q-opt',
    config: { messages: { questName: 'Opted out video' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 30 } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', progress: { WATCH_VIDEO: { value: 0 } } }
  }],
  ['q-claimed', {
    id: 'q-claimed',
    config: { messages: { questName: 'Already claimed' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 30 } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', completedAt: '2026-01-02T00:00:00Z', progress: { WATCH_VIDEO: { value: 30 } } }
  }],
  ['q-claimfail-hist', {
    id: 'q-claimfail-hist',
    config: { messages: { questName: 'Claim failed before' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 30 } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', completedAt: '2026-01-02T00:00:00Z', progress: { WATCH_VIDEO: { value: 30 } } }
  }],
  // Starts in the future: the card says SOON, the box is dead, no request may name it.
  ['q-soon', {
    id: 'q-soon',
    config: {
      messages: { questName: 'Starts tomorrow' },
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60 } } }
    },
    userStatus: {}
  }],
  // Completed, unclaimed, and the claim is refused on every attempt (a captcha).
  ['q-claimfail', {
    id: 'q-claimfail',
    config: { messages: { questName: 'Captcha quest' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 30 } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', completedAt: '2026-01-02T00:00:00Z', progress: { WATCH_VIDEO: { value: 30 } } }
  }]
]);

const useName = process.argv.indexOf('--name') >= 0;
const suspendedMode = process.argv.indexOf('--suspended') >= 0;
// The retry mode parks the queue behind a real 429 longer than the scaled
// request deadline, the one interleaving the 40x clock cannot otherwise reach.
const retryMode = process.argv.indexOf('--retry') >= 0;
// A 429 that carries only the Retry-After header must pause the queue, show the
// countdown and resume after it; a scaled clock must not retry inside it.
const ratelimitMode = process.argv.indexOf('--ratelimit') >= 0;
// A Retry-After of 300 is five minutes in seconds, not 300 ms: the countdown
// must show minutes and nothing may be sent before it.
const ratelimitLongMode = process.argv.indexOf('--ratelimit-long') >= 0;
// A 300-second body retry_after is five minutes too: the body is seconds, not ms.
const ratelimitLongBodyMode = process.argv.indexOf('--ratelimit-long-body') >= 0;
// A saved cooldown must park a fresh paste and a clean request must clear it.
const cooldownReloadMode = process.argv.indexOf('--cooldown-reload') >= 0;
// A post that never settles used to wedge the whole queue behind it.
const hangMode = process.argv.indexOf('--hang') >= 0;
const stopMode = process.argv.indexOf('--stop') >= 0;
// A POST already on the wire cannot be recalled; Stop must not send a second one.
const inflightMode = process.argv.indexOf('--inflight') >= 0;
// A call key found after Start must unlock the activity lane without a new paste.
const lateVoiceMode = process.argv.indexOf('--late-voice') >= 0;
// A corrupt saved panel position must not stop the panel from mounting.
const corruptPosMode = process.argv.indexOf('--corrupt-pos') >= 0;
// A reload with a journal on disk: done and failed are not redone, a fresh
// skip is not retried, and a stale one is.
const resumeMode = process.argv.indexOf('--resume') >= 0;
// Every quest done: the run must stay armed and pick up the next batch on the
// same pulse instead of stopping and needing a second paste.
const waitingNextMode = process.argv.indexOf('--waiting-next') >= 0;
// The quest page starts the run by itself: no Start click.
const autoStartMode = process.argv.indexOf('--auto-start') >= 0;
let releaseHang = null;
let hung = false;
const questStore = useName
  ? { constructor: { displayName: 'QuestStore' }, quests, getQuest: (id) => quests.get(id) }
  : Object.create(proto({ getQuest: (id) => quests.get(id) }));
if (!useName) questStore.quests = quests;
// The harsher of Discord's two states: enrolment blocked stops new quests, access
// suspended stops every task type. The run must not send a single request.
if (suspendedMode) questStore.isQuestAccessSuspended = true;
const events = [];
const runStore = proto({
  getRunningGames: () => [],
  getGameForPID: () => null,
  getVisibleGame: () => null,
  getVisibleRunningGames: () => [],
  getCandidateGames: () => [],
  getRunningDiscordApplicationIds: () => new Set()
});
let limited = false;
let enrollFailures = 2;
let userAccount = 'u1';
const userStore = Object.create(proto({ getCurrentUser: () => ({ id: userAccount }) }));
let voiceChannels = lateVoiceMode ? [] : [{ id: 'dm1' }];
const chanStore = Object.create(proto({ getSortedPrivateChannels: () => voiceChannels }));
const guildChanStore = Object.create(proto({ getAllGuilds: () => ({}) }));

let longBeats = 0;
const api = {
  // First video call is rate limited, enrolments 404: the two failure paths that
  // used to hang the run or spam the log.
  post: async (opts) => {
    calls.push(opts);
    const url = String((opts && opts.url) || '');
    if (inflightMode && url.indexOf('/video-progress') >= 0 && !hung) {
      hung = true;
      return new Promise((resolve) => { releaseHang = resolve; });
    }
    if (hangMode && url.indexOf('/video-progress') >= 0 && !hung) {
      hung = true;
      return new Promise(() => {});
    }
    if (url.indexOf('/video-progress') >= 0 && !limited) {
      if (ratelimitLongBodyMode) {
        limited = true;
        const bodyErr = new Error('rate limited');
        bodyErr.status = 429;
        bodyErr.body = { retry_after: 300, global: false };
        throw bodyErr;
      }
      if (ratelimitMode || ratelimitLongMode) {
        limited = true;
        const headerErr = new Error('rate limited');
        headerErr.status = 429;
        headerErr.headers = { 'retry-after': ratelimitLongMode ? '300' : '6' };
        throw headerErr;
      }
      limited = true;
      const err = new Error('rate limited');
      err.status = 429;
      err.body = { retry_after: stopMode ? 80 : retryMode ? 10 : 1 };
      throw err;
    }
    if (url.indexOf('/heartbeat') >= 0) {
      const long = url.indexOf('/quests/q-act-long/heartbeat') >= 0;
      if (long) longBeats += 1;
      return { body: { progress: { PLAY_ACTIVITY: { value: long ? 40 + Math.min(59, longBeats) : 100 } } } };
    }
    if (url.indexOf('q-claimfail') >= 0) {
      const err = new Error('captcha required');
      err.status = 403;
      err.body = { message: 'Captcha required', code: 40001 };
      throw err;
    }
    if (url.indexOf('q-404') >= 0) {
      const err = new Error('unknown quest');
      err.status = 404;
      err.body = { message: 'Unknown quest' };
      throw err;
    }
    if (url.indexOf('/quests/q-retry/enroll') >= 0 && enrollFailures > 0) {
      enrollFailures -= 1;
      const err = new Error('temporary');
      err.status = 500;
      err.body = { message: 'temporary' };
      throw err;
    }
    const enrolled = /\/quests\/([^/]+)\/enroll/.exec(url);
    if (enrolled) {
      const quest = quests.get(enrolled[1]);
      if (quest && !(quest.userStatus && quest.userStatus.enrolledAt)) {
        quest.userStatus = { ...(quest.userStatus || {}), enrolledAt: new Date().toISOString() };
      }
    }
    return { ok: true };
  },
  get: async () => ({})
};
const chunks = [[[Symbol()], {}, (req) => { req.c = {
  1: { exports: { A: questStore } },
  2: { exports: { Ay: runStore } },
  3: { exports: { Bo: api } },
  4: { exports: { h: proto({ flushWaitQueue: () => {}, dispatch: (payload) => events.push(payload) }) } }
}; }]];
const window = {
  webpackChunkdiscord_app: { push: (arr) => { arr[2]({ c: chunks[0][2] && undefined }); return 0; }, pop: () => {} }
};

// The bundle pushes its probe into the real global and reads modules from the result.
const req = { c: {
  1: { exports: { A: questStore } },
  2: { exports: { Ay: runStore } },
  3: { exports: { Bo: api } },
  4: { exports: { h: proto({ flushWaitQueue: () => {}, dispatch: (payload) => events.push(payload) }) } },
  5: { exports: { A: userStore } },
  6: { exports: { A: chanStore } },
  7: { exports: { A: guildChanStore } }
} };
window.webpackChunkdiscord_app = {
  push: (arr) => { arr[2](req); return req; },
  pop: () => ({}),
  addEventListener: () => {},
  removeEventListener: () => {}
};

window.addEventListener = () => {};
window.removeEventListener = () => {};
// The panel watches its channel; the client always has these two globals.
window.location = { pathname: autoStartMode ? '/quest-home' : '/channels/@me/1' };
window.history = { pushState() {}, replaceState() {} };

// The harness clock runs faster than real time so proving a cadence does not cost
// the cadence: 15 s of Discord time is ~375 ms here. Timers and Date.now scale
// together, so a rate limit or a start time still means what it says.
const SPEED = 40;
const scale = (ms) => Math.max(0, Math.round((Number(ms) || 0) / SPEED));
const fakeSetTimeout = (fn, ms, ...args) => setTimeout(fn, scale(ms), ...args);
// The pulse stays slow even at 40x: the beat proves itself on the 15 s timer, and
// a resume must not be able to hide behind the next minute's pulse.
const fakeSetInterval = (fn, ms, ...args) => setInterval(fn, Math.max(300000, scale(ms)), ...args);

const context = {
  window,
  document,
  localStorage,
  setTimeout: fakeSetTimeout,
  clearTimeout,
  setInterval: fakeSetInterval,
  clearInterval,
  Date,
  Math,
  Map,
  Set,
  Promise,
  JSON,
  Number,
  String,
  Object,
  Array,
  RegExp,
  Error,
  console
};
context.globalThis = context;
vm.createContext(context);
// State an earlier paste left behind for the same account.
store.set('dqc-opted-out:u1', JSON.stringify(['q-opt']));
store.set('dqc-claimed:u1', JSON.stringify(['q-claimed']));
store.set('dqc-claim-failed:u1', JSON.stringify(['q-claimfail-hist']));
if (resumeMode) {
  // The journal alone has to carry the outcome: the older lists are gone.
  store.delete('dqc-claimed:u1');
  store.delete('dqc-claim-failed:u1');
  const now = Date.now();
  store.set('dqc-journal:u1', JSON.stringify({
    'q-claim': { state: 'done', at: now },
    'q-claimed': { state: 'done', at: now },
    'q-claimfail-hist': { state: 'failed', at: now },
    'q-404': { state: 'skipped', at: now },
    'q-404b': { state: 'skipped', at: now - 13 * 60 * 60 * 1000 }
  }));
}
// An installation from the old version saved its pauses under one global key.
if (waitingNextMode) {
  for (const quest of quests.values()) {
    quest.userStatus = {
      ...(quest.userStatus || {}),
      enrolledAt: '2026-01-01T00:00:00Z',
      completedAt: '2026-01-02T00:00:00Z',
      claimedAt: '2026-01-02T00:00:00Z',
    };
  }
}
store.set('dqc-paused', JSON.stringify(['q-legacy']));
if (corruptPosMode) store.set('dqc-pos', '{bad');
// --userscript runs the packaged Tampermonkey file through the same fake
// client: the metadata is comments and the shell adds only styles, so every
// behavior below still proves the build that ships.
const bundleName = process.argv.includes('--userscript')
  ? 'discord-quest-completer.user.js'
  : 'discord-quest-completer.js';
const bundle = fs.readFileSync(path.join(__dirname, '..', bundleName), 'utf8');
vm.runInContext(bundle, context, { filename: bundleName });

const failures = [];
const loggedNow = () => (panel && panel.querySelector('[data-log]') ? panel.querySelector('[data-log]').textContent : '');
function finish(mode, ok) {
  if (failures.length) {
    console.error('smoke     fail  ' + String(mode).padEnd(19) + ' ' + failures.join('; '));
    console.error('log was: ' + loggedNow().slice(0, 400));
    process.exit(1);
  }
  console.log('smoke     ok    ' + String(mode).padEnd(19) + ' ' + ok);
  process.exit(0);
}
const panel = body.children.find((node) => node.id === 'dqc-panel');
if (!panel) failures.push('the panel was not mounted');
if (storageOffMode) {
  if (loggedNow().indexOf('storage is off') < 0) failures.push('the panel did not warn that storage is off');
  finish('storage-off', 'panel mounts and warns with storage off');
}
if (corruptPosMode && store.has('dqc-pos')) failures.push('a corrupt panel position was not cleared');
if (corruptPosMode && panel && panel.style.left) failures.push('a corrupt panel position moved the panel');
const start = panel && panel.querySelector('#dqc-start');
const stop = panel && panel.querySelector('#dqc-stop');
const diag = panel && panel.querySelector('#dqc-diag');
// Every mode presses through the same guard; the modes differ in what they
// wait for, not in how they click a button.
const press = (button) => { if (button && button.handlers.click) button.handlers.click[0](); };
if (!diag || !diag.handlers.click || !diag.handlers.click.length) failures.push('the ? button has no handler');
const copyBtn = panel && panel.querySelector('#dqc-copy');
if (!copyBtn || !copyBtn.handlers.click || !copyBtn.handlers.click.length) failures.push('the Copy button has no handler');
if (!start || !start.handlers.click || !start.handlers.click.length) failures.push('Start has no click handler');
// Configure the list before Start: the account is already known, so this veto
// must be saved and honoured by the first selection, not discarded on Start.
const earlyList = panel && panel.querySelector('[data-list]');
if (earlyList && !earlyList.children.length) failures.push('quests were not listed before Start');
if (panel && panel.innerHTML.indexOf('role="log"') < 0) failures.push('the activity log is not announced');
if (panel && panel.innerHTML.indexOf('role="button" tabindex="0" aria-label="Change the game lane limit"') < 0) {
  failures.push('the game lane control is not keyboard reachable');
}
if (earlyList && !(earlyList.handlers.keydown && earlyList.handlers.keydown.length)) {
  failures.push('the quest pills have no keyboard handler');
}
const earlyCard = earlyList && earlyList.children.find((card) => (card.html || '').indexOf('data-id="q-game2"') >= 0);
if (earlyCard && (earlyCard.html || '').indexOf('aria-label="Select Second game"') < 0) {
  failures.push('a quest checkbox has no accessible name');
}
if (!waitingNextMode && earlyCard && (earlyCard.html || '').indexOf('role="button" tabindex="0"') < 0) {
  failures.push('a quest status pill is not keyboard reachable');
}
if (!window.__dqc || window.__dqc.selected().indexOf('q-game2') < 0) failures.push('a supported quest was not checked before Start');
const earlyChange = earlyList && earlyList.handlers.change && earlyList.handlers.change[0];
if (!earlyChange) failures.push('the quest list has no change handler before Start');
if (earlyChange) earlyChange({ target: { classList: { contains: (name) => name === 'dqc-pick' }, dataset: { id: 'q-game2' }, checked: false } });
const earlySaved = JSON.parse(store.get('dqc-opted-out:u1') || '[]');
if (earlySaved.indexOf('q-game2') < 0) failures.push('a pre-Start opt-out was not saved');

(async () => {
  // Copy has to report the journal even when the clipboard does not exist
  // (the harness case): the fallback path is what gets tested.
  if (copyBtn && copyBtn.handlers.click) {
    copyBtn.handlers.click[0]();
    await new Promise((resolve) => setTimeout(resolve, 80));
    if (loggedNow().indexOf('journal') < 0) failures.push('Copy did not report the journal');
  }

  if (autoStartMode) {
    await new Promise((r) => setTimeout(r, 600));
    const logged = loggedNow();
    if (!window.__dqc || !window.__dqc.running()) failures.push('the run did not start by itself on the quest page');
    if (logged.indexOf('starting automatically') < 0) failures.push('the auto start was not logged');
    if (!calls.filter((c) => String((c && (c.url || c.path)) || '').indexOf('/video-progress') >= 0).length) failures.push('no request was sent after the auto start');
    finish('auto-start', 'started alone on the quest page, ' + calls.length + ' requests');
  }
  if (!autoStartMode && window.__dqc && window.__dqc.running()) failures.push('the run started by itself outside the quest page');
  if (suspendedMode) {
    press(start);
    await new Promise((r) => setTimeout(r, 700));
    const logged = loggedNow();
    if (calls.length) failures.push('a suspended account still sent ' + calls.length + ' request(s)');
    if (logged.indexOf('suspended quest access') < 0) failures.push('the suspension was not reported');
    finish('suspended', '0 requests, run refused');
  }
  if (waitingNextMode) {
    press(start);
    await new Promise((r) => setTimeout(r, 900));
    if (!window.__dqc.running()) failures.push('the run stopped with every quest done');
    window.__dqc.pulse();
    await new Promise((r) => setTimeout(r, 200));
    if (!window.__dqc.waitingNext()) failures.push('the run did not wait for the next quests');
    if (loggedNow().indexOf('waiting for the next ones') < 0) failures.push('the log does not say it waits');
    const count = panel && panel.querySelector('[data-count]');
    if (!count || String(count.textContent || '').indexOf('waiting for quests') < 0) {
      failures.push('the panel does not show the waiting state');
    }
    if (!count || !/next check \d+:\d\d/.test(String(count.textContent || ''))) {
      failures.push('the waiting state does not count down to the next check');
    }
    // A new quest arrives: the same pulse adopts it and clears the wait.
    quests.set('q-next', {
      id: 'q-next',
      config: { messages: { questName: 'Fresh quest' }, taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 15, applications: [{ id: '1234' }] } } } },
      userStatus: {},
    });
    window.__dqc.pulse();
    for (let i = 0; i < 30 && window.__dqc.selected().indexOf('q-next') < 0; i += 1) {
      await new Promise((r) => setTimeout(r, 100));
    }
    if (window.__dqc.selected().indexOf('q-next') < 0) failures.push('a new quest was not adopted after the wait');
    if (window.__dqc.waitingNext()) failures.push('the waiting flag did not clear');
    if (/next check|waiting for quests/.test(String((panel && panel.querySelector('[data-count]') || {}).textContent || ''))) failures.push('the waiting countdown did not clear');
    if (!window.__dqc.running()) failures.push('the run stopped when the new quest arrived');
    press(stop);
    finish('waiting-next', 'a finished run stays armed for the next quests');
  }
  if (lateVoiceMode) {
    press(start);
    await new Promise((r) => setTimeout(r, 1400));
    const beats = () => calls.filter((c) => String((c && c.url) || '').indexOf('/heartbeat') >= 0).length;
    if (beats()) failures.push('a heartbeat went out with no call key');
    if (window.__dqc.selected().indexOf('q-act') >= 0) failures.push('an activity quest was selected with no call key');
    // The card says "Join a voice channel first": joining must be the remedy.
    voiceChannels = [{ id: 'dm1' }];
    if (window.__dqc.pulse) window.__dqc.pulse();
    for (let i = 0; i < 30 && !beats(); i += 1) await new Promise((r) => setTimeout(r, 100));
    if (!beats()) failures.push('joining a voice channel mid-run did not unlock the activity heartbeat');
    if (window.__dqc.selected().indexOf('q-act') < 0) failures.push('the activity quest was not adopted after the call key appeared');
    press(stop);
    finish('late-voice', 'a call key found mid-run unlocks activity quests');
  }
  if (inflightMode) {
    press(start);
    const videoPosted = () => calls.filter((c) => String((c && c.url) || '').indexOf('/video-progress') >= 0).length;
    for (let i = 0; i < 30 && videoPosted() < 1; i += 1) await new Promise((r) => setTimeout(r, 100));
    if (!releaseHang) failures.push('the first video call never went out');
    press(stop);
    if (releaseHang) releaseHang({ ok: true });
    await new Promise((r) => setTimeout(r, 500));
    if (videoPosted() !== 1) failures.push('a stopped run posted the video again (' + videoPosted() + ')');
    finish('inflight', 'stop leaves an in-flight post alone');
  }
  if (resumeMode) {
    press(start);
    const sent = (needle) => calls.some((c) => String((c && c.url) || '').indexOf(needle) >= 0);
    for (let i = 0; i < 30 && !sent('/quests/q-404b/enroll'); i += 1) await new Promise((r) => setTimeout(r, 100));
    if (!sent('/quests/q-404b/enroll')) failures.push('a stale skip was not retried');
    if (sent('/quests/q-404/enroll')) failures.push('a fresh skip was retried');
    if (sent('/quests/q-claim/claim-reward')) failures.push('a done quest was claimed again');
    if (sent('/quests/q-claimed/claim-reward')) failures.push('a saved done quest was claimed again');
    if (sent('/quests/q-claimfail-hist/claim-reward')) failures.push('a failed quest was claimed again');
    const count = panel && panel.querySelector('[data-count]');
    const note = 'saved journal: 2 done, ';
    if (!count || String(count.textContent || '').indexOf(note) < 0) {
      failures.push('the panel does not show the journal note: ' + JSON.stringify({
        count: count && count.textContent,
        selected: window.__dqc.selected(),
        lanes: window.__dqc.lanes(),
        urls: calls.map((c) => String(c.url || '')).slice(-12)
      }));
    }
    if (loggedNow().indexOf('saved journal: 2 done, 1 skipped, 1 failed') < 0) failures.push('the log does not show the journal note');
    if (!/saved journal: 2 done, [12] skipped, [12] failed/.test(String(count && count.textContent || ''))) {
      failures.push('the panel note lacks the skipped and failed counts');
    }
    const listNow = panel && panel.querySelector('[data-list]');
    const skipped = listNow && listNow.children
      ? listNow.children.find((card) => (card.html || '').indexOf('data-id="q-404"') >= 0)
      : null;
    if (!skipped || (skipped.html || '').indexOf('UNAVAILABLE') < 0) failures.push('a fresh skip was not left unavailable');
    press(stop);
    finish('resume', 'a journal survives a reload without redoing a quest');
  }
  if (stopMode) {
    press(start);
    // Stop must be pressed while the 429 pause is actually holding the queue.
    for (let i = 0; i < 30 && loggedNow().indexOf('rate limited') < 0; i += 1) await new Promise((r) => setTimeout(r, 100));
    if (loggedNow().indexOf('rate limited') < 0) failures.push('the 429 pause was never reached');
    press(stop);
    await new Promise((r) => setTimeout(r, 600));
    // Stop itself logs "stopped"; the proof is the rejected caller's own line.
    if (loggedNow().indexOf('video error: stopped') < 0) failures.push('the queued requests were not rejected on stop');
    finish('stop', 'stop rejects the queue while it waits');
  }
  if (hangMode) {
    press(start);
    const videoCalls = () => calls.filter((c) => String((c && c.url) || '').indexOf('/video-progress') >= 0).length;
    for (let i = 0; i < 30 && videoCalls() < 2; i += 1) await new Promise((r) => setTimeout(r, 200));
    if (videoCalls() < 2) failures.push('a hung video post wedged the queue; calls=' + videoCalls());
    finish('hang', 'a hung post does not wedge the queue');
  }
  if (ratelimitMode) {
    press(start);
    const count = panel && panel.querySelector('[data-count]');
    const videoCalls = () => calls.filter((c) => String((c && c.url) || '').indexOf('/video-progress') >= 0).length;
    for (let i = 0; i < 40 && loggedNow().indexOf('rate limited') < 0; i += 1) await new Promise((r) => setTimeout(r, 100));
    if (loggedNow().indexOf('rate limited: waiting 6.0s') < 0) failures.push('the Retry-After header was not read');
    const footer = () => String((count && count.textContent) || '');
    for (let i = 0; i < 30 && !/rate limited, \d+:\d\d left/.test(footer()); i += 1) await new Promise((r) => setTimeout(r, 100));
    if (!/rate limited, \d+:\d\d left/.test(footer())) failures.push('the footer has no countdown');
    const first = videoCalls();
    await new Promise((r) => setTimeout(r, 1500));
    if (videoCalls() !== first) failures.push('the queue retried inside the cooldown');
    for (let i = 0; i < 80 && videoCalls() === first; i += 1) await new Promise((r) => setTimeout(r, 100));
    if (videoCalls() <= first) failures.push('the queue did not resume after the cooldown');
    for (let i = 0; i < 60 && /rate limited/.test(footer()); i += 1) await new Promise((r) => setTimeout(r, 100));
    if (/rate limited/.test(footer())) failures.push('the countdown did not clear');
    press(stop);
    finish('ratelimit', 'a Retry-After 429 pauses, counts down and resumes');
  }
  if (ratelimitLongMode) {
    press(start);
    const count = panel && panel.querySelector('[data-count]');
    const videoCalls = () => calls.filter((c) => String((c && c.url) || '').indexOf('/video-progress') >= 0).length;
    for (let i = 0; i < 40 && loggedNow().indexOf('rate limited') < 0; i += 1) await new Promise((r) => setTimeout(r, 100));
    if (loggedNow().indexOf('rate limited: waiting 300.0s') < 0) failures.push('a 300-second Retry-After was not read as seconds');
    const footer = () => String((count && count.textContent) || '');
    for (let i = 0; i < 30 && !/rate limited, 5:0[01] left/.test(footer()); i += 1) await new Promise((r) => setTimeout(r, 100));
    if (!/rate limited, 5:0[01] left/.test(footer())) failures.push('the footer does not show a five-minute countdown: ' + footer());
    const first = videoCalls();
    await new Promise((r) => setTimeout(r, 1500));
    if (videoCalls() !== first) failures.push('the queue retried a five-minute cooldown');
    press(stop);
    finish('ratelimit-long', 'a five-minute Retry-After is seconds, not milliseconds');
  }
  if (ratelimitLongBodyMode) {
    press(start);
    const count = panel && panel.querySelector('[data-count]');
    const videoCalls = () => calls.filter((c) => String((c && c.url) || '').indexOf('/video-progress') >= 0).length;
    for (let i = 0; i < 40 && loggedNow().indexOf('rate limited') < 0; i += 1) await new Promise((r) => setTimeout(r, 100));
    if (loggedNow().indexOf('rate limited: waiting 300.0s') < 0) failures.push('a 300-second retry_after body was not read as seconds');
    const footer = () => String((count && count.textContent) || '');
    for (let i = 0; i < 30 && !/rate limited, 5:0[01] left/.test(footer()); i += 1) await new Promise((r) => setTimeout(r, 100));
    if (!/rate limited, 5:0[01] left/.test(footer())) failures.push('the footer does not show a five-minute countdown: ' + footer());
    const first = videoCalls();
    await new Promise((r) => setTimeout(r, 1500));
    if (videoCalls() !== first) failures.push('the queue retried a five-minute body cooldown');
    press(stop);
    finish('ratelimit-long-body', 'a five-minute body retry_after is seconds too');
  }
  if (retryMode) {
    press(start);
    // The 429 parks the queue for 12.5 s; with the deadline tied to the queue, the
    // request was rejected at 12 s and still went out afterwards.
    await new Promise((r) => setTimeout(r, 2000));
    if (loggedNow().indexOf('request timed out') >= 0) failures.push('a request timed out while it waited for a rate limit that had not expired');
    if (store.get('dqc-pause') !== undefined) failures.push('the cooldown was saved under one global key');
    if (!store.get('dqc-pause:u1')) failures.push('the cooldown was not saved for its account');
    // The saved cooldown is read again once the account is known: a reload must
    // not restart the 34-minute limit from zero and earn another one.
    press(stop);
    press(start);
    await new Promise((r) => setTimeout(r, 900));
    if (loggedNow().indexOf('cooldown from a previous paste') < 0) failures.push('a saved cooldown was not restored on a reload');
    if (loggedNow().indexOf('request timed out') >= 0) failures.push('a request timed out while it waited for a rate limit that had not expired');
    finish('retry', 'a 429 cooldown was saved for its account and survives a reload');
  }
  if (cooldownReloadMode) {
    // A reload reads the saved cooldown before any request: the queue starts
    // parked with its five-minute countdown.
    const count = panel && panel.querySelector('[data-count]');
    const videoCalls = () => calls.filter((c) => String((c && c.url) || '').indexOf('/video-progress') >= 0).length;
    store.set('dqc-pause:u1', JSON.stringify({ until: Date.now() + 300000, strikes: 2 }));
    const sentBefore = calls.length;
    press(start);
    const footer = () => String((count && count.textContent) || '');
    for (let i = 0; i < 30 && !/rate limited, 5:0[01] left/.test(footer()); i += 1) await new Promise((r) => setTimeout(r, 100));
    if (loggedNow().indexOf('cooldown from a previous paste') < 0) failures.push('a saved cooldown was not restored on a reload');
    if (!/rate limited, 5:0[01] left/.test(footer())) failures.push('the footer does not show the saved five-minute countdown: ' + footer());
    if (!/ · until \d\d:\d\d( tomorrow| on [A-Za-z]+)?( ·|$)/.test(footer())) failures.push('the footer does not show the local deadline clock: ' + footer());
    if (footer().indexOf('· strike 2') < 0) failures.push('the saved strike count is not shown: ' + footer());
    if (calls.length !== sentBefore) failures.push('a saved cooldown still sent a request');
    await new Promise((r) => setTimeout(r, 1200));
    const first = videoCalls();
    await new Promise((r) => setTimeout(r, 900));
    if (videoCalls() !== first) failures.push('the queue retried inside the saved cooldown');
    press(stop);
    // Stop inside the window cancels the re-arm: a later Start does not duplicate.
    store.set('dqc-pause:u1', JSON.stringify({ until: Date.now() + 1400, strikes: 1 }));
    press(start);
    await new Promise((r) => setTimeout(r, 300));
    press(stop);
    const stoppedAt = calls.length;
    await new Promise((r) => setTimeout(r, 2200));
    if (calls.length !== stoppedAt) failures.push('a stopped paste resumed on its own after the saved window');
    press(start);
    const resumedFrom = videoCalls();
    await new Promise((r) => setTimeout(r, 2500));
    if (videoCalls() <= resumedFrom) failures.push('a restarted paste did not run after the saved window');
    press(stop);
    // A passed cooldown is cleared at boot, so the next paste is not parked.
    const expiredFrom = videoCalls();
    store.set('dqc-pause:u1', JSON.stringify({ until: Date.now() - 1000, strikes: 2 }));
    press(start);
    await new Promise((r) => setTimeout(r, 2500));
    if (videoCalls() <= expiredFrom) failures.push('an expired cooldown parked the queue');
    if (store.get('dqc-pause:u1') !== undefined) failures.push('the expired cooldown was left on disk');
    finish('cooldown-reload', 'a saved cooldown parks a fresh paste and a clean request clears it');
  }
  press(start);
  await new Promise((r) => setTimeout(r, 1200));
  if (window.__dqc && window.__dqc.selected().indexOf('q-game2') >= 0) failures.push('a pre-Start opt-out was selected after Start');
  if (calls.some((c) => String((c && (c.url || c.path)) || '').indexOf('q-game2') >= 0)) failures.push('a pre-Start opt-out was driven');
  // Every request goes through the client queue with a 250-500 ms gap, so the first
  // video tick can sit behind four other calls: wait for the queue, not for a round number.
  await new Promise((r) => setTimeout(r, 4500));
  // The failing claim sleeps 3 s between its two attempts, so wait for the second one
  // instead of guessing a round number.
  const claimPosts = () => calls.filter((c) => String((c && c.url) || '').indexOf('q-claimfail') >= 0).length;
  for (let i = 0; i < 25 && claimPosts() < 2; i += 1) await new Promise((r) => setTimeout(r, 200));
  const video = calls.filter((c) => String((c && (c.url || c.path)) || '').indexOf('/video-progress') >= 0);
  const enrol = calls.filter((c) => String((c && (c.url || c.path)) || '').indexOf('/enroll') >= 0);
  if (video.length < 2) failures.push('the rate-limited video request was never retried; calls=' + JSON.stringify(calls.map((c) => String(c.url))));
  if (!enrol.length) failures.push('the unenrolled game quest was not enrolled');
  if (loggedNow().indexOf('rate limited') < 0) failures.push('nothing logged the 429');
  if (loggedNow().indexOf('cannot join') < 0) failures.push('the 404 on enrol was not reported');
  if (video.length && !(video[0].body && typeof video[0].body.timestamp === 'number')) failures.push('the video body has no numeric timestamp');
  const listNode = panel && panel.querySelector('[data-list]');
  const cards = listNode && listNode.children ? listNode.children.map((card) => card.html || '').join('') : '';
  if (cards.indexOf('700 Orbs') < 0) failures.push('the orb reward is not on the card');
  // A quest that has not started is listed, labelled and never touched.
  if (cards.indexOf('SOON') < 0) failures.push('the future quest is not labelled SOON');
  const soonCard = listNode && listNode.children
    ? listNode.children.find((card) => (card.html || '').indexOf('data-id="q-soon"') >= 0)
    : null;
  if (!soonCard) failures.push('the future quest has no card');
  else if ((soonCard.html || '').indexOf('disabled') < 0) failures.push('the future quest can be ticked');
  if (calls.filter((c) => String((c && c.url) || '').indexOf('q-soon') >= 0).length) failures.push('a future quest was driven');
  // A console-only quest is listed, labelled and never selected or driven; a quest
  // that also offers a desktop key is a game this script can finish.
  const cardOf = (id) => (listNode && listNode.children
    ? listNode.children.find((card) => (card.html || '').indexOf('data-id="' + id + '"') >= 0)
    : null);
  const consoleCard = cardOf('q-console');
  if (!consoleCard) failures.push('the console-only quest has no card');
  else if ((consoleCard.html || '').indexOf('MANUAL') < 0) failures.push('a console-only quest is not labelled MANUAL');
  if (window.__dqc.selected().indexOf('q-console') >= 0) failures.push('a console-only quest was selected');
  if (calls.filter((c) => String((c && (c.url || c.path)) || '').indexOf('q-console') >= 0).length) failures.push('a console-only quest was driven');
  for (const id of ['q-ach-act', 'q-ach-game']) {
    const card = cardOf(id);
    if (!card) failures.push('the achievement quest ' + id + ' has no card');
    else if ((card.html || '').indexOf('MANUAL') < 0) failures.push('an achievement quest is not labelled MANUAL');
    if (window.__dqc.selected().indexOf(id) >= 0) failures.push('an achievement quest was selected');
    if (calls.filter((c) => String((c && (c.url || c.path)) || '').indexOf(id) >= 0).length) failures.push('an achievement quest was driven');
  }
  if (window.__dqc.selected().indexOf('q-ach-mixed') < 0) failures.push('a quest with a drivable key was left alone');
  // The checkbox also carries data-id; only the pill's own tag says whether it is live.
  const pillOf = (card) => (((card && card.html) || '').match(/<span class="dqc-pill[^>]*>/) || [''])[0];
  const doneCard = cardOf('q-claimed');
  if (!doneCard || pillOf(doneCard).indexOf('title="Done"') < 0) failures.push('a done card does not say Done');
  if (pillOf(doneCard).indexOf('data-id') >= 0) failures.push('a done pill is still clickable');
  if (pillOf(consoleCard).indexOf('data-id') >= 0) failures.push('a console pill is still clickable');
  if (pillOf(consoleCard).indexOf('title="Needs a linked Xbox"') < 0) failures.push('a console card does not explain itself');
  const optCard = cardOf('q-opt');
  if (pillOf(optCard).indexOf('data-id') >= 0) failures.push('an opted-out pill is still clickable');
  if (pillOf(optCard).indexOf('title="Not selected"') < 0) failures.push('an opted-out card does not say it is not selected');
  const bothCard = cardOf('q-both');
  if (!bothCard) failures.push('the quest with two keys has no card');
  else if ((bothCard.html || '').indexOf('MANUAL') >= 0) failures.push('a quest with a desktop key was marked MANUAL');
  if (window.__dqc.selected().indexOf('q-both') < 0) failures.push('a quest with a desktop key was not selected');
  // Saved state: an opt-out is not re-selected, a saved claim is not re-sent, and a
  // saved failed claim waits for the user instead of retrying on its own.
  if (window.__dqc.selected().indexOf('q-opt') >= 0) failures.push('a saved opt-out was selected again');
  if (calls.some((c) => String(c.url || '').indexOf('/quests/q-opt/') >= 0)) failures.push('a saved opt-out was driven');
  if (calls.some((c) => String(c.url || '').indexOf('/quests/q-claimed/claim-reward') >= 0)) failures.push('a saved claim was sent again');
  if (calls.some((c) => String(c.url || '').indexOf('/quests/q-claimfail-hist/claim-reward') >= 0)) failures.push('a saved failed claim was retried');
  // A refused claim gets exactly two attempts, then a pill the user has to press.
  if (claimPosts() !== 2) failures.push('the failing claim was attempted ' + claimPosts() + ' times, expected 2');
  if (cards.indexOf('dqc-claim') < 0) failures.push('the failed claim left no CLAIM pill');
  const logBox = panel && panel.querySelector('[data-log]');
  const logged = logBox ? logBox.textContent : '';
  if (logged.indexOf('quests on this account') < 0) failures.push('the run never logged the quest count');
  const claim = calls.filter((c) => String((c && (c.url || c.path)) || '').indexOf('/claim-reward') >= 0);
  if (!claim.length) failures.push('the completed quest was never claimed');
  if (claim.length && claim[0].body && claim[0].body.traffic_metadata_sealed === undefined) failures.push('the claim body is missing the sealed blob');
  // One journal owns the outcome: the old done/failed lists are imported once and
  // retired, so a new claim is saved there and nowhere else.
  const journal = JSON.parse(localStorage.getItem('dqc-journal:u1') || '{}');
  if (!journal['q-claim'] || journal['q-claim'].state !== 'done') failures.push('a successful claim was not saved');
  if (!journal['q-claimfail'] || journal['q-claimfail'].state !== 'failed') failures.push('a failed claim was not saved');
  if (!journal['q-claimed'] || journal['q-claimed'].state !== 'done') failures.push('a saved done quest was not imported');
  if (JSON.parse(localStorage.getItem('dqc-claimed:u1') || '[]').length) failures.push('the old done list was not retired');
  if (JSON.parse(localStorage.getItem('dqc-claim-failed:u1') || '[]').length) failures.push('the old failed list was not retired');
  const beats = calls.filter((c) => String((c && (c.url || c.path)) || '').indexOf('/heartbeat') >= 0);
  if (!beats.length) failures.push('the activity quest never sent a heartbeat');
  else if (beats[0].body && beats[0].body.stream_key !== 'call:dm1:u1') failures.push('the heartbeat carried the wrong stream key');
  const announced = events.find((e) => e.type === 'RUNNING_GAMES_CHANGE' && e.added && e.added.length);
  if (!announced) failures.push('no game was announced to the client');
  else {
    if (!Array.isArray(announced.games)) failures.push('the game event has no games array');
    else if (!announced.games.some((g) => String(g.id) === String(announced.added[0] && announced.added[0].id))) failures.push('the stand-in is missing from the games array');
    // Discord lowercases game fields in its own handler; an undefined one throws there.
    if (typeof announced.added[0].distributor !== 'string') failures.push('the stand-in has no distributor string');
    if (announced.added[0].someFieldNobodySets !== '') failures.push('an unknown string field is not an empty string');
  }
  const lanes = window.__dqc && window.__dqc.lanes ? window.__dqc.lanes() : null;
  if (!lanes) failures.push('the lane snapshot is not exposed');
  else {
    if (lanes.videoLimit !== 1) failures.push('the video lane is not single-cadence');
    if (lanes.game > lanes.gameLimit) failures.push('the game lane exceeded its limit');
    if (lanes.game < 1) failures.push('no game quest was started on its lane');
    const target = lanes.active[0];
    window.__dqc.pause(target);
    await new Promise((r) => setTimeout(r, 400));
    const held = window.__dqc.lanes();
    if (held.paused.indexOf(target) < 0) failures.push('the pause did not stick');
    if (held.active.indexOf(target) >= 0) failures.push('a paused quest kept its process');
    if (held.game > held.gameLimit) failures.push('the backfill exceeded the game limit');
    const pausedLane = panel && panel.querySelector('[data-lanes]');
    const pausedText = pausedLane ? pausedLane.textContent : '';
    if (pausedText.indexOf(held.paused.length + ' paused') < 0) failures.push('the lane label dropped the paused count');
    if (pausedLane && String(pausedLane.getAttribute('aria-label') || '').indexOf(held.paused.length + ' paused') < 0) {
      failures.push('the lane label hides the paused count from screen readers');
    }
    window.__dqc.resume(target);
    await new Promise((r) => setTimeout(r, 400));
    const resumed = window.__dqc.lanes();
    if (resumed.paused.indexOf(target) >= 0) failures.push('resume did not clear the pause');
    const resumedLane = panel && panel.querySelector('[data-lanes]');
    const resumedText = resumedLane ? resumedLane.textContent : '';
    const expectedPaused = resumed.paused.length ? resumed.paused.length + ' paused' : '';
    if (expectedPaused ? resumedText.indexOf(expectedPaused) < 0 : resumedText.indexOf(' paused') >= 0) {
      failures.push('the lane label kept a stale pause count');
    }
  }
  press(diag);
  await new Promise((r) => setTimeout(r, 200));
  const after = logBox ? logBox.textContent : '';
  if (after.indexOf('blocked until') < 0) failures.push('the diagnosis printed nothing about the block');
  if (after.indexOf('18 quests') < 0) failures.push('the diagnosis miscounted the quests');
  // A quest discovered after Start is adopted by the next pulse, not the next paste.
  quests.set('q-late', {
    id: 'q-late',
    config: { messages: { questName: 'Late video' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 30 } } } },
    userStatus: {}
  });
  if (window.__dqc && window.__dqc.pulse) window.__dqc.pulse();
  await new Promise((r) => setTimeout(r, 1800));
  if (!window.__dqc || window.__dqc.selected().indexOf('q-late') < 0) failures.push('a quest discovered mid-run was not selected');
  if (loggedNow().indexOf('new quest') < 0) failures.push('the mid-run adoption was not logged');
  if (!calls.some((c) => String(c.url || '').indexOf('/quests/q-late/enroll') >= 0)) failures.push('a quest discovered mid-run was not enrolled');
  // A future quest is re-evaluated in place once its start time passes.
  quests.get('q-soon').config.startsAt = new Date(Date.now() - 1000).toISOString();
  if (window.__dqc && window.__dqc.pulse) window.__dqc.pulse();
  await new Promise((r) => setTimeout(r, 600));
  if (!window.__dqc || window.__dqc.selected().indexOf('q-soon') < 0) failures.push('a quest that started mid-run was not selected');
  if (!calls.some((c) => String(c.url || '').indexOf('/quests/q-soon/enroll') >= 0)) failures.push('a quest that started mid-run was not enrolled');
  // Completion while running must claim even though the quest is no longer pending.
  quests.set('q-done-late', {
    id: 'q-done-late',
    config: { messages: { questName: 'Late completed' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 30 } } } },
    userStatus: { enrolledAt: '2026-01-01T00:00:00Z', completedAt: '2026-01-02T00:00:00Z', progress: { WATCH_VIDEO: { value: 30 } } }
  });
  if (window.__dqc && window.__dqc.pulse) window.__dqc.pulse();
  await new Promise((r) => setTimeout(r, 800));
  if (!calls.some((c) => String(c.url || '').indexOf('/quests/q-done-late/claim-reward') >= 0)) failures.push('a quest completed mid-run was not claimed');
  // A failed join must not leave the quest seen forever: the next pulse retries it.
  quests.set('q-retry', {
    id: 'q-retry',
    config: { messages: { questName: 'Retry video' }, taskConfigV2: { tasks: { WATCH_VIDEO: { target: 30 } } } },
    userStatus: {}
  });
  if (window.__dqc && window.__dqc.pulse) window.__dqc.pulse();
  for (let i = 0; i < 20 && loggedNow().indexOf('join will be retried') < 0; i += 1) {
    await new Promise((r) => setTimeout(r, 500));
  }
  if (loggedNow().indexOf('join will be retried') < 0) failures.push('a transient enroll failure was not scheduled for retry');
  if (window.__dqc.selected().indexOf('q-retry') < 0) failures.push('a quest with a failed join was not kept for retry');
  for (let i = 0; i < 40 && calls.filter((c) => String(c.url || '').indexOf('/quests/q-retry/enroll') >= 0).length < 2; i += 1) {
    await new Promise((r) => setTimeout(r, 500));
  }
  if (calls.filter((c) => String(c.url || '').indexOf('/quests/q-retry/enroll') >= 0).length < 2) failures.push('a transient enroll failure was not retried');
  if (window.__dqc.selected().indexOf('q-retry') < 0) failures.push('the retried quest was not selected');
  // Enrolment alone is not adoption: the video lane must actually drive the late
  // quest on its next cadence (7-9.5 s), using the store's enrolledAt.
  for (let i = 0; i < 30; i += 1) {
    if (calls.some((c) => String(c.url || '').indexOf('/quests/q-late/video-progress') >= 0)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!calls.some((c) => String(c.url || '').indexOf('/quests/q-late/video-progress') >= 0)) {
    failures.push('the mid-run quest was enrolled but never driven');
  }
  // Pausing must stop the beat, and both ways back in (the pill and the checkbox)
  // must start it again without waiting for the next minute's pulse. The harness
  // clock runs at 40x, so a 15 s beat is ~375 ms here.
  const actBeats = () => calls.filter((c) => String((c && c.url) || '').indexOf('/quests/q-act-long/heartbeat') >= 0 && !(c.body && c.body.terminal));
  for (let i = 0; i < 30 && !actBeats().length; i += 1) await new Promise((r) => setTimeout(r, 50));
  if (!actBeats().length) failures.push('the long activity never sent a heartbeat');
  window.__dqc.pause('q-act-long');
  await new Promise((r) => setTimeout(r, 150));
  const beatCount = actBeats().length;
  await new Promise((r) => setTimeout(r, 900));
  if (actBeats().length > beatCount) failures.push('a paused activity kept heartbeating');
  window.__dqc.resume('q-act-long');
  for (let i = 0; i < 40 && actBeats().length <= beatCount; i += 1) await new Promise((r) => setTimeout(r, 50));
  if (actBeats().length <= beatCount) failures.push('a resumed activity waited for the next pulse');
  // Ticking the card again is the other way back in, and it must beat at once too.
  // Untick while it runs (not paused), so the only thing stopping it is the tick.
  const picker = panel.querySelector('[data-list]').handlers.change[0];
  picker({ target: { classList: { contains: (name) => name === 'dqc-pick' }, dataset: { id: 'q-act-long' }, checked: false } });
  await new Promise((r) => setTimeout(r, 450));
  const stopped = actBeats().length;
  await new Promise((r) => setTimeout(r, 700));
  if (actBeats().length > stopped) failures.push('an unticked activity kept heartbeating');
  picker({ target: { classList: { contains: (name) => name === 'dqc-pick' }, dataset: { id: 'q-act-long' }, checked: true } });
  for (let i = 0; i < 40 && actBeats().length <= stopped; i += 1) await new Promise((r) => setTimeout(r, 50));
  if (actBeats().length <= stopped) failures.push('a re-ticked activity waited for the next pulse');
  window.__dqc.pause('q-act-long');
  press(stop);
  const before = calls.length;
  await new Promise((r) => setTimeout(r, 800));
  if (calls.length !== before) failures.push('requests continued after Stop');

  const list = panel && panel.querySelector('[data-list]');
  const change = list && list.handlers.change && list.handlers.change[0];
  if (!change) failures.push('the quest list has no change handler');
  if (change) {
    change({ target: { classList: { contains: (name) => name === 'dqc-pick' }, dataset: { id: 'q-game' }, checked: false } });
    const savedOptOut = JSON.parse(localStorage.getItem('dqc-opted-out:u1') || '[]');
    if (savedOptOut.indexOf('q-game') < 0) failures.push('an opt-out was not saved');
    calls.length = 0;
    press(start);
    await new Promise((r) => setTimeout(r, 2500));
    if (calls.filter((c) => String((c && (c.url || c.path)) || '').indexOf('q-claimfail') >= 0).length) failures.push('a failed claim was retried on its own after a restart');
    const again = calls.filter((c) => String((c && (c.url || c.path)) || '').indexOf('q-game') >= 0);
    if (again.length) failures.push('an unchecked quest was still driven');
    if (window.__dqc.selected().indexOf('q-game') >= 0) failures.push('a saved opt-out was selected after restart');
    if (!calls.filter((c) => String((c && (c.url || c.path)) || '').indexOf('/video-progress') >= 0).length) failures.push('the checked quest stopped running after a restart');
  if (loggedNow().indexOf('request timed out') >= 0) failures.push('a request timed out while it waited for a rate limit that had not expired');
    press(stop);
  }
  // A different account must not inherit the previous account's opt-out or
  // selection: u2 has no saved veto, so q-game comes back.
  press(stop);
  userAccount = 'u2';
  calls.length = 0;
  press(start);
  await new Promise((r) => setTimeout(r, 1800));
  if (!window.__dqc || window.__dqc.selected().indexOf('q-game') < 0) failures.push('a new account inherited the previous opt-out');
  if (window.__dqc && window.__dqc.lanes().paused.length) failures.push('a new account inherited the previous pause');
  press(stop);
  // Back on u1 the pause is still there: it was saved for its owner, and the
  // old global list (seeded before Start) was adopted once, for it alone.
  userAccount = 'u1';
  calls.length = 0;
  press(start);
  await new Promise((r) => setTimeout(r, 1500));
  if (!window.__dqc || window.__dqc.lanes().paused.indexOf('q-act-long') < 0) failures.push('a pause did not survive the account round-trip');
  if (JSON.parse(store.get('dqc-paused:u1') || '[]').indexOf('q-legacy') < 0) failures.push('the old global pause list was not adopted');
  if (store.get('dqc-paused') !== '[]') failures.push('the old global pause list was replayed for the next account');
  press(stop);
  // A cooldown belongs to its account: u2 must not wait out u1's 34 minutes.
  const clearLog = () => { const node = panel && panel.querySelector('[data-log]'); if (node) node.textContent = ''; };
  store.set('dqc-pause:u1', String(Date.now() + 34 * 60000));
  userAccount = 'u2';
  calls.length = 0;
  clearLog();
  press(start);
  await new Promise((r) => setTimeout(r, 1200));
  if (loggedNow().indexOf('cooldown from a previous paste') >= 0) failures.push('a new account inherited the previous cooldown');
  press(stop);
  // Back on u1 the saved cooldown is read again at the start of the run.
  userAccount = 'u1';
  calls.length = 0;
  clearLog();
  press(start);
  await new Promise((r) => setTimeout(r, 1200));
  if (loggedNow().indexOf('cooldown from a previous paste') < 0) failures.push('a saved cooldown was not restored for its account');
  press(stop);
  const mode = corruptPosMode ? 'corrupt-pos' : (useName ? 'displayName' : 'prototype');
  finish(mode, calls.length + ' requests, ' + video.length + ' video, ' + enrol.length + ' enrol, ' + claim.length + ' claim, lanes Game ' + (lanes ? lanes.game + '/' + lanes.gameLimit + ' · Video ' + lanes.video + '/' + lanes.videoLimit : 'none'));
})();
