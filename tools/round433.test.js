'use strict';

// 4.33.0: Orb balance, desktop notifications and the claim history dialog.
// The balance comes from Discord's VirtualCurrencyStore or one read-only GET
// of /users/@me/virtual-currency/balance. Notifications use the browser
// Notification API and fail silent when it is missing or blocked. History
// lists, copies and clears the local claim history per account.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel, QUESTS } = require('./panel-harness');
const { version } = require('../package.json');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function fakeNotification(permission = 'granted', requestResult = 'granted', mode = 'promise') {
  const calls = [];
  class FakeNotification {
    static permission = permission;
    static requestPermission() {
      calls.push('request');
      if (mode === 'throw') throw new Error('blocked');
      if (mode === 'sync') return requestResult;
      if (mode === 'reject') return Promise.reject(new Error('no'));
      return Promise.resolve(requestResult);
    }
    constructor(title, options) {
      this.title = title;
      this.options = options;
      this.onclick = null;
      calls.push({ title, options, note: this });
    }
  }
  FakeNotification.calls = calls;
  return FakeNotification;
}

(async () => {
  assert.equal(version, '4.49.0', 'the package carries the new version');

  // ---- pure helpers: balance value, store read and number text -----------
  const panel = loadPanel(QUESTS);
  const { api, document, context } = panel;
  assert.equal(api.orbBalanceValue(0), 0, 'zero is a real balance');
  assert.equal(api.orbBalanceValue(1250), 1250);
  assert.equal(api.orbBalanceValue(-1), null, 'a negative balance is not a number');
  assert.equal(api.orbBalanceValue(1.5), null, 'a fraction is not a balance');
  assert.equal(api.orbBalanceValue('100'), null, 'a string is not a balance');
  assert.equal(api.orbBalanceValue(null), null);
  assert.equal(api.orbBalanceValue(Number.MAX_SAFE_INTEGER + 1), null, 'an unsafe integer is rejected');
  assert.equal(api.orbBalanceOf(null), null);
  assert.equal(api.orbBalanceOf({}), null);
  assert.equal(api.orbBalanceOf({ currencyStore: { getCurrentBalance: () => 1250 } }), 1250, 'the store method wins');
  assert.equal(api.orbBalanceOf({ currencyStore: { balance: 300 } }), 300, 'a plain balance field works too');
  assert.equal(api.orbBalanceOf({ currencyStore: { getCurrentBalance: () => { throw new Error('gone'); } } }), null, 'a throwing store reads null');
  assert.equal(api.orbBalanceOf({ currencyStore: { getCurrentBalance: () => -5 } }), null, 'a bad store value reads null');
  assert.equal(api.orbsText(0), '0');
  assert.equal(api.orbsText(1250), '1,250');
  assert.equal(api.orbsText(1500), '1,500');
  assert.equal(api.orbsText(1234567), '1,234,567');
  assert.equal(api.orbsText(-3), '0', 'negative text clamps to zero');
  assert.equal(api.orbsText('nope'), '0', 'junk text reads zero');

  // ---- balance in the footer ---------------------------------------------
  const balance = document.querySelector('[data-balance]');
  assert.ok(balance, 'the footer has the balance control');
  assert.equal(balance.textContent, 'balance —', 'the balance starts unread');
  assert.equal(balance.getAttribute('role'), 'button');
  assert.equal(balance.getAttribute('tabindex'), '0');
  assert.match(balance.getAttribute('title'), /balance/i);
  assert.match(balance.getAttribute('aria-label'), /not read/i);
  assert.equal(balance.parentNode, document.querySelector('#dqc-foot'), 'the balance sits in the footer');
  const sheet = document.querySelector('#dqc-panel').ownerDocument.head.children.find((node) => node.tagName === 'STYLE').textContent;
  assert.ok(sheet.includes('#dqc-panel[data-mode=simple] #dqc-foot [data-balance]'), 'simple mode hides the balance');
  assert.match(sheet, /#dqc-foot \[data-balance\]\{cursor:pointer\}/);

  api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u1' }) }, currencyStore: { getCurrentBalance: () => 1250 } };
  api.render();
  assert.equal(balance.textContent, 'balance 1,250 orbs', 'the store balance paints with thousands');
  assert.equal(balance.getAttribute('aria-label'), 'Orb balance 1250 Orbs. Activate to refresh.');
  api.state.mods.currencyStore = { getCurrentBalance: () => 1300 };
  api.render();
  assert.equal(balance.textContent, 'balance 1,300 orbs', 'a live store change paints on the next render');
  api.state.lines.length = 0;
  balance.click();
  await sleep(5);
  assert.ok(api.state.lines.some((line) => line.text === 'balance 1,300 orbs'), 'a manual refresh logs the store number');

  // The API module answers one read-only GET.
  const apiPanel = loadPanel(QUESTS);
  const seen = [];
  apiPanel.api.state.mods = {
    userStore: { getCurrentUser: () => ({ id: 'u1' }) },
    api: { get: async (opts) => { seen.push(opts); return { body: { balance: 4321 } }; } },
  };
  assert.equal(await apiPanel.api.refreshBalance(true), 4321);
  assert.equal(seen.length, 1, 'the balance endpoint is asked once');
  assert.equal(seen[0].url, '/users/@me/virtual-currency/balance', 'the balance endpoint is the virtual currency balance');
  assert.equal(apiPanel.document.querySelector('[data-balance]').textContent, 'balance 4,321 orbs');
  assert.ok(apiPanel.api.state.lines.some((line) => line.text === 'balance 4,321 orbs'));

  // Same-origin fetch fills the balance when the API module has no get.
  const fetchPanel = loadPanel(QUESTS);
  const urls = [];
  fetchPanel.api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u1' }) } };
  fetchPanel.context.fetch = async (url, opts) => {
    urls.push({ url, opts });
    return { ok: true, json: async () => ({ balance: 777 }) };
  };
  assert.equal(await fetchPanel.api.refreshBalance(true), 777);
  assert.equal(urls.length, 1);
  assert.equal(urls[0].url, '/api/v10/users/@me/virtual-currency/balance');
  assert.equal(urls[0].opts.credentials, 'include');
  assert.equal(fetchPanel.document.querySelector('[data-balance]').textContent, 'balance 777 orbs');

  // Fail-closed paths: no account, account switch, bad body, offline, busy.
  const noAccount = loadPanel(QUESTS);
  noAccount.api.state.mods = { userStore: { getCurrentUser: () => null } };
  assert.equal(await noAccount.api.refreshBalance(true), null);
  assert.ok(noAccount.api.state.lines.some((line) => line.text === 'balance unavailable: no account signed in'));

  const switched = loadPanel(QUESTS);
  let accountId = 'u1';
  switched.api.state.mods = { userStore: { getCurrentUser: () => ({ id: accountId }) } };
  switched.context.fetch = async () => { accountId = 'u2'; return { ok: true, json: async () => ({ balance: 999 }) }; };
  assert.equal(await switched.api.refreshBalance(true), null, 'an account switch during the read discards the answer');
  assert.equal(switched.document.querySelector('[data-balance]').textContent, 'balance —');

  const badBody = loadPanel(QUESTS);
  badBody.api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u1' }) } };
  badBody.context.fetch = async () => ({ ok: true, json: async () => ({ balance: 'many' }) });
  assert.equal(await badBody.api.refreshBalance(true), null);
  assert.ok(badBody.api.state.lines.some((line) => line.text === 'balance unavailable'));

  const offline = loadPanel(QUESTS);
  offline.api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u1' }) } };
  offline.context.fetch = async () => { throw new Error('offline'); };
  assert.equal(await offline.api.refreshBalance(true), null);
  assert.ok(offline.api.state.lines.some((line) => line.text === 'balance unavailable: offline'));

  const busy = loadPanel(QUESTS);
  busy.api.state.balanceBusy = true;
  busy.api.state.balance = 50;
  assert.equal(await busy.api.refreshBalance(true), 50, 'a read in flight is not doubled');

  const stale = loadPanel(QUESTS);
  stale.api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u1' }) } };
  stale.context.fetch = async () => ({ ok: true, json: async () => ({ balance: 1250 }) });
  assert.equal(await stale.api.refreshBalance(false), 1250);
  assert.equal(stale.document.querySelector('[data-balance]').textContent, 'balance 1,250 orbs');
  stale.api.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u2' }) } };
  stale.api.render();
  assert.equal(stale.document.querySelector('[data-balance]').textContent, 'balance —', 'a balance from another account is not shown');

  // ---- desktop notifications ---------------------------------------------
  const notifyPanel = loadPanel(QUESTS);
  const notifyBtn = notifyPanel.document.querySelector('[data-notify-toggle]');
  assert.ok(notifyBtn, 'the tools row has the notify toggle');
  assert.equal(notifyBtn.textContent, 'notify off');
  assert.equal(notifyBtn.getAttribute('role'), 'button');
  assert.equal(notifyBtn.getAttribute('tabindex'), '0');
  assert.equal(notifyBtn.getAttribute('aria-pressed'), 'false');
  assert.equal(notifyPanel.api.notifyOn(), false);

  notifyPanel.api.state.lines.length = 0;
  notifyBtn.click();
  assert.ok(notifyPanel.api.state.lines.some((line) => line.text === 'notifications are not available here'), 'no Notification API is a clear warning');
  assert.equal(notifyPanel.api.notifyOn(), false);

  notifyPanel.context.Notification = fakeNotification('denied');
  notifyBtn.click();
  assert.ok(notifyPanel.api.state.lines.some((line) => line.text === 'notifications are blocked in this app'));
  assert.equal(notifyPanel.api.notifyOn(), false);

  notifyPanel.context.Notification = fakeNotification('default', 'granted');
  notifyBtn.click();
  await sleep(5);
  assert.equal(notifyPanel.api.notifyOn(), true, 'a granted permission turns notifications on');
  assert.equal(notifyPanel.context.localStorage.getItem('dqc-notify'), '1');
  assert.equal(notifyBtn.textContent, 'notify on');
  assert.equal(notifyBtn.getAttribute('aria-pressed'), 'true');
  assert.ok(notifyPanel.api.state.lines.some((line) => line.text === 'notifications on'));
  notifyBtn.click();
  assert.equal(notifyPanel.api.notifyOn(), false, 'a second click turns notifications off');
  assert.equal(notifyPanel.context.localStorage.getItem('dqc-notify'), null);
  assert.equal(notifyBtn.textContent, 'notify off');
  assert.ok(notifyPanel.api.state.lines.some((line) => line.text === 'notifications off'));

  const deniedAsk = loadPanel(QUESTS);
  deniedAsk.context.Notification = fakeNotification('default', 'denied');
  deniedAsk.document.querySelector('[data-notify-toggle]').click();
  await sleep(5);
  assert.equal(deniedAsk.api.notifyOn(), false);
  assert.ok(deniedAsk.api.state.lines.some((line) => line.text === 'notifications were not allowed'));

  const rejectedAsk = loadPanel(QUESTS);
  rejectedAsk.context.Notification = fakeNotification('default', 'granted', 'reject');
  rejectedAsk.document.querySelector('[data-notify-toggle]').click();
  await sleep(5);
  assert.equal(rejectedAsk.api.notifyOn(), false);
  assert.ok(rejectedAsk.api.state.lines.some((line) => line.text === 'notifications were not allowed'));

  const syncAsk = loadPanel(QUESTS);
  syncAsk.context.Notification = fakeNotification('default', 'granted', 'sync');
  syncAsk.document.querySelector('[data-notify-toggle]').click();
  assert.equal(syncAsk.api.notifyOn(), true, 'a sync granted answer turns notifications on');

  const syncNo = loadPanel(QUESTS);
  syncNo.context.Notification = fakeNotification('default', 'denied', 'sync');
  syncNo.document.querySelector('[data-notify-toggle]').click();
  assert.equal(syncNo.api.notifyOn(), false);
  assert.ok(syncNo.api.state.lines.some((line) => line.text === 'notifications were not allowed'));

  const throwingAsk = loadPanel(QUESTS);
  throwingAsk.context.Notification = fakeNotification('default', 'granted', 'throw');
  throwingAsk.document.querySelector('[data-notify-toggle]').click();
  assert.equal(throwingAsk.api.notifyOn(), false);
  assert.ok(throwingAsk.api.state.lines.some((line) => line.text === 'notifications are not available here'));

  const granted = loadPanel(QUESTS);
  granted.context.Notification = fakeNotification('granted');
  granted.document.querySelector('[data-notify-toggle]').click();
  assert.equal(granted.api.notifyOn(), true, 'an already granted permission turns on at once');

  // A new ready quest sends one notification with its name and Orbs.
  const readyPanel = loadPanel(QUESTS, { store: { 'dqc-notify': '1' } });
  const ReadyNote = fakeNotification('granted');
  readyPanel.context.Notification = ReadyNote;
  let focused = 0;
  readyPanel.context.focus = () => { focused += 1; };
  const fresh = {
    id: 'fresh',
    config: {
      messages: { questName: 'Fresh reward' },
      rewards: [{ orbQuantity: 40 }],
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60, applications: [{ id: '1' }] } } },
    },
    userStatus: { completedAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 60 } } },
  };
  readyPanel.api.setQuests([...QUESTS, fresh]);
  const sent = ReadyNote.calls.filter((entry) => typeof entry === 'object');
  assert.equal(sent.length, 1, 'one notification for the new ready quest');
  assert.equal(sent[0].title, 'Quest ready to claim');
  assert.equal(sent[0].options.body, 'Fresh reward · 40 Orbs');
  assert.equal(sent[0].options.tag, 'dqc-ready-fresh');
  assert.equal(sent[0].options.silent, true, 'the panel beep owns the sound');
  sent[0].note.onclick();
  assert.equal(focused, 1, 'clicking the notification focuses the window');
  readyPanel.api.render();
  assert.equal(ReadyNote.calls.filter((entry) => typeof entry === 'object').length, 1, 'a plain re-render does not notify again');

  // A quest that ends inside 24 hours notifies once.
  const soon = {
    id: 'soon',
    config: {
      messages: { questName: 'Ends soon' },
      expiresAt: new Date(Date.now() + 2 * 3600000 + 10 * 60000).toISOString(),
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 60, applications: [{ id: '1' }] } } },
    },
    userStatus: {},
  };
  const soonPanel = loadPanel([], { store: { 'dqc-notify': '1' } });
  const SoonNote = fakeNotification('granted');
  soonPanel.context.Notification = SoonNote;
  soonPanel.api.setQuests([soon]);
  const soonSent = SoonNote.calls.filter((entry) => typeof entry === 'object');
  assert.equal(soonSent.length, 1, 'the expiring alert sends one notification');
  assert.equal(soonSent[0].title, 'Quest ends soon');
  assert.match(soonSent[0].options.body, /^Ends soon ends in 2h 10m$/);
  assert.equal(soonSent[0].options.tag, 'dqc-expire-soon');

  // Off, missing permission and a throwing constructor all stay silent.
  const silent = loadPanel(QUESTS);
  silent.context.Notification = fakeNotification('granted');
  assert.equal(silent.api.notifyReady('Title', 'Body', 'tag'), false, 'off means no notification');
  silent.context.localStorage.setItem('dqc-notify', '1');
  silent.context.Notification = fakeNotification('denied');
  assert.equal(silent.api.notifyReady('Title', 'Body', 'tag'), false, 'a denied permission stays silent');
  silent.context.Notification = class { constructor() { throw new Error('no'); } static permission = 'granted'; };
  assert.equal(silent.api.notifyReady('Title', 'Body', 'tag'), false, 'a throwing constructor stays silent');
  silent.context.Notification = undefined;
  assert.equal(silent.api.notifyReady('Title', 'Body', 'tag'), false, 'no API stays silent');

  // ---- claim history dialog ----------------------------------------------
  const t1 = new Date(2026, 11, 20, 9, 5, 0).getTime();
  const t2 = new Date(2026, 11, 21, 14, 30, 0).getTime();
  assert.equal(api.historyWhen(t1), '2026-12-20 09:05');
  assert.equal(api.historyWhen('nope'), 'unknown date');
  assert.equal(api.historyRows(null).length, 0);
  assert.equal(api.historyRows([{ id: 'a', name: 'Old', orbs: 25, at: t1 }, { id: 'b', name: 'New', orbs: 1500, at: t2 }, { id: 'junk' }]).map((entry) => entry.name).join(','), 'New,Old', 'newest first, junk dropped');
  assert.equal(api.historyText([]), 'quest history v4.49.0 · 0 quests · 0 Orbs');
  assert.equal(api.historyText([{ id: 'a', name: 'One', orbs: 25, at: t1 }]), 'quest history v4.49.0 · 1 quest · 25 Orbs\n2026-12-20 09:05 · One · 25 Orbs');
  assert.equal(api.historyText([{ id: 'a', name: 'One', orbs: 25, at: t1 }, { id: 'b', name: 'Two', orbs: 1500, at: t2 }]).split('\n')[0], 'quest history v4.49.0 · 2 quests · 1,525 Orbs');

  const histPanel = loadPanel([]);
  const histDoc = histPanel.document;
  const histApi = histPanel.api;
  histApi.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u1' }) } };
  histPanel.context.localStorage.setItem('dqc-history:u1', JSON.stringify([
    { id: 'a', name: 'Old quest', orbs: 25, at: t1 },
    { id: 'b', name: 'New quest', orbs: 1500, at: t2 },
  ]));
  histApi.render();
  assert.equal(histDoc.querySelector('[data-history]').textContent, 'history 2 quests · 1,525 orbs');
  const historyBtn = histDoc.querySelector('[data-history-open]');
  const historyBox = histDoc.querySelector('#dqc-history');
  assert.ok(historyBtn, 'the tools row has the history button');
  assert.equal(historyBtn.tagName, 'BUTTON');
  assert.equal(historyBtn.textContent, 'history');
  assert.equal(historyBtn.getAttribute('aria-haspopup'), 'dialog');
  assert.equal(historyBtn.getAttribute('aria-expanded'), 'false');
  assert.ok(historyBox && historyBox.hidden, 'the history dialog starts hidden');
  assert.equal(historyBox.getAttribute('role'), 'dialog');
  assert.equal(historyBox.getAttribute('aria-modal'), 'true');
  assert.equal(historyBox.getAttribute('aria-labelledby'), 'dqc-history-title');

  historyBtn.click();
  assert.equal(historyBox.hidden, false, 'the history button opens the dialog');
  assert.equal(historyBtn.getAttribute('aria-expanded'), 'true');
  assert.equal(histDoc.activeElement.id, 'dqc-history-close', 'focus enters the dialog');
  const rows = historyBox.querySelectorAll('.dqc-history-row');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].querySelector('.dqc-history-name').textContent, 'New quest', 'the newest claim is first');
  assert.equal(rows[0].querySelector('.dqc-history-meta').textContent, '2026-12-21 14:30 · 1500 Orbs');
  assert.equal(rows[1].querySelector('.dqc-history-name').textContent, 'Old quest');

  histApi.state.lines.length = 0;
  historyBox.querySelector('#dqc-history-copy').click();
  await sleep(5);
  assert.equal(histPanel.clipboard[0], histApi.historyText([{ id: 'a', name: 'Old quest', orbs: 25, at: t1 }, { id: 'b', name: 'New quest', orbs: 1500, at: t2 }]));
  assert.ok(histApi.state.lines.some((line) => line.text === 'History copied to the clipboard: 2 quests'));

  histPanel.context.navigator = { clipboard: { writeText: async () => { throw new Error('denied'); } } };
  historyBox.querySelector('#dqc-history-copy').click();
  await sleep(5);
  assert.ok(histApi.state.lines.some((line) => line.text === 'Clipboard unavailable; the history has 2 quests'));

  // Clear arms on the first click, clears on the second, and a stale arm does not clear.
  const clearBtn = historyBox.querySelector('#dqc-history-clear');
  clearBtn.click();
  assert.equal(clearBtn.textContent, 'press again to clear');
  assert.equal(clearBtn.getAttribute('data-armed'), '1');
  assert.ok(histPanel.context.localStorage.getItem('dqc-history:u1'), 'the first click only arms');
  histApi.state.historyArm = Date.now() - 6000;
  clearBtn.click();
  assert.equal(clearBtn.textContent, 'press again to clear', 'a stale arm arms again instead of clearing');
  assert.ok(histPanel.context.localStorage.getItem('dqc-history:u1'));
  clearBtn.click();
  assert.equal(histPanel.context.localStorage.getItem('dqc-history:u1'), null, 'the second click clears the history');
  assert.equal(histDoc.querySelector('[data-history]').textContent, 'history empty');
  assert.equal(histDoc.querySelector('[data-orbtoday]').textContent, 'today: 0 orbs');
  assert.equal(histDoc.querySelector('[data-streak]').textContent, 'no claim streak');
  assert.equal(clearBtn.textContent, 'clear history');
  assert.equal(clearBtn.getAttribute('data-armed'), '0');
  assert.match(historyBox.querySelector('[data-history-list]').textContent, /No claimed quests saved yet/);
  assert.ok(histApi.state.lines.some((line) => line.text === 'history cleared'));

  // Per-account isolation: a second account has its own history.
  histPanel.context.localStorage.setItem('dqc-history:u2', JSON.stringify([{ id: 'c', name: 'Other account', orbs: 10, at: t2 }]));
  histApi.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u2' }) } };
  histApi.render();
  assert.equal(histDoc.querySelector('[data-history]').textContent, 'history 1 quest · 10 orbs');
  assert.equal(historyBox.querySelectorAll('.dqc-history-row')[0].querySelector('.dqc-history-name').textContent, 'Other account', 'an open dialog repaints for the new account');
  histApi.state.mods = { userStore: { getCurrentUser: () => ({ id: 'u1' }) } };
  histApi.render();
  assert.equal(histDoc.querySelector('[data-history]').textContent, 'history empty');

  // Close button and Escape close the dialog.
  historyBox.querySelector('#dqc-history-close').click();
  assert.equal(historyBox.hidden, true);
  assert.equal(historyBtn.getAttribute('aria-expanded'), 'false');
  for (const handler of historyBtn.listeners.get('keydown') || []) handler({ key: 'Enter', preventDefault() {} });
  assert.equal(historyBox.hidden, false, 'Enter opens the history dialog');
  const panelNode = histDoc.querySelector('#dqc-panel');
  for (const handler of panelNode.listeners.get('keydown') || []) handler({ key: 'Escape', target: panelNode, ctrlKey: false, metaKey: false, altKey: false, preventDefault() {} });
  assert.equal(historyBox.hidden, true, 'Escape closes the history dialog');
  assert.equal(historyBtn.getAttribute('aria-expanded'), 'false');

  // ---- name filter also matches the app name -----------------------------
  const appPanel = loadPanel([{
    id: 'app',
    config: {
      messages: { questName: 'Play a game on your desktop for 15 minutes' },
      application: { id: '1', name: 'Fortnite' },
      taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 900, applications: [{ id: '1' }] } } },
    },
    userStatus: {},
  }]);
  const box = appPanel.document.querySelector('[data-name-filter]');
  box.input('fortnite');
  assert.equal(appPanel.document.querySelectorAll('.dqc-card').length, 1, 'the name filter matches the app name');
  box.input('desktop');
  assert.equal(appPanel.document.querySelectorAll('.dqc-card').length, 1, 'the quest name still matches');
  box.input('minecraft');
  assert.equal(appPanel.document.querySelectorAll('.dqc-card').length, 0);

  // ---- prefs carry the notify toggle -------------------------------------
  const prefsPanel = loadPanel(QUESTS);
  prefsPanel.context.Notification = fakeNotification('granted');
  assert.equal(prefsPanel.api.prefsData().global['dqc-notify'], '0', 'notify defaults to off in prefs');
  prefsPanel.document.querySelector('[data-notify-toggle]').click();
  assert.equal(prefsPanel.api.prefsData().global['dqc-notify'], '1');
  prefsPanel.api.importPrefsText(JSON.stringify({ schema: 'dqc-prefs', version: 1, prefs: {}, global: { 'dqc-notify': '0' }, lists: {} }));
  assert.equal(prefsPanel.api.notifyOn(), false, 'importing prefs turns notify off');
  assert.equal(prefsPanel.document.querySelector('[data-notify-toggle]').textContent, 'notify off');
  prefsPanel.api.importPrefsText(JSON.stringify({ schema: 'dqc-prefs', version: 1, prefs: {}, global: { 'dqc-notify': '1' }, lists: {} }));
  assert.equal(prefsPanel.api.notifyOn(), true);
  assert.equal(prefsPanel.document.querySelector('[data-notify-toggle]').textContent, 'notify on');

  // ---- source and artifact pins ------------------------------------------
  const built = read('discord-quest-completer.js');
  const panelSrc = read('src/30-panel.js');
  const clientSrc = read('src/20-client.js');
  const lanesSrc = read('src/50-lanes.js');
  const workSrc = read('src/40-work.js');
  for (const needle of ['function orbBalanceValue(', 'function orbBalanceOf(', 'function orbsText(', 'function refreshBalance(', 'function notifyReady(', 'function historyText(', 'function paintHistory(', 'data-balance role="button"', 'data-notify-toggle role="button"', 'data-history-open', 'id="dqc-history"', 'virtual-currency/balance', 'VirtualCurrencyStore']) {
    assert.ok(built.includes(needle), 'the built script carries ' + needle);
  }
  assert.match(clientSrc, /currencyStore: pick\(currency, \['A', 'Z'\], 'getCurrentBalance'\)/);
  assert.match(panelSrc, /credentials: 'include'/, 'the balance fallback uses the page session');
  assert.match(panelSrc, /\/users\/@me\/virtual-currency\/balance/, 'the balance endpoint is the read-only virtual currency balance');
  assert.ok(!/spend|redeem|purchase/i.test(panelSrc.slice(panelSrc.indexOf('async function refreshBalance'), panelSrc.indexOf('async function refreshBalance') + 1600)), 'the balance read never spends or redeems');
  assert.match(workSrc, /notifyReady\(freshQuest \? 'Quest ready to claim'/, 'a new ready quest notifies');
  assert.match(workSrc, /notifyReady\('Quest ends soon'/, 'the expiring alert notifies');
  assert.match(lanesSrc, /notifyReady\('All quests done'/, 'all done notifies');
  assert.match(lanesSrc, /checkUpdate\(\); refreshBalance\(false\);/, 'boot reads the balance once');
  assert.match(panelSrc, /#dqc-panel\[data-mode=simple\] #dqc-foot \[data-balance\]/, 'simple mode hides the balance');
  assert.match(panelSrc, /#dqc-history\{position:absolute/, 'the history dialog covers the panel');
  assert.match(read('package.json'), /tools\/round433\.test\.js/, 'the new test is wired into npm run check');
  assert.match(read('CHANGELOG.md'), /## 4\.33\.0/, 'the changelog names 4.33.0');
  assert.match(read('README.md'), /4\.33\.0/, 'the README names 4.33.0');
  assert.match(read('docs/VERIFY.md'), /4\.33\.0/, 'VERIFY has the 4.33.0 steps');

  console.log('round433 ok');
})().catch((err) => { console.error(err); process.exit(1); });
