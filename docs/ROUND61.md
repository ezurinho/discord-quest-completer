# Round 61 research

## Sources

1. Discord Support, "Discord Orbs FAQ". Quests pay different Orb amounts, so
   reward size is a reason to order the list when several quests are open.
   https://support.discord.com/hc/en-us/articles/30593690165783-Discord-Orbs-FAQ
2. Herzchens/QuestUI. A Vencord quests dashboard sorts by Expiring Soon,
   Highest Orb Reward, Shortest or Longest Required Time and Name.
   https://github.com/Herzchens/QuestUI
3. W3C WAI, "ARIA22: Using role=status to present status messages" and
   "Using aria-label". The sort button keeps a next-mode aria label.
   https://www.w3.org/WAI/ARIA/techniques/aria22
4. MDN Web Docs, "Array.prototype.sort". Stable modern sort keeps source
   order for equal rewards, matching the existing progress order.
   https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/sort

## Competitors

- QuestUI offers a Highest Orb Reward sort; Questify and questku focus on
  state/type filters, auto-complete and pickers.
- nyxxbit/discord-quest-completer adds an "Orb quests only" run filter and
  reward-category picker. This repo's reward number is already on every card;
  the missing view was ordering by it.

## Shipped

**By orbs sort.** The sort button now cycles four modes: progress, value,
deadline, orbs. Orbs mode keeps ready and active lanes before finished quests,
orders by `orbsOf` descending, then completion percent, then source order.
The choice is per account and the aria label names the next mode (`Ordered by
Orbs reward. Activate to order by progress.`). It changes only how the list
is painted; request flow, enrollment and rates are untouched, so ToS risk
does not increase.

## Limits

Nothing here accesses a Discord account. The reward order was tested with the
panel harness, not against a live Discord client; live quest data shape is
already covered by the payload contract tests.
