'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildHtml } = require('./panel-harness');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch(require('./chromium').launchOptions());
  const docsOut = process.env.DQC_RGB_RENDERS === '1';
  const out = docsOut
    ? path.resolve(__dirname, '..', 'docs', 'renders')
    : fs.mkdtempSync(path.join(os.tmpdir(), 'dqc-rgb-'));
  fs.mkdirSync(out, { recursive: true });
  const html = buildHtml();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    await page.setContent(html);
    await page.evaluate(() => document.querySelector('#dqc-panel').setAttribute('data-theme', 'rgb'));
    await page.waitForTimeout(150);
    const read = () => page.evaluate(() => {
      const panel = document.querySelector('#dqc-panel');
      const title = document.querySelector('#dqc-title');
      return {
        hue: getComputedStyle(panel).getPropertyValue('--dqc-hue').trim(),
        title: getComputedStyle(title).color,
        border: getComputedStyle(panel).borderTopColor,
        anim: getComputedStyle(panel).animationName,
      };
    });
    const t0 = await read();
    let t1 = t0;
    for (let i = 0; i < 30 && t1.hue === t0.hue; i += 1) { await page.waitForTimeout(200); t1 = await read(); }
    await page.waitForTimeout(300);
    t1 = await read();
    console.log('rgb t0', JSON.stringify(t0));
    console.log('rgb t1', JSON.stringify(t1));
    assert.equal(t0.anim, 'dqc-hue', 'hue animation runs');
    assert.notEqual(t0.hue, t1.hue, 'hue advances');
    assert.notEqual(t0.title, t1.title, 'title colour advances');
    assert.notEqual(t0.border, t1.border, 'frame colour advances');
    await page.screenshot({ path: path.join(out, 'rgb-1366x768.png') });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setContent(html);
    await page.evaluate(() => document.querySelector('#dqc-panel').setAttribute('data-theme', 'rgb'));
    await page.waitForTimeout(100);
    const r0 = await read();
    await page.waitForTimeout(600);
    const r1 = await read();
    console.log('reduce', JSON.stringify(r0), JSON.stringify(r1));
    assert.equal(r0.anim, 'none', 'no animation under reduce motion');
    assert.equal(r0.hue, r1.hue, 'hue is frozen');
    assert.equal(r0.hue, '95');
    await page.close();

    const wide = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    await wide.setContent(html);
    await wide.evaluate(() => document.querySelector('#dqc-panel').setAttribute('data-theme', 'rgb'));
    await wide.waitForTimeout(1200);
    await wide.screenshot({ path: path.join(out, 'rgb-1920x1080.png') });
    await wide.close();
  } finally {
    await browser.close();
    if (!docsOut) fs.rmSync(out, { recursive: true, force: true });
  }
  console.log('rgb e2e ok');
})().catch((err) => { console.error(err); process.exit(1); });
