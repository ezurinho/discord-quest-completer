'use strict';

// 4.32.0: auto-update on GitHub releases.
// The userscript tells Tampermonkey where to check and download updates.
// The panel reads only the release API, downloads only the release asset,
// checks the SHA-256 digest from the API and the version inside the script,
// and never runs downloaded code. The launcher and the release workflow keep
// the same contract. Every check here runs offline with local mocks.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel } = require('./panel-harness');
const { version } = require('../package.json');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const sha = (text) => crypto.createHash('sha256').update(text).digest('hex');
const USER = 'discord-quest-completer.user.js';
const good = '// ==UserScript==\n// @version 99.0.0\n// ==/UserScript==\nconst VERSION = \'99.0.0\';\nglobalThis.__applied = true;\n';
const digest = 'sha256:' + sha(good);

function panelForApply() {
  const panel = loadPanel();
  panel.context.crypto = crypto.webcrypto;
  panel.context.TextDecoder = TextDecoder;
  return panel;
}

(async () => {
  assert.equal(version, '4.40.0', 'the package carries the new version');

  // Userscript metadata: Tampermonkey checks the release asset and updates by itself.
  const userscript = read(USER);
  const head = userscript.slice(0, userscript.indexOf('// ==/UserScript=='));
  assert.match(head, /^\/\/ @version\s+4\.40\.0$/m, 'the userscript version matches the package');
  assert.match(head, /^\/\/ @updateURL\s+https:\/\/github\.com\/ezurinho\/discord-quest-completer\/releases\/latest\/download\/discord-quest-completer\.user\.js$/m, '@updateURL points at the latest release asset');
  assert.match(head, /^\/\/ @downloadURL\s+https:\/\/github\.com\/ezurinho\/discord-quest-completer\/releases\/latest\/download\/discord-quest-completer\.user\.js$/m, '@downloadURL points at the latest release asset');
  assert.ok(userscript.includes("const VERSION = '4.40.0';"), 'the userscript body carries the new version');

  // The panel asks only the release API; there is no raw branch fallback.
  const offline = loadPanel();
  const seen = [];
  offline.context.fetch = async (url) => { seen.push(String(url)); throw new Error('offline'); };
  assert.equal(await offline.api.checkUpdate(), false, 'an offline check is not news');
  assert.deepEqual(seen, ['https://api.github.com/repos/ezurinho/discord-quest-completer/releases/latest'], 'only the release API is asked');
  assert.equal(offline.document.querySelector('#dqc-upd').hidden, true);

  // A release with a malformed digest fails closed at the format check.
  const badFormat = panelForApply();
  badFormat.api.state.updateRelease = { tag_name: 'v99.0.0', body: '', assets: [{ name: USER, browser_download_url: 'https://example.test/user.js', digest: 'sha256:nothex' }] };
  let downloads = 0;
  badFormat.context.fetch = async () => { downloads += 1; return { ok: true, arrayBuffer: async () => Buffer.from(good) }; };
  await badFormat.api.applyUpdate();
  assert.equal(downloads, 0, 'a malformed digest stops before the download');
  assert.ok(badFormat.api.state.lines.some((line) => line.text === 'update checksum missing · not applied'));

  // A missing release in state does nothing.
  const blank = panelForApply();
  blank.api.state.updateRelease = null;
  blank.api.state.lines.length = 0;
  blank.context.fetch = async () => { downloads += 1; return { ok: true, arrayBuffer: async () => Buffer.from(good) }; };
  await blank.api.applyUpdate();
  assert.equal(downloads, 0, 'no release armed means no download');
  assert.equal(blank.api.state.lines.length, 0, 'no release armed means no update log line');

  // A matching digest with the wrong VERSION constant fails closed.
  const wrongConst = good.replace("const VERSION = '99.0.0'", "const VERSION = '98.0.0'");
  const badConst = panelForApply();
  badConst.api.state.updateRelease = { tag_name: 'v99.0.0', body: '', assets: [{ name: USER, browser_download_url: 'https://example.test/user.js', digest: 'sha256:' + sha(wrongConst) }] };
  badConst.context.fetch = async () => ({ ok: true, arrayBuffer: async () => Buffer.from(wrongConst) });
  await badConst.api.applyUpdate();
  assert.deepEqual(badConst.clipboard, [], 'the wrong VERSION constant is not copied');
  assert.ok(badConst.api.state.lines.some((line) => line.text === 'update version mismatch · not applied · try the release page'));

  // A matching digest with no @version line fails closed.
  const noMeta = 'const VERSION = \'99.0.0\';\nglobalThis.__applied = true;\n';
  const badMeta = panelForApply();
  badMeta.api.state.updateRelease = { tag_name: 'v99.0.0', body: '', assets: [{ name: USER, browser_download_url: 'https://example.test/user.js', digest: 'sha256:' + sha(noMeta) }] };
  badMeta.context.fetch = async () => ({ ok: true, arrayBuffer: async () => Buffer.from(noMeta) });
  await badMeta.api.applyUpdate();
  assert.deepEqual(badMeta.clipboard, [], 'a script without @version is not copied');
  assert.ok(badMeta.api.state.lines.some((line) => line.text === 'update version mismatch · not applied · try the release page'));

  // The happy path checks the digest and the version, copies the text and never runs it.
  const ok = panelForApply();
  ok.api.state.updateRelease = { tag_name: 'v99.0.0', body: '', assets: [{ name: USER, browser_download_url: 'https://example.test/user.js', digest }] };
  ok.context.fetch = async () => ({ ok: true, arrayBuffer: async () => Buffer.from(good) });
  await ok.api.applyUpdate();
  assert.deepEqual(ok.clipboard, [good], 'the verified script is copied');
  assert.equal(ok.context.__applied, undefined, 'the verified script is not run');
  assert.ok(ok.api.state.lines.some((line) => line.text === 'update v99.0.0 downloaded · sha256 ok · ' + good.length + ' bytes'));
  assert.ok(ok.api.state.lines.some((line) => line.text === 'update copied to the clipboard · paste it in the console to apply'));

  // Checked-in checksums match the built scripts, so a stale sum cannot ship.
  const sums = read('SHA256SUMS.txt');
  for (const name of ['discord-quest-completer.js', USER]) {
    const row = sums.split('\n').find((line) => line.trim().endsWith(name));
    assert.ok(row, 'SHA256SUMS.txt has a row for ' + name);
    assert.equal(row.trim().split(/\s+/)[0], sha(read(name)), 'SHA256SUMS.txt matches ' + name);
  }

  // The panel downloads the tag mirror or the release asset, both checked against the API digest.
  const lanes = read('src/45-work-lanes.js');
  const client = read('src/20-client.js');
  assert.match(lanes, /UPDATE_RAW \+ 'v' \+ latest \+ '\/' \+ UPDATE_USER/, 'the tag mirror is pinned to the release tag');
  assert.match(lanes, /assetInfo\.digest/, 'the checksum comes from the release API digest');
  assert.match(client, /UPDATE_RAW = 'https:\/\/raw\.githubusercontent\.com\/ezurinho\/discord-quest-completer\/'/, 'the raw base has no branch name');
  assert.ok(!client.includes('master/'), 'the mutable master branch URL is gone');

  // Launcher source contract: digest format, size cap, swap, rollback and the test switch.
  const updateGo = read('launcher/update.go');
  const mainGo = read('launcher/main.go');
  assert.match(updateGo, /func validDigest\(/, 'the launcher checks the digest format');
  assert.match(updateGo, /maxLauncherBytes/, 'the launcher caps the download size');
  assert.match(updateGo, /func prepareUpdate\(/, 'the launcher has a testable prepare step');
  assert.match(updateGo, /func installUpdate\(/, 'the launcher has a testable install step');
  assert.match(updateGo, /func restoreOld\(/, 'the launcher restores the old exe when a start fails');
  assert.match(updateGo, /DQC_UPDATED=1/, 'the new launcher starts without a second update check');
  assert.match(updateGo, /sha256:/, 'the launcher requires a sha256 digest');
  assert.match(mainGo, /DQC_NO_UPDATE/, 'smoke tests can skip the network update check');
  assert.ok(fs.existsSync(path.join(root, 'launcher', 'update_test.go')), 'the launcher update has offline tests');

  // Workflow contract: the release job checks the tag, runs the Go tests and checks all four assets.
  const releaseWorkflow = read('.github/workflows/release-asset.yml');
  const launcherWorkflow = read('.github/workflows/launcher.yml');
  assert.match(releaseWorkflow, /test "v\$version" = "\$TAG"/, 'the release tag must match package.json');
  assert.match(releaseWorkflow, /go test \.\/\.\.\./, 'the release job runs the Go tests');
  for (const asset of ['discord-quest-completer.js', USER, 'Discord-Quest-Completer-Launcher.exe', 'SHA256SUMS.txt']) {
    assert.ok(releaseWorkflow.includes(asset), 'the release job uploads ' + asset);
  }
  assert.match(releaseWorkflow, /gh release view "\$TAG" --json assets/, 'the release job checks the uploaded assets');
  assert.match(launcherWorkflow, /DQC_NO_UPDATE/, 'the launcher smoke test skips the network update check');

  // Docs promise the same behavior.
  const readme = read('README.md');
  const verify = read('docs/VERIFY.md');
  assert.match(readme, /@updateURL/, 'the README names the Tampermonkey update URL');
  assert.match(readme, /digest/, 'the README names the digest check');
  assert.match(verify, /Auto-update \(4\.32\.0\)/, 'VERIFY has the auto-update steps');
  assert.match(read('CHANGELOG.md'), /## 4\.32\.0/, 'the changelog names 4.32.0');

  console.log('round432 ok');
})().catch((err) => { console.error(err); process.exit(1); });
