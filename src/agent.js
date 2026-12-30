'use strict';

// Repo agent for discord-quest-completer. One small loop with no LLM and no
// chat: OBSERVE the repo checks, DECIDE with rules, ACT with safe fixes and
// LEARN from memory. The same core runs in Node (tools/agent-cli.mjs) and in
// the panel bundle (window.QuestCompleterAgent).

function agentIsNode() { return typeof process !== 'undefined' && Boolean(process.versions && process.versions.node) && typeof require === 'function' && typeof window === 'undefined'; }
function agentNow(o = {}) { const v = o.now; if (v instanceof Date) return v.toISOString(); if (typeof v === 'number') return new Date(v).toISOString(); return typeof v === 'string' && v ? v : new Date().toISOString(); }
function agentFirstLine(text, fallback) { const clean = String(text || '').replace(/\x1b\[[0-9;]*m/g, ''); const line = clean.split('\n').map((row) => row.trim()).find(Boolean) || ''; return (line || fallback || '').slice(0, 240); }
function agentInt(v) { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; }
function agentIsObj(v) { return Boolean(v) && typeof v === 'object' && !Array.isArray(v); }
function agentMemoryDefault() { return { version: 1, stats: {}, blocked: [], history: [] }; }
function agentParse(raw) { if (raw === null || raw === undefined) return null; if (typeof raw === 'object') return raw; try { return JSON.parse(String(raw)); } catch (err) { return undefined; } }
const AGENT_PRIOR = 4, AGENT_RECENT_WINDOW = 8, AGENT_BLOCK_MS = 6 * 60 * 60 * 1000, AGENT_DAY_MS = 24 * 60 * 60 * 1000, AGENT_HALF_LIFE_DAYS = 7, AGENT_EXPLORE_BONUS = 0.02;

// Memory schema version 1: stats per kind, blocked actions and 200 newest history rows.
function agentNormalizeMemory(input) {
  const problems = [], out = agentMemoryDefault();
  if (!agentIsObj(input)) { problems.push(input === undefined ? 'invalid JSON' : input === null ? 'memory is missing' : 'memory is not an object'); return { memory: out, problems, ok: false }; }
  if (input.version !== 1) problems.push('version is not 1');
  if (input.stats !== undefined && !agentIsObj(input.stats)) problems.push('stats is not an object');
  if (agentIsObj(input.stats)) for (const kind of Object.keys(input.stats).sort()) { const row = input.stats[kind]; if (!agentIsObj(row)) { problems.push('stats.' + kind + ' is not an object'); continue; } const wins = agentInt(row.wins), losses = agentInt(row.losses), tries = Math.max(agentInt(row.tries), wins + losses), streak = agentInt(row.streak); if (Number(row.wins) !== wins || Number(row.losses) !== losses || Number(row.tries) !== tries) problems.push('stats.' + kind + ' has invalid counts'); if (row.streak !== undefined && Number(row.streak) !== streak) problems.push('stats.' + kind + ' has invalid streak'); out.stats[kind] = { wins, losses, tries, streak, last: typeof row.last === 'string' ? row.last : '' }; }
  if (input.blocked !== undefined && !Array.isArray(input.blocked)) problems.push('blocked is not a list');
  const seen = new Set();
  if (Array.isArray(input.blocked)) for (const item of input.blocked) { if (!agentIsObj(item) || typeof item.kind !== 'string' || !item.kind || typeof item.context !== 'string') { problems.push('blocked entry is invalid'); continue; } const key = item.kind + '\u0000' + item.context; if (seen.has(key)) { problems.push('blocked has a duplicate'); continue; } seen.add(key); const failures = Math.max(2, agentInt(item.failures)); if (Number(item.failures) !== failures) problems.push('blocked.' + item.kind + ' has invalid failures'); out.blocked.push({ kind: item.kind, context: item.context, failures, since: typeof item.since === 'string' ? item.since : '', until: typeof item.until === 'string' ? item.until : '' }); }
  if (input.history !== undefined && !Array.isArray(input.history)) problems.push('history is not a list');
  if (Array.isArray(input.history)) { for (const item of input.history) { if (!agentIsObj(item) || typeof item.kind !== 'string' || !item.kind || typeof item.ts !== 'string' || !item.ts || typeof item.ok !== 'boolean') { problems.push('history entry is invalid'); continue; } const score = Number(item.score); out.history.push({ ts: item.ts, kind: item.kind, context: typeof item.context === 'string' ? item.context : '', score: Number.isFinite(score) ? score : 0, ok: item.ok, detail: typeof item.detail === 'string' ? item.detail : '' }); } if (out.history.length > 200) { out.history = out.history.slice(-200); problems.push('history is longer than 200'); } }
  return { memory: out, problems, ok: problems.length === 0 };
}
function agentMemoryValid(raw) { return agentNormalizeMemory(agentParse(raw)); }

// Learning: Laplace prior rate starts at 0.5 and moves with every outcome.
function agentRate(memory, kind) { const stat = memory && memory.stats && memory.stats[kind] ? memory.stats[kind] : {}; return (agentInt(stat.wins) + 1) / (agentInt(stat.wins) + agentInt(stat.losses) + 2); }
function agentRecentRate(memory, kind) { const rows = (memory && Array.isArray(memory.history) ? memory.history : []).filter((row) => row && row.kind === kind).slice(-AGENT_RECENT_WINDOW), stamps = rows.map((row) => Date.parse(row && row.ts)), valid = stamps.filter(Number.isFinite), newest = valid.length ? Math.max(...valid) : NaN; let tries = 0, wins = 0, weight = 1; for (let i = rows.length - 1; i >= 0; i -= 1) { const days = Number.isFinite(newest) && Number.isFinite(stamps[i]) ? Math.max(0, Math.floor((newest - stamps[i]) / AGENT_DAY_MS)) : 0, w = weight * Math.pow(0.5, days / AGENT_HALF_LIFE_DAYS); tries += w; if (rows[i].ok) wins += w; weight *= 0.5; } return { rate: (wins + 0.5) / (tries + 1), tries }; }
function agentContextRate(memory, kind, context) { const rows = context ? (memory && Array.isArray(memory.history) ? memory.history : []).filter((row) => row && row.kind === kind && row.context === context) : []; let wins = 0; for (const row of rows) if (row.ok) wins += 1; return { rate: (wins + 1) / (rows.length + 2), tries: rows.length }; }
function agentScoreRate(memory, kind, context) { const mem = agentIsObj(memory) && agentIsObj(memory.stats) ? memory : agentNormalizeMemory(memory).memory, kindRate = agentRate(mem, kind), recent = agentRecentRate(mem, kind), kindScore = (AGENT_PRIOR * kindRate + recent.tries * recent.rate) / (AGENT_PRIOR + recent.tries), ctx = agentContextRate(mem, kind, context || ''); return (AGENT_PRIOR * kindScore + ctx.tries * ctx.rate) / (AGENT_PRIOR + ctx.tries); }
function agentConfidence(tries) { const n = agentInt(tries); return n / (n + AGENT_PRIOR); }
function agentExploreBonus(memory, kind) { const stats = memory && agentIsObj(memory.stats) ? memory.stats : {}, total = Object.keys(stats).reduce((sum, key) => sum + agentInt(stats[key] && stats[key].tries), 0), tries = agentInt(stats[kind] && stats[kind].tries); return total > 0 && tries === 0 ? AGENT_EXPLORE_BONUS : 0; }
function agentHitRate(memory) { let wins = 0, tries = 0; if (memory && memory.stats) for (const kind of Object.keys(memory.stats)) { wins += agentInt(memory.stats[kind].wins); tries += agentInt(memory.stats[kind].tries); } return tries > 0 ? wins / tries : 0; }
function agentSummary(memory) { const mem = agentNormalizeMemory(memory).memory, per_kind = {}; let wins = 0, losses = 0, tries = 0; for (const kind of Object.keys(mem.stats).sort()) { const row = mem.stats[kind]; wins += row.wins; losses += row.losses; tries += row.tries; per_kind[kind] = { wins: row.wins, losses: row.losses, tries: row.tries, rate: agentRate(mem, kind), confidence: agentConfidence(row.tries), streak: row.streak, last: row.last }; } return { hit_rate: agentHitRate(mem), wins, losses, tries, per_kind, blocked: mem.blocked.map((item) => ({ ...item })), last: mem.history.length ? { ...mem.history[mem.history.length - 1] } : null }; }
function agentKindTitle(kind) { const titles = { sync_version_pin: 'sync version pin', rebuild_artifacts: 'rebuild artifacts', refresh_checksums: 'refresh checksums', repair_tools_check: 'repair tools check', fix_failing_tests: 'fix failing tests', fix_english_copy: 'fix English copy', fix_readme_truth: 'fix README truth', refresh_panel_map: 'refresh panel map', sync_test_script: 'sync round test script', sync_check_tests: 'sync missing check tests', dedupe_check_script: 'remove duplicate check steps', fix_docs_round: 'fix round docs', repair_memory: 'repair agent memory', repair_storage: 'repair panel storage' }; return titles[kind] || String(kind || 'unknown').replace(/_/g, ' '); }
function agentReportLine(memory, title) { const sum = agentSummary(memory); const label = title || (sum.last ? agentKindTitle(sum.last.kind) : 'nothing to do'); return 'agent: ' + label + ' · hit rate ' + Math.round(sum.hit_rate * 100) + '% (' + sum.wins + '/' + sum.tries + ') · ' + sum.blocked.length + ' blocked'; }
function agentStatusLine(memory) { return agentReportLine(memory, ''); }

// Browser storage keeps the same memory schema in local storage for the panel.
function agentBrowserStorage(options = {}) { if (options.storage) return options.storage; try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (err) { return null; } }
function agentBrowserEnv(options = {}) {
  const storage = agentBrowserStorage(options), version = options.version !== undefined ? options.version : (typeof VERSION !== 'undefined' ? VERSION : 'unknown'), off = { status: -1, stdout: '', stderr: 'not available in the browser', error: 'not available in the browser' };
  return { node: false, root: '', label: 'dqc-agent-memory', version: String(version), read() { return null; }, write() { return false; }, exists() { return false; }, list() { return []; }, run() { return { ...off }; }, runBin() { return { ...off }; }, memoryRead() { try { return storage ? storage.getItem('dqc-agent-memory') : null; } catch (err) { return null; } }, memoryWrite(text) { try { if (!storage) return false; storage.setItem('dqc-agent-memory', String(text)); return true; } catch (err) { return false; } }, storageOk() { try { if (!storage) return false; storage.setItem('dqc-agent-probe', '1'); storage.removeItem('dqc-agent-probe'); return true; } catch (err) { return false; } } };
}

// Node IO for the CLI: every child process runs hidden (windowsHide) and no window opens.
function agentNodeEnv(options = {}) {
  const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), base = typeof __dirname === 'string' ? path.resolve(__dirname, '..') : process.cwd(), root = path.resolve(options.root || base), memoryPath = path.resolve(root, options.memoryPath || path.join('.agent', 'memory.json')), label = path.relative(root, memoryPath).replace(/\\/g, '/') || '.agent/memory.json';
  const full = (rel) => path.resolve(root, String(rel)), atomic = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); const temp = file + '.tmp-' + process.pid; fs.writeFileSync(temp, text); fs.renameSync(temp, file); };
  const spawn = (bin, args, timeoutMs) => { const env = { ...process.env, ...(options.runEnv || {}) }; delete env.NODE_TEST_CONTEXT; const res = cp.spawnSync(bin, args, { cwd: root, encoding: 'utf8', windowsHide: true, timeout: timeoutMs || 60000, env }); return { status: res.status === null ? -1 : res.status, stdout: String(res.stdout || ''), stderr: String(res.stderr || ''), error: res.error ? String(res.error.message) : '' }; };
  return { node: true, root, label, memoryPath, version: '', read(rel) { try { return fs.readFileSync(full(rel), 'utf8').replace(/\r\n/g, '\n'); } catch (err) { return null; } }, write(rel, text) { atomic(full(rel), String(text)); return true; }, exists(rel) { try { return fs.existsSync(full(rel)); } catch (err) { return false; } }, list(rel) { try { return fs.readdirSync(full(rel)).sort(); } catch (err) { return []; } }, run(args, timeoutMs) { return spawn(process.execPath, args, timeoutMs); }, runBin(bin, args, timeoutMs) { return spawn(bin, args, timeoutMs); }, memoryRead() { try { return fs.readFileSync(memoryPath, 'utf8').replace(/\r\n/g, '\n'); } catch (err) { return null; } }, memoryWrite(text) { atomic(memoryPath, String(text)); return true; }, storageOk() { return true; } };
}
function agentDefaultEnv(options = {}) { return agentIsNode() ? agentNodeEnv(options) : agentBrowserEnv(options); }
function agentLoadMemory(env, options = {}) { const target = env || agentDefaultEnv(options); return agentNormalizeMemory(agentParse(target.memoryRead())).memory; }
function agentSaveMemory(env, memory, options = {}) { const target = env || agentDefaultEnv(options), normalized = agentNormalizeMemory(memory).memory; target.memoryWrite(JSON.stringify(normalized, null, 2) + '\n'); return normalized; }

function agentAddMs(ts, ms) { const base = Date.parse(ts); return Number.isFinite(base) ? new Date(base + ms).toISOString() : ts; }
function agentCooldownMs(options = {}) { const value = Number(options.cooldownMs); return options.cooldownMs !== undefined && Number.isFinite(value) ? Math.max(0, value) : AGENT_BLOCK_MS; }
function agentApplyLearn(memory, candidate, result, ts, cooldownMs) {
  const next = agentNormalizeMemory(memory).memory, kind = String((candidate && candidate.kind) || 'unknown'), context = String((candidate && candidate.context) || ''), ok = Boolean(result && result.ok), detail = String((result && result.detail) || '').slice(0, 240), score = Number(candidate && candidate.score), wait = Number.isFinite(Number(cooldownMs)) ? Math.max(0, Number(cooldownMs)) : AGENT_BLOCK_MS;
  const stat = next.stats[kind] || { wins: 0, losses: 0, tries: 0, streak: 0, last: ts }; stat.tries += 1; if (ok) { stat.wins += 1; stat.streak = 0; } else { stat.losses += 1; stat.streak = agentInt(stat.streak) + 1; } stat.last = ts; next.stats[kind] = stat;
  next.history.push({ ts, kind, context, score: Number.isFinite(score) ? score : 0, ok, detail }); if (next.history.length > 200) next.history = next.history.slice(-200);
  const same = (item) => item.kind === kind && item.context === context;
  if (!ok) { let streak = 0, since = ts; for (let i = next.history.length - 1; i >= 0; i -= 1) { const row = next.history[i]; if (!same(row)) continue; if (row.ok) break; streak += 1; since = row.ts; } if (streak >= 2) { const blocked = next.blocked.find(same), until = agentAddMs(ts, wait * Math.min(4, Math.pow(2, Math.max(0, streak - 2)))); if (blocked) { blocked.failures = streak; blocked.since = blocked.since || since; blocked.until = until; } else next.blocked.push({ kind, context, failures: streak, since, until }); } } else next.blocked = next.blocked.filter((item) => !same(item));
  return next;
}
function learn(candidate, result, options = {}) { const env = options.env || agentDefaultEnv(options); const next = agentApplyLearn(agentLoadMemory(env, options), candidate, result, options.ts || agentNow(options), agentCooldownMs(options)); agentSaveMemory(env, next, options); return agentSummary(next); }

// Observation helpers for the repo's own checks.
function agentCheck(name, ok, detail) { return { name, ok: Boolean(ok), detail: String(detail || '') }; }
function agentPinnedVersions(text) { const out = new Set(), patterns = [/assert\.equal\(version,\s*'(\d+\.\d+\.\d+)'/g, /\/\/ @version\\s\+(\d+\.\d+\.\d+)/g, /const VERSION = '(\d+\.\d+\.\d+)';/g, /quest history v(\d+\.\d+\.\d+)/g, /read\('CHANGELOG\.md'\), \/## (\d+\.\d+\.\d+)\//g, /read\('README\.md'\), \/(\d+\.\d+\.\d+)\//g, /read\('docs\/VERIFY\.md'\), \/(\d+\.\d+\.\d+)\//g]; for (const re of patterns) for (const match of String(text || '').matchAll(re)) out.add(match[1]); return Array.from(out).sort(); }
function agentMismatchFiles(detail) { const text = String(detail || ''); return text.startsWith('mismatch: ') ? text.slice(10).split(', ').map((part) => part.split(' (')[0].trim()).filter(Boolean) : []; }
function agentDocItems(detail) { const text = String(detail || ''); return text.startsWith('missing: ') ? text.slice(9).split(', ').map((item) => item.trim()).filter(Boolean) : []; }
function agentTestFile(tests) { const match = /([\w./-]+\.test\.js)/.exec(String((tests && tests.command) || '')); return match ? match[1] : 'tests'; }
function agentPackageVersion(env) { const text = env.read('package.json'); if (!text) return ''; try { return String(JSON.parse(text).version || ''); } catch (err) { return ''; } }

function agentCheckVersionSync(env, version) {
  if (!version || !/^\d+\.\d+\.\d+$/.test(version)) return agentCheck('version_sync', false, 'package.json missing or unreadable');
  const bad = [], lock = env.read('package-lock.json');
  if (lock === null) bad.push('package-lock.json (missing)'); else { let parsed = null; try { parsed = JSON.parse(lock); } catch (err) { parsed = null; } if (!parsed || parsed.version !== version || (parsed.packages && parsed.packages[''] && parsed.packages[''].version !== version)) bad.push('package-lock.json (' + String((parsed && parsed.version) || 'invalid') + ')'); }
  const header = env.read('src/00-header.js') || '', banner = (/(\/\* Discord Quest Completer )([\d.]+)( —)/.exec(header) || [])[2]; if (banner !== version) bad.push('src/00-header.js (' + (banner || 'missing') + ')');
  const setup = env.read('src/10-setup.js') || '', setupVer = (/const VERSION = '([\d.]+)';/.exec(setup) || [])[1]; if (setupVer !== version) bad.push('src/10-setup.js (' + (setupVer || 'missing') + ')');
  const readme = env.read('README.md'); if (readme === null) bad.push('README.md (missing)'); else { const badge = (/Download-v([\d.]+)/.exec(readme) || [])[1], link = (/releases\/tag\/v([\d.]+)/.exec(readme) || [])[1]; if (badge !== version || link !== version) bad.push('README.md (' + (badge || 'missing') + '/' + (link || 'missing') + ')'); }
  for (const name of env.list('tools')) { if (!/^round4\d\d\.test\.js$/.test(name)) continue; const old = agentPinnedVersions(env.read('tools/' + name) || '').filter((value) => value !== version); if (old.length) bad.push('tools/' + name + ' (' + old.join(',') + ')'); }
  return agentCheck('version_sync', bad.length === 0, bad.length ? 'mismatch: ' + bad.join(', ') : 'all files match v' + version);
}
function agentCheckBuild(env, options = {}) { if (!env.exists('tools/build.js') || !env.exists('tools/build-userscript.js')) return agentCheck('build_fresh', false, 'build tools are missing'); if (options.staleConsole) return agentCheck('build_fresh', false, 'discord-quest-completer.js: ' + options.staleDetail); if (!options.skipConsole) { const one = env.run(['tools/build.js', '--check'], 20000); if (one.status !== 0) return agentCheck('build_fresh', false, 'discord-quest-completer.js: ' + agentFirstLine(one.stderr || one.stdout, 'out of sync')); } const two = env.run(['tools/build-userscript.js', '--check'], 20000); if (two.status !== 0) return agentCheck('build_fresh', false, 'discord-quest-completer.user.js: ' + agentFirstLine(two.stderr || two.stdout, 'out of sync')); return agentCheck('build_fresh', true, 'artifacts match src/'); }
function agentCheckFailLine(res, fallback) { const text = String(res.stderr || '') + '\n' + String(res.stdout || ''), fail = /^check\s+fail\s+(.+)$/m.exec(text); return fail ? fail[1].trim() : agentFirstLine(text, fallback); }
function agentCheckEnglish(env) { if (!env.exists('tools/check-english.js')) return agentCheck('english', false, 'tools/check-english.js is missing'); const one = env.run(['tools/check-english.js'], 15000); if (one.status !== 0) return agentCheck('english', false, agentFirstLine(one.stderr || one.stdout, 'non-English copy')); if (env.exists('tools/english-comments.test.js')) { const two = env.run(['tools/english-comments.test.js'], 15000); if (two.status !== 0) return agentCheck('english', false, agentFirstLine(two.stderr || two.stdout, 'non-English comment')); } return agentCheck('english', true, 'docs and comments are English'); }
function agentCheckReadme(env) { if (!env.exists('tools/readme.test.js')) return agentCheck('readme_truth', false, 'tools/readme.test.js is missing'); const res = env.run(['tools/readme.test.js'], 15000); if (res.status === 0) return agentCheck('readme_truth', true, 'README matches scripts, assets and flags'); const text = String(res.stderr || '') + '\n' + String(res.stdout || ''), line = text.split('\n').map((row) => row.trim()).find((row) => row.startsWith('- ')); return agentCheck('readme_truth', false, line ? line.replace(/^-\s*/, '') : agentFirstLine(text, 'README truth failed')); }
function agentCheckChecksums(env) { const text = env.read('SHA256SUMS.txt'); if (text === null) return agentCheck('checksums', false, 'SHA256SUMS.txt is missing'); const lines = text.split('\n').map((line) => line.trim()).filter(Boolean), bad = []; for (const name of ['discord-quest-completer.js', 'discord-quest-completer.user.js']) { const line = lines.find((row) => row.endsWith('  ' + name)); if (!line) { bad.push(name + ' is not listed'); continue; } const expected = (line.match(/^([0-9a-f]{64})\s/) || [])[1], body = env.read(name); if (body === null) { bad.push(name + ' is missing'); continue; } if (!expected || expected !== agentSha256(body)) bad.push(name + ' hash mismatch'); } return agentCheck('checksums', bad.length === 0, bad.length ? bad.join('; ') : 'SHA256SUMS.txt matches the built files'); }
function agentSha256(text) { if (!agentIsNode()) return ''; return require('node:crypto').createHash('sha256').update(String(text), 'utf8').digest('hex'); }
function agentCheckDocs(env, version) { const missing = [], round = env.read('docs/ROUND91.md'); if (round === null || !/Round 91/i.test(round)) missing.push('docs/ROUND91.md'); const changelog = env.read('CHANGELOG.md') || '', verify = env.read('docs/VERIFY.md') || ''; if (!version || !new RegExp('^##\\s+' + version.replace(/\./g, '\\.') + '(?:\\s|$)', 'm').test(changelog)) missing.push('CHANGELOG.md'); if (!version || !verify.includes('(' + version + ')')) missing.push('docs/VERIFY.md'); return agentCheck('docs', missing.length === 0, missing.length ? 'missing: ' + missing.join(', ') : 'round doc, changelog and verify name v' + version); }
function agentCheckPanelMap(env) { if (!env.exists('tools/panel-map.test.js')) return agentCheck('panel_map', false, 'tools/panel-map.test.js is missing'); const res = env.run(['tools/panel-map.test.js'], 15000); return res.status === 0 ? agentCheck('panel_map', true, 'panel map lines match source and artifact') : agentCheck('panel_map', false, agentFirstLine(res.stderr || res.stdout, 'panel map mismatch')); }
function agentRoundTest(env) { let best = null; for (const name of env.list('tools')) { const match = /^round(\d+)\.test\.js$/.exec(name); if (!match) continue; const num = Number(match[1]); if (!best || num > best.num) best = { num, name }; } return best; }
function agentCheckRoundScripts(env) { const latest = agentRoundTest(env), pkgText = env.read('package.json'); if (pkgText === null) return agentCheck('round_scripts', false, 'package.json is missing'); let pkg = null; try { pkg = JSON.parse(pkgText); } catch (err) { pkg = null; } if (!agentIsObj(pkg)) return agentCheck('round_scripts', false, 'package.json is not valid JSON'); if (!latest) return agentCheck('round_scripts', true, 'no round tests yet'); const scripts = agentIsObj(pkg.scripts) ? pkg.scripts : {}, key = 'test:round' + latest.num, need = 'node tools/' + latest.name, steps = String(scripts.check || '').split('&&').map((part) => part.trim()), missing = []; if (scripts[key] !== need) missing.push(key); if (!steps.includes(need)) missing.push('check script'); return agentCheck('round_scripts', missing.length === 0, missing.length ? 'missing: ' + missing.join(', ') : latest.name + ' has its script and runs in check'); }
function agentCheckTests(env) { const pkgText = env.read('package.json'); if (pkgText === null) return agentCheck('check_tests', false, 'package.json is missing'); let pkg = null; try { pkg = JSON.parse(pkgText); } catch (err) { pkg = null; } if (!agentIsObj(pkg)) return agentCheck('check_tests', false, 'package.json is not valid JSON'); const scripts = agentIsObj(pkg.scripts) ? pkg.scripts : {}, check = typeof scripts.check === 'string' ? scripts.check : ''; if (!check.trim()) return agentCheck('check_tests', false, 'package.json check script is missing'); const tests = env.list('tools').filter((name) => /\.test\.js$/.test(name)).sort(); if (!tests.length) return agentCheck('check_tests', true, 'no test files yet'); const steps = check.split('&&').map((part) => part.trim()), missing = tests.filter((name) => !steps.includes('node tools/' + name)); return agentCheck('check_tests', missing.length === 0, missing.length ? 'missing: ' + missing.join(', ') : 'every test file runs in check'); }
function agentCheckDupes(env) { const pkgText = env.read('package.json'); if (pkgText === null) return agentCheck('check_dupes', false, 'package.json is missing'); let pkg = null; try { pkg = JSON.parse(pkgText); } catch (err) { pkg = null; } if (!agentIsObj(pkg)) return agentCheck('check_dupes', false, 'package.json is not valid JSON'); const scripts = agentIsObj(pkg.scripts) ? pkg.scripts : {}, check = typeof scripts.check === 'string' ? scripts.check : ''; if (!check.trim()) return agentCheck('check_dupes', false, 'package.json check script is missing'); const steps = check.split('&&').map((part) => part.trim()).filter(Boolean), seen = new Set(), dupes = new Set(); for (const step of steps) { if (seen.has(step)) dupes.add(step); seen.add(step); } const list = Array.from(dupes).sort(); return agentCheck('check_dupes', list.length === 0, list.length ? 'duplicate: ' + list.join(', ') : 'no duplicate check steps'); }

function agentTestCounts(output, status) {
  const clean = String(output || '').replace(/\x1b\[[0-9;]*m/g, ''), num = (label) => { const m = new RegExp('(?:ℹ|#)\\s*' + label + '\\s+(\\d+)').exec(clean); return m ? Number(m[1]) : null; };
  let total = num('tests'), passed = num('pass'), failed = num('fail'), skipped = num('skipped');
  if (total === null) { const ok = (clean.match(/^(?:ok|✔) /gm) || []).length, bad = (clean.match(/^(?:not ok|✖) /gm) || []).length; total = ok + bad; passed = ok; failed = bad; skipped = 0; }
  else { if (passed === null) passed = Math.max(0, total - (failed || 0) - (skipped || 0)); if (failed === null) failed = status === 0 ? 0 : Math.max(1, total - passed); if (skipped === null) skipped = 0; }
  return { total, passed, failed, skipped };
}
function agentRunTests(env, options = {}) { const command = 'node tools/panel-remount.test.js'; if (!env.node || options.tests === false || !env.exists('tools/panel-remount.test.js')) return { tests: { total: 0, passed: 0, failed: 0, skipped: 0, command: env.node ? command : 'browser panel' }, error: '' }; const res = env.run(['tools/panel-remount.test.js'], 30000), counts = agentTestCounts(String(res.stdout || '') + '\n' + String(res.stderr || ''), res.status); return { tests: { ...counts, command }, error: counts.failed > 0 ? agentFirstLine(res.stderr || res.stdout, 'test failed') : '' }; }
function agentCheckCi(env, options = {}) {
  const workflows = env.list('.github/workflows').filter((name) => /\.ya?ml$/.test(name)).map((name) => name.replace(/\.ya?ml$/, '')), base = { workflows, state: 'unknown', detail: 'not checked' };
  if (!env.node || options.ci === false || (typeof process !== 'undefined' && process.env && process.env.DQC_AGENT_NO_CI === '1')) return base;
  if (!workflows.length) return { workflows, state: 'unknown', detail: 'no workflow files' };
  if (env.runBin('gh', ['--version'], 4000).status !== 0) return { workflows, state: 'unknown', detail: 'gh is not available' };
  const res = env.runBin('gh', ['run', 'list', '--repo', 'ezurinho/discord-quest-completer', '--limit', '1', '--json', 'name,status,conclusion,headSha,createdAt'], 8000);
  if (res.status !== 0) return { workflows, state: 'unknown', detail: 'gh run list failed: ' + agentFirstLine(res.error || res.stderr, 'error') };
  let runs = null; try { runs = JSON.parse(res.stdout); } catch (err) { runs = null; }
  if (!Array.isArray(runs) || !runs.length) return { workflows, state: 'unknown', detail: 'no workflow run found' };
  const run = runs[0], state = String(run.conclusion || run.status || 'unknown').toLowerCase();
  return { workflows, state, detail: String(run.name || 'workflow') + ' · ' + state + ' · ' + String(run.headSha || '').slice(0, 7) };
}
function agentSemver(text) { const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(text || '').trim()); return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null; }
function agentSatisfies(version, range) { const have = agentSemver(version), want = String(range || '').trim(); if (!have) return false; const base = agentSemver(want.replace(/^[\^~]/, '')); if (!base) return true; const cmp = (have[0] - base[0]) || (have[1] - base[1]) || (have[2] - base[2]); if (want.startsWith('^')) return cmp >= 0 && (base[0] > 0 ? have[0] === base[0] : base[1] > 0 ? have[0] === base[0] && have[1] === base[1] : have[0] === base[0] && have[1] === base[1] && have[2] === base[2]); if (want.startsWith('~')) return cmp >= 0 && have[0] === base[0] && have[1] === base[1]; return /^\d+\.\d+\.\d+$/.test(want) ? cmp === 0 : true; }
function agentCheckDeps(env) {
  const empty = { missing: 0, outdated: 0, pinned: 0 }, pkgText = env.read('package.json'); if (!pkgText) return empty;
  let pkg = null; try { pkg = JSON.parse(pkgText); } catch (err) { pkg = null; } if (!agentIsObj(pkg)) return empty;
  const deps = Object.assign({}, pkg.dependencies || {}, pkg.devDependencies || {}), names = Object.keys(deps); if (!names.length) return empty;
  const lockText = env.read('package-lock.json'); let lock = null; try { lock = lockText ? JSON.parse(lockText) : null; } catch (err) { lock = null; }
  if (!agentIsObj(lock) || !agentIsObj(lock.packages)) return { missing: names.length, outdated: 0, pinned: 0 };
  const packages = lock.packages; let missing = 0, outdated = 0, pinned = 0;
  for (const key of Object.keys(packages)) if (key && agentIsObj(packages[key]) && packages[key].version) pinned += 1;
  for (const name of names) { const entry = packages['node_modules/' + name]; if (!agentIsObj(entry) || !entry.version) missing += 1; else if (!agentSatisfies(entry.version, deps[name])) outdated += 1; }
  return { missing, outdated, pinned };
}
function agentTimed(fn) { const start = Date.now(), check = fn(); check.ms = Math.max(0, Date.now() - start); return check; }
function agentNodeObserve(env, options = {}) {
  const start = Date.now(), version = agentPackageVersion(env), checks = [agentTimed(() => agentCheckVersionSync(env, version))], errors = [];
  let checkDetail = '', checkStart = Date.now();
  if (env.exists('tools/check.js')) { const res = env.run(['tools/check.js'], 30000); checkDetail = res.status === 0 ? '' : agentCheckFailLine(res, 'tools/check.js failed'); const check = agentCheck('tools_check', res.status === 0, res.status === 0 ? 'tools/check.js passes' : checkDetail); check.ms = Math.max(0, Date.now() - checkStart); checks.push(check); } else { checkDetail = 'tools/check.js is missing'; checks.push(agentTimed(() => agentCheck('tools_check', false, checkDetail))); }
  const stale = /out of sync/i.test(checkDetail);
  checks.push(agentTimed(() => agentCheckBuild(env, { skipConsole: Boolean(env.exists('tools/check.js')) && !checkDetail, staleConsole: stale, staleDetail: checkDetail })));
  checks.push(agentTimed(() => agentCheckEnglish(env)), agentTimed(() => agentCheckReadme(env)), agentTimed(() => agentCheckChecksums(env)), agentTimed(() => agentCheckDocs(env, version)), agentTimed(() => agentCheckPanelMap(env)), agentTimed(() => agentCheckRoundScripts(env)), agentTimed(() => agentCheckTests(env)), agentTimed(() => agentCheckDupes(env)));
  const memValid = agentMemoryValid(env.memoryRead()); checks.push(agentTimed(() => agentCheck('memory', memValid.ok, memValid.ok ? 'memory ok (' + memValid.memory.history.length + ' history)' : memValid.problems.join('; '))));
  const testRun = agentRunTests(env, options), ci = agentCheckCi(env, options), deps = agentCheckDeps(env);
  for (const check of checks) if (!check.ok) errors.push('check ' + check.name + ': ' + check.detail);
  if (testRun.tests.failed > 0) errors.push('tests: ' + testRun.tests.failed + ' failed' + (testRun.error ? ' · ' + testRun.error : ''));
  if (memValid.ok) for (const row of memValid.memory.history.slice(-3).reverse()) if (!row.ok) errors.push('last failure ' + row.kind + ' (' + row.context + '): ' + row.detail);
  return { version, tests: testRun.tests, checks, ci, errors: errors.slice(0, 10), deps, timestamp: agentNow(options), duration_ms: Math.max(0, Date.now() - start) };
}
function agentBrowserObserve(env, options = {}) {
  const start = Date.now(), version = String(env.version || 'unknown'), validVersion = /^\d+\.\d+\.\d+$/.test(version), memValid = agentMemoryValid(env.memoryRead()), storage = env.storageOk();
  const checks = [agentTimed(() => agentCheck('version_sync', validVersion, validVersion ? 'panel runs v' + version : 'panel version is missing')), agentTimed(() => agentCheck('memory', memValid.ok, memValid.ok ? 'memory ok (' + memValid.memory.history.length + ' history)' : memValid.problems.join('; '))), agentTimed(() => agentCheck('storage', storage, storage ? 'panel storage works' : 'panel storage is blocked'))], errors = [];
  for (const check of checks) if (!check.ok) errors.push('check ' + check.name + ': ' + check.detail);
  if (memValid.ok) for (const row of memValid.memory.history.slice(-3).reverse()) if (!row.ok) errors.push('last failure ' + row.kind + ' (' + row.context + '): ' + row.detail);
  return { version, tests: { total: 0, passed: 0, failed: 0, skipped: 0, command: 'browser panel' }, checks, ci: { workflows: [], state: 'unknown', detail: 'not available in the browser' }, errors: errors.slice(0, 10), deps: { missing: 0, outdated: 0, pinned: 0 }, timestamp: agentNow(options), duration_ms: Math.max(0, Date.now() - start) };
}
function observe(options = {}) { const env = options.env || agentDefaultEnv(options); return env.node ? agentNodeObserve(env, options) : agentBrowserObserve(env, options); }

// Rules: each failed check becomes one or more ranked candidates.
function decide(observation, options = {}) {
  const env = options.env || agentDefaultEnv(options), memory = options.memory && agentIsObj(options.memory) ? agentNormalizeMemory(options.memory).memory : agentLoadMemory(env, options), obs = observation || {}, checks = Array.isArray(obs.checks) ? obs.checks : [], byName = {};
  for (const check of checks) if (check && check.name) byName[check.name] = check;
  const check = (name) => byName[name] || { name, ok: true, detail: '' }, raw = [];
  const add = (kind, context, title, reason, base, expected) => { raw.push({ id: kind + ':' + context, kind, context: String(context), title, reason: String(reason || ''), base, expected }); };
  if (!check('storage').ok) add('repair_storage', 'localStorage', 'repair panel storage', 'storage check failed: ' + check('storage').detail, 0.99, 'check storage ok');
  if (!check('memory').ok) add('repair_memory', env.label, 'repair agent memory', 'memory check failed: ' + check('memory').detail, 0.98, 'check memory ok');
  if (!check('version_sync').ok) { const files = agentMismatchFiles(check('version_sync').detail), list = files.length ? files : ['version']; for (const file of list) add('sync_version_pin', file, 'sync version pin in ' + file, 'version_sync failed: ' + check('version_sync').detail, 0.92, 'check version_sync ok'); }
  if (obs.tests && Number(obs.tests.failed) > 0) add('fix_failing_tests', agentTestFile(obs.tests), 'fix failing agent tests', 'tests failed: ' + obs.tests.failed + ' of ' + obs.tests.total, 0.9, 'tests failed 0');
  if (!check('build_fresh').ok) add('rebuild_artifacts', 'artifacts', 'rebuild the console script and userscript', 'build_fresh failed: ' + check('build_fresh').detail, 0.88, 'check build_fresh ok');
  if (!check('checksums').ok) add('refresh_checksums', 'SHA256SUMS.txt', 'refresh SHA256SUMS.txt', 'checksums failed: ' + check('checksums').detail, 0.84, 'check checksums ok');
  if (!check('tools_check').ok) { const detail = check('tools_check').detail || ''; if (/out of sync/i.test(detail)) add('rebuild_artifacts', 'artifacts', 'rebuild the console script and userscript', 'tools_check failed: ' + detail, 0.88, 'check tools_check ok'); else if (/banner/i.test(detail)) add('sync_version_pin', 'src/00-header.js', 'sync version pin in src/00-header.js', 'tools_check failed: ' + detail, 0.92, 'check tools_check ok'); else if (/VERSION/.test(detail)) add('sync_version_pin', 'src/10-setup.js', 'sync version pin in src/10-setup.js', 'tools_check failed: ' + detail, 0.92, 'check tools_check ok'); else add('repair_tools_check', 'tools/check.js', 'repair tools check', 'tools_check failed: ' + detail, 0.8, 'check tools_check ok'); }
  if (!check('panel_map').ok) add('refresh_panel_map', 'docs/PANEL-MAP.md', 'refresh the panel map line numbers', 'panel_map failed: ' + check('panel_map').detail, 0.72, 'check panel_map ok');
  if (!check('round_scripts').ok) add('sync_test_script', 'package.json', 'sync the newest round test script', 'round_scripts failed: ' + check('round_scripts').detail, 0.7, 'check round_scripts ok');
  if (!check('check_tests').ok) add('sync_check_tests', 'package.json', 'sync missing check tests', 'check_tests failed: ' + check('check_tests').detail, 0.69, 'check check_tests ok');
  if (!check('check_dupes').ok) add('dedupe_check_script', 'package.json', 'remove duplicate check steps', 'check_dupes failed: ' + check('check_dupes').detail, 0.67, 'check check_dupes ok');
  if (!check('readme_truth').ok) add('fix_readme_truth', 'README.md', 'fix README truth', 'readme_truth failed: ' + check('readme_truth').detail, 0.68, 'check readme_truth ok');
  if (!check('docs').ok) { const items = agentDocItems(check('docs').detail), list = items.length ? items : ['docs']; for (const item of list) add('fix_docs_round', item, 'fix docs for ' + item, 'docs failed: ' + check('docs').detail, 0.6, 'check docs ok'); }
  if (!check('english').ok) { const match = /^([\w./-]+\.[a-z]+):\d+:/.exec(check('english').detail || ''), file = match ? match[1] : 'docs'; add('fix_english_copy', file, 'fix English copy in ' + file, 'english failed: ' + check('english').detail, 0.55, 'check english ok'); }
  const seen = new Map(); for (const item of raw) if (!seen.has(item.id)) seen.set(item.id, item);
  const candidates = Array.from(seen.values()).map((item) => ({ ...item, score: item.base * (0.25 + 0.75 * agentScoreRate(memory, item.kind, item.context)) + agentExploreBonus(memory, item.kind) }));
  candidates.sort((a, b) => (b.score - a.score) || (b.base - a.base) || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0) || (a.context < b.context ? -1 : a.context > b.context ? 1 : 0));
  return candidates;
}

// Safe, idempotent actions. Dry run computes the change without writing.
function agentActSyncVersion(env, context, opts) {
  if (!env.node) return { ok: false, changed: false, detail: 'file edits run in the CLI, not the browser' };
  const pkgText = env.read('package.json'); let version = ''; try { version = String(JSON.parse(pkgText || '{}').version || ''); } catch (err) { version = ''; }
  if (!/^\d+\.\d+\.\d+$/.test(version)) return { ok: false, changed: false, detail: 'package.json version is missing' };
  const read = env.read(context); if (read === null) return { ok: false, changed: false, detail: context + ' is missing' };
  let next = read;
  if (context === 'package-lock.json') { let lock = null; try { lock = JSON.parse(read); } catch (err) { lock = null; } if (!agentIsObj(lock)) return { ok: false, changed: false, detail: 'package-lock.json is not valid JSON' }; lock.version = version; if (agentIsObj(lock.packages) && agentIsObj(lock.packages[''])) lock.packages[''].version = version; next = JSON.stringify(lock, null, 2) + '\n'; }
  else if (context === 'src/00-header.js') { if (!/\/\* Discord Quest Completer [\d.]+ —/.test(read)) return { ok: false, changed: false, detail: 'banner version is missing in ' + context }; next = read.replace(/(\/\* Discord Quest Completer )[\d.]+( —)/, '$1' + version + '$2'); }
  else if (context === 'src/10-setup.js') { if (!/const VERSION = '[\d.]+';/.test(read)) return { ok: false, changed: false, detail: 'VERSION is missing in ' + context }; next = read.replace(/const VERSION = '[\d.]+';/, "const VERSION = '" + version + "';"); }
  else if (context === 'README.md') { if (!/Download-v[\d.]+/.test(read) || !/releases\/tag\/v[\d.]+/.test(read)) return { ok: false, changed: false, detail: 'README badge or release link is missing' }; next = read.replace(/Download-v[\d.]+/, 'Download-v' + version).replace(/releases\/tag\/v[\d.]+/, 'releases/tag/v' + version); }
  else if (/^tools\/round4\d\d\.test\.js$/.test(context)) { const old = agentPinnedVersions(read).filter((value) => value !== version); if (!old.length) return { ok: true, changed: false, detail: context + ' already pins ' + version }; next = read; for (const value of old) next = next.split(value).join(version); }
  else return { ok: false, changed: false, detail: 'no version pin rule for ' + context };
  if (next === read) return { ok: true, changed: false, detail: context + ' already at ' + version };
  if (opts.dryRun) return { ok: true, changed: false, wouldChange: true, detail: 'would update ' + context + ' to ' + version };
  env.write(context, next); return { ok: true, changed: true, detail: 'updated ' + context + ' to ' + version };
}
function agentActRebuild(env, opts) {
  if (!env.exists('tools/build.js') || !env.exists('tools/build-userscript.js')) return { ok: false, changed: false, detail: 'build tools are missing' };
  if (!env.node) return { ok: false, changed: false, detail: 'file edits run in the CLI, not the browser' };
  if (opts.dryRun) { const one = env.run(['tools/build.js', '--check'], 20000), two = env.run(['tools/build-userscript.js', '--check'], 20000), stale = one.status !== 0 || two.status !== 0; return { ok: true, changed: false, wouldChange: stale, detail: stale ? 'would rebuild discord-quest-completer.js and discord-quest-completer.user.js' : 'artifacts already in sync' }; }
  const beforeJs = env.read('discord-quest-completer.js'), beforeUser = env.read('discord-quest-completer.user.js'), one = env.run(['tools/build.js'], 30000);
  if (one.status !== 0) return { ok: false, changed: false, detail: 'build failed: ' + agentFirstLine(one.stderr || one.stdout, 'build.js') };
  const two = env.run(['tools/build-userscript.js'], 30000);
  if (two.status !== 0) return { ok: false, changed: false, detail: 'userscript build failed: ' + agentFirstLine(two.stderr || two.stdout, 'build-userscript.js') };
  const changed = beforeJs !== env.read('discord-quest-completer.js') || beforeUser !== env.read('discord-quest-completer.user.js');
  return { ok: true, changed, detail: changed ? 'rebuilt discord-quest-completer.js and discord-quest-completer.user.js' : 'artifacts already in sync' };
}
function agentActChecksums(env, opts) {
  if (!env.node) return { ok: false, changed: false, detail: 'file edits run in the CLI, not the browser' };
  const names = ['discord-quest-completer.js', 'discord-quest-completer.user.js'], hashes = {};
  for (const name of names) { const body = env.read(name); if (body === null) return { ok: false, changed: false, detail: name + ' is missing' }; hashes[name] = agentSha256(body); }
  const current = env.read('SHA256SUMS.txt'), lines = current === null ? [] : current.split('\n').filter((line) => line.trim()), out = [], done = new Set();
  for (const line of lines) { const match = /^([0-9a-fA-F]{64})\s+\*?(.+?)\s*$/.exec(line); if (match && hashes[match[2]]) { out.push(hashes[match[2]] + '  ' + match[2]); done.add(match[2]); } else out.push(line); }
  for (const name of names) if (!done.has(name)) out.push(hashes[name] + '  ' + name);
  const next = out.join('\n') + '\n';
  if (current === next) return { ok: true, changed: false, detail: 'SHA256SUMS.txt already matches the built files' };
  if (opts.dryRun) return { ok: true, changed: false, wouldChange: true, detail: 'would refresh SHA256SUMS.txt' };
  env.write('SHA256SUMS.txt', next); return { ok: true, changed: true, detail: 'refreshed SHA256SUMS.txt' };
}
function agentActRepairCheck(env, opts) {
  if (!env.exists('tools/check.js')) return { ok: false, changed: false, detail: 'tools/check.js is missing' };
  const first = env.run(['tools/check.js'], 30000); if (first.status === 0) return { ok: true, changed: false, detail: 'tools/check.js passes' };
  const detail = agentCheckFailLine(first, 'tools/check.js failed'); if (!/out of sync/i.test(detail)) return { ok: false, changed: false, detail: 'tools/check.js: ' + detail };
  const rebuilt = agentActRebuild(env, opts); if (!rebuilt.ok) return rebuilt;
  if (opts.dryRun) return { ok: true, changed: false, wouldChange: rebuilt.wouldChange, detail: rebuilt.detail };
  const second = env.run(['tools/check.js'], 30000);
  return second.status === 0 ? { ok: true, changed: rebuilt.changed, detail: (rebuilt.changed ? 'rebuilt the artifacts and ' : '') + 'tools/check.js passes' } : { ok: false, changed: rebuilt.changed, detail: 'tools/check.js: ' + agentCheckFailLine(second, 'tools/check.js failed') };
}
function agentActTests(env, opts) { if (!env.node || !env.exists('tools/panel-remount.test.js')) return { ok: false, changed: false, detail: 'tests are not available in this environment' }; const res = env.run(['tools/panel-remount.test.js'], 30000), counts = agentTestCounts(String(res.stdout || '') + '\n' + String(res.stderr || ''), res.status); return res.status === 0 && counts.failed === 0 ? { ok: true, changed: false, detail: 'tests pass (' + counts.passed + '/' + counts.total + ')' } : { ok: false, changed: false, detail: 'test failure: ' + counts.failed + ' of ' + counts.total + ' failed · ' + agentFirstLine(res.stderr || res.stdout, 'test failed') }; }
function agentActEnglish(env, opts) { if (!env.exists('tools/check-english.js')) return { ok: false, changed: false, detail: 'tools/check-english.js is missing' }; const one = env.run(['tools/check-english.js'], 15000); if (one.status !== 0) return { ok: false, changed: false, detail: 'manual translation needed: ' + agentFirstLine(one.stderr || one.stdout, 'non-English copy') }; if (env.exists('tools/english-comments.test.js')) { const two = env.run(['tools/english-comments.test.js'], 15000); if (two.status !== 0) return { ok: false, changed: false, detail: 'manual comment fix needed: ' + agentFirstLine(two.stderr || two.stdout, 'non-English comment') }; } return { ok: true, changed: false, detail: 'English gate passes' }; }
function agentActReadme(env, opts) {
  if (!env.exists('tools/readme.test.js')) return { ok: false, changed: false, detail: 'tools/readme.test.js is missing' };
  const first = env.run(['tools/readme.test.js'], 15000); if (first.status === 0) return { ok: true, changed: false, detail: 'README truth passes' };
  const text = String(first.stderr || '') + '\n' + String(first.stdout || ''), line = text.split('\n').map((row) => row.trim()).find((row) => row.startsWith('- ')), problem = line ? line.replace(/^-\s*/, '') : agentFirstLine(text, 'README truth failed');
  const pkg = env.read('package.json'); let version = ''; try { version = String(JSON.parse(pkg || '{}').version || ''); } catch (err) { version = ''; }
  const readme = env.read('README.md');
  if (/README says [\d.]+, package\.json says/.test(problem) && /^\d+\.\d+\.\d+$/.test(version) && readme !== null) {
    const next = readme.replace(/Download-v[\d.]+/, 'Download-v' + version).replace(/releases\/tag\/v[\d.]+/, 'releases/tag/v' + version);
    if (next !== readme) { if (opts.dryRun) return { ok: true, changed: false, wouldChange: true, detail: 'would sync README.md to ' + version }; if (!env.node) return { ok: false, changed: false, detail: 'file edits run in the CLI, not the browser' }; env.write('README.md', next); const second = env.run(['tools/readme.test.js'], 15000); return second.status === 0 ? { ok: true, changed: true, detail: 'synced README.md to ' + version } : { ok: false, changed: true, detail: 'README still fails: ' + agentFirstLine(second.stderr || second.stdout, 'README truth failed') }; }
  }
  return { ok: false, changed: false, detail: 'manual README fix needed: ' + problem };
}
function agentActPanelMap(env, opts) {
  if (!env.node) return { ok: false, changed: false, detail: 'file edits run in the CLI, not the browser' };
  const map = env.read('docs/PANEL-MAP.md'); if (map === null) return { ok: false, changed: false, detail: 'docs/PANEL-MAP.md is missing' };
  const lines = map.split('\n'), lineOf = (text, fn) => { const list = String(text || '').split('\n'); for (let i = 0; i < list.length; i += 1) if (list[i].includes('function ' + fn + '(')) return i + 1; return 0; };
  let rows = 0, updated = 0, failed = '';
  for (let i = 0; i < lines.length; i += 1) { const match = /^\| `([^`]+)` \|.*\| `([^`]+)\(\)` \| `([^`]+):(\d+)` \| `([^`]+):(\d+)` \|$/.exec(lines[i]); if (!match) continue; rows += 1; const fn = match[2], sourceFile = match[3], artifactFile = match[5], sourceLine = lineOf(env.read(sourceFile), fn), artifactLine = lineOf(env.read(artifactFile), fn); if (!sourceLine || !artifactLine) { failed = 'function ' + fn + '() not found in ' + (!sourceLine ? sourceFile : artifactFile); break; } const next = lines[i].replace('`' + sourceFile + ':' + match[4] + '`', '`' + sourceFile + ':' + sourceLine + '`').replace('`' + artifactFile + ':' + match[6] + '`', '`' + artifactFile + ':' + artifactLine + '`'); if (next !== lines[i]) { lines[i] = next; updated += 1; } }
  if (failed) return { ok: false, changed: false, detail: failed }; if (!rows) return { ok: false, changed: false, detail: 'no panel map rows found' };
  let next = lines.join('\n'); const budget = env.read('tools/budget.js'), wall = budget ? (/module\.exports\s*=\s*(\d+)/.exec(budget) || [])[1] : '';
  if (wall) next = next.replace(/uses the \d+-line artifact/, 'uses the ' + wall + '-line artifact');
  if (next === map) return { ok: true, changed: false, detail: 'panel map lines already match' };
  if (opts.dryRun) return { ok: true, changed: false, wouldChange: true, detail: 'would update ' + updated + ' panel map lines' };
  env.write('docs/PANEL-MAP.md', next); return { ok: true, changed: true, detail: 'updated ' + updated + ' panel map lines' };
}
function agentActRoundScripts(env, opts) { if (!env.node) return { ok: false, changed: false, detail: 'file edits run in the CLI, not the browser' }; const latest = agentRoundTest(env); if (!latest) return { ok: true, changed: false, detail: 'no round tests yet' }; const pkgText = env.read('package.json'); let pkg = null; try { pkg = JSON.parse(pkgText || ''); } catch (err) { pkg = null; } if (!agentIsObj(pkg) || !agentIsObj(pkg.scripts)) return { ok: false, changed: false, detail: 'package.json scripts are missing' }; const key = 'test:round' + latest.num, need = 'node tools/' + latest.name, steps = String(pkg.scripts.check || '').split('&&').map((part) => part.trim()).filter(Boolean); let changed = false; if (pkg.scripts[key] !== need) { pkg.scripts[key] = need; changed = true; } if (!steps.includes(need)) { pkg.scripts.check = steps.concat(need).join(' && '); changed = true; } if (!changed) return { ok: true, changed: false, detail: latest.name + ' already has its script and runs in check' }; const next = JSON.stringify(pkg, null, 2) + '\n'; if (opts.dryRun) return { ok: true, changed: false, wouldChange: true, detail: 'would add ' + key + ' and run ' + latest.name + ' in check' }; env.write('package.json', next); return { ok: true, changed: true, detail: 'added ' + key + ' and added ' + latest.name + ' to check' }; }
function agentActCheckTests(env, opts) { if (!env.node) return { ok: false, changed: false, detail: 'file edits run in the CLI, not the browser' }; const pkgText = env.read('package.json'); let pkg = null; try { pkg = JSON.parse(pkgText || ''); } catch (err) { pkg = null; } if (!agentIsObj(pkg) || !agentIsObj(pkg.scripts) || typeof pkg.scripts.check !== 'string' || !pkg.scripts.check.trim()) return { ok: false, changed: false, detail: 'package.json check script is missing' }; const tests = env.list('tools').filter((name) => /\.test\.js$/.test(name)).sort(); if (!tests.length) return { ok: true, changed: false, detail: 'no test files yet' }; const steps = pkg.scripts.check.split('&&').map((part) => part.trim()).filter(Boolean), missing = tests.filter((name) => !steps.includes('node tools/' + name)); if (!missing.length) return { ok: true, changed: false, detail: 'every test file runs in check' }; const list = missing.join(', '); if (opts.dryRun) return { ok: true, changed: false, wouldChange: true, detail: 'would add ' + list + ' to check' }; pkg.scripts.check = steps.concat(missing.map((name) => 'node tools/' + name)).join(' && '); env.write('package.json', JSON.stringify(pkg, null, 2) + '\n'); return { ok: true, changed: true, detail: 'added ' + list + ' to check' }; }
function agentActDedupe(env, opts) { if (!env.node) return { ok: false, changed: false, detail: 'file edits run in the CLI, not the browser' }; const pkgText = env.read('package.json'); let pkg = null; try { pkg = JSON.parse(pkgText || ''); } catch (err) { pkg = null; } if (!agentIsObj(pkg) || !agentIsObj(pkg.scripts) || typeof pkg.scripts.check !== 'string' || !pkg.scripts.check.trim()) return { ok: false, changed: false, detail: 'package.json check script is missing' }; const steps = pkg.scripts.check.split('&&').map((part) => part.trim()).filter(Boolean), seen = new Set(), dupes = new Set(), kept = []; for (const step of steps) { if (seen.has(step)) dupes.add(step); else { seen.add(step); kept.push(step); } } const list = Array.from(dupes).sort(); if (!list.length) return { ok: true, changed: false, detail: 'no duplicate check steps' }; const names = list.join(', '); if (opts.dryRun) return { ok: true, changed: false, wouldChange: true, detail: 'would remove duplicate steps: ' + names }; pkg.scripts.check = kept.join(' && '); env.write('package.json', JSON.stringify(pkg, null, 2) + '\n'); return { ok: true, changed: true, detail: 'removed duplicate steps: ' + names }; }
function agentActDocs(env, opts) { const check = agentCheckDocs(env, agentPackageVersion(env)); return check.ok ? { ok: true, changed: false, detail: 'docs sections present' } : { ok: false, changed: false, detail: 'add the missing docs section by hand: ' + check.detail }; }
function agentActMemory(env, opts) {
  const raw = env.memoryRead(), valid = agentMemoryValid(raw), text = JSON.stringify(valid.memory, null, 2) + '\n';
  if (raw === text) return { ok: true, changed: false, detail: 'memory is valid' };
  const why = raw === null ? 'created ' + env.label : valid.problems.length ? valid.problems.join('; ') : 'canonical format';
  if (opts.dryRun) return { ok: true, changed: false, wouldChange: true, detail: 'would repair memory (' + why + ')' };
  const wrote = env.memoryWrite(text); return wrote === false ? { ok: false, changed: false, detail: 'memory write failed' } : { ok: true, changed: true, detail: 'repaired memory: ' + why };
}
function agentActStorage(env, opts) { return env.storageOk() ? { ok: true, changed: false, detail: 'panel storage works' } : { ok: false, changed: false, detail: 'panel storage is blocked; allow site data for discord.com' }; }

function act(candidate, options = {}) {
  const env = options.env || agentDefaultEnv(options), dryRun = Boolean(options.dryRun);
  if (!candidate || !candidate.kind) return { ok: false, changed: false, detail: 'no candidate to act on' };
  const kind = candidate.kind, context = String(candidate.context || ''), opts = { ...options, env, dryRun };
  try {
    if (kind === 'sync_version_pin') return agentActSyncVersion(env, context, opts);
    if (kind === 'rebuild_artifacts') return agentActRebuild(env, opts);
    if (kind === 'refresh_checksums') return agentActChecksums(env, opts);
    if (kind === 'repair_tools_check') return agentActRepairCheck(env, opts);
    if (kind === 'fix_failing_tests') return agentActTests(env, opts);
    if (kind === 'fix_english_copy') return agentActEnglish(env, opts);
    if (kind === 'fix_readme_truth') return agentActReadme(env, opts);
    if (kind === 'refresh_panel_map') return agentActPanelMap(env, opts);
    if (kind === 'sync_test_script') return agentActRoundScripts(env, opts);
    if (kind === 'sync_check_tests') return agentActCheckTests(env, opts);
    if (kind === 'dedupe_check_script') return agentActDedupe(env, opts);
    if (kind === 'fix_docs_round') return agentActDocs(env, opts);
    if (kind === 'repair_memory') return agentActMemory(env, opts);
    if (kind === 'repair_storage') return agentActStorage(env, opts);
    return { ok: false, changed: false, detail: 'unknown action: ' + kind };
  } catch (err) { return { ok: false, changed: false, detail: kind + ' failed: ' + String((err && err.message) || err) }; }
}

function run_cycle(options = {}) {
  const env = options.env || agentDefaultEnv(options), dryRun = Boolean(options.dryRun), observation = observe({ ...options, env }), memoryBefore = agentLoadMemory(env, options), candidates = decide(observation, { ...options, env, memory: memoryBefore });
  const now = options.ts || agentNow(options), nowMs = Number.isFinite(Date.parse(now)) ? Date.parse(now) : Date.now(), blockedByKey = new Map(memoryBefore.blocked.map((item) => [item.kind + '\u0000' + item.context, item]));
  const isBlocked = (item) => { const row = blockedByKey.get(item.kind + '\u0000' + item.context); if (!row) return false; if (!row.until) return true; const until = Date.parse(row.until); return !Number.isFinite(until) || nowMs < until; };
  const skipped = [], open = [];
  for (const item of candidates) { if (isBlocked(item)) skipped.push(item); else open.push(item); }
  const chosen = open.length ? open[0] : null, explored = Boolean(chosen && candidates.length && chosen.id !== candidates[0].id); let result = null, memory = memoryBefore;
  if (chosen) { if (dryRun) result = { ...act(chosen, { ...options, env, dryRun: true }), dry_run: true }; else { result = act(chosen, { ...options, env, dryRun: false }); memory = agentApplyLearn(memoryBefore, chosen, result, now, agentCooldownMs(options)); agentSaveMemory(env, memory, options); } }
  const summary = agentSummary(memory);
  return { observation, candidates, chosen, explored, result, memory: { hit_rate: summary.hit_rate, wins: summary.wins, losses: summary.losses, tries: summary.tries, per_kind: summary.per_kind, blocked: summary.blocked, last: summary.last }, skipped: skipped.map((item) => item.id), report_line: agentReportLine(memory, chosen ? chosen.title : 'nothing to do'), dry_run: dryRun };
}

function status(options = {}) {
  const env = options.env || agentDefaultEnv(options), memory = agentLoadMemory(env, options), sum = agentSummary(memory);
  return { hit_rate: sum.hit_rate, wins: sum.wins, losses: sum.losses, tries: sum.tries, per_kind: sum.per_kind, blocked: sum.blocked, last: sum.last, memory: env.label, report_line: agentReportLine(memory, '') };
}

if (typeof module !== 'undefined' && module.exports && typeof window === 'undefined') module.exports = { observe, decide, act, learn, run_cycle, runCycle: run_cycle, status, report_line: agentReportLine, reportLine: agentReportLine, line: agentStatusLine, hit_rate: agentHitRate, rate: agentRate, scoreRate: agentScoreRate, recentRate: agentRecentRate, contextRate: agentContextRate, confidence: agentConfidence, exploreBonus: agentExploreBonus, blockMs: AGENT_BLOCK_MS, summary: agentSummary, kindTitle: agentKindTitle, memoryDefault: agentMemoryDefault, normalizeMemory: agentNormalizeMemory, validateMemory: agentMemoryValid, parse: agentParse, defaultEnv: agentDefaultEnv, nodeEnv: agentNodeEnv, browserEnv: agentBrowserEnv, runTests: agentRunTests, testCounts: agentTestCounts, sha256: agentSha256, satisfies: agentSatisfies, pinnedVersions: agentPinnedVersions, now: agentNow };
if (typeof window !== 'undefined') window.QuestCompleterAgent = { observe, decide, act, learn, run_cycle, runCycle: run_cycle, status, line: agentStatusLine, reportLine: agentReportLine, memory: agentLoadMemory, summary: agentSummary, scoreRate: agentScoreRate, confidence: agentConfidence };
