'use strict';

// The userscript shell is CSS, so the panel can be laid out in a real
// browser without Discord: a guild rail on the left, the message box at the
// bottom, and the panel on the right. The test fails when the panel covers
// either one or when a goal bar is still visible.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildHtml } = require('./panel-harness');

let playwright = null;
try {
  playwright = require('playwright');
} catch {
  playwright = null;
}

if (!playwright) {
  console.log('userscript layout: Playwright not installed, real browser check skipped');
  process.exit(0);
}

const panelHtml = buildHtml();
const shell = fs.readFileSync(path.join(__dirname, 'userscript-shell.js'), 'utf8');

(async () => {
  const browser = await playwright.chromium.launch();
  const failures = [];
  for (const [width, height] of [[1280, 800], [900, 520]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    // The harness returns the full document with the panel's own styles.
    await page.setContent(panelHtml.replace('<body>', `<body>
      <div id="guilds" style="position:fixed;left:0;top:0;bottom:0;width:72px"></div>
      <div id="messages" style="position:fixed;left:240px;right:0;bottom:0;height:80px"></div>`));
    // The harness lays the panel out in the page flow for its full-page
    // screenshots. Discord positions it fixed at the top right; restore that
    // rule before the shell runs, or the clamp measures the wrong start.
    await page.addStyleTag({ content: '#dqc-panel{position:fixed;left:auto;right:20px;top:64px;margin:0}' });
    await page.addScriptTag({ content: shell });
    const box = await page.evaluate(() => {
      const panel = document.querySelector('#dqc-panel');
      const guilds = document.querySelector('#guilds').getBoundingClientRect();
      const messages = document.querySelector('#messages').getBoundingClientRect();
      const rect = panel.getBoundingClientRect();
      const track = panel.querySelector('.dqc-track');
      const queue = document.querySelector('#dqc-queue');
      const pill = panel.querySelector('.dqc-pill');
      return {
        rect: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
        guildsRight: guilds.right,
        messagesTop: messages.top,
        trackDisplay: track ? getComputedStyle(track).display : 'none',
        queueTransform: getComputedStyle(queue).textTransform,
        pillTransform: getComputedStyle(pill).textTransform,
      };
    });
    if (box.rect.left < box.guildsRight) failures.push(`${width}x${height}: panel covers the guild rail`);
    if (box.rect.bottom > box.messagesTop) failures.push(`${width}x${height}: panel reaches the message box`);
    if (box.rect.right > width) failures.push(`${width}x${height}: panel leaves the viewport`);
    if (box.trackDisplay !== 'none') failures.push(`${width}x${height}: the goal bar is still visible`);
    if (box.queueTransform !== 'lowercase' || box.pillTransform !== 'lowercase') {
      failures.push(`${width}x${height}: queue or pill labels are not lowercase`);
    }
    await page.close();
  }
  await browser.close();
  assert.deepEqual(failures, []);
  console.log('userscript layout: 1280x800 and 900x520 pass (guilds and messages clear)');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
