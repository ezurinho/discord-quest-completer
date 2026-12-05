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

// A proposal branch is not the shipped history: the base branch is.
(() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'authors-'));
  const git = (...args) => execFileSync('git', ['-C', dir, ...args], { stdio: 'pipe' });
  try {
    git('init', '-q');
    execFileSync('git', ['-C', dir, 'commit', '--allow-empty', '-m', 'first'], {
      stdio: 'pipe', env: { ...process.env, ...owner }
    });
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    execFileSync('git', ['-C', dir, 'commit', '--allow-empty', '-m', 'second'], {
      stdio: 'pipe', env: { ...process.env, ...fake }
    });
    // Without a pull request the branch under test is the history.
    assert.ok(inspectLog(gitLog(dir)).length, 'the proposal is audited');
    process.env.GITHUB_BASE_REF = 'main';
    try {
      assert.deepEqual(inspectLog(gitLog(dir)), [], 'the base branch is the history');
    } finally {
      delete process.env.GITHUB_BASE_REF;
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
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

  console.log('authors: the owner passes; a foreign author, a foreign co-author and an AI footer fail');
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
