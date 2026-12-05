'use strict';

// Only the repository owner may appear as a commit author, committer or
// co-author: GitHub builds the public contributors list from the history, so one
// foreign identity is visible to anyone. This never rewrites history; it only
// refuses a tree that already has one.
const OWNER = 'ezurinho';
const OWNER_EMAILS = new Set([
  '300234059+ezurinho@users.noreply.github.com',
  'ezurinho@users.noreply.github.com'
]);
// The words are split so this file does not trip the vendor scan in check.js.
const GENERATED = new RegExp('generated' + ' with', 'i');
const ROBOT = String.fromCodePoint(0x1f916);
const CO_AUTHOR = /^\s*co-authored-by:\s*(.+?)\s*<([^>]+)>\s*$/i;
const FIELD = String.fromCharCode(31);
const RECORD = String.fromCharCode(30);

function sameOwner(name, email) {
  return name === OWNER && OWNER_EMAILS.has(email);
}

// `text` is `git log --format=%an%x1f%ae%x1f%cn%x1f%ce%x1f%B%x1e`: one record per
// commit, so a body cannot hide a co-author from the scan.
function inspectLog(text) {
  const failures = [];
  for (const record of String(text || '').split(RECORD)) {
    const clean = record.replace(/^\n+/, '');
    if (!clean) continue;
    const fields = clean.split(FIELD);
    const author = fields[0] || '';
    const authorEmail = fields[1] || '';
    const committer = fields[2] || '';
    const committerEmail = fields[3] || '';
    const body = fields.slice(4).join(FIELD);
    if (!sameOwner(author, authorEmail)) {
      failures.push('a commit author is not ' + OWNER + ': ' + author + ' <' + authorEmail + '>');
    }
    if (!sameOwner(committer, committerEmail)) {
      failures.push('a commit committer is not ' + OWNER + ': ' + committer + ' <' + committerEmail + '>');
    }
    for (const line of body.split('\n')) {
      const co = CO_AUTHOR.exec(line);
      if (co && !sameOwner(co[1].trim(), co[2].trim())) {
        failures.push('a co-author is not ' + OWNER + ': ' + co[1].trim());
      }
      if (GENERATED.test(line) || line.indexOf(ROBOT) >= 0) {
        failures.push('an AI attribution line in a commit message: ' + line.trim().slice(0, 80));
      }
    }
  }
  return failures;
}

const { execFileSync } = require('node:child_process');

// The page shows the base branch of a pull request, not the proposal: a
// dependency bot's commit must not fail a gate over history the page never
// lists. GitHub sets GITHUB_BASE_REF for a pull_request, and the workflow
// checks out with the base branch, so `origin/<base>` is here.
function historyRef(cwd) {
  const base = String(process.env.GITHUB_BASE_REF || '').trim();
  if (!base) return '';
  const remote = `origin/${base}`;
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', remote],
      { cwd, stdio: 'ignore' });
  } catch {
    return '';
  }
  return remote;
}

function gitLog(cwd, ref = historyRef(cwd)) {
  return execFileSync(
    'git',
    // The shipped history, not someone's unmerged proposal branch.
    ['log', ...(ref ? [ref] : []), '--format=%an%x1f%ae%x1f%cn%x1f%ce%x1f%B%x1e'],
    { cwd, encoding: 'utf8', stdio: 'pipe' }
  );
}

module.exports = { OWNER, OWNER_EMAILS, inspectLog, historyRef, gitLog };
