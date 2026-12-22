'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { OWNER, inspectLog, gitLog } = require('./authors');

// The owner passes. A fake author, a fake co-author and an AI footer are the
// three ways a stranger reaches the public contributors list; each one has to
// fail here, and the real check has to fail with it.
const root = path.join(__dirname, '..');
const owner = {
  GIT_AUTHOR_NAME: OWNER,
  GIT_AUTHOR_EMAIL: '300234059+ezurinho@users.noreply.github.com',
  GIT_COMMITTER_NAME: OWNER,
  GIT_COMMITTER_EMAIL: '300234059+ezurinho@users.noreply.github.com'
};
const fake = {
  GIT_AUTHOR_NAME: 'Some One',
  GIT_AUTHOR_EMAIL: 'someone@example.com',
  GIT_COMMITTER_NAME: 'Some One',
  GIT_COMMITTER_EMAIL: 'someone@example.com'
};

function commit(cwd, message, env) {
  execFileSync('git', ['commit', '--allow-empty', '-m', message], {
    cwd, stdio: 'pipe', env: { ...process.env, ...env }
  });
}

// A dependency bot may open a pull request; a person still may not. The
// commit shape is the one GitHub writes: the bot author, GitHub the committer.
(() => {
  const record = (author, address, committer, committerEmail, body) =>
    `${author}\x1f${address}\x1f${committer}\x1f${committerEmail}\x1f${body}\x1e`;
  const dependabot = record('dependabot[bot]',
    '49699333+dependabot[bot]@users.noreply.github.com',
    'GitHub', 'noreply@github.com', 'Bump c8 from 10.1.3 to 12.0.0');
  // The suite also runs on a pull request, where GitHub already sets the ref.
  const real = process.env.GITHUB_BASE_REF;
  delete process.env.GITHUB_BASE_REF;
  assert.ok(inspectLog(dependabot).length, 'a bot commit fails the default branch');
  process.env.GITHUB_BASE_REF = 'main';
  try {
    assert.deepEqual(inspectLog(dependabot), [], 'a bot may open a pull request');
    const person = record('Someone', 'someone@example.com',
      'GitHub', 'noreply@github.com', 'A change');
    assert.ok(inspectLog(person).length, 'a person still may not');
  } finally {
    if (real === undefined) delete process.env.GITHUB_BASE_REF;
    else process.env.GITHUB_BASE_REF = real;
  }
})();

// The owner's GitHub account signs squash merges as `ezur` with the account
// email. That pair passes; a stranger using one half of it still fails.
(() => {
  const record = (author, address) =>
    `${author}\x1f${address}\x1f${OWNER}\x1f300234059+ezurinho@users.noreply.github.com\x1fA change\x1e`;
  assert.deepEqual(inspectLog(record('ezur', 'olaesteban9@gmail.com')), [], 'the owner alias passes');
  assert.ok(inspectLog(record('Some One', 'olaesteban9@gmail.com')).length, 'the alias email alone fails');
  assert.ok(inspectLog(record('ezur', 'someone@example.com')).length, 'the alias name alone fails');
})();

// GitHub checks out a pull request as a synthetic merge commit authored by the
// PR account and committed by GitHub. The guard audits the proposal branch,
// not that test merge, while a foreign commit on the branch still fails.
(() => {
  const synthetic = {
    GIT_AUTHOR_NAME: 'Some One',
    GIT_AUTHOR_EMAIL: 'someone@example.com',
    GIT_COMMITTER_NAME: 'GitHub',
    GIT_COMMITTER_EMAIL: 'noreply@github.com'
  };
  function mergeCheckout(proposalEnv) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dqc-merge-'));
    const git = (...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: 'pipe' });
    const run = (args, env) => execFileSync('git', ['-C', dir, ...args], {
      encoding: 'utf8', stdio: 'pipe', env: { ...process.env, ...env }
    });
    git('init', '-q');
    run(['commit', '--allow-empty', '-m', 'base'], owner);
    const base = git('rev-parse', 'HEAD').trim();
    git('checkout', '-q', '-b', 'proposal');
    run(['commit', '--allow-empty', '-m', 'proposal'], proposalEnv);
    const head = git('rev-parse', 'HEAD').trim();
    git('checkout', '-q', '-');
    run(['merge', '--no-ff', 'proposal', '-m', `Merge ${head} into ${base}`], synthetic);
    return dir;
  }
  const clean = mergeCheckout(owner);
  const foreign = mergeCheckout(fake);
  const real = process.env.GITHUB_BASE_REF;
  try {
    delete process.env.GITHUB_BASE_REF;
    assert.ok(inspectLog(gitLog(clean)).some((line) => line.indexOf('Some One <someone@example.com>') >= 0),
      'the synthetic merge is audited outside a pull request');
    process.env.GITHUB_BASE_REF = 'master';
    assert.deepEqual(inspectLog(gitLog(clean)), [], 'the synthetic merge is skipped on a pull request');
    assert.ok(inspectLog(gitLog(foreign)).some((line) => line.indexOf('a commit author is not') >= 0),
      'a foreign commit on the proposal branch still fails');
  } finally {
    if (real === undefined) delete process.env.GITHUB_BASE_REF;
    else process.env.GITHUB_BASE_REF = real;
    fs.rmSync(clean, { recursive: true, force: true });
    fs.rmSync(foreign, { recursive: true, force: true });
  }
})();

function check(cwd) {
  try {
    execFileSync(process.execPath, [path.join(cwd, 'tools', 'check.js')], { cwd, stdio: 'pipe' });
    return '';
  } catch (err) {
    return String(err.stdout || '') + String(err.stderr || '');
  }
}

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'dqc-authors-'));
try {
  // The real tree, so tools/check.js runs its full scan: build sync, version,
  // syntax, vendor names and now the identities.
  for (const name of ['src', 'tools', 'package.json', 'discord-quest-completer.js']) {
    fs.cpSync(path.join(root, name), path.join(temp, name), { recursive: true });
  }
  execFileSync('git', ['init'], { cwd: temp, stdio: 'pipe' });
  execFileSync('git', ['add', '.'], { cwd: temp, stdio: 'pipe' });
  commit(temp, 'a commit from the owner', owner);
  assert.deepStrictEqual(inspectLog(gitLog(temp)), [], 'the owner passes');
  assert.equal(check(temp), '', 'the real check passes for the owner');

  commit(temp, 'a fake author', fake);
  const foreign = inspectLog(gitLog(temp));
  assert.ok(foreign.some((line) => line.indexOf('a commit author is not') >= 0), 'a foreign author fails');
  const afterAuthor = check(temp);
  assert.ok(afterAuthor.indexOf('authors: a commit author is not') >= 0, 'the real check fails for a foreign author');

  commit(temp, 'a fake co-author\n\nCo-authored-by: Some One <someone@example.com>', owner);
  assert.ok(inspectLog(gitLog(temp)).some((line) => line.indexOf('a co-author is not') >= 0), 'a foreign co-author fails');

  commit(temp, 'a generated footer\n\nGenerated with an agent', owner);
  assert.ok(inspectLog(gitLog(temp)).some((line) => line.indexOf('an AI attribution line') >= 0), 'an AI footer fails');

  console.log('authors   ok    owner accepted; foreign author, co-author and AI footer rejected');
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
