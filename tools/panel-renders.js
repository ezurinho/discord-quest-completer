'use strict';

// Full-page docs renders: the panel on a dark page at the sizes the layout
// must survive, including the active time budget planner. Uses the real panel
// HTML from tools/panel-harness.js. Needs Playwright; npm run check does not
// call it.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildHtml } = require('./panel-harness');

let playwright = null;
try {
  playwright = require(process.env.PLAYWRIGHT_PATH || 'playwright');
} catch (err) {
  console.error('panel renders: run npm i --no-save playwright && npx playwright install chromium');
  process.exit(1);
}

const SIZES = [
  { width: 1920, height: 1080, file: 'panel-1920x1080.png' },
  { width: 1440, height: 900, file: 'panel-1440x900.png' },
  { width: 1366, height: 768, file: 'panel-1366x768.png' },
  { width: 390, height: 844, file: 'panel-390x844.png' },
];
const BUDGET_SIZES = [
  { width: 1920, height: 1080, file: 'budget-1920x1080.png' },
  { width: 1440, height: 900, file: 'budget-1440x900.png' },
  { width: 390, height: 844, file: 'budget-390x844.png' },
];

(async () => {
  const out = path.resolve(__dirname, '..', 'docs', 'renders');
  fs.mkdirSync(out, { recursive: true });
  const browser = await playwright.chromium.launch(
    require('./chromium').launchOptions());
  try {
    const render = async (sizes, html, budget) => {
      for (const size of sizes) {
        const page = await browser.newPage({ viewport: { width: size.width, height: size.height } });
        await page.setContent(html);
        await page.waitForTimeout(200);
        if (budget) {
          await page.evaluate(() => {
            const plan = document.querySelector('[data-budget-plan]');
            const scroll = document.querySelector('#dqc-scroll');
            if (!plan || !scroll) return;
            const top = plan.getBoundingClientRect().top - scroll.getBoundingClientRect().top + scroll.scrollTop;
            scroll.scrollTop = Math.max(0, top - 8);
          });
          await page.waitForTimeout(60);
        }
        const box = await page.evaluate(() => {
          const panel = document.querySelector('#dqc-panel');
          const plan = document.querySelector('[data-budget-plan]');
          const scroll = document.querySelector('#dqc-scroll');
          const r = panel.getBoundingClientRect();
          const style = getComputedStyle(panel);
          const p = plan ? plan.getBoundingClientRect() : null;
          const s = scroll ? scroll.getBoundingClientRect() : null;
          return {
            theme: panel.getAttribute('data-theme') || 'dark',
            x: Math.round(r.x), y: Math.round(r.y),
            right: Math.round(r.right), bottom: Math.round(r.bottom),
            width: Math.round(r.width), height: Math.round(r.height),
            bg: style.backgroundColor,
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            planHidden: plan ? plan.hidden : true,
            planInView: Boolean(p && s && p.top >= s.top - 1 && p.top < s.bottom),
          };
        });
        assert.notEqual(box.theme, 'light', 'the panel is dark by default');
        assert.ok(box.x >= 0 && box.y >= 0 && box.right <= size.width && box.bottom <= size.height,
          `the panel fits ${size.width}x${size.height}: ${JSON.stringify(box)}`);
        assert.ok(box.overflow <= 1, `no horizontal scroll at ${size.width}x${size.height}: ${box.overflow}`);
        if (budget) {
          assert.equal(box.planHidden, false, 'the time budget card is visible');
          assert.equal(box.planInView, true, 'the time budget card is in the scroll view');
        }
        await page.screenshot({ path: path.join(out, size.file) });
        console.log(`render: ${size.file} · dark · panel ${box.width}x${box.height} at ${box.x},${box.y}`);
        await page.close();
      }
    };
    await render(SIZES, buildHtml(), false);
    await render(BUDGET_SIZES, buildHtml({ store: { 'dqc-mode': 'advanced', 'dqc-budget': '30' } }), true);
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('renders:', error.message); process.exit(1); });
