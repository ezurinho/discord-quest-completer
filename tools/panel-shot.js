'use strict';

// Screenshot the real panel at the three widths the CSS must survive.
// This test needs Playwright; npm run check does not call it, so the normal
// gate stays green on a machine without a browser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildHtml } = require('./panel-harness');

let playwright = null;
try {
  playwright = require(process.env.PLAYWRIGHT_PATH || 'playwright');
} catch (err) {
  console.error('panel shot: run npm i --no-save playwright && npx playwright install chromium');
  process.exit(1);
}

const WIDTHS = [320, 360, 380, 480, 640];
const OUT = path.resolve(__dirname, '..', 'artifacts');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await playwright.chromium.launch(
    require('./chromium').launchOptions());
  const failures = [];
  const html = buildHtml();

  for (const width of WIDTHS) {
    const page = await browser.newPage({ viewport: { width, height: 720 } });
    await page.setContent(html);
    await page.waitForTimeout(260);
    const result = await page.evaluate(() => {
      const bad = [];
      const panel = document.querySelector('#dqc-panel');
      if (!panel) return { bad: ['panel missing'] };
      for (const [name, node] of [['panel', panel],
        ...[...panel.querySelectorAll('.dqc-card')].map((card, i) => ['card ' + (i + 1), card])]) {
        if (node.scrollWidth > node.clientWidth + 1) {
          bad.push(`${name} overflows by ${node.scrollWidth - node.clientWidth} px`);
        }
      }
      const visibleWidth = (node) => {
        const rect = node.getBoundingClientRect();
        let left = rect.left;
        let right = rect.right;
        for (let p = node.parentElement; p && p !== document.body; p = p.parentElement) {
          const style = getComputedStyle(p);
          if (['hidden', 'clip', 'scroll'].includes(style.overflowX)
            || ['hidden', 'clip', 'scroll'].includes(style.overflowY)) {
            const box = p.getBoundingClientRect();
            left = Math.max(left, box.left);
            right = Math.min(right, box.right);
          }
        }
        left = Math.max(left, 0);
        right = Math.min(right, window.innerWidth);
        return Math.max(0, right - left);
      };
      const labels = panel.querySelectorAll([
        '#dqc-title', '#dqc-ver', '#dqc-actions button', '.dqc-name', '.dqc-pill',
        '.dqc-meta', '.dqc-pick', '[data-count]', '[data-lanes]', '#dqc-foot span',
      ].join(','));
      for (const node of labels) {
        // A control hidden by a width rule has no box; it cannot be clipped.
        if (node.getClientRects().length === 0) continue;
        if (node.clientWidth <= 0 || visibleWidth(node) <= 0) {
          bad.push(`label has no width: ${node.textContent.slice(0, 40) || node.id}`);
        }
      }
      if (document.documentElement.scrollWidth > window.innerWidth + 1) {
        bad.push('page overflows horizontally');
      }
      const regions = ['#dqc-chart', '#dqc-body', '#dqc-foot']
        .map((selector) => document.querySelector(selector)).filter(Boolean);
      for (let i = 0; i < regions.length; i += 1) {
        for (let j = i + 1; j < regions.length; j += 1) {
          const a = regions[i].getBoundingClientRect();
          const b = regions[j].getBoundingClientRect();
          if (a.bottom > b.top + 1 && b.bottom > a.top + 1) {
            bad.push('regions overlap: ' + regions[i].id + ' and ' + regions[j].id);
          }
        }
      }
      return { bad };
    });
    await page.screenshot({ path: path.join(OUT, `panel-${width}.png`), fullPage: true });
    await page.close();
    for (const item of result.bad) failures.push(`${width}px: ${item}`);
    console.log(`panel shot: ${width}px ${result.bad.length ? 'FAILED' : 'ok'}`);
  }

  const page360 = await browser.newPage({ viewport: { width: 360, height: 800 } });
  await page360.setContent(html);
  await page360.waitForTimeout(260);
  await page360.screenshot({ path: path.resolve(__dirname, '..', 'docs', 'screenshots', 'panel-360x800.png'), fullPage: true });
  await page360.close();

  // The README shots are real windows at the named size: the viewport is the
  // image, so nothing is cut from a wider render.
  for (const [width, height, name] of [
    [360, 720, 'discord-quest-completer-360x720.png'],
    [390, 844, 'discord-quest-completer-390x844.png'],
    [640, 720, 'discord-quest-completer-640x720.png'],
    [1440, 900, 'discord-quest-completer-1440x900.png'],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(html);
    await page.waitForTimeout(260);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(wide <= 1, `${name}: the page scrolls sideways by ${wide} px`);
    await page.screenshot({ path: path.resolve(__dirname, '..', 'docs', 'screenshots', name) });
    await page.close();
    console.log(`panel shot: ${name} ${width}x${height} saved`);
  }

  await browser.close();
  assert.deepEqual(failures, []);
  console.log('panel shot: 320, 360, 380, 480 and 640 px pass');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
