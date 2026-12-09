'use strict';

// Render the real panel stylesheet with fake quests, outside Discord. The
// panel is plain DOM; this page is what a browser sees at 380, 480 and 640.
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function css() {
  const source = fs.readFileSync(path.join(ROOT, 'src', '30-panel.js'), 'utf8');
  const match = source.match(/const CSS = \[([\s\S]*?)\]\.join\(''\);/);
  if (!match) throw new Error('panel CSS not found');
  return Function(`return [${match[1]}];`)().join('');
}

const ICON = {
  clock: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 5v5.6l4 2.3-1 1.7-5-2.9V7z"/></svg>',
  game: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M7 8h10a5 5 0 0 1 0 10H7A5 5 0 0 1 7 8zm1 3v1.5H6.5V14H8v1.5h1.5V14H11v-1.5H9.5V11zm6.5.8a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/></svg>',
};

function card({ name, pill, tone, pct, meta, icon }) {
  return `<div class="dqc-card ${tone || ''}">
    <input type="checkbox" class="dqc-pick" checked>
    <div class="dqc-icon">${icon || ICON.clock}</div>
    <div class="dqc-main"><div class="dqc-name"><span class="dqc-pill">${pill}</span>${name}</div>
    <div class="dqc-track"><div class="dqc-fill" style="width:${pct}%"></div></div>
    <div class="dqc-meta">${meta}</div></div></div>`;
}

const QUESTS = [
  card({ name: 'Watch 15 minutes of a partnered streamer broadcast', pill: 'RUNNING', tone: 'live', pct: 40, meta: '6 / 15 min · 40%', icon: ICON.game }),
  card({ name: 'Play a game on your desktop for 30 minutes', pill: 'QUEUE', pct: 0, meta: '0 / 30 min' }),
  card({ name: 'Complete a quest in a voice channel', pill: 'NEEDS VOICE', pct: 0, meta: 'waiting for a task config' }),
  card({ name: 'Send a message in a server', pill: 'DONE', tone: 'done', pct: 100, meta: '1 / 1 · 100% · 30 Orbs' }),
  card({ name: 'Watch a video for 5 minutes', pill: 'CLAIM', pct: 100, meta: '5 / 5 min · 100% · 15 Orbs' }),
];

function buildHtml() {
  return `<!doctype html><html><head><meta charset="utf-8">
<style>${css()}
html,body{margin:0;min-height:100%;background:#101116}
body{font-family:Inter,system-ui,sans-serif}
#dqc-panel{position:static;margin:20px;width:344px;max-width:calc(100vw - 40px)}
</style></head><body>
<section id="dqc-panel" aria-label="Discord Quest Completer">
  <header><div id="dqc-logo">${ICON.game}</div>
    <div><h1 id="dqc-title">Discord Quest Completer</h1><div id="dqc-ver">v4.3.44</div></div>
    <div id="dqc-actions">
      <button class="dqc-btn" id="dqc-start">Start</button>
      <button class="dqc-btn" id="dqc-stop" disabled>Stop</button>
      <button class="dqc-btn" id="dqc-copy">Copy</button>
      <button class="dqc-btn" id="dqc-diag">?</button>
      <button class="dqc-btn" id="dqc-hide">×</button>
    </div></header>
  <div id="dqc-body"><div data-list>${QUESTS.join('')}</div></div>
  <div id="dqc-log"><div><span class="time">10:00:00  </span>Started with 5 quests</div>
    <div class="ok"><span class="time">10:00:05  </span>Claimed 30 Orbs</div></div>
  <div id="dqc-foot"><span data-count>2 / 5 claimed · 120 Orbs</span>
    <span data-lanes>Video 1/1 · Game 1/3</span><span><b>Ctrl+Shift+I</b> to reopen</span></div>
</section></body></html>`;
}

if (require.main === module) {
  const out = process.argv[2] || path.join(ROOT, 'dist', 'panel-preview.html');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, buildHtml());
  console.log(`panel harness: ${out}`);
}

module.exports = { buildHtml, css };
