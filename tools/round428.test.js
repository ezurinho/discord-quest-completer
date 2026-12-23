'use strict';

// 4.28.0: the update notice stays current and the download fails closed.
// The link and the changelog popover only show for a newer GitHub release.
// An offline check, the installed version or an older tag keeps both hidden,
// and a check that runs later hides them again. The download verifies the
// release asset digest, checks that the script version matches the release
// tag, copies the verified script to the clipboard and never executes it.
// A missing digest, a mismatch or a wrong version leaves the script untouched.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel, QUESTS } = require('./panel-harness');
const { version } = require('../package.json');

const root = path.join(__dirname, '..');
const client = fs.readFileSync(path.join(root, 'src', '20-client.js'), 'utf8');
const lanes = fs.readFileSync(path.join(root, 'src', '45-work-lanes.js'), 'utf8');
const boot = fs.readFileSync(path.join(root, 'src', '50-lanes.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-quest-completer.js'), 'utf8');
const USER = 'discord-quest-completer.user.js';
const sha = (text) => crypto.createHash('sha256').update(text).digest('hex');
const good = '// ==UserScript==\n// @version 99.0.0\n// ==/UserScript==\nconst VERSION = \'99.0.0\';\nglobalThis.__applied = true;\n';
const digest = 'sha256:' + sha(good);

function panelForApply() {
  const panel = loadPanel();
  panel.context.crypto = crypto.webcrypto;
  panel.context.TextDecoder = TextDecoder;
  return panel;
}

(async () => {
  // Offline, the installed version and an older tag all stay silent.
  const offline = loadPanel();
  assert.equal(await offline.api.checkUpdate(), false, 'a failed check is not news');
  assert.equal(offline.document.querySelector('#dqc-upd').hidden, true);
  assert.equal(offline.document.querySelector('#dqc-upd-note').hidden, true);
  assert.equal(offline.api.state.updateRelease, null);
  assert.ok(offline.api.state.updateCheckedAt > 0, 'the check stamps its time');

  // The release API is the only update source: no raw branch fallback.
  const urls = [];
  const apiOnly = loadPanel();
  apiOnly.context.fetch = async (url) => { urls.push(String(url)); return { ok: false }; };
  assert.equal(await apiOnly.api.checkUpdate(), false, 'a failed release API check is not news');
  assert.deepEqual(urls, ['https://api.github.com/repos/ezurinho/discord-quest-completer/releases/latest'], 'only the release API is asked');
  assert.equal(apiOnly.document.querySelector('#dqc-upd').hidden, true);

  const same = loadPanel(QUESTS, { release: version });
  assert.equal(await same.api.checkUpdate(), false, 'the installed version is not news');
  assert.equal(same.document.querySelector('#dqc-upd').hidden, true);
  assert.equal(same.document.querySelector('#dqc-upd-note').hidden, true);

  const older = loadPanel(QUESTS, { release: '4.0.0' });
  assert.equal(await older.api.checkUpdate(), false, 'an older tag is not news');
  assert.equal(older.document.querySelector('#dqc-upd').hidden, true);

  // A newer release shows the link once; the popover opens on click with up to three lines.
  const newer = loadPanel(QUESTS, { release: '99.0.0', notes: '## What changed\n\n- first thing\n- second thing\n- third\n- fourth\n' });
  assert.equal(await newer.api.checkUpdate(), true);
  const link = newer.document.querySelector('#dqc-upd');
  const note = newer.document.querySelector('#dqc-upd-note');
  assert.equal(link.hidden, false);
  assert.equal(link.textContent, 'update v99.0.0');
  assert.equal(note.hidden, true, 'the popover waits for a click');
  link.click();
  assert.equal(note.hidden, false);
  assert.deepEqual(note.querySelectorAll('[data-upd-list] li').map((node) => node.textContent), ['first thing', 'second thing', 'third']);

  // The release goes away (deleted or superseded by the installed build): the next check hides it again.
  newer.context.fetch = async () => ({ ok: true, json: async () => ({ tag_name: 'v' + version, body: '' }) });
  assert.equal(await newer.api.checkUpdate(), false);
  assert.equal(link.hidden, true, 'an up-to-date answer hides the link');
  assert.equal(note.hidden, true, 'and closes the popover');
  assert.equal(link.getAttribute('aria-expanded'), 'false');
  assert.equal(newer.api.state.updateRelease, null, 'no stale release stays armed');
  assert.equal(newer.api.state.latestRelease, version);

  // Missing digest or missing asset URL: nothing is downloaded.
  const noDigest = panelForApply();
  noDigest.api.state.updateRelease = { tag_name: 'v99.0.0', body: '', assets: [{ name: USER, browser_download_url: 'https://example.test/user.js' }] };
  let downloads = 0;
  noDigest.context.fetch = async () => { downloads += 1; return { ok: true, arrayBuffer: async () => Buffer.from(good) }; };
  await noDigest.api.applyUpdate();
  assert.equal(downloads, 0, 'nothing is downloaded without a digest');
  assert.equal(noDigest.context.__applied, undefined, 'nothing runs without a digest');
  assert.ok(noDigest.api.state.lines.some((line) => line.text === 'update checksum missing · not applied'));

  const noAsset = panelForApply();
  noAsset.api.state.updateRelease = { tag_name: 'v99.0.0', body: '', assets: [{ name: USER, digest }] };
  const noAssetUrls = [];
  noAsset.context.fetch = async (url) => { noAssetUrls.push(String(url)); return { ok: true, arrayBuffer: async () => Buffer.from(good) }; };
  await noAsset.api.applyUpdate();
  assert.deepEqual(noAssetUrls, ['https://raw.githubusercontent.com/ezurinho/discord-quest-completer/v99.0.0/discord-quest-completer.user.js'], 'the tag mirror works when the asset URL is missing');
  assert.deepEqual(noAsset.clipboard, [good], 'the tag mirror file is verified against the API digest');

  // A mismatched digest fails closed on both sources.
  const badDigest = panelForApply();
  badDigest.api.state.updateRelease = { tag_name: 'v99.0.0', body: '', assets: [{ name: USER, browser_download_url: 'https://example.test/user.js', digest: 'sha256:' + '00'.repeat(32) }] };
  const badUrls = [];
  badDigest.context.fetch = async (url) => { badUrls.push(String(url)); return { ok: true, arrayBuffer: async () => Buffer.from(good) }; };
  await badDigest.api.applyUpdate();
  assert.deepEqual(badUrls, [
    'https://raw.githubusercontent.com/ezurinho/discord-quest-completer/v99.0.0/discord-quest-completer.user.js',
    'https://example.test/user.js',
  ], 'the tag mirror and the release asset are the only sources');
  assert.deepEqual(badDigest.clipboard, [], 'a mismatched digest is not copied');
  assert.equal(badDigest.context.__applied, undefined, 'a mismatched file never runs');
  assert.ok(badDigest.api.state.lines.some((line) => line.text === 'update checksum mismatch · trying next source'));
  assert.ok(badDigest.api.state.lines.some((line) => line.text === 'update checksum mismatch · not applied · try the release page'));
  assert.ok(!badDigest.api.state.lines.some((line) => / downloaded /.test(line.text)), 'no download is announced as good');

  // The release asset is the fallback when the tag mirror fails.
  const fallback = panelForApply();
  fallback.api.state.updateRelease = { tag_name: 'v99.0.0', body: '', assets: [{ name: USER, browser_download_url: 'https://example.test/user.js', digest }] };
  const fallbackUrls = [];
  fallback.context.fetch = async (url) => {
    fallbackUrls.push(String(url));
    if (String(url).includes('raw.githubusercontent.com')) return { ok: false, status: 503 };
    return { ok: true, arrayBuffer: async () => Buffer.from(good) };
  };
  await fallback.api.applyUpdate();
  assert.equal(fallbackUrls.length, 4, 'three tag mirror tries then the release asset');
  assert.deepEqual(fallback.clipboard, [good], 'the release asset fallback is verified and copied');

  // A failed download fails closed.
  const noDownload = panelForApply();
  noDownload.api.state.updateRelease = { tag_name: 'v99.0.0', body: '', assets: [{ name: USER, browser_download_url: 'https://example.test/user.js', digest }] };
  noDownload.context.fetch = async () => ({ ok: false, status: 500 });
  await noDownload.api.applyUpdate();
  assert.deepEqual(noDownload.clipboard, [], 'a failed download is not copied');
  assert.ok(noDownload.api.state.lines.some((line) => line.text === 'update download failed: HTTP 500'));
  assert.ok(noDownload.api.state.lines.some((line) => line.text === 'update download failed · not applied · try the release page'));

  // A matching digest with the wrong script version fails closed.
  const wrongVersion = panelForApply();
  const oldScript = good.replace(/99\.0\.0/g, '98.0.0');
  wrongVersion.api.state.updateRelease = { tag_name: 'v99.0.0', body: '', assets: [{ name: USER, browser_download_url: 'https://example.test/user.js', digest: 'sha256:' + sha(oldScript) }] };
  wrongVersion.context.fetch = async () => ({ ok: true, arrayBuffer: async () => Buffer.from(oldScript) });
  await wrongVersion.api.applyUpdate();
  assert.deepEqual(wrongVersion.clipboard, [], 'a script for another version is not copied');
  assert.ok(wrongVersion.api.state.lines.some((line) => line.text === 'update version mismatch · not applied · try the release page'));

  // The matching digest and version copy the file to the clipboard; it is never executed in place.
  const apply = panelForApply();
  apply.api.state.updateRelease = { tag_name: 'v99.0.0', body: '', assets: [{ name: USER, browser_download_url: 'https://example.test/user.js', digest }] };
  apply.context.fetch = async () => ({ ok: true, arrayBuffer: async () => Buffer.from(good) });
  await apply.api.applyUpdate();
  assert.equal(apply.context.__applied, undefined, 'a verified download is not executed in place');
  assert.deepEqual(apply.clipboard, [good], 'a verified download is copied to the clipboard');
  assert.ok(apply.api.state.lines.some((line) => line.text === 'update v99.0.0 downloaded · sha256 ok · ' + good.length + ' bytes'));
  assert.ok(apply.api.state.lines.some((line) => line.text === 'update copied to the clipboard · paste it in the console to apply'));

  // A verified download still reports when the clipboard refuses the copy.
  const noClip = panelForApply();
  noClip.context.navigator.clipboard.writeText = async () => { throw new Error('denied'); };
  noClip.api.state.updateRelease = { tag_name: 'v99.0.0', body: '', assets: [{ name: USER, browser_download_url: 'https://example.test/user.js', digest }] };
  noClip.context.fetch = async () => ({ ok: true, arrayBuffer: async () => Buffer.from(good) });
  await noClip.api.applyUpdate();
  assert.ok(noClip.api.state.lines.some((line) => line.text === 'update verified · clipboard unavailable · open the release page and copy it by hand'));
  assert.equal(noClip.context.__applied, undefined, 'a clipboard failure never executes the file');

  // Source and artifact contract.
  assert.match(lanes, /if \(!\/\^\[0-9a-f\]\{64\}\$\/\.test\(want\)\) \{ log\('update checksum missing · not applied', 'err'\); return; \}/, 'a missing digest stops the apply');
  assert.match(lanes, /if \(hash !== want\) \{ bad = true; log\('update checksum mismatch · trying next source', 'warn'\); continue; \}/, 'only a matching hash is used');
  assert.match(lanes, /update version mismatch · not applied · try the release page/, 'the script version must match the release tag');
  assert.match(lanes, /fetchUserScript\(url\)/, 'the download uses the retry/resume helper');
  assert.match(lanes, /UPDATE_RAW \+ 'v' \+ latest \+ '\/' \+ UPDATE_USER/, 'the tag mirror is pinned to the release tag');
  assert.ok(!lanes.includes('SHA256SUMS'), 'no same-origin sum file is read');
  assert.ok(!client.includes('master/'), 'the mutable master branch URL is gone');
  assert.ok(!client.includes('sumFor'), 'the sum parser is gone');
  assert.ok(!lanes.includes("'unchecked'"), 'no unchecked apply path is left');
  assert.ok(!lanes.includes('new Function'), 'the updater never executes downloaded code');
  assert.match(lanes, /state\.updateCheckedAt = Date\.now\(\);/, 'each check stamps its time');
  assert.match(lanes, /const hide = \(\) => \{ link\.hidden = true;/, 'the link hides when there is no newer release');
  assert.match(boot, /visibilitychange/, 'returning to the tab re-checks');
  assert.match(boot, /window\.addEventListener\('focus'/, 'focusing the window re-checks');
  assert.match(boot, /300000/, 'a fresh check is not repeated inside five minutes');
  assert.ok(built.includes('update checksum missing · not applied'), 'the paste file carries the fail-closed check');
  assert.ok(built.includes('update version mismatch · not applied · try the release page'), 'the paste file carries the version check');
  assert.ok(built.includes("window.addEventListener('focus'"), 'the paste file carries the re-check');
  assert.equal(version, '4.44.0');

  console.log('round428 ok');
})().catch((err) => { console.error(err); process.exit(1); });
