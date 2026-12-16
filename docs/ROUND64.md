# Round 64 research

## Sources

1. Herzchens/QuestUI. The Vencord quest dashboard carries quick categories for
   Available, Ready, In Progress, Claimed, Expired, Ignored and Hidden, and
   sorts by Expiring Soon, Highest Orb Reward, Shortest or Longest Required
   Time and Name. Its filter row is multi-select: status, quest type and reward
   category.
   https://github.com/Herzchens/QuestUI
2. Talya1412/KornolQuest. The plugin filters by reward type, task type and name
   terms, keeps a per-quest ignore list, remembers filters and shows reward
   claim deadlines on the cards.
   https://github.com/Talya1412/KornolQuest
3. nyxxbit/discord-quest-completer. The picker color-codes reward types and
   lets the user filter whole reward categories, then run only the ticked
   quests.
   https://github.com/nyxxbit/discord-quest-completer
4. Discord Support, "Discord Quest FAQ". Quests carry an expiry and a few of
   them (achievements, consoles, not-yet-started events, activity calls) cannot
   be credited by a browser-side helper, so a long list mixes drivable work
   with quests that will never move.
   https://support.discord.com/hc/en-us/articles/13650899155787-Discord-Quests-FAQ

## Competitors

- QuestUI and KornolQuest both let the user narrow the list by quest type and
  reward, and both remember the choice.
- None of the three prunes the list by "the script cannot drive this one" or
  by "this one misses its own deadline". This repo already prints the MANUAL,
  SOON and NEEDS VOICE pills and the Deadline runway, but the user still had
  to read those rows to know which quests were worth the run.

## Shipped

**auto toggle.** A button in the name row toggles `auto off` / `auto on` and
hides every quest this script cannot drive: achievement-credited quests,
linked-console quests, quests that have not started (`SOON`) and activity
quests when no voice key can be built (`NEEDS VOICE`). Claimed quests stay on
screen as history even when nothing could drive them. It names itself in the
`Showing` line (`Showing all · auto · 4 of 8`), stacks with the state, type,
reward, name and Orbs floor filters, narrows `select all` and `copy plan`, and
saves per account under `dqc-auto`.

**fit toggle.** A button beside it toggles `fit off` / `fit on` and hides dated
quests whose remaining work (`target - value` seconds, at speed 1) outruns the
time left before they expire. Undated quests and the claimed history stay, so
the list keeps everything the clock cannot rule out. An empty view caused by
either toggle names the filter and offers one `Show every quest` action that
clears both. Saved per account under `dqc-fit`.

## Limits

The `fit` check is per quest: it compares one quest's work with its own
deadline and does not model the single serial video lane, so two quests that
each fit alone can still queue past the nearer deadline. The Deadline runway
remains the queue-aware view. No new network calls, no change to pacing,
enrollment, claims or the payload contract; the tests run against the panel
harness and the docs renders at the same widths.
