'use strict';

// Save writes a short text report of completed quests. Here the real panel
// runs against the stub DOM: without Blob/URL it says so; with a stub Blob and
// URL it builds the link, clicks it once and logs the saved file.
const assert = require('node:assert/strict');
const { loadPanel } = require('./panel-harness');

const without = loadPanel();
without.document.querySelector('[data-save]').click();
assert.match(without.api.state.lines.map((line) => line.text).join('\n'), /Report ready but downloads are unavailable here; use Copy/);

const withUrl = loadPanel();
const clicked = [];
const create = withUrl.document.createElement.bind(withUrl.document);
withUrl.document.createElement = (tag) => {
  const node = create(tag);
  if (tag === 'a') {
    node.click = () => clicked.push({ href: node.href, download: node.download });
  }
  return node;
};
let written = '';
withUrl.context.Blob = class Blob { constructor(parts, opts) { this.parts = parts; this.opts = opts; } };
withUrl.context.URL = { createObjectURL: (blob) => { written = blob.parts[0]; assert.equal(blob.opts.type, 'text/plain'); return 'blob:dqc-report'; } };
const anchorsBefore = withUrl.document.querySelectorAll('a').length;
withUrl.document.querySelector('[data-save]').click();
assert.equal(clicked.length, 1, 'one download link was clicked');
assert.equal(clicked[0].href, 'blob:dqc-report');
assert.match(clicked[0].download, /^quest-completer-\d{4}-\d{2}-\d{2}\.txt$/);
assert.match(written, /^quest completer v\d+\.\d+\.\d+ · completed quests\n1 claimed · 25 Orbs\n/);
assert.match(written, /25 orbs\tSend a message in a server/);
assert.equal(withUrl.document.querySelectorAll('[data-save]').length, 1, 'the save control stays');
assert.equal(withUrl.document.querySelectorAll('a').length, anchorsBefore, 'the temporary link is removed');
assert.match(withUrl.api.state.lines.map((line) => line.text).join('\n'), /Report saved: quest-completer-.* · 1 completed/);

console.log('panel report: Save writes one text report of completed quests and explains when downloads are blocked');
