# Round 60 research

## Sources

1. Discord Support, "Discord Quests FAQ". A quest is offered for one task
   type at a time, so a list that mixes video, desktop game and activity
   quests needs a way to show one type alone.
   https://support.discord.com/hc/en-us/articles/22225719947543-Discord-Quests-FAQ
2. Discord Support, "Discord Orbs FAQ". Quests differ in reward and effort;
   picking the ones worth driving is a per-session choice, and ticking a set
   is faster than opening every card.
   https://support.discord.com/hc/en-us/articles/30593690165783-Discord-Orbs-FAQ
3. MDN Web Docs, "Flexbox". A wrapping row keeps two small controls beside a
   search field inside a 320 px panel without horizontal scroll.
   https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_flexible_box_layout
4. W3C WAI, "ARIA22: Using role=status to present status messages". A count
   that changes after a control press is a polite status line plus a label on
   the control itself.
   https://www.w3.org/WAI/ARIA/techniques/aria22

## Competitors

- QuestUI and Questify show the quest type in the list but filter by state,
  not by type; questku adds type filters and select-all in the same strip.
- Shared gap in this repo after 4.3.94: the quest mix bar counted video, game
  and other quests, yet there was no filter for that split, and the checkboxes
  could only be ticked one at a time.

## Two ideas

1. **Type filter (shipped).** A `type` button beside the quest name box cycles
   `all`, `video`, `game` and `other`, stacks with the state filter and the
   name box, names the type in the `Showing` line (`Showing all · video · 3
   of 5`), and saves the choice per account under `dqc-type`. The mapping
   matches the quest mix bar: a VIDEO task is video, a GAME task is game, and
   activity, achievement, stream and console quests are other.
2. **Select all (shipped).** A `select all (N)` control ticks every visible
   quest the script can drive and reads `clear (N)` to untick them. The count
   follows the visible and filtered list, cleared quests join the per-account
   opt-out set, a newly ticked activity quest gets its beat, and the control
   hides when nothing on screen is selectable.

## Notes

- An empty view with a type filter active names the type and offers
  `Show all types`; the state filter and the name box are left alone.
- The type and select controls share the name row: the input keeps a 140 px
  flex basis and the row wraps, so the 320 px layout keeps no horizontal
  scroll and the screenshots in `docs/screenshots` are regenerated.
- The paste artifact stays under the 1,300-line wall at 1,288 lines.
