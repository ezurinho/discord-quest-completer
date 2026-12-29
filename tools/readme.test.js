'use strict';

/*
 * The README is part of the product: it tells people which npm command to run
 * and which files a release carries. This gate fails when it names a script,
 * an asset or a flag that the package or the release workflow cannot back.
 */

const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const pkg = JSON.parse(read('package.json'));
const readme = read('README.md');
const workflows = fs
  .readdirSync(path.join(root, '.github', 'workflows'))
  .filter((name) => name.endsWith('.yml') || name.endsWith('.yaml'))
  .map((name) => read(path.join('.github', 'workflows', name)))
  .join('\n');
const scripts = fs
  .readdirSync(path.join(root, 'tools'))
  .filter((name) => name.endsWith('.js') || name.endsWith('.mjs'))
  .map((name) => fs.readFileSync(path.join(root, 'tools', name), 'utf8'))
  .join('\n') + read('discord-quest-completer.js');

const problems = [];

for (const match of readme.matchAll(/npm run ([a-z][a-z0-9:-]*)/g)) {
  if (!pkg.scripts[match[1]]) {
    problems.push(`README runs "npm run ${match[1]}" but package.json has no such script`);
  }
}

const tag = readme.match(/releases\/tag\/v(\d+\.\d+\.\d+)/);
if (!tag) problems.push('README has no release link');
else if (tag[1] !== pkg.version) {
  problems.push(`README says ${tag[1]}, package.json says ${pkg.version}`);
}

for (const asset of ['discord-quest-completer.js', 'Discord-Quest-Completer-Launcher.exe', 'SHA256SUMS.txt']) {
  if (!readme.includes(asset)) problems.push(`README does not name the release asset ${asset}`);
  if (!workflows.includes(asset)) problems.push(`the release workflow does not upload ${asset}`);
}

for (const match of readme.matchAll(/(?:^|[\s(])--([a-z][a-z0-9-]*)/g)) {
  const flag = `--${match[1]}`;
  if (!scripts.includes(flag)) {
    problems.push(`README names ${flag}, which the scripts do not accept`);
  }
}

if (problems.length) {
  console.error('README/code agreement failed:');
  for (const problem of problems) console.error(` - ${problem}`);
  process.exit(1);
}
console.log('README matches the package scripts, the release assets and the documented flags');
