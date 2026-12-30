#!/usr/bin/env node
// Node CLI for the repo agent. It imports the same pure core as the panel
// bundle (src/agent.js), so both sides keep one memory schema.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const agent = require('../src/agent.js');

const argv = process.argv.slice(2);
const command = argv.find((arg) => !arg.startsWith('-')) || 'run';
const has = (name) => argv.includes(name);
const json = has('--json');
const dryRun = has('--dry-run');
const usage = [
  'usage: node tools/agent-cli.mjs <command> [options]',
  '',
  'commands:',
  '  run [--dry-run] [--json]   observe, decide, act once and learn',
  '  status [--json]            show hit rate, per-kind stats, blocks and the last decision',
  '  reset-memory [--json]      archive .agent/memory.json and start a fresh memory',
  '',
  'options:',
  '  --dry-run   compute the action without writing files or memory',
  '  --json      print the full JSON result',
  '  --help      show this help'
].join('\n');

function options() {
  const env = process.env;
  return {
    root: ROOT,
    ci: !has('--no-ci') && env.DQC_AGENT_NO_CI !== '1',
    tests: !has('--no-tests') && env.DQC_AGENT_NO_TESTS !== '1'
  };
}

function printRun(report) {
  if (json) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }
  console.log(report.report_line);
  if (report.chosen) {
    console.log('chosen: ' + report.chosen.title + ' [' + report.chosen.kind + ' · ' + report.chosen.context + ']');
    if (report.explored) console.log('explored: the top candidate is blocked, tried the next open one');
    if (report.result) console.log('result: ' + (report.result.ok ? 'ok' : 'failed') + ' · ' + report.result.detail);
  } else if (report.candidates.length) {
    console.log('skipped: ' + report.candidates.length + ' blocked candidate' + (report.candidates.length === 1 ? '' : 's'));
  }
  if (report.dry_run) console.log('dry run: no files or memory were changed');
}

function printStatus(summary) {
  if (json) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }
  console.log(summary.report_line);
  const kinds = Object.keys(summary.per_kind);
  if (!kinds.length) console.log('no decisions yet · memory: ' + summary.memory);
  for (const kind of kinds) {
    const row = summary.per_kind[kind];
    console.log('  ' + kind + ': ' + row.wins + ' wins, ' + row.losses + ' losses · rate ' + Math.round(row.rate * 100) + '% · confidence ' + Math.round(row.confidence * 100) + '% · streak ' + row.streak);
  }
  for (const block of summary.blocked) console.log('  blocked: ' + block.kind + ' (' + block.context + ') · ' + block.failures + ' failures' + (block.until ? ' · retry after ' + block.until : ''));
  if (summary.last) console.log('  last: ' + summary.last.kind + ' (' + summary.last.context + ') · ' + (summary.last.ok ? 'ok' : 'failed') + ' · ' + summary.last.detail);
}

function resetMemory() {
  const env = agent.nodeEnv({ root: ROOT });
  const target = env.memoryPath;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const archive = path.join(path.dirname(target), 'memory.archive-' + stamp + '.json');
  let archived = '';
  if (fs.existsSync(target)) {
    fs.mkdirSync(path.dirname(archive), { recursive: true });
    fs.copyFileSync(target, archive);
    archived = path.relative(ROOT, archive).replace(/\\/g, '/');
  }
  const fresh = JSON.stringify(agent.memoryDefault(), null, 2) + '\n';
  env.memoryWrite(fresh);
  if (json) {
    console.log(JSON.stringify({ archived, memory: env.label, reset: true }, null, 2));
    return;
  }
  if (archived) console.log('memory archived to ' + archived);
  console.log('agent memory reset · ' + env.label);
}

try {
  if (has('--help') || has('-h') || command === 'help') {
    console.log(usage);
  } else if (command === 'run') {
    printRun(agent.run_cycle({ ...options(), dryRun }));
  } else if (command === 'status') {
    printStatus(agent.status(options()));
  } else if (command === 'reset-memory') {
    resetMemory();
  } else {
    console.error('agent: unknown command "' + command + '"\n' + usage);
    process.exit(2);
  }
} catch (err) {
  console.error('agent: ' + String((err && err.message) || err));
  process.exit(1);
}
