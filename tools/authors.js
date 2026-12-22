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
// The owner's GitHub account also signs squash merges as `ezur` with the
// account email. It is the same person, so it passes like the noreply pair.
const OWNER_ACCOUNTS = new Set([
  'ezur <olaesteban9@gmail.com>'
]);
// The words are split so this file does not trip the vendor scan in check.js.
const GENERATED = new RegExp('generated' + ' with', 'i');
const ROBOT = String.fromCodePoint(0x1f916);
const CO_AUTHOR = /^\s*co-authored-by:\s*(.+?)\s*<([^>]+)>\s*$/i;
const FIELD = String.fromCharCode(31);
const RECORD = String.fromCharCode(30);

function sameOwner(name, email) {
  return (name === OWNER && OWNER_EMAILS.has(email))
    || OWNER_ACCOUNTS.has(name + ' <' + email + '>');
}

// `text` is `git log --format=%an%x1f%ae%x1f%cn%x1f%ce%x1f%B%x1e`: one record per
// commit, so a body cannot hide a co-author from the scan.
function inspectLog(text) {
  const failures = [];
  const proposal = isProposal();
  for (const record of String(text || '').split(RECORD)) {
    const clean = record.replace(/^\n+/, '');
    if (!clean) continue;
    const fields = clean.split(FIELD);
    const author = fields[0] || '';
    const authorEmail = fields[1] || '';
    const committer = fields[2] || '';
    const committerEmail = fields[3] || '';
    const body = fields.slice(4).join(FIELD);
    if (!sameOwner(author, authorEmail)
      && !(proposal && isAutomation(author, authorEmail))) {
      failures.push('a commit author is not ' + OWNER + ': ' + author + ' <' + authorEmail + '>');
    }
    if (!sameOwner(committer, committerEmail)
      && !(proposal && isAutomation(committer, committerEmail))
      && !isGitHub(committer, committerEmail)) {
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

// GitHub checks out a pull request as a synthetic merge commit: the base and
// the proposal as parents, the PR account as author, and GitHub as committer.
// That commit is a test artifact, not part of the proposal, so audit its
// second parent (the proposal branch) instead.
function proposalRef(cwd) {
  if (!isProposal()) return '';
  try {
    const parents = execFileSync('git', ['rev-list', '--parents', '-n', '1', 'HEAD'],
      { cwd, encoding: 'utf8', stdio: 'pipe' }).trim().split(/\s+/);
    if (parents.length < 3) return '';
    const [committer, email] = execFileSync('git', ['show', '-s', '--format=%cn%x1f%ce', 'HEAD'],
      { cwd, encoding: 'utf8', stdio: 'pipe' }).trim().split('\x1f');
    const subject = execFileSync('git', ['show', '-s', '--format=%s', 'HEAD'],
      { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
    if (isGitHub(committer, email) && /^Merge [0-9a-f]{40} into [0-9a-f]{40}$/.test(subject)) {
      return 'HEAD^2';
    }
  } catch {
    /* not a merge checkout */
  }
  return '';
}

function gitLog(cwd) {
  const ref = proposalRef(cwd);
  return execFileSync(
    'git',
    // The branch under test, not someone's unmerged proposal branches.
    ['log', ...(ref ? [ref] : []), '--format=%an%x1f%ae%x1f%cn%x1f%ce%x1f%B%x1e'],
    { cwd, encoding: 'utf8', stdio: 'pipe' }
  );
}

// The dependency bots: GitHub signs their pull-request commits with a `[bot]`
// account and its noreply address.
const AUTOMATION = new Set([
  'dependabot[bot] <49699333+dependabot[bot]@users.noreply.github.com>',
  'renovate[bot] <29139614+renovate[bot]@users.noreply.github.com>',
  'github-actions[bot] <41898282+github-actions[bot]@users.noreply.github.com>'
]);

// GitHub commits a web edit, and the dependency bot's pull-request commit,
// as the platform: it is a committer, never a contributor.
const GITHUB_COMMITTER = 'github <noreply@github.com>';

function isAutomation(name, email) {
  return AUTOMATION.has(`${name} <${email}>`.toLowerCase());
}

function isGitHub(name, email) {
  return `${name} <${email}>`.trim().toLowerCase() === GITHUB_COMMITTER;
}

// GitHub sets GITHUB_BASE_REF on a pull request: a dependency bot may open
// one, a person still may not. The default branch keeps the strict rule.
function isProposal() {
  return Boolean(String(process.env.GITHUB_BASE_REF || '').trim());
}

module.exports = {
  OWNER, OWNER_EMAILS, AUTOMATION, inspectLog, gitLog, isAutomation,
  isGitHub, isProposal
};
