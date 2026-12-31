'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const BUDGET = require('./budget');

const root = path.join(__dirname, '..');
const file = path.join(root, 'discord-quest-completer.js');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
// A Windows checkout brings CRLF; every rule below reads lines.
const source = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const newline = String.fromCharCode(10);
const lines = source.split(newline);
const trimmed = lines.filter((line) => line.trim());
const failures = [];

// The paste file is generated; a stale artifact must fail before its invariants
// are even worth checking.
try {
  execFileSync(process.execPath, [path.join(__dirname, 'build.js'), '--check'], { stdio: 'pipe' });
} catch (err) {
  failures.push('the artifact is out of sync with src/');
}

const version = (/const VERSION = '([\d.]+)';/.exec(source) || [])[1];
if (version !== pkg.version) failures.push('VERSION ' + version + ' != package ' + pkg.version);
const banner = (/(\/\* Discord Quest Completer )([\d.]+)( —)/.exec(source) || [])[2];
if (banner !== pkg.version) failures.push('banner ' + banner + ' != package ' + pkg.version);
if (source.indexOf('// ==UserScript==') >= 0) failures.push('a userscript header is not meant to be here');
if (!/^\}\)\(\);$/.test(trimmed[trimmed.length - 1] || '')) failures.push('the IIFE must close on the last line');
if (!/document\.getElementById\('dqc-panel'\)/.test(source)) failures.push('re-pasting must remove the old panel');
if (/localStorage\.setItem\('token/.test(source)) failures.push('stores a token');
if (/window\.webpackChunkdiscord_app\s*=/.test(source)) failures.push('overwrites the webpack global');
const invariants = [
  ['no hand-built game dispatch', 'RUNNING_GAMES_CHANGE'],
  ['sends the sealed attribution', 'traffic_metadata_sealed'],
  ['stops a previous instance', '__dqcStop'],
  ['single video cadence', 'nextVideoQuest'],
  ['surfaces an enrolment block', 'questEnrollmentBlockedUntil'],
  ['handles Map-shaped tasks', 'taskKeysOf'],
  ['reads the moved application id', 'applications'],
  ['diagnostics button', 'diagnose'],
  ['the release check has a deadline', 'AbortSignal.timeout(8000)'],
  ['the update digest comes from the release API', 'assetInfo.digest'],
  ['the update download is pinned to the release tag', "UPDATE_RAW + 'v' + latest + '/' + UPDATE_USER"],
  ['the update script version must match the tag', 'update version mismatch'],
  ['progress cannot outrun the clock', 'videoClock'],
  ['a blocked enrolment is not retried', 'enrollClosed'],
  ['an expired quest is dropped', 'isExpired'],
  ['a selection is honoured mid-run', 'state.selected.has(quest.id)'],
  ['the stand-in fills unknown string fields', 'new Proxy(game'],
  ['a quest access suspension stops the run', 'questAccessSuspendedUntil'],
  ['a suspension stops a live run', 'suspendedStop'],
  ['a finished game keeps its process', 'gameTail'],
  ['reads the desktop accepted flag', 'isProgressingOnDesktop'],
  ['a quest that has not started is left alone', 'startsAt'],
  ['the deadline runway reads expiry', 'expiryRows'],
  ['the deadline plan compares work with time', 'planRows'],
  ['the setup check is a modal dialog', 'aria-modal="true"'],
  ['the setup check returns focus', 'closeDoctor(true)'],
  ['the chart gives a relative label', 'Intl.RelativeTimeFormat'],
  ['a failed claim is manual, not a loop', "journalMark(id, 'failed')"],
  ['the game lane is bounded', 'pumpGames'],
  ['one quest can be paused on its own', 'togglePause'],
  ['a pause belongs to its account', "accountKey('dqc-paused')"],
  ['the cooldown belongs to its account', "accountKey('dqc-pause')"],
  ['the cooldown has one owner', 'coolDownLeft'],
  ['the video lane stays single-cadence', 'videoLimit: 1'],
  ['one guarded entry for an activity beat', 'function beatIfDriven'],
  ['a quest discovered mid-run is adopted', 'state.optedOut'],
  ['the pulse is drivable from the console', 'state.pulseFn'],
  ['a channel switch closes the panel', 'onRoute'],
  ['a console quest is not a desktop game', 'consoleKey'],
  ['an achievement is not driven', 'ACHIEVEMENT'],
  ['joins and claims are paced', 'actionGapMs'],
  ['the Nitro bonus is shown', 'nitroOrbsOf'],
  ['the claim window is shown', 'claimByAt'],
  ['a mobile play quest is not a desktop game', 'PLAY_ON_MOBILE'],
  ['claimed Orbs come from Discord', 'claimedOrbsOf'],
  ['the stand-in uses the real game data', 'applications/public?application_ids='],
  ['the game data asks /games first', "'/games?game_ids='"],
  ['the game icon reads icon_hash', 'icon_hash'],
  ['a queued game quest shows no ETA', "task.type !== 'GAME' || activeGames.has(quest.id)"],
  ['the real game exe is picked', 'pickExecutable'],
  ['a claimed reward code can be fetched', 'fetchRewardCode'],
  ['the enrolment block is read from the API too', 'enrollBlockedUntil'],
  ['two quests on one game share a stand-in', 'const shared = Boolean(task.appId) && apps.has(task.appId);'],
  ['claimed quests sync into history', 'syncClaimed'],
  ['the API suspension is read', 'quest_access_suspended_until'],
  ['excluded quests are read', 'excluded_quests'],
  ['a shared game is logged', 'same game: '],
  ['a claim reply code is saved', 'afterClaimCode'],
  ['video titles are shown', 'video_title'],
  ['history has a sync button', 'syncHistory'],
  ['a claim captcha is named', 'captcha_key'],
  ['a stalled game is closed', 'no progress from Discord for '],
  ['the game title is shown', 'game_title'],
  ['Vencord webpack is used', 'Vencord'],
  ['a claim reply must confirm the reward', 'function claimOutcome'],
  ['a join captcha is named', 'join needs the captcha for '],
  ['hide activity flips the Discord setting', 'showCurrentGame'],
  ['the publisher is shown', 'game_publisher'],
  ['Map progress is read', 'progress instanceof Map'],
  ['a video reply merges the quest status', 'body.quest_user_status'],
  ['the render signature follows names and dates', 'task && task.name'],
  ['claimed history uses the claimed Orb amount', 'claimedOrbsOf({ config, userStatus: status })'],
  ['an account switch clears the old balance', 'state.balanceStale'],
  ['reward and code expiry are shown', 'reward expires '],
  ['a console pair names both consoles', 'task.consoles && task.consoles.length > 1'],
  ['the desktop video key wins', "key === 'WATCH_VIDEO'"],
  ['OR task progress takes the best key', "task.join === 'and'"],
  ['enroll and heartbeat replies merge status', 'function mergeStatus'],
  ['API state resets on account switch and Start', 'function resetApiState'],
  ['claimed history reads the web endpoint', 'function claimedRows'],
  ['ready cards show the claim deadline', 'function claimByText'],
  ['active game quests show RUNNING', 'activeGames.has(quest.id)'],
  ['a completed activity stops beating', '!(quest.userStatus && quest.userStatus.completedAt)'],
  ['the footer shows a store suspension', 'suspendedUntil(state.mods)'],
  ['the footer shows an enrolment block', 'ENROLMENT BLOCKED'],
  ['the history sync works on the web', "typeof fetch !== 'function'"],
  ['the reward code fetch has a web fallback', "'/api/' + ver + '/quests/' + quest.id + '/reward-code'"],
  ['the game data fetch has a web fallback', "'/api/' + ver + path + id"],
  ['the copied plan shows the claim deadline', 'endsIn(quest) + claimByText(quest)'],
  ['page quests get the public config', 'function fetchQuestConfig'],
  ['the public config fills DOM quests', 'function enrichDomQuests'],
  ['a beating activity shows RUNNING', 'beating.has(quest.id)'],
  ['only a joined activity beats', 'quest.userStatus && quest.userStatus.enrolledAt'],
  ['the action queue waits for the last request', 'await row.run()'],
  ['claim history keeps the claimed time', 'Date.parse(claimedAt) || Date.now()'],
  ['reply status merges progress keys', 'out instanceof Map) out.set(key'],
  ['a failed game data read retries', 'gameDataCache.delete(id)'],
  ['the balance falls back to v9', "for (const ver of ['v10', 'v9'])"],
  ['Start stops without the client API', 'no client API · cannot send progress'],
  ['the reward shows how to redeem it', 'function redeemText'],
  ['the reward code shows its platform', 'function codeMetaText'],
  ['the reward code keeps its platform', 'function codeMetaOf'],
  ['a new quest sends a notification', "'dqc-new-'"],
  ['a game with no exe is named', 'no exe listed · Discord may need the real game'],
  ['redemption steps follow the code platform', 'function platformsText'],
  ['the Nitro total is shown', 'function nitroTotalOf'],
  ['a game without an app id says why', 'no app id · finish by hand'],
  ['an activity without a voice key says why', 'join a voice channel first'],
  ['a new quest note counts the rest', "' more'"],
  ['the reward expiry notes the Nitro perk', 'function rewardExpiryText'],
  ['a manual quest shows its CTA link', 'function ctaText'],
  ['an old tag 1 reward reads as a reward code', 'Number(first.tag) === 1'],
  ['claims follow the reward modal', 'function claimBody'],
  ['an already claimed reply counts as done', '260010'],
  ['a nested claim reply is read', "'claimed_at' in status"],
  ['the CTA subtitle is shown', 'subtitle'],
  ['an old quest shows its game link', 'get_game_link'],
  ['an old quest shows its application name', 'application_name'],
  ['an old reward code platform list is read', 'reward_code_platforms'],
  ['a tiered reward keeps base and Nitro apart', 'return base || prem'],
  ['a manual quest card copies its CTA link', 'function ctaLink'],
  ['the CTA link chip copies the link', 'cta link copied for '],
  ['the quest brand dot reads the quest color', 'function brandColor'],
  ['the brand dot is styled', '.dqc-brand{'],
  ['the link chip is styled', '.dqc-card-link{'],
  ['an equal Nitro amount adds no suffix', 'info.nitro > info.orbs'],
  ['an already claimed code is read from the error', 'err.code'],
  ['a quest card shows its game icon', 'function questIcon'],
  ['the game icon is styled', '.dqc-icon-img{'],
  ['a limited reward shows its count', 'limited ~'],
  ['a tiered reward shows its tiers', 'tiered · '],
  ['a claimed tier is shown', 'claimed tier '],
  ['a mobile activity says it needs the mobile app', 'Needs the mobile app'],
  ['the Orb goal ladder adds the Nitro credit', 'Nitro credit costs 2,800 Orbs'],
  ['old config messages provide redemption steps', 'reward_redemption_instructions_by_platform'],
  ['the game icon follows the panel theme', 'function questIcon(quest, theme)'],
  ['a reward code claim picks the PC platform', 'function claimPlatform'],
  ['a co-sponsor shows in details', 'co-sponsor '],
  ['a co-sponsor supplies redemption steps', 'function cosponsorOf'],
  ['the reward filter names reward types', "REWARD_KEYS = ['all', 'orbs', 'code', 'collectible', 'nitro', 'ingame', 'other']"],
  ['placeholder names are skipped', 'function labelText'],
  ['a test task title is skipped', 'rawTitle'],
  ['a Nitro trial uses its day count', "qty + ' day'"],
  ['a reward image shows in details', 'function rewardIcon'],
  ['the reward image is styled', '.dqc-detail-img{'],
  ['Simple hides the disabled Stop button', '#dqc-panel[data-mode=simple] #dqc-stop:disabled'],
  ['Simple hides pin and hide on cards', '#dqc-panel[data-mode=simple] .dqc-card-pin'],
  ['Simple hides empty footer lines', 'data-none="1"'],
  ['the ready claim pill is filled', '.dqc-card.ready .dqc-pill.dqc-claim'],
  ['the details reward image is larger', '.dqc-detail-img{width:48px'],
  ['the header actions are a toolbar', 'id="dqc-actions" role="toolbar"'],
  ['the tools row is a toolbar', 'id="dqc-tools" role="toolbar"'],
  ['the footer is a region', 'id="dqc-foot" role="region"'],
  ['a live enrolment block skips new joins', 'if (enrollClosed) waitingBlock += 1'],
  ['waiting quests are counted under a block', 'waiting for Discord to accept new quests again'],
  ['a lifted block joins waiting quests', 'Discord accepts new quests again · joining waiting quests'],
  ['a failed join says how to retry', 'tick it to try again'],
  ['a refresh keeps the old config and progress', 'function mergeRefresh'],
  ['a shared game stand-in is announced again', 'if (shared > 1) dispatchGames(mods, [], [])'],
  ['a game with no exe retries after five minutes', 'GAME_DATA_RETRY_MS'],
  ['an activity beat repaints its card', "mergeStatus(quest, res); if (!(quest.userStatus && quest.userStatus.completedAt)) { state.sig = ''; render(); }"],
  ['a manual claim asks for Start first', "if (!state.running) { log('press Start first · claims run while the panel is started', 'warn'); return; }"],
  ['a ticked quest joins again', 'state.seen.add(quest.id); beatIfDriven(state.mods, quest); if (state.running && task'],
  ['a blocked card says why it waits', "enrollClosed && !enrolled ? 'Waiting for Discord to accept new quests'"],
  ['the join guard drops a join under a block', 'if (state.running && !enrollClosed && state.selected.has(quest.id)'],
  ['game data repaints details when it arrives', "applyGameData(game, data); state.sig = ''; render();"],
  ['a shared game quest waits its turn', 'function gameWaiting'],
  ['a shared game credit limit counts from the last credit', 'GAME_CREDIT_MS = 1500000'],
  ['a shared game quest is skipped after 25 minutes without credit', 'in 25 min · skipped'],
  ['a shared game card says it waits its turn', 'waiting turn'],
  ['a shared game quest is not stalled while another quest got credit', 'now - stall.at >= GAME_STALL_MS && !gameWaiting(quest)'],
  ['auto claims use the paced claim queue', 'queueClaim(due[0])'],
  ['a queued claim holds the action gap', 'return claim(quest).catch'],
  ['game data re-announces the stand-in', 'if (changed && data.known !== false) dispatchGames(mods, [], [])'],
  ['the repo agent core is in the bundle', 'function observe('],
  ['the repo agent decides with rules', 'function decide('],
  ['the repo agent acts with safe fixes', 'function act('],
  ['the repo agent learns from memory', 'function learn('],
  ['the repo agent runs a full cycle', 'function run_cycle('],
  ['the repo agent blocks an action that failed twice', 'next.blocked.push'],
  ['the agent memory schema is version 1', 'version: 1, stats: {}, blocked: [], history: []'],
  ['the panel shows the agent line', 'data-agent'],
  ['the agent line keeps the shared format', "'agent: ' + label + ' · hit rate '"],
  ['the panel runs an agent cycle on click', 'const report = run_cycle(); paintAgent(); log(report.report_line'],
  ['the browser agent exposes its namespace', 'window.QuestCompleterAgent'],
  ['the repo agent scores with recency and context', 'function agentScoreRate('],
  ['the repo agent tracks a failure streak', 'stat.streak = agentInt(stat.streak) + 1'],
  ['the repo agent cools down a blocked action', 'blocked.until = until'],
  ['the repo agent checks the round test scripts', "'round_scripts'"],
  ['the repo agent syncs the newest round test script', 'sync_test_script'],
  ['the repo agent decays old outcomes by day', 'AGENT_HALF_LIFE_DAYS'],
  ['the repo agent grows the cooldown after each failure', 'Math.min(4, Math.pow(2, Math.max(0, streak - 2)))'],
  ['the repo agent checks every test file runs in check', "'check_tests'"],
  ['the repo agent syncs missing check tests', 'sync_check_tests'],
  ['the repo agent explores untried kinds', 'AGENT_EXPLORE_BONUS'],
  ['the repo agent checks for duplicate check steps', "'check_dupes'"],
  ['the repo agent removes duplicate check steps', 'dedupe_check_script'],
  ['the repo agent checks workflow action pins', "'workflow_pins'"],
  ['the repo agent pins workflow actions', 'pin_workflow_actions'],
  ['the repo agent penalizes a failure streak', 'AGENT_STREAK_PENALTY'],
  ['the repo agent checks package-lock metadata', "'lock_meta'"],
  ['the repo agent syncs package-lock metadata', 'sync_lock_meta'],
  ['the repo agent checks package-lock dependencies', "'lock_deps'"],
  ['the repo agent syncs package-lock dependencies', 'sync_lock_deps'],
  ['the repo agent decays old failure streaks', 'agentStreakFactor(memory, item.kind, item.context, obs.timestamp)'],
  ['the repo agent checks the context streak factor', 'function agentStreakFactor(memory, kind, context']
];
for (const [name, needle] of invariants) {
  if (source.indexOf(needle) < 0) failures.push('regression: ' + name);
}
// One feature must not grow the paste file without a reason: the journal
// replaced the separate done/failed lists instead of adding a second copy.
// The wall lives in tools/budget.js and keeps room for the next feature.
if (lines.length - 1 > BUDGET) failures.push('grew past ' + BUDGET + ' lines: keep it pasteable and readable');

try {
  execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
} catch (err) {
  failures.push('syntax: ' + String(err.stderr || err.message).split(newline)[0]);
}

// Another tool's name must never appear as credit: not in a file, not in a
// commit message. The pattern is built from parts so this file does not match
// itself, and without git (a downloaded zip) the scan is skipped.
const vendor = new RegExp('code' + 'buff', 'i');
const textFile = /\.(js|md|json|ya?ml|txt)$/;
try {
  const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8', stdio: 'pipe' })
    .trim()
    .split(newline)
    .filter((name) => textFile.test(name));
  for (const name of tracked) {
    if (vendor.test(fs.readFileSync(path.join(root, name), 'utf8'))) failures.push('a vendor credit in ' + name);
  }
  const history = execFileSync('git', ['log', '--all', '--format=%B%x00'], { cwd: root, encoding: 'utf8', stdio: 'pipe' });
  for (const message of history.split(String.fromCharCode(0))) {
    if (vendor.test(message)) failures.push('a vendor credit in the commit history');
  }
} catch (err) {
  /* no git: nothing to scan */
}

// Only ezurinho may be a commit author or co-author: GitHub builds the public
// contributors list from the history, so one foreign identity is visible to
// anyone. The scan refuses it instead of rewriting history; without git (a
// downloaded zip) it is skipped.
try {
  const authors = require('./authors');
  for (const failure of authors.inspectLog(authors.gitLog(root))) failures.push('authors: ' + failure);
} catch (err) {
  /* no git: nothing to scan */
}

if (failures.length) {
  for (const failure of failures) console.error('check     fail  ' + failure);
  process.exit(1);
}
console.log('check     ok    v' + version + ' · ' + (lines.length - 1) + ' lines');
