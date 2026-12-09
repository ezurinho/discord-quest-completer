'use strict';

// The harness renders the real stylesheet with fake quests. This test keeps
// the two layout contracts the narrow screenshots proved: the title is one
// line, the actions get their own row, the footer wraps, and names wrap
// instead of being cut with an ellipsis.
const assert = require('node:assert/strict');
const { buildHtml } = require('./panel-harness');

const html = buildHtml();

assert.match(html, /#dqc-panel header\{[^}]*flex-wrap:wrap/);
assert.match(html, /header>#dqc-actions\{[^}]*flex:1 1 100%/);
assert.match(html, /#dqc-title\{[^}]*white-space:nowrap/);
assert.match(html, /#dqc-foot\{[^}]*flex-wrap:wrap/);
assert.match(html, /\.dqc-name\{[^}]*white-space:normal/);
assert.doesNotMatch(html, /\.dqc-name\{[^}]*text-overflow/);
assert.doesNotMatch(html, /gradient\(|drop-shadow|text-shadow/);

let playwright = null;
try {
  playwright = require('playwright');
} catch (err) {
  playwright = null;
}

if (!playwright) {
  console.log('panel layout: CSS contracts checked; Playwright not installed, screenshots skipped');
  process.exit(0);
}

(async () => {
  const browser = await playwright.chromium.launch();
  const failures = [];
  for (const width of (380, 480, 640)) {
    const page = await browser.newPage({ viewport: { width, height: 720 } });
    await page.goto('data:text/html,' + encodeURIComponent(html));
    const box = await page.evaluate(() => {
      const panel = document.querySelector('#dqc-panel');
      const title = document.querySelector('#dqc-title');
      const header = document.querySelector('#dqc-panel header');
      return {
        overflow: panel.scrollWidth - panel.clientWidth,
        titleCut: title.scrollWidth - title.clientWidth,
        header: Math.round(header.getBoundingClientRect().height),
      };
    });
    if (box.overflow > 1) failures.push(`${width}px: panel overflows by ${box.overflow}`);
    if (box.titleCut > 1) failures.push(`${width}px: title is cut by ${box.titleCut}`);
    if (box.header > 100) failures.push(`${width}px: header is ${box.header} tall`);
    await page.screenshot({ path: `/tmp/dqc-panel-${width}.png`, fullPage: true });
    await page.close();
  }
  await browser.close();
  assert.deepEqual(failures, []);
  console.log('panel layout: 380, 480 and 640 px pass');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
