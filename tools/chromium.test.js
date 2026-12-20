'use strict';

/*
 * The browser lookup must pick the newest usable build on disk and return
 * nothing (Playwright default) when no build is found. Every folder used here
 * is a temp folder with dummy exe names, so this runs without Playwright or a
 * real browser and is the same on Windows, Linux and macOS.
 *
 *   node tools/chromium.test.js
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const chromium = require('./chromium');

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'dqc-chromium-'));
const touch = (file) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '');
};
const fake = (name) => path.join(base, name);
const fakeExe = fake('installed.exe');
touch(fakeExe);

// 1. DQC_CHROMIUM wins when the file exists; a missing one is ignored.
assert.equal(chromium.findChromium({ DQC_CHROMIUM: fakeExe, DQC_PLAYWRIGHT_CACHE: fake('none') }), fakeExe,
  'DQC_CHROMIUM is used first');
assert.equal(chromium.findChromium({ DQC_CHROMIUM: fake('missing.exe'), DQC_PLAYWRIGHT_CACHE: fake('empty') }), null,
  'a missing DQC_CHROMIUM falls through to an empty cache');

// 2. The headless shell is preferred, and the newest build wins.
const mixed = fake('mixed');
touch(path.join(mixed, 'chromium_headless_shell-1200', 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'));
const newestShell = path.join(mixed, 'chromium_headless_shell-1350', 'chrome-headless-shell-win64', 'chrome-headless-shell.exe');
touch(newestShell);
touch(path.join(mixed, 'chromium-1300', 'chrome-win64', 'chrome.exe'));
assert.equal(chromium.findChromium({ DQC_PLAYWRIGHT_CACHE: mixed }), newestShell, 'newest headless shell wins');

// 3. A newer build without the exe is skipped in favour of an older usable one.
const partial = fake('partial');
fs.mkdirSync(path.join(partial, 'chromium_headless_shell-1400'), { recursive: true });
const usable = path.join(partial, 'chromium_headless_shell-1255', 'chrome-headless-shell-win64', 'chrome-headless-shell.exe');
touch(usable);
assert.equal(chromium.findChromium({ DQC_PLAYWRIGHT_CACHE: partial }), usable, 'a build without the exe is skipped');

// 4. Without a headless shell, a full chromium build is used (win64, then win).
const full = fake('full');
touch(path.join(full, 'chromium-1255', 'chrome-win64', 'chrome.exe'));
assert.equal(chromium.findChromium({ DQC_PLAYWRIGHT_CACHE: full }),
  path.join(full, 'chromium-1255', 'chrome-win64', 'chrome.exe'), 'chromium win64 is used');
const winOnly = fake('win-only');
touch(path.join(winOnly, 'chromium-1255', 'chrome-win', 'chrome.exe'));
assert.equal(chromium.findChromium({ DQC_PLAYWRIGHT_CACHE: winOnly }),
  path.join(winOnly, 'chromium-1255', 'chrome-win', 'chrome.exe'), 'chromium win is used');

// 5. A cache with only Linux or Mac builds, an empty folder, or no folder gives null.
const linuxOnly = fake('linux-only');
touch(path.join(linuxOnly, 'chromium-1255', 'chrome-linux', 'chrome'));
assert.equal(chromium.findChromium({ DQC_PLAYWRIGHT_CACHE: linuxOnly }), null, 'foreign builds are ignored');
assert.equal(chromium.findChromium({ DQC_PLAYWRIGHT_CACHE: fake('empty') }), null, 'an empty cache gives null');
assert.equal(chromium.findChromium({ DQC_PLAYWRIGHT_CACHE: fake('absent') }), null, 'a missing cache gives null');
assert.equal(chromium.findChromium({ LOCALAPPDATA: fake('no-appdata') }), null, 'no override, no builds under LOCALAPPDATA gives null');

// 6. launchOptions adds executablePath only when a browser is found and keeps extra options.
assert.deepEqual(chromium.launchOptions({ headless: true }, { DQC_PLAYWRIGHT_CACHE: fake('empty') }),
  { headless: true }, 'no browser leaves the Playwright default');
assert.deepEqual(chromium.launchOptions({ headless: true }, { DQC_CHROMIUM: fakeExe }),
  { executablePath: fakeExe, headless: true }, 'found browser is passed as executablePath');
assert.deepEqual(chromium.launchOptions(undefined, { DQC_CHROMIUM: fakeExe }),
  { executablePath: fakeExe }, 'extra options are optional');

fs.rmSync(base, { recursive: true, force: true });
console.log('chromium: lookup picks the newest usable build and falls back to null');
