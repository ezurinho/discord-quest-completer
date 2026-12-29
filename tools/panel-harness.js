'use strict';

// Render the real panel, outside Discord. The source is an IIFE that mounts
// itself on load; here it runs against a small DOM with fake quests, so the
// HTML under test comes from mount(), cardFor() and render(), not a copy.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createDocument } = require('./panel-dom');

const ROOT = path.resolve(__dirname, '..');

const QUESTS = [
  {
    id: 'watch',
    config: {
      messages: { questName: 'Watch 15 minutes of a partnered streamer broadcast' },
      rewards: [{ orbQuantity: 15 }],
      expiresAt: new Date(Date.now() + 6 * 3600000).toISOString(),
      application: { id: '100', name: 'Watch' },
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 900, applications: [{ id: '100' }] } } },
    },
    userStatus: {
      enrolledAt: new Date(Date.now() - 60000).toISOString(),
      progress: { WATCH_VIDEO: { value: 360 } },
    },
  },
  {
    id: 'play',
    config: {
      messages: { questName: 'Play a game on your desktop for 30 minutes' },
      rewards: [{ orbQuantity: 30 }],
      expiresAt: new Date(Date.now() + 48 * 3600000).toISOString(),
      application: { id: '200', name: 'Play' },
      taskConfigV2: { tasks: { PLAY_ON_DESKTOP: { target: 1800, applications: [{ id: '200' }] } } },
    },
    userStatus: { enrolledAt: new Date(Date.now() - 60000).toISOString(), progress: {} },
  },
  {
    id: 'voice',
    config: {
      messages: { questName: 'Complete a quest in a voice channel' },
      rewards: [{ orbQuantity: 20 }],
      taskConfigV2: { tasks: { PLAY_ACTIVITY: { target: 1, applications: [{ id: '300' }] } } },
    },
    userStatus: { progress: {} },
  },
  {
    id: 'done',
    config: {
      messages: { questName: 'Send a message in a server' },
      rewards: [{ orbQuantity: 25 }],
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 1, applications: [{ id: '400' }] } } },
    },
    userStatus: { completedAt: new Date().toISOString(), claimedAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 1 } } },
  },
  {
    id: 'claim',
    config: {
      messages: { questName: 'Watch a video for 5 minutes' },
      rewards: [{ orbQuantity: 10 }],
      expiresAt: new Date(Date.now() + 12 * 3600000).toISOString(),
      taskConfigV2: { tasks: { WATCH_VIDEO: { target: 300, applications: [{ id: '500' }] } } },
    },
    userStatus: { enrolledAt: new Date().toISOString(), progress: { WATCH_VIDEO: { value: 300 } } },
  },
];

const FRAGMENTS = ['00-header.js', '10-setup.js', '20-client.js', '30-panel.js', '40-work.js', '45-work-lanes.js', 'agent.js', '50-lanes.js'];
function source() {
  const dir = path.join(ROOT, 'src');
  const names = fs.readdirSync(dir).filter((name) => name.endsWith('.js')).sort();
  const ordered = FRAGMENTS.filter((name) => names.includes(name)).concat(names.filter((name) => !FRAGMENTS.includes(name)));
  return ordered.map((name) => fs.readFileSync(path.join(dir, name), 'utf8')).join('\n');
}

// Run the paste file once in one context. A second call is the second paste.
function boot(context, text, name) {
  vm.runInContext(text || source(), context, { filename: name || 'discord-quest-completer.js' });
  return context.__dqcTest;
}

function loadPanel(quests = QUESTS, options = {}) {
  const document = createDocument();
  document.title = options.title || '';
  const store = new Map();
  if (options.pos) store.set('dqc-pos', JSON.stringify(options.pos));
  if (options.theme) store.set('dqc-theme', String(options.theme));
  if (options.store) for (const [key, value] of Object.entries(options.store)) store.set(key, String(value));
  const clipboard = [];
  const listeners = new Map();
  const location = { pathname: '/channels/@me/1001' };
  const history = {
    pushState(_state, _title, url) { if (url) location.pathname = String(url); },
    replaceState(_state, _title, url) { if (url) location.pathname = String(url); },
  };
  const base = { pushState: history.pushState, replaceState: history.replaceState };
  // Count the timers the panel really creates. This is the test's clock, not
  // a mock of the cleanup: the same setTimeout and clearTimeout run.
  const liveTimers = new Set();
  const trackTimeout = (fn, ms, ...args) => {
    const id = setTimeout(() => { liveTimers.delete(id); fn(...args); }, ms);
    liveTimers.add(id);
    return id;
  };
  const trackInterval = (fn, ms, ...args) => {
    const id = setInterval(fn, ms, ...args);
    liveTimers.add(id);
    return id;
  };
  const untrackTimeout = (id) => { liveTimers.delete(id); clearTimeout(id); };
  const untrackInterval = (id) => { liveTimers.delete(id); clearInterval(id); };
  const context = {
    document,
    window: null,
    location,
    history,
    localStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    },
    console: { log() {}, error() {}, warn() {} },
    navigator: { clipboard: { writeText: async (text) => { clipboard.push(String(text)); } } },
    innerWidth: options.width || 1280,
    innerHeight: options.height || 800,
    // A test can answer the release check with one tag and its notes; the
    // default refuses the request, as an offline client does.
    fetch: async () => (options.release ? { ok: true, json: async () => ({ tag_name: 'v' + options.release, body: options.notes || '' }) } : { ok: false }),
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(handler);
    },
    removeEventListener(type, handler) {
      const list = listeners.get(type) || [];
      const at = list.indexOf(handler);
      if (at >= 0) list.splice(at, 1);
    },
    __dqcHarness: true,
    setTimeout: trackTimeout, clearTimeout: untrackTimeout,
    setInterval: trackInterval, clearInterval: untrackInterval,
    requestAnimationFrame: (fn) => { fn(); return 0; }, cancelAnimationFrame: () => {},
    Date, JSON, Math, Map, Set, Number, String, Array, Object, Boolean, Promise,
  };
  context.window = context;
  // A channel click changes the path through the history API, the way the
  // Discord client does it. No page load happens.
  context.__dqcChannel = (id) => { history.pushState(null, '', '/channels/@me/' + id); };
  // A back or forward step moves the URL first, then fires popstate.
  context.__dqcBack = (id) => {
    location.pathname = '/channels/@me/' + id;
    for (const handler of (listeners.get('popstate') || []).slice()) handler();
  };
  context.__dqcListeners = (type) => (listeners.get(type) || []).length;
  context.__liveTimers = () => liveTimers.size;
  vm.createContext(context);
  const api = boot(context, options.sourceText, options.filename);
  if (!api) throw new Error('panel test hook missing');
  api.state.running = true;
  api.state.selected.add('watch');
  api.state.journal.set('claim', { state: 'failed', at: Date.now() });
  api.setQuests(quests);
  return { document, api, context, history, base, location, clipboard };
}

function css(document) {
  const style = document.head.children.find((node) => node.tagName === 'STYLE');
  if (!style) throw new Error('panel stylesheet not found');
  return style.textContent;
}

function buildHtml(options = {}) {
  const { document, api } = loadPanel(options.quests || QUESTS, options);
  if (options.open === 'doctor') api.openDoctor();
  if (options.open === 'prefs') { api.togglePrefs(true); const box = document.querySelector('#dqc-prefs-text'); if (box && box.value) box.textContent = box.value; }
  if (options.open === 'history') { if (options.history) api.state.account = 'render'; api.toggleHistory(true); }
  if (options.openDetails) api.toggleDetails(options.openDetails);
  return `<!doctype html><html><head><meta charset="utf-8">
<style>${css(document)}
html,body{margin:0;min-height:100%;background:#101116}
body{font-family:Inter,system-ui,sans-serif}
#dqc-panel{position:relative;top:auto;right:auto;bottom:auto;left:auto;margin:12px;width:min(360px,calc(100vw - 24px));max-width:none}
</style></head><body>${document.body.innerHTML}</body></html>`;
}

/* node:coverage disable */
// The CLI writes one preview file. It cannot run under the test runner, which
// loads this file through require(); panel-shot.js covers the builder itself.
if (require.main === module) {
  const out = process.argv[2] || path.join(ROOT, 'dist', 'panel-preview.html');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, buildHtml());
  console.log(`panel harness: ${out}`);
}
/* node:coverage enable */

module.exports = { boot, buildHtml, css, loadPanel, QUESTS, source };
