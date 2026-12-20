'use strict';
// Finds a Chromium binary that is already on disk.
// A newer Playwright expects a newer browser build than the one installed;
// the repo should not fail for that. Order: DQC_CHROMIUM, newest build in the
// Playwright cache, then Playwright's own default (undefined).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function newest(dir, pattern, tail) {
  let names = [];
  try { names = fs.readdirSync(dir); } catch (err) { return null; }
  const builds = names
    .map((name) => ({ name, m: pattern.exec(name) }))
    .filter((item) => item.m)
    .sort((a, b) => Number(b.m[1]) - Number(a.m[1]));
  for (const build of builds) {
    const exe = path.join(dir, build.name, ...tail);
    if (fs.existsSync(exe)) return exe;
  }
  return null;
}

function findChromium(env) {
  if (env && env.DQC_CHROMIUM && fs.existsSync(env.DQC_CHROMIUM)) return env.DQC_CHROMIUM;
  const cache = path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright');
  return newest(cache, /^chromium_headless_shell-(\d+)$/, ['chrome-headless-shell-win64', 'chrome-headless-shell.exe'])
    || newest(cache, /^chromium-(\d+)$/, ['chrome-win64', 'chrome.exe'])
    || newest(cache, /^chromium-(\d+)$/, ['chrome-win', 'chrome.exe'])
    || null;
}

function launchOptions(extra) {
  const exe = findChromium(process.env);
  return Object.assign({}, exe ? { executablePath: exe } : {}, extra || {});
}

module.exports = { findChromium, launchOptions };
