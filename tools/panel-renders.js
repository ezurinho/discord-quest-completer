'use strict';

// Full-page docs renders: the panel on a dark page at the sizes the layout
// must survive, including the active time budget planner, Simple and Advanced
// modes, the light theme, the dialogs and the empty state. Uses the real panel
// HTML from tools/panel-harness.js. Needs Playwright; npm run check does not
// call it.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildHtml, QUESTS } = require('./panel-harness');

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
const DETAIL_QUESTS = QUESTS.map((quest, index) => {
  if (index !== 0) return quest;
  const { rewards, ...config } = quest.config;
  return {
    ...quest,
    config: {
      ...config,
      rewards_config: {
        assignment_method: 1,
        rewards: [{ type: 1, orbQuantity: 15, messages: { name: 'Reward code' }, asset: 'quests/watch/reward.png' }],
      },
    },
  };
});
const HISTORY = [
  { id: 'h1', name: 'Watch 15 minutes of a partnered streamer broadcast', orbs: 15, at: Date.now() - 3600000 },
  { id: 'h2', name: 'Play a game on your desktop for 30 minutes', orbs: 30, at: Date.now() - 86400000 },
  { id: 'h3', name: 'Send a message in a server', orbs: 25, at: Date.now() - 172800000 },
];
const SCREENS = [
  { file: 'advanced-1440x900.png', options: { store: { 'dqc-mode': 'advanced' } } },
  { file: 'light-1440x900.png', options: { store: { 'dqc-mode': 'advanced', 'dqc-theme': 'light' } } },
  { file: 'details-1440x900.png', options: { store: { 'dqc-mode': 'advanced' }, quests: DETAIL_QUESTS, openDetails: 'watch' }, scrollTo: '.dqc-card[data-quest="watch"]' },
  { file: 'doctor-1440x900.png', options: { store: { 'dqc-mode': 'advanced' }, open: 'doctor' } },
  { file: 'prefs-1440x900.png', options: { store: { 'dqc-mode': 'advanced' }, open: 'prefs' } },
  { file: 'history-1440x900.png', options: { store: { 'dqc-mode': 'advanced', 'dqc-history:render': JSON.stringify(HISTORY) }, open: 'history', history: true } },
  { file: 'empty-1440x900.png', options: { quests: [] } },
  { file: 'advanced-390x844.png', options: { store: { 'dqc-mode': 'advanced' } }, size: { width: 390, height: 844 } },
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
        await page.waitForTimeout(320);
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
    const renderScreen = async (screen) => {
      const size = screen.size || { width: 1440, height: 900 };
      const page = await browser.newPage({ viewport: size });
      await page.setContent(buildHtml(screen.options || {}));
      await page.waitForTimeout(320);
      if (screen.options && screen.options.openDetails) {
        await page.evaluate(() => {
          const img = document.querySelector('.dqc-detail-img');
          if (img) img.src = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" rx="8" fill="#173a34"/><circle cx="24" cy="24" r="10" fill="#5eead4"/></svg>');
        });
        await page.waitForTimeout(120);
      }
      if (screen.scrollTo) {
        await page.evaluate((selector) => {
          const card = document.querySelector(selector);
          const scroll = document.querySelector('#dqc-scroll');
          if (!card || !scroll) return;
          const top = card.getBoundingClientRect().top - scroll.getBoundingClientRect().top + scroll.scrollTop;
          scroll.scrollTop = Math.max(0, top - 8);
        }, screen.scrollTo);
        await page.waitForTimeout(400);
      }
      const box = await page.evaluate(() => {
        const panel = document.querySelector('#dqc-panel');
        const r = panel.getBoundingClientRect();
        return {
          x: Math.round(r.x), y: Math.round(r.y),
          right: Math.round(r.right), bottom: Math.round(r.bottom),
          width: Math.round(r.width), height: Math.round(r.height),
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      assert.ok(box.x >= 0 && box.y >= 0 && box.right <= size.width && box.bottom <= size.height,
        `${screen.file}: the panel fits ${size.width}x${size.height}: ${JSON.stringify(box)}`);
      assert.ok(box.overflow <= 1, `${screen.file}: no horizontal scroll: ${box.overflow}`);
      if (screen.options && screen.options.open) {
        const open = await page.evaluate((id) => !document.querySelector('#dqc-' + id).hidden, screen.options.open);
        assert.equal(open, true, `${screen.file}: the ${screen.options.open} dialog is open`);
      }
      if (screen.options && screen.options.openDetails) {
        const img = await page.evaluate(() => Boolean(document.querySelector('.dqc-detail-img')));
        assert.equal(img, true, `${screen.file}: the reward image is shown`);
      }
      if (screen.options && screen.options.open === 'history') {
        const rows = await page.evaluate(() => document.querySelectorAll('.dqc-history-row').length);
        assert.ok(rows > 0, `${screen.file}: the history dialog lists rows`);
      }
      await page.screenshot({ path: path.join(out, screen.file) });
      console.log(`render: ${screen.file} · panel ${box.width}x${box.height} at ${box.x},${box.y}`);
      await page.close();
    };
    await render(SIZES, buildHtml(), false);
    await render(BUDGET_SIZES, buildHtml({ store: { 'dqc-mode': 'advanced', 'dqc-budget': '30' } }), true);
    for (const screen of SCREENS) await renderScreen(screen);
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('renders:', error.message); process.exit(1); });
