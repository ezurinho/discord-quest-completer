# Round 57 research

## Sources

1. Discord Support, "Discord Quests FAQ". A completed Quest is claimed from the
   Quest bar or Quest Home, so the reward and its claim button are separate
   steps. The panel should name the reward before that step.
   https://support.discord.com/hc/en-us/articles/22225719947543-Discord-Quests-FAQ
2. Discord Support, "Discord Orbs FAQ". Orbs sit in Quest Home and the Shop.
   A reward is a number the reader compares, not a badge.
   https://support.discord.com/hc/en-us/articles/30593690165783-Discord-Orbs-FAQ
3. Herzchens/QuestUI. The current Vencord quest dashboard shows base and
   boosted Orbs and tracks rewards per Quest. It confirms that the single
   highest reward is a fact people scan for.
   https://github.com/Herzchens/QuestUI
4. Discord Developer Documentation, "Activity Design Patterns". Controls and
   calls to action must be clear without spoken instructions. A short text
   label beats a colour-only state.
   https://docs.discord.com/developers/activities/design-patterns
5. ux.center, "Dashboard Design". Empty and loading states need a short status
   message and one next step; a dashboard must not look full when data is
   missing.
   https://ux.center/en/patterns/dashboard

## Three ideas

1. **Top reward (shipped).** Add `top N Orbs` to the Orbs line and name the
   quest in the tooltip. The doctor repeats the number. It uses the quests the
   panel already reads, so it adds no request and no state.
2. **Claim-all bar (not built).** One button could claim every ready quest.
   It needs a queue, a confirmation and 429 handling, so it stays for a later
   round.
3. **Reward-to-effort order (not built).** Sort by Orbs per remaining second.
   A manual quest has no seconds, so the order would need a second rule and a
   label. It is not built in this round.

## What shipped

- `top N Orbs` in the Orbs line, with the quest name in the title.
- The same number in the **Ready Orbs** doctor row.
- The line is 11 px, and the 360 px shot has no scroll or overlap.
