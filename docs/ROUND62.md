# Round 62 research

## Sources

1. Herzchens/QuestUI. The Vencord quests dashboard sorts by Expiring Soon,
   Highest Orb Reward, Shortest or Longest Required Time and Name, and its
   filter row carries a reward category (Orbs, Collectibles, In-Game Rewards,
   Custom). Required-time sorting compares timed-task seconds only; achievement
   and count targets are never read as durations.
   https://github.com/Herzchens/QuestUI
2. nyxxbit/discord-quest-completer. The picker offers a reward-type filter
   (Orbs, Avatar Decoration, In-Game, Other) and an "Orb quests only" run
   switch, and it reads Orbs through any reward entry, not the first one.
   https://github.com/nyxxbit/discord-quest-completer
3. Discord Support, "Discord Orbs FAQ". Quests can pay Orbs or an in-game
   item, so a reward filter is a real split and not a relabelling of the type
   filter: a video quest can pay an ornament instead of Orbs.
   https://support.discord.com/hc/en-us/articles/30593690165783-Discord-Orbs-FAQ
4. MDN Web Docs, "Array.prototype.sort". The sort is stable, so equal seconds
   left fall through to progress and then source order.
   https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/sort

## Competitors

- QuestUI has a reward-category filter and a shortest-required-time sort;
  Questify and questku focus on state/type filters and auto-complete.
- nyxxbit filters runs by reward type so a no-Orb quest does not eat the day.
  This repo already prints the reward on every card and sums Orbs by state, but
  had no way to hide the non-Orb quests and no order by work left.

## Shipped

**Reward filter.** A `reward` button in the name row cycles `all`, `orbs` and
`other` (quests whose rewards carry no orbs, using the same `orbsOf` the card
and the Orbs line already use). It follows the account under `dqc-reward`, joins
the `Showing` line (`Showing all · video · orbs · 2 of 5`), offers `Show all
rewards` on an empty view, and narrows `select all` to the visible quests.

**By shortest sort.** The sort button now cycles five modes: progress, value,
deadline, orbs, shortest. Shortest keeps ready and active quests first, orders
timed work by seconds left ascending, leaves count targets and activities after
the timed work, falls back to progress and then source order, and keeps finished
quests last. The aria label names the next mode.

## Limits

Nothing here accesses a Discord account, so the new filter and order were
tested with the panel harness, panel screenshots at 320 to 640 px and the docs
renders, not against a live Discord client. Reward parsing is the existing
payload contract and was not changed.
