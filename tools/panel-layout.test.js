'use strict';

// The harness runs the real mount(), cardFor() and render() against a stub
// DOM. This test checks the HTML they produce and the layout rules the narrow
// screenshots proved: one-line title, actions on their own row, wrapping
// names and footer.
const assert = require('node:assert/strict');
const { buildHtml, loadPanel, css, QUESTS } = require('./panel-harness');
const { version } = require('../package.json');

const { document, api } = loadPanel();
const html = buildHtml();
const sheet = css(document);

assert.match(sheet, /#dqc-panel header\{[^}]*flex-wrap:wrap/);
assert.match(sheet, /#dqc-actions\{[^}]*flex:1 1 100%/);
assert.match(sheet, /#dqc-title\{[^}]*white-space:nowrap/);
assert.match(sheet, /#dqc-foot\{[^}]*flex-wrap:wrap/);
assert.match(sheet, /#dqc-panel\{[^}]*max-height:calc\(100vh - 84px\)/);
assert.match(sheet, /#dqc-body\{[^}]*flex:1 1 auto/);
assert.doesNotMatch(sheet, /#dqc-body\{[^}]*max-height:340px/);
assert.match(sheet, /\.dqc-name\{[^}]*white-space:normal/);
assert.doesNotMatch(sheet, /\.dqc-name\{[^}]*text-overflow/);
assert.doesNotMatch(sheet, /gradient\(|drop-shadow|text-shadow/);
assert.match(sheet, /prefers-reduced-motion:reduce/);
assert.match(sheet, /#dqc-focus\{/);
assert.match(sheet, /font-variant-numeric:tabular-nums/);
assert.match(sheet, /#dqc-chart > \.dqc-chart-key\{display:grid/);
assert.match(sheet, /width:min\(360px,calc\(100vw - 32px\)\)/);
const panelSource = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', '30-panel.js'), 'utf8');
assert.match(panelSource, /#dqc-doctor-open'\)\.addEventListener\('click', \(\) => openDoctor\(\)\)/);
assert.match(panelSource, /#dqc-doctor'\)\.addEventListener\('keydown'/);
assert.match(panelSource, /event\.key === 'Escape'/);
assert.match(panelSource, /event\.key === 'Tab'/);

// The real mount() built this panel, not the harness.
assert.equal(document.querySelectorAll('#dqc-panel').length, 1);
assert.equal(document.querySelector('#dqc-title').textContent, 'Quest Completer');
assert.equal(document.querySelector('#dqc-ver').textContent, 'v' + version);
assert.equal(document.querySelectorAll('#dqc-actions button').length, 6);
assert.equal(document.querySelector('[data-save]').textContent, 'save report', 'save report writes the completed quest report');
assert.equal(document.querySelector('[data-save]').getAttribute('aria-label'), 'Save a report of completed quests');
assert.equal(document.querySelector('#dqc-panel').getAttribute('data-theme'), 'dark', 'the panel starts in the dark theme');
assert.equal(document.querySelector('#dqc-theme').textContent, 'light', 'the toggle names the theme it switches to');
assert.equal(document.querySelector('#dqc-theme').getAttribute('aria-pressed'), 'false');
assert.equal(document.querySelector('#dqc-upd').hidden, true, 'the update link waits for a newer release');
assert.equal(document.querySelector('#dqc-upd-note').hidden, true, 'the update changelog popover starts closed');
assert.equal(document.querySelector('#dqc-upd-note').getAttribute('role'), 'dialog');
assert.match(document.querySelector('#dqc-upd-open').getAttribute('href'), /releases\/latest$/);
assert.match(document.querySelector('#dqc-ver').getAttribute('href'), /releases\/latest$/);
assert.equal(document.querySelector('#dqc-doctor-open').textContent, 'Check my setup');
assert.equal(document.querySelector('[data-focus-name]').textContent, 'Watch 15 minutes of a partnered streamer broadcast');
assert.equal(document.querySelector('[data-focus-meta]').textContent, '360 / 900 s · 40% · ~9 min left · 15 Orbs');
assert.match(document.querySelector('.dqc-card[data-quest="watch"] .dqc-meta').textContent, /· ends in 6h$/, 'the card names its deadline');
assert.equal(document.querySelector('[data-focus-go]').hidden, false);
assert.match(document.querySelector('[data-focus-go]').getAttribute('aria-label'), /^Show Watch 15 minutes/);
assert.match(document.querySelector('[data-focus]').getAttribute('aria-label'), /^Next up: Watch 15 minutes/);
document.querySelector('[data-focus-go]').click();
assert.ok(document.querySelector('.dqc-card[data-quest="watch"]').classList.contains('dqc-focus-hit'));
assert.equal(document.querySelectorAll('.dqc-card').length, QUESTS.length);
assert.equal(document.querySelectorAll('.dqc-card .dqc-pick').length, QUESTS.length);
assert.deepEqual(
  document.querySelectorAll('.dqc-pill').map((node) => node.textContent).sort(),
  ['CLAIM', 'DONE', 'NEEDS VOICE', 'QUEUE', 'RUNNING'],
);
assert.match(document.querySelector('[data-count]').textContent, /^1 \/ 5 claimed/);
assert.match(document.querySelector('[data-daily]').textContent, /Daily 1 completed · teen cap 3/);
assert.match(document.querySelector('[data-week]').textContent, /Last 7 days: 1 completed · best 1 in a day · streak 1 day · avg 1\/day/);
assert.match(document.querySelector('[data-week]').getAttribute('aria-label'), /consecutive days with at least one completed quest/);
assert.equal(document.querySelectorAll('[data-week-bars] i').length, 7);
assert.equal(document.querySelectorAll('[data-month-bars] .dqc-month-col').length, 4);
assert.equal(document.querySelectorAll('[data-mix-bar] [data-mixseg]').length, 3);
assert.equal(document.querySelector('[data-mixkey="video"]').textContent, 'Video 1/3');
assert.equal(document.querySelector('[data-mixkey="game"]').textContent, 'Game 0/1');
assert.equal(document.querySelector('[data-mixkey="other"]').textContent, 'Other 0/1');
assert.equal(document.querySelector('[data-mix-total]').textContent, '5 quests');
assert.equal(document.querySelector('[data-mix-bar]').getAttribute('aria-label'), 'Video 1 of 3, game 0 of 1, other 0 of 1 quests');
assert.match(document.querySelector('[data-month-total]').textContent, /^1 in 4 weeks$/);
assert.match(document.querySelector('[data-month-bars]').getAttribute('aria-label'), /Completed quests per week/);
assert.equal(document.querySelectorAll('[data-expiry-rows] .dqc-due-row').length, 3);
assert.equal(document.querySelector('[data-expiry-rows] .dqc-due-row b').textContent, '6h');
assert.equal(document.querySelector('[data-expiry-rows] .dqc-due-row em').textContent, '9m');
assert.equal(document.querySelector('[data-expiry-count]').textContent, '3 fit');
assert.match(document.querySelector('[data-expiry]').getAttribute('aria-label'), /Deadline runway.*in 6 hours, fits/);
assert.match(document.querySelector('[data-expiry-rows]').textContent, /Watch 15 minutes/);
assert.equal(document.querySelector('#dqc-doctor').getAttribute('role'), 'dialog');
assert.equal(document.querySelector('#dqc-doctor').getAttribute('aria-modal'), 'true');
assert.equal(document.querySelector('#dqc-doctor').getAttribute('aria-labelledby'), 'dqc-doctor-title');
assert.equal(document.querySelector('#dqc-doctor-title').textContent, 'Check my setup');
const clearPanel = loadPanel([]);
assert.equal(clearPanel.document.querySelector('[data-focus-name]').textContent, 'All clear');
assert.equal(clearPanel.document.querySelector('[data-focus-go]').hidden, true);
const errorPanel = loadPanel([]);
errorPanel.api.state.loadError = true;
errorPanel.api.render();
assert.match(errorPanel.document.querySelector('#dqc-body').textContent, /Could not read quests/);
api.openDoctor();
assert.equal(document.querySelector('#dqc-doctor').getAttribute('aria-busy'), 'true');
assert.match(document.querySelector('[data-doctor]').textContent, /checking/);
const latePanel = loadPanel([{
  id: 'late',
  config: {
    messages: { questName: 'Long watch' },
    expiresAt: new Date(Date.now() + 2 * 3600000).toISOString(),
    taskConfigV2: { tasks: { WATCH_VIDEO: { target: 10800, applications: [{ id: '9' }] } } },
  },
  userStatus: { progress: { WATCH_VIDEO: { value: 0 } } },
}]);
assert.equal(latePanel.document.querySelector('[data-expiry-count]').textContent, '1 late');
assert.equal(latePanel.document.querySelector('.dqc-due-row').dataset.plan, 'late');
assert.equal(latePanel.document.querySelector('.dqc-due-num em').textContent, '3h');
assert.match(latePanel.document.querySelector('[data-expiry]').getAttribute('aria-label'), /in 2 hours, late/);
const withHistory = loadPanel();
withHistory.api.state.journal.set('older', { state: 'done', at: Date.now() - 8 * 864e5 });
withHistory.api.render();
assert.equal(withHistory.document.querySelector('[data-month-total]').textContent, '2 in 4 weeks');
assert.equal(withHistory.document.querySelectorAll('[data-month-bars] .dqc-month-col')[2].children[0].textContent, '1');
// A completion that left Discord's store still counts in the week strip.
withHistory.api.state.journal.set('recent', { state: 'done', at: Date.now() - 2 * 864e5 });
withHistory.api.render();
assert.match(withHistory.document.querySelector('[data-week]').textContent, /^Last 7 days: 2 completed/);
assert.equal(withHistory.document.querySelector('[data-month-total]').textContent, '3 in 4 weeks');
assert.equal(document.querySelectorAll('#dqc-queue').length, 1);
assert.match(document.querySelector('[data-queue]').textContent, /Quest queue/);
assert.match(document.querySelector('[data-queue]').textContent, /RUNNING/);

// A blocked quest is not work the queue can do, so it must not add time.
const timeBeforeBlock = api.totalLeftSeconds();
api.blocked.add('watch');
api.render();
assert.ok(api.totalLeftSeconds() < timeBeforeBlock, 'a blocked quest still adds time');
api.blocked.delete('watch');
api.render();

// The copied journal carries the pause and daily-cap context, not only rows.
api.state.journal.set('watch', { state: 'done', at: Date.now() });
api.state.journal.set('play', { state: 'failed', at: Date.now() });
api.state.selected.add('play');
api.togglePause('play');
api.coolDown(60000);
const copied = api.journalText();
assert.match(copied, /^quest journal: 3 entries · 1 paused · Daily 2 completed · teen cap 3 · 1 left/);
assert.match(copied, / · cooldown 1 min left · ends \d{2}:\d{2}( tomorrow| on [A-Z][a-z]{2})? · strike 1/, 'a pasted journal says a rate limit is why nothing runs, when it ends and its strike');
assert.match(copied, / · lanes video 0\/1 · game 0\/1/, 'a pasted journal says which lanes are occupied');
assert.match(copied, /· v\d+\.\d+\.\d+$/m, 'the copied journal names the build');
assert.match(copied, / · ~\d+ min total · done by \d{2}:\d{2}( tomorrow| on [A-Z][a-z]{2})? · v\d+\.\d+\.\d+$/m, 'the copied journal names the time left');
assert.match(copied, /\n/);
api.togglePause('play');
api.state.journal.delete('watch');
api.state.journal.delete('play');
api.render();

// A completed quest whose reward is still waiting is not claimed yet.
function oneQuest(status, target = 60) {
  return [{
    id: 'one',
    config: {
      messages: { questName: 'One quest' },
      rewards: [{ orbQuantity: 10 }],
      taskConfigV2: { tasks: { WATCH_VIDEO: { target, applications: [{ id: '1' }] } } },
    },
    userStatus: status,
  }];
}
const waiting = loadPanel(oneQuest({ completedAt: new Date().toISOString() }));
assert.equal(waiting.document.querySelector('[data-count]').textContent,
  '0 / 1 claimed \u00b7 10 Orbs');
assert.equal(waiting.document.querySelector('[data-expiry-rows]').textContent, 'No dated quest.');
const claimed = loadPanel(oneQuest({
  completedAt: new Date().toISOString(),
  claimedAt: new Date().toISOString(),
}));
assert.equal(claimed.document.querySelector('[data-count]').textContent,
  '1 / 1 claimed \u00b7 10 Orbs');
const retryView = loadPanel();
retryView.api.state.selected.add('claim');
retryView.api.state.retries.set('claim', 2);
retryView.api.state.retryUntil.set('claim', Date.now() + 12000);
retryView.api.render();
assert.match(retryView.document.querySelector('[data-queue]').textContent, /retry 2 in 1[0-2]s/);
retryView.api.togglePause('watch');
assert.match(retryView.document.querySelector('[data-queue]').textContent, /PAUSED/);
retryView.api.state.retryLog = [{ name: 'One quest', tries: 2, at: Date.now() }];
retryView.api.render();
assert.match(retryView.document.querySelector('[data-retry-note]').textContent, /Retry history/);
assert.match(retryView.document.querySelector('[data-retry-note]').textContent, /One quest x2/);
retryView.api.togglePause('watch');
assert.doesNotMatch(retryView.document.querySelector('[data-queue]').textContent, /PAUSED/);
const partial = loadPanel(oneQuest({
  enrolledAt: new Date().toISOString(),
  progress: { WATCH_VIDEO: { value: 12.5 } },
}));
assert.match(partial.document.querySelector('.dqc-card .dqc-meta').textContent,
  /^13 \/ 60 s \u00b7 21%/);
// 99.5% is not complete: the card must not show 100% and hide the time left.
const almost = loadPanel(oneQuest({
  enrolledAt: new Date().toISOString(),
  progress: { WATCH_VIDEO: { value: 995 } },
}, 1000));
almost.api.state.selected.add('one');
const almostMeta = almost.api.cardFor(almost.api.state.quests.find((q) => q.id === 'one'))
  .querySelector('.dqc-meta').textContent;
assert.match(almostMeta, /99%/);
assert.doesNotMatch(almostMeta, /100%/);
assert.match(almostMeta, /left/);
assert.match(document.querySelector('[data-count]').textContent, /100 Orbs/);
assert.equal(document.querySelector('[data-lanes]').textContent, 'Video 0/1 · Game 0/1');
assert.equal(document.querySelector('#dqc-foot span:last-child').textContent, 'Ctrl+Shift+I to reopen');

// cardFor() itself: the running card is live and its bar stops at 40%.
const running = api.cardFor(QUESTS[0]);
assert.match(running.outerHTML, /class="dqc-card live"/);
assert.match(running.outerHTML, /style="width:40%"/);
assert.match(running.outerHTML, /RUNNING/);

assert.match(html, /Quest Completer/);

let playwright = null;
try {
  playwright = require('playwright');
} catch (err) {
  playwright = null;
}

const requirePlaywright = process.argv.includes('--require-pw');

if (!playwright) {
  // The gate asks for the widths. Skipping there would report a check that
  // never ran, so the gate fails and names the install line instead.
  if (requirePlaywright) {
    console.error('panel layout: Playwright is required for the width check.');
    console.error('Install it with: npm i --no-save playwright && npx playwright install chromium');
    process.exit(1);
  }
  console.log('panel layout: real mount HTML checked; Playwright not installed, screenshots skipped');
  process.exit(0);
}

(async () => {
  const browser = await playwright.chromium.launch(process.env.DQC_CHROMIUM ? { executablePath: process.env.DQC_CHROMIUM } : {});
  const failures = [];
  for (const width of [320, 360, 380, 480, 640]) {
    const page = await browser.newPage({ viewport: { width, height: 720 } });
    await page.goto('data:text/html,' + encodeURIComponent(html));
    const box = await page.evaluate(() => {
      const panel = document.querySelector('#dqc-panel');
      const title = document.querySelector('#dqc-title');
      const header = document.querySelector('#dqc-panel header');
      const pill = panel.querySelector('.dqc-pill');
      const name = panel.querySelector('.dqc-name');
      const main = panel.querySelector('.dqc-main');
      return {
        overflow: panel.scrollWidth - panel.clientWidth,
        titleCut: title.scrollWidth - title.clientWidth,
        header: Math.round(header.getBoundingClientRect().height),
        pillFloat: getComputedStyle(pill).float,
        nameShare: name.getBoundingClientRect().width / main.getBoundingClientRect().width,
      };
    });
    if (box.overflow > 1) failures.push(`${width}px: panel overflows by ${box.overflow}`);
    if (box.titleCut > 1) failures.push(`${width}px: title is cut by ${box.titleCut}`);
    if (box.header > 100) failures.push(`${width}px: header is ${box.header} tall`);
    // A floated pill ate the first line of every name at 320 px. It must sit on
    // its own row there, and stay beside the name from 380 px up.
    if (width === 320 && box.pillFloat !== 'none') failures.push('320px: pill still floats over the name');
    if (width > 320 && box.pillFloat !== 'right') failures.push(`${width}px: pill is not floated`);
    await page.screenshot({ path: `/tmp/dqc-panel-${width}.png`, fullPage: true });
    await page.close();
  }
  await browser.close();
  assert.deepEqual(failures, []);
  console.log('panel layout: 320, 360, 380, 480 and 640 px pass');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
