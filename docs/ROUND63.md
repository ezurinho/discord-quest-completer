# Round 63 research

## Sources

1. Herzchens/QuestUI. The Vencord quest dashboard sorts by Expiring Soon,
   Highest Orb Reward, Shortest or Longest Required Time and Name, and its
   filter row carries status, quest type and reward category.
   https://github.com/Herzchens/QuestUI
2. nyxxbit/discord-quest-completer. The plugin's "Orb quests only" switch keeps
   a quest out of the run when it pays no Orbs, because an account farming
   Orbs does not want to spend the day on a 10 Orb quest.
   https://github.com/nyxxbit/discord-quest-completer
3. Discord Support, "Discord Orbs FAQ". Quests pay different Orb amounts and
   the balance is spent in the Orbs Shop, so the reward size is a reason to
   prune the list before a run.
   https://support.discord.com/hc/en-us/articles/30593690165783-Discord-Orbs-FAQ
4. MDN Web Docs, "Array.prototype.sort". The sort is stable, so equal names
   fall through to the existing progress order.
   https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/sort

## Competitors

- QuestUI sorts by name and filters by reward category; nyxxbit filters runs
  by reward type and can skip every quest that pays no Orbs.
- This repo printed the reward on every card and could filter orbs from no
  orbs, but there was no order by name and no way to drop the low payers.

## Shipped

**By name sort.** The sort button now cycles six modes: progress, value,
deadline, orbs, shortest, name. The name mode keeps ready and running quests
first, orders them case-insensitively by quest name, falls through to the
existing progress order on a tie, and keeps finished quests last. A pinned
quest still sits above every mode. The aria label names the next mode.

**Orbs floor.** A `min` button beside `reward` in the name row cycles the floor
`0`, `50`, `100`, `250`, `500` and `1000` Orbs and hides every quest that pays
less. It stacks with the state filter, the type filter, the reward filter and
the name box, names the floor in the `Showing` line (`Showing all · min 100 ·
2 of 4`), offers `Show all Orbs` on an empty view, narrows `select all` to the
visible quests and saves the choice per account under `dqc-min-orbs`.

## Limits

Nothing here accesses a Discord account, so both features were tested with the
panel harness, the panel screenshots at 320 to 640 px and the docs renders.
Reward parsing is the existing payload contract and was not changed.
