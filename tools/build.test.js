'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const BUDGET = require('./budget');

// The check mode is the one CI runs; this exercises the other half of the tool:
// `npm run build` must actually rewrite a stale artifact, not just report it.
const root = path.join(__dirname, '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'dqc-build-'));
try {
  fs.mkdirSync(path.join(temp, 'tools'), { recursive: true });
  fs.cpSync(path.join(root, 'src'), path.join(temp, 'src'), { recursive: true });
  fs.copyFileSync(path.join(__dirname, 'build.js'), path.join(temp, 'tools', 'build.js'));
  fs.copyFileSync(path.join(__dirname, 'budget.js'), path.join(temp, 'tools', 'budget.js'));
  fs.writeFileSync(path.join(temp, 'discord-quest-completer.js'), 'stale\n');
  const run = spawnSync(process.execPath, [path.join(temp, 'tools', 'build.js')], { encoding: 'utf8' });
  if (run.status !== 0) throw new Error(run.stderr || run.stdout);
  const output = run.stdout;
  const expectedLines = fs.readFileSync(path.join(root, 'discord-quest-completer.js'), 'utf8').split('\n').length - 1;
  const left = BUDGET - expectedLines;
  if (left < 25) throw new Error('the paste build has only ' + left + ' free lines; free some before adding more');
  if (!output.includes(' lines, ' + left + ' left')) {
    throw new Error('build did not report the remaining budget: ' + output.trim());
  }
  // The warning is for a thin budget; with 50 or more lines left the build is
  // silent on purpose, and expecting it every time kept the tool under 50 free.
  if (left < 50 && !run.stderr.includes('only ' + left + ' lines left')) {
    throw new Error('build did not warn about the thinning budget: ' + run.stderr.trim());
  }
  if (left >= 50 && run.stderr.includes('only ' + left + ' lines left')) {
    throw new Error('build warned with ' + left + ' lines left');
  }
  const written = fs.readFileSync(path.join(temp, 'discord-quest-completer.js'), 'utf8');
  // A Windows checkout hands CRLF to the artifact while the build writes LF: the check compares lines, so this does too.
  const expected = fs.readFileSync(path.join(root, 'discord-quest-completer.js'), 'utf8').split(String.fromCharCode(13)).join('');
  if (written !== expected) throw new Error('build did not rewrite the artifact');
  execFileSync(process.execPath, [path.join(temp, 'tools', 'build.js'), '--check'], { stdio: 'pipe' });
  // A Windows checkout turns the artifact into CRLF. The same file must still
  // pass: the gate compares lines, not raw endings.
  fs.writeFileSync(path.join(temp, 'discord-quest-completer.js'),
    expected.replace(/\n/g, '\r\n'));
  execFileSync(process.execPath, [path.join(temp, 'tools', 'build.js'), '--check'], { stdio: 'pipe' });
  const checkWorkflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'check.yml'), 'utf8');
const assetWorkflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'release-asset.yml'), 'utf8');
if (!checkWorkflow.includes('npm run check')) throw new Error('check.yml does not gate the artifact');
if (!assetWorkflow.includes('npm run check')) throw new Error('release-asset.yml does not gate the tagged artifact');
if (!assetWorkflow.includes('npm audit --omit=dev --audit-level=high')) {
  throw new Error('release-asset.yml does not audit the tag');
}
console.log('build     ok    the write path rewrites a stale artifact');
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
