# Round 56 research

## Sources

1. W3C WAI, "Understanding Success Criterion 4.1.3: Status Messages".
   A change that does not take focus must reach assistive technology. A polite
   status region is the right place for a count that changes.
   https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html
2. W3C WAI, "ARIA22: Using role=status to present status messages".
   The status role is polite by default and reads the whole message.
   https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA22
3. Carbon Design System, "Status indicators".
   Colour alone is not enough. Pair it with a word, and keep 3:1 contrast.
   https://www.carbondesignsystem.com/building-blocks/core/patterns/status-indicators
4. Cozy UI, "Daily reward".
   A claimable reward shows the word "ready" in a polite live region next to
   the claim control.
   https://cozy-ui-framework.github.io/cozy-ui/docs/components/daily-reward
5. Nielsen Norman Group, "Designing Empty States in Complex Applications".
   An empty view must say what is missing and give one next action.
   https://www.nngroup.com/articles/empty-state-interface-design

## Three ideas

1. **Ready Orbs strip (shipped).** The filter row shows the Orbs that are ready
   to claim. The number is a word, not colour alone. One click opens the Ready
   filter, so the reward and the work are one step apart. A zero state says
   `0 Orbs ready` and keeps the button inactive in meaning, not in function.
2. **Claim-all bar (not built).** One button could claim every ready quest.
   It needs a queue, a confirmation and 429 handling, so it stays for a later
   round.
3. **Reward week sparkline (not built).** A small line could show claimed Orbs
   per day. The journal stores state and time, not reward values, so this needs
   a second data path.

## What shipped

- The ready Orbs strip with a `data-ready-orbs` button.
- The active filter uses a filled accent, and the four counts are 22 px.
- The empty filter view has one **Show all** button.
- A **Ready Orbs** row in Check my setup. The row uses the same ready quests.
- Tests for the strip, its click, the empty reset, the doctor row and the
  320, 360, 380, 480 and 640 px layouts.
