# Round 55 research

## Sources

1. Discord Support, "Discord Quests FAQ". Quests have a deadline, an accept
   step and a reward state. The panel must keep those three facts visible.
   https://support.discord.com/hc/en-us/articles/22225719947543-Discord-Quests-FAQ
2. Discord Developer Documentation, "Activity Design Patterns". Desktop users
   must be able to reach controls with Tab, Escape closes a modal and colour
   must not be the only signal.
   https://docs.discord.com/developers/activities/design-patterns
3. W3C WAI, "Understanding Success Criterion 2.4.7: Focus Visible". Every
   keyboard control needs a visible focus indicator.
   https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html
4. W3C WAI, "Understanding Success Criterion 2.5.8: Target Size (Minimum)".
   Pointer targets should be at least 24 by 24 CSS pixels; this panel uses
   44 px for the new filter controls.
   https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
5. Herzchens/QuestUI. A current Discord quest dashboard shows status filters,
   a one-row summary and explicit claim states. It confirms that people want
   to narrow a long quest list without reading every card.
   https://github.com/Herzchens/QuestUI

## Three ideas for this repo

1. **State filter rail.** Turn the four static status counts into four filter
   controls. Each control shows the count, the state and the active state; a
   short "Showing ready · 1" line says what the list contains. This is the
   shipped UI change in 4.3.82.
2. **Ready reward strip.** Add a small line with the Orbs that are ready to
   claim and a filter shortcut. It would put the reward, not the work, first.
   This stays for a later round because the claim path needs its own test.
3. **Two-column filter grid at 360 px.** Keep four 44 px targets without
   squeezing the labels. This is shipped with idea 1.

Idea 1 and idea 3 ship in 4.3.82. Idea 2 stays open.
