'use strict';

// Full-page docs renders: the panel on a dark page at 1920x1080 and 1366x768.
// Uses the real panel HTML from tools/panel-harness.js. Needs Playwright;
// npm run check does not call it.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildHtml } = require('./panel-harness');

let playwright = null;
try {
  playwright = require('playwright');
} catch (err) {
  console.error('panel renders: run npm i --no-save playwright && npx playwright install chromium');
  process.exit(1);
}

const SIZES = [
  { width: 1920, height: 1080, file: 'panel-1920x1080.png' },
  { width: 1366, height: 768, file: 'panel-1366x768.png' },
];

(async () => {
  const out = path.resolve(__dirname, '..', 'docs', 'renders');
  fs.mkdirSync(out, { recursive: true });
  const browser = await playwright.chromium.launch(
    process.env.DQC_CHROMIUM ? { executablePath: process.env.DQC_CHROMIUM } : {});
  try {
    const html = buildHtml();
    for (const size of SIZES) {
      const page = await browser.newPage({ viewport: { width: size.width, height: size.height } });
      await page.setContent(html);
      await page.waitForTimeout(200);
      const box = await page.evaluate(() => {
        const panel = document.querySelector('#dqc-panel');
        const r = panel.getBoundingClientRect();
        const style = getComputedStyle(panel);
        return {
          theme: panel.getAttribute('data-theme') || 'dark',
          x: Math.round(r.x), y: Math.round(r.y),
          right: Math.round(r.right), bottom: Math.round(r.bottom),
          width: Math.round(r.width), height: Math.round(r.height),
          bg: style.backgroundColor,
        };
      });
      assert.notEqual(box.theme, 'light', 'the panel is dark by default');
      assert.ok(box.x >= 0 && box.y >= 0 && box.right <= size.width && box.bottom <= size.height,
        `the panel fits ${size.width}x${size.height}: ${JSON.stringify(box)}`);
      await page.screenshot({ path: path.join(out, size.file) });
      console.log(`render: ${size.file} · dark · panel ${box.width}x${box.height} at ${box.x},${box.y}`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('renders:', error.message); process.exit(1); });
