'use strict';

// 4.28.0: the update notice stays current and the download fails closed.
// The link and the changelog popover only show for a newer GitHub release.
// An offline check, the installed version or an older tag keeps both hidden,
// and a check that runs later hides them again. The download verifies the
// release asset digest (or SHA256SUMS.txt when the digest is absent), copies
// the verified script to the clipboard and never executes it; a missing sum
// or a mismatch leaves the script untouched.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { loadPanel, QUESTS } = require('./panel-harness');
const { version } = require('../package.json');

const root = path.join(__dirname, '..');
const lanes = fs.readFileSync(path.join(root, 'src', '45-work-lanes.js'), 'utf8');
const boot = fs.readFileSync(path.join(root, 'src', '50-lanes.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-quest-completer.js'), 'utf8');
const USER = 'discord-quest-completer.user.js';
const sha = (text) => crypto.createHash('sha256').update(text).digest('hex');

(async () => {
  // Offline, the installed version and an older tag all stay silent.
  const offline = loadPanel();
  assert.equal(await offline.api.checkUpdate(), false, 'a failed check is not news');
  assert.equal(offline.document.querySelector('#dqc-upd').hidden, true);
  assert.equal(offline.document.querySelector('#dqc-upd-note').hidden, true);
  assert.equal(offline.api.state.updateRelease, null);
  assert.ok(offline.api.state.updateCheckedAt > 0, 'the check stamps its time');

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

  // The download fails closed: no sum row, then a hash that matches no source.
  const apply = loadPanel();
  await new Promise((resolve) => setTimeout(resolve, 20));
  apply.context.crypto = crypto.webcrypto;
  apply.context.TextDecoder = TextDecoder;
  apply.api.state.updateRelease = { tag_name: 'v99.0.0', body: '', assets: [{ name: USER, browser_download_url: 'https://example.test/user.js' }] };
  let downloads = 0;
  apply.context.fetch = async (url) => {
    if (String(url).includes('SHA256SUMS')) return { ok: false };
    if (!String(url).includes('api.github.com')) downloads += 1;
    return { ok: true, arrayBuffer: async () => Buffer.from('globalThis.__applied = true;') };
  };
  await apply.api.applyUpdate();
  assert.equal(downloads, 0, 'nothing is downloaded without a checksum');
  assert.equal(apply.context.__applied, undefined, 'nothing runs without a checksum');
  assert.ok(apply.api.state.lines.some((line) => line.text === 'update checksum missing · not applied'));

  apply.api.state.lines.length = 0;
  apply.context.fetch = async (url) => {
    if (String(url).includes('SHA256SUMS')) return { ok: true, text: async () => 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef *' + USER + '\n' };
    if (!String(url).includes('api.github.com')) downloads += 1;
    return { ok: true, arrayBuffer: async () => Buffer.from('globalThis.__applied = true;') };
  };
  await apply.api.applyUpdate();
  assert.equal(downloads, 2, 'both sources are tried');
  assert.equal(apply.context.__applied, undefined, 'a mismatched file never runs');
  assert.ok(apply.api.state.lines.some((line) => line.text === 'update checksum mismatch · trying next source'));
  assert.ok(apply.api.state.lines.some((line) => line.text === 'update checksum mismatch · not applied · try the release page'));
  assert.ok(!apply.api.state.lines.some((line) => / downloaded /.test(line.text)), 'no download is announced as good');

  // The matching hash copies the file to the clipboard; it is never executed in place.
  const good = 'globalThis.__applied = true;';
  apply.api.state.lines.length = 0;
  apply.clipboard.length = 0;
  apply.context.fetch = async (url) => {
    if (String(url).includes('SHA256SUMS')) return { ok: true, text: async () => sha(good) + '  ' + USER + '\n' };
    return { ok: true, arrayBuffer: async () => Buffer.from(good) };
  };
  await apply.api.applyUpdate();
  assert.equal(apply.context.__applied, undefined, 'a verified download is not executed in place');
  assert.deepEqual(apply.clipboard, [good], 'a verified download is copied to the clipboard');
  assert.ok(apply.api.state.lines.some((line) => line.text === 'update v99.0.0 downloaded · sha256 ok · ' + good.length + ' bytes'));
  assert.ok(apply.api.state.lines.some((line) => line.text === 'update copied to the clipboard · paste it in the console to apply'));

  // The release asset digest is the first checksum source; SHA256SUMS is not needed.
  const digestPanel = loadPanel();
  await new Promise((resolve) => setTimeout(resolve, 20));
  digestPanel.context.crypto = crypto.webcrypto;
  digestPanel.context.TextDecoder = TextDecoder;
  digestPanel.api.state.updateRelease = { tag_name: 'v99.0.0', body: '', assets: [{ name: USER, browser_download_url: 'https://example.test/user.js', digest: 'sha256:' + sha(good) }] };
  let sumsAsked = 0;
  digestPanel.context.fetch = async (url) => {
    if (String(url).includes('SHA256SUMS')) { sumsAsked += 1; return { ok: false }; }
    return { ok: true, arrayBuffer: async () => Buffer.from(good) };
  };
  await digestPanel.api.applyUpdate();
  assert.equal(sumsAsked, 0, 'the asset digest replaces the raw sum file');
  assert.deepEqual(digestPanel.clipboard, [good], 'the digest-verified file is copied');
  assert.equal(digestPanel.context.__applied, undefined, 'the digest-verified file is not executed');

  // A mismatched asset digest fails closed even when SHA256SUMS would match.
  const badDigest = loadPanel();
  await new Promise((resolve) => setTimeout(resolve, 20));
  badDigest.context.crypto = crypto.webcrypto;
  badDigest.context.TextDecoder = TextDecoder;
  badDigest.api.state.updateRelease = { tag_name: 'v99.0.0', body: '', assets: [{ name: USER, browser_download_url: 'https://example.test/user.js', digest: 'sha256:' + '00'.repeat(32) }] };
  badDigest.context.fetch = async (url) => {
    if (String(url).includes('SHA256SUMS')) return { ok: true, text: async () => sha(good) + '  ' + USER + '\n' };
    return { ok: true, arrayBuffer: async () => Buffer.from(good) };
  };
  await badDigest.api.applyUpdate();
  assert.deepEqual(badDigest.clipboard, [], 'a mismatched digest is not copied');
  assert.ok(badDigest.api.state.lines.some((line) => line.text === 'update checksum mismatch · not applied · try the release page'));

  // A verified download still reports when the clipboard refuses the copy.
  const noClip = loadPanel();
  await new Promise((resolve) => setTimeout(resolve, 20));
  noClip.context.crypto = crypto.webcrypto;
  noClip.context.TextDecoder = TextDecoder;
  noClip.context.navigator.clipboard.writeText = async () => { throw new Error('denied'); };
  noClip.api.state.updateRelease = { tag_name: 'v99.0.0', body: '', assets: [{ name: USER, browser_download_url: 'https://example.test/user.js', digest: 'sha256:' + sha(good) }] };
  noClip.context.fetch = async () => ({ ok: true, arrayBuffer: async () => Buffer.from(good) });
  await noClip.api.applyUpdate();
  assert.ok(noClip.api.state.lines.some((line) => line.text === 'update verified · clipboard unavailable · open the release page and copy it by hand'));
  assert.equal(noClip.context.__applied, undefined, 'a clipboard failure never executes the file');

  // Source and artifact contract.
  assert.match(lanes, /if \(!want\) \{ log\('update checksum missing · not applied', 'err'\); return; \}/, 'a missing sum stops the apply');
  assert.match(lanes, /if \(hash !== want\) \{ log\('update checksum mismatch · trying next source', 'warn'\); continue; \}/, 'only a matching hash is used');
  assert.ok(!lanes.includes("'unchecked'"), 'no unchecked apply path is left');
  assert.ok(!lanes.includes('new Function'), 'the updater never executes downloaded code');
  assert.match(lanes, /state\.updateCheckedAt = Date\.now\(\);/, 'each check stamps its time');
  assert.match(lanes, /const hide = \(\) => \{ link\.hidden = true;/, 'the link hides when there is no newer release');
  assert.match(boot, /visibilitychange/, 'returning to the tab re-checks');
  assert.match(boot, /window\.addEventListener\('focus'/, 'focusing the window re-checks');
  assert.match(boot, /300000/, 'a fresh check is not repeated inside five minutes');
  assert.ok(built.includes('update checksum missing · not applied'), 'the paste file carries the fail-closed check');
  assert.ok(built.includes("window.addEventListener('focus'"), 'the paste file carries the re-check');
  assert.equal(version, '4.31.0');

  console.log('round428 ok');
})().catch((err) => { console.error(err); process.exit(1); });
